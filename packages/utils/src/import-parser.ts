/**
 * Zero-dependency CSV & XLSX parser + safe export helpers for Phase 6 Stage 8.
 * Works identically in browser runtimes and Node.js 20+.
 *
 * Security guarantees:
 *   - Treats all uploaded content as untrusted data.
 *   - NEVER executes spreadsheet formulas (ignores `<f>` formula nodes in XLSX; reads cached text/value only).
 *   - Protects against zip bombs (caps uncompressed OOXML entry size at 12 MB).
 *   - Neutralizes CSV formula injection on export (`=`, `+`, `-`, `@`, `\t`, `\r`).
 *   - Sanitizes filenames against path traversal and null bytes.
 *   - Rejects legacy binary `.xls` clearly (must convert to `.xlsx` or `.csv`).
 */

export const PARSER_LIMITS = {
  maxFileBytes: 5 * 1024 * 1024,
  maxRows: 2000,
  maxCols: 40,
  maxUncompressedEntryBytes: 12 * 1024 * 1024,
} as const;

export interface ParsedSpreadsheet {
  format: "csv" | "xlsx";
  headers: string[];
  rows: Array<{ rowNumber: number; data: Record<string, string> }>;
  warnings: string[];
}

export function sanitizeUploadFilename(name: string): string {
  const base = name.replace(/\\/g, "/").split("/").pop() ?? "import.csv";
  const cleaned = base.replace(/[\0<>:"|?*\x00-\x1f]/g, "_").trim();
  return cleaned.length > 0 ? cleaned.slice(0, 200) : "import.csv";
}

export function neutralizeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  const escaped = neutralized.replace(/"/g, '""');
  return /[",\n\r]/.test(escaped) ? `"${escaped}"` : escaped;
}

export function maskSensitiveValue(field: string, value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value).trim();
  if (!raw) return "";
  const f = field.toLowerCase();
  if (f.includes("phone") || f.includes("mobile")) {
    const digits = raw.replace(/\D/g, "");
    if (digits.length >= 4) {
      return `${raw.startsWith("+") ? "+" : ""}******${digits.slice(-4)}`;
    }
    return "******";
  }
  if (f.includes("email")) {
    const at = raw.indexOf("@");
    if (at > 0) return `${raw[0]}***${raw.slice(at)}`;
    return "***";
  }
  return raw;
}

/** RFC 4180 CSV parser supporting quoted fields, escaped quotes, CRLF/LF, and UTF-8 BOM. */
export function parseCsvText(input: string): ParsedSpreadsheet {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  if (text.trim().length === 0) {
    throw new Error("The uploaded CSV file is empty.");
  }

  const grid: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
      if (row.length > PARSER_LIMITS.maxCols) {
        throw new Error(`Exceeded maximum supported column count (${PARSER_LIMITS.maxCols}).`);
      }
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((c) => c.trim().length > 0)) {
        grid.push(row);
      }
      row = [];
      if (grid.length > PARSER_LIMITS.maxRows + 1) {
        throw new Error(`Exceeded maximum supported row count (${PARSER_LIMITS.maxRows} data rows).`);
      }
    } else {
      cell += ch;
    }
  }

  if (inQuotes) {
    throw new Error("Malformed CSV: unclosed double quote detected.");
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (row.some((c) => c.trim().length > 0)) {
      grid.push(row);
    }
  }

  if (grid.length === 0) {
    throw new Error("The uploaded CSV file contains no header row.");
  }

  return normalizeGrid("csv", grid);
}

