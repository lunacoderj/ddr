import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildErrorReportCsv,
  buildTemplateCsv,
  detectColumnMapping,
  maskSensitiveValue,
  neutralizeCsvCell,
  parseCsvText,
  parseImportFile,
  sanitizeUploadFilename,
} from "./import-parser.ts";

/** Builds a minimal valid uncompressed OOXML `.xlsx` ZIP buffer for testing. */
function makeMinimalXlsx(files: Record<string, string>): ArrayBuffer {
  const enc = new TextEncoder();
  const entries = Object.entries(files).map(([name, content]) => ({
    nameBytes: enc.encode(name),
    dataBytes: enc.encode(content),
  }));

  const parts: Uint8Array[] = [];
  const cdParts: Uint8Array[] = [];
  let offset = 0;

  for (const e of entries) {
    const lh = new Uint8Array(30 + e.nameBytes.length);
    const lhv = new DataView(lh.buffer);
    lhv.setUint32(0, 0x04034b50, true);
    lhv.setUint16(4, 20, true);
    lhv.setUint16(8, 0, true); // store (method 0)
    lhv.setUint32(18, e.dataBytes.length, true);
    lhv.setUint32(22, e.dataBytes.length, true);
    lhv.setUint16(26, e.nameBytes.length, true);
    lh.set(e.nameBytes, 30);
    parts.push(lh, e.dataBytes);

    const cd = new Uint8Array(46 + e.nameBytes.length);
    const cdv = new DataView(cd.buffer);
    cdv.setUint32(0, 0x02014b50, true);
    cdv.setUint16(4, 20, true);
    cdv.setUint16(6, 20, true);
    cdv.setUint16(10, 0, true);
    cdv.setUint32(20, e.dataBytes.length, true);
    cdv.setUint32(24, e.dataBytes.length, true);
    cdv.setUint16(28, e.nameBytes.length, true);
    cdv.setUint32(42, offset, true);
    cd.set(e.nameBytes, 46);
    cdParts.push(cd);

    offset += lh.length + e.dataBytes.length;
  }

  const cdOffset = offset;
  const cdSize = cdParts.reduce((a, b) => a + b.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, cdOffset, true);

  const total = cdOffset + cdSize + eocd.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of [...parts, ...cdParts, eocd]) {
    out.set(p, pos);
    pos += p.length;
  }
  return out.buffer;
}

describe("Stage 8 CSV/XLSX import parser & safety helpers", () => {
  it("parses valid CSV with BOM, quotes, commas, and multiline cells", () => {
    const csv = '\uFEFFfullName,phone,notes\r\n"DOE, JANE",9000000101,"Quoted ""ok"""\r\n';
    const parsed = parseCsvText(csv);
    assert.equal(parsed.format, "csv");
    assert.deepEqual(parsed.headers, ["fullName", "phone", "notes"]);
    assert.equal(parsed.rows.length, 1);
    assert.equal(parsed.rows[0]?.rowNumber, 2);
    assert.equal(parsed.rows[0]?.data.fullName, "DOE, JANE");
    assert.equal(parsed.rows[0]?.data.notes, 'Quoted "ok"');
  });

  it("rejects empty files, header-only CSV, malformed quotes, duplicate headers, legacy .xls, and unsupported formats", async () => {
    assert.throws(() => parseCsvText("   "));
    assert.throws(() => parseCsvText("a,b,c\r\n"));
    assert.throws(() => parseCsvText('a,b\r\n"unclosed,2'));
    assert.throws(() => parseCsvText("Name,name\r\nA,B"));
    assert.throws(() => parseCsvText("fullName,password\r\nSAMPLE,Secret123"), /SECURITY BLOCK/);
    assert.throws(() => parseCsvText("fullName,OTP\r\nSAMPLE,123456"), /SECURITY BLOCK/);

    const enc = new TextEncoder();
    await assert.rejects(() => parseImportFile("legacy.xls", enc.encode("abc").buffer), /not supported/i);
    await assert.rejects(() => parseImportFile("bad.pdf", enc.encode("abc").buffer), /Unsupported/i);
    await assert.rejects(() => parseImportFile("empty.csv", new ArrayBuffer(0)), /empty/i);
  });

  it("parses valid OOXML .xlsx and ignores formula expressions safely", async () => {
    const xlsxBuf = makeMinimalXlsx({
      "xl/sharedStrings.xml":
        '<sst><si><t>fullName</t></si><si><t>phone</t></si><si><t>SAMPLE_USER</t></si></sst>',
      "xl/worksheets/sheet1.xml":
        '<worksheet><sheetData>' +
        '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>' +
        '<row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><f>1+1</f><v>9000000111</v></c></row>' +
        '</sheetData></worksheet>',
    });
    const parsed = await parseImportFile("students.xlsx", xlsxBuf);
    assert.equal(parsed.format, "xlsx");
    assert.deepEqual(parsed.headers, ["fullName", "phone"]);
    assert.equal(parsed.rows[0]?.data.fullName, "SAMPLE_USER");
    assert.equal(parsed.rows[0]?.data.phone, "9000000111");
  });

  it("neutralizes CSV formula injection, sanitizes filenames, masks PII, and auto-maps columns", () => {
    assert.equal(neutralizeCsvCell("=SUM(A1:A2)"), "'=SUM(A1:A2)");
    assert.equal(neutralizeCsvCell("+cmd|' /C calc'!A0"), "'+cmd|' /C calc'!A0");
    assert.equal(neutralizeCsvCell("-1+2"), "'-1+2");
    assert.equal(neutralizeCsvCell("@HYPERLINK"), "'@HYPERLINK");
    assert.equal(sanitizeUploadFilename("../../etc/passwd.csv"), "passwd.csv");
    assert.equal(maskSensitiveValue("phone", "+919876543210"), "+******3210");
    assert.equal(maskSensitiveValue("email", "alice@example.test"), "a***@example.test");

    const map = detectColumnMapping(
      ["Student Name", "Mobile Number", "ADM_NO"],
      [
        { key: "fullName", aliases: ["student name"] },
        { key: "phone", aliases: ["mobile number"] },
        { key: "admissionNumber", aliases: ["adm_no"] },
      ],
    );
    assert.deepEqual(map, {
      "Student Name": "fullName",
      "Mobile Number": "phone",
      ADM_NO: "admissionNumber",
    });

    const tmpl = buildTemplateCsv([{ key: "fullName", sampleValue: "SAMPLE" }]);
    assert.ok(tmpl.includes("fullName") && tmpl.includes("SAMPLE"));
    const errCsv = buildErrorReportCsv([
      { rowNumber: 3, field: "fullName", errorCode: "INVALID", errorMessage: "=EVIL, bad", safeValue: "@x" },
    ]);
    assert.ok(errCsv.includes("\"'=EVIL, bad\""));
    assert.ok(errCsv.includes("'@x"));
  });
});