function normalizeGrid(format: "csv" | "xlsx", grid: string[][]): ParsedSpreadsheet {
  const rawHeaders = grid[0]!.map((h) => h.trim());
  if (rawHeaders.length === 0 || rawHeaders.every((h) => h.length === 0)) {
    throw new Error("Header row is empty.");
  }
  if (rawHeaders.length > PARSER_LIMITS.maxCols) {
    throw new Error(`Exceeded maximum supported column count (${PARSER_LIMITS.maxCols}).`);
  }

  const seen = new Set<string>();
  const duplicates: string[] = [];
  for (const h of rawHeaders) {
    const key = h.toLowerCase();
    if (!key) continue;
    if (seen.has(key)) duplicates.push(h);
    seen.add(key);
  }
  if (duplicates.length > 0) {
    throw new Error(`Duplicate column header(s) detected: ${Array.from(new Set(duplicates)).join(", ")}. Rename duplicate headers before uploading.`);
  }

  // Task 4 / Client onboarding safety: NEVER ingest plaintext passwords or secrets via Excel/CSV
  const forbiddenCols = rawHeaders.filter((h) =>
    /^(password|passwd|pwd|secret|api_?key|access_?token|refresh_?token|private_?key|otp)$/i.test(h),
  );
  if (forbiddenCols.length > 0) {
    throw new Error(
      `SECURITY BLOCK: Remove sensitive column(s) (${forbiddenCols.join(", ")}) from the spreadsheet before uploading. Never store plaintext passwords or secrets in Excel/CSV.`,
    );
  }

  const dataRows = grid.slice(1);
  if (dataRows.length === 0) {
    throw new Error("The uploaded file contains headers only and zero data rows.");
  }
  if (dataRows.length > PARSER_LIMITS.maxRows) {
    throw new Error(`File contains ${dataRows.length} rows, exceeding the maximum allowed limit of ${PARSER_LIMITS.maxRows} rows.`);
  }

  const warnings: string[] = [];
  const rows: Array<{ rowNumber: number; data: Record<string, string> }> = [];
  for (let i = 0; i < dataRows.length; i++) {
    const vals = dataRows[i]!;
    const obj: Record<string, string> = {};
    for (let c = 0; c < rawHeaders.length; c++) {
      const header = rawHeaders[c];
      if (!header) continue;
      obj[header] = (vals[c] ?? "").trim();
    }
    rows.push({ rowNumber: i + 2, data: obj }); // 1-indexed spreadsheet row number (header = row 1)
  }

  return { format, headers: rawHeaders.filter(Boolean), rows, warnings };
}

// ============================================================================
// Pure TypeScript OOXML (.xlsx) Reader (no external packages, never executes formulas)
// ============================================================================

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&amp;/g, "&");
}

function colRefToIndex(ref: string): number {
  const letters = ref.match(/^[A-Z]+/i)?.[0]?.toUpperCase() ?? "A";
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

async function inflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > PARSER_LIMITS.maxUncompressedEntryBytes) {
      throw new Error("XLSX entry exceeds safe uncompressed size limit.");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const ch of chunks) {
    out.set(ch, offset);
    offset += ch.byteLength;
  }
  return out;
}

async function readZipEntries(buffer: ArrayBuffer): Promise<Map<string, Uint8Array>> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // Locate End of Central Directory (signature 0x06054b50)
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) {
    throw new Error("Invalid XLSX file: ZIP directory not found.");
  }

  const cdOffset = view.getUint32(eocd + 16, true);
  const entryCount = view.getUint16(eocd + 10, true);
  const entries = new Map<string, Uint8Array>();
  const dec = new TextDecoder("utf-8");

  let pos = cdOffset;
  for (let e = 0; e < entryCount; e++) {
    if (pos + 46 > bytes.length || view.getUint32(pos, true) !== 0x02014b50) break;
    const method = view.getUint16(pos + 10, true);
    const compressedSize = view.getUint32(pos + 20, true);
    const uncompressedSize = view.getUint32(pos + 24, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localHeaderOffset = view.getUint32(pos + 42, true);
    const name = dec.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    pos += 46 + nameLen + extraLen + commentLen;

    // Only extract needed OOXML parts (never extract macros/embeddings!)
    if (name !== "xl/sharedStrings.xml" && !/^xl\/worksheets\/sheet\d+\.xml$/i.test(name)) {
      continue;
    }
    if (uncompressedSize > PARSER_LIMITS.maxUncompressedEntryBytes) {
      throw new Error(`XLSX entry "${name}" exceeds safe uncompressed size limit.`);
    }

    if (localHeaderOffset + 30 > bytes.length) continue;
    const lNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
    const rawSlice = bytes.subarray(dataStart, dataStart + compressedSize);

    if (method === 0) {
      entries.set(name, rawSlice);
    } else if (method === 8) {
      entries.set(name, await inflateRaw(rawSlice));
    } else {
      throw new Error(`Unsupported XLSX compression method (${method}). Save file as standard .xlsx or .csv.`);
    }
  }
  return entries;
}

function parseSharedStrings(xml: string): string[] {
  const out: string[] = [];
  const siMatches = xml.matchAll(/<si[^>]*>([\s\S]*?)<\/si>/gi);
  for (const si of siMatches) {
    const tParts = Array.from(si[1]!.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/gi)).map((m) => decodeXmlEntities(m[1]!));
    out.push(tParts.join(""));
  }
  return out;
}

/** Parses standard .xlsx files cleanly in browser/Node without executing formulas. */
export async function parseXlsxBuffer(buffer: ArrayBuffer): Promise<ParsedSpreadsheet> {
  if (buffer.byteLength === 0) {
    throw new Error("The uploaded XLSX file is empty.");
  }
  if (buffer.byteLength > PARSER_LIMITS.maxFileBytes) {
    throw new Error(`File exceeds maximum allowed size (${PARSER_LIMITS.maxFileBytes / (1024 * 1024)} MB).`);
  }

  const entries = await readZipEntries(buffer);
  const dec = new TextDecoder("utf-8");
  const sharedStringsXml = entries.get("xl/sharedStrings.xml");
  const sharedStrings = sharedStringsXml ? parseSharedStrings(dec.decode(sharedStringsXml)) : [];

  const sheetKey =
    Array.from(entries.keys())
      .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
      .sort()[0] ?? null;
  if (!sheetKey) {
    throw new Error("Invalid XLSX file: no worksheet XML found.");
  }

  const sheetXml = dec.decode(entries.get(sheetKey)!);
  const grid: string[][] = [];
  let maxColSeen = 0;

  for (const rowMatch of sheetXml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/gi)) {
    const rowContent = rowMatch[1]!;
    const cells: string[] = [];
    let hasValue = false;

    for (const cMatch of rowContent.matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/gi)) {
      const attrs = cMatch[1]!;
      const body = cMatch[2]!;
      const refMatch = attrs.match(/\br="([A-Z]+\d+)"/i);
      const typeMatch = attrs.match(/\bt="([^"]+)"/i);
      const colIdx = refMatch ? colRefToIndex(refMatch[1]!) : cells.length;
      if (colIdx >= PARSER_LIMITS.maxCols) {
        throw new Error(`Exceeded maximum supported column count (${PARSER_LIMITS.maxCols}).`);
      }

      const cellType = typeMatch?.[1] ?? "";
      // Security: `<f>` formula expressions are NEVER executed or evaluated.
      let value = "";
      if (cellType === "inlineStr") {
        const tParts = Array.from(body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/gi)).map((m) => decodeXmlEntities(m[1]!));
        value = tParts.join("");
      } else {
        const vMatch = body.match(/<v[^>]*>([\s\S]*?)<\/v>/i);
        if (vMatch) {
          const rawV = decodeXmlEntities(vMatch[1]!);
          if (cellType === "s") {
            value = sharedStrings[Number(rawV)] ?? "";
          } else if (cellType === "b") {
            value = rawV === "1" ? "true" : "false";
          } else {
            value = rawV;
          }
        }
      }
      if (value.trim().length > 0) hasValue = true;
      cells[colIdx] = value;
      if (colIdx + 1 > maxColSeen) maxColSeen = colIdx + 1;
    }

    if (hasValue) {
      for (let i = 0; i < maxColSeen; i++) {
        if (cells[i] === undefined) cells[i] = "";
      }
      grid.push(cells);
      if (grid.length > PARSER_LIMITS.maxRows + 1) {
        throw new Error(`Exceeded maximum supported row count (${PARSER_LIMITS.maxRows} data rows).`);
      }
    }
  }

  if (grid.length === 0) {
    throw new Error("The uploaded XLSX worksheet is empty.");
  }

  return normalizeGrid("xlsx", grid);
}

/** Validates extension + size and parses either CSV or XLSX buffer. */
export async function parseImportFile(
  filename: string,
  buffer: ArrayBuffer,
): Promise<ParsedSpreadsheet> {
  const safeName = sanitizeUploadFilename(filename);
  const ext = safeName.split(".").pop()?.toLowerCase() ?? "";

  if (buffer.byteLength === 0) {
    throw new Error("The uploaded file is empty.");
  }
  if (buffer.byteLength > PARSER_LIMITS.maxFileBytes) {
    throw new Error(`File exceeds maximum allowed size (${PARSER_LIMITS.maxFileBytes / (1024 * 1024)} MB).`);
  }
  if (ext === "xls") {
    throw new Error("Legacy binary .xls files are not supported for security reasons. Please save the spreadsheet as .xlsx or .csv.");
  }
  if (ext === "csv") {
    const text = new TextDecoder("utf-8").decode(buffer);
    return parseCsvText(text);
  }
  if (ext === "xlsx") {
    return parseXlsxBuffer(buffer);
  }
  throw new Error(`Unsupported file format ".${ext}". Please upload a .csv or .xlsx file.`);
}

export interface MappingFieldLike {
  key: string;
  aliases: readonly string[];
}

/** Automatically maps uploaded headers to platform destination fields. */
export function detectColumnMapping(
  headers: readonly string[],
  fields: readonly MappingFieldLike[],
): Record<string, string> {
  const mapping: Record<string, string> = {};
  const usedTargets = new Set<string>();
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

  for (const header of headers) {
    const hNorm = norm(header);
    for (const field of fields) {
      if (usedTargets.has(field.key)) continue;
      if (norm(field.key) === hNorm || field.aliases.some((a) => norm(a) === hNorm)) {
        mapping[header] = field.key;
        usedTargets.add(field.key);
        break;
      }
    }
  }
  return mapping;
}

/** Builds a formula-safe downloadable CSV template with synthetic example rows. */
export function buildTemplateCsv(
  fields: ReadonlyArray<{ key: string; sampleValue: string }>,
): string {
  const headerLine = fields.map((f) => neutralizeCsvCell(f.key)).join(",");
  const sampleLine = fields.map((f) => neutralizeCsvCell(f.sampleValue)).join(",");
  return `${headerLine}\r\n${sampleLine}\r\n`;
}

export interface ErrorReportRow {
  rowNumber: number;
  field: string;
  errorCode: string;
  errorMessage: string;
  safeValue: string;
}

/** Builds a formula-safe downloadable CSV error report (zero secrets/OTPs/tokens). */
export function buildErrorReportCsv(rows: readonly ErrorReportRow[]): string {
  const headers = ["rowNumber", "field", "errorCode", "errorMessage", "safeOriginalValue"];
  const lines = [
    headers.join(","),
    ...rows.map((r) =>
      [
        neutralizeCsvCell(r.rowNumber),
        neutralizeCsvCell(r.field),
        neutralizeCsvCell(r.errorCode),
        neutralizeCsvCell(r.errorMessage),
        neutralizeCsvCell(r.safeValue),
      ].join(","),
    ),
  ];
  return `${lines.join("\r\n")}\r\n`;
}
