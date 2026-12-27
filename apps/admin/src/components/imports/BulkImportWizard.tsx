"use client";

import { ApiClientError } from "@ddr/api-client";
import {
  FACULTY_IMPORT_FIELDS,
  IMPORT_MAX_CHUNK_ROWS,
  IMPORT_RECOMMENDED_CHUNK_ROWS,
  STUDENT_IMPORT_FIELDS,
  type BulkImportCommitProgress,
  type BulkImportJobSummary,
  type BulkImportValidationResult,
  type CollegeSlug,
} from "@ddr/contracts";
import {
  buildTemplateCsv,
  detectColumnMapping,
  maskSensitiveValue,
  parseImportFile,
  sanitizeUploadFilename,
  type ParsedSpreadsheet,
} from "@ddr/utils";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Play,
  ShieldCheck,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { FormField } from "@/components/FormControls";
import { PageHeader } from "@/components/StatusStates";
import { useToast } from "@/components/Toast";
import { SELECT_CLASS, StatusBadge } from "@/components/students/student-ui";
import { useAdminAuth } from "@/lib/admin-auth-context";

type WizardStep = "upload" | "mapping" | "preview" | "execute" | "done";

const COLLEGE_OPTIONS: ReadonlyArray<{ slug: CollegeSlug | ""; label: string }> = [
  { slug: "", label: "Multi-College (use collegeSlug column)" },
  { slug: "paramedical", label: "DDR Paramedical College only" },
  { slug: "nursing", label: "DDR College of Nursing only" },
  { slug: "physiotherapy", label: "DDR College of Physiotherapy only" },
];

export function BulkImportWizard({ entityType }: { entityType: "students" | "faculty" }) {
  const { getApiClient } = useAdminAuth();
  const { showToast } = useToast();

  const fields = entityType === "students" ? STUDENT_IMPORT_FIELDS : FACULTY_IMPORT_FIELDS;
  const label = entityType === "students" ? "Student" : "Faculty";

  const [step, setStep] = useState<WizardStep>("upload");
  const [collegeScope, setCollegeScope] = useState<CollegeSlug | "">("");
  const [filename, setFilename] = useState("");
  const [fileSizeBytes, setFileSizeBytes] = useState(0);
  const [parsed, setParsed] = useState<ParsedSpreadsheet | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [job, setJob] = useState<BulkImportJobSummary | null>(null);
  const [validation, setValidation] = useState<BulkImportValidationResult | null>(null);
  const [progress, setProgress] = useState<BulkImportCommitProgress | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const missingRequired = useMemo(() => {
    const used = new Set(Object.values(mapping).filter(Boolean));
    return fields.filter((f) => f.required && !used.has(f.key));
  }, [fields, mapping]);

  const duplicateTargets = useMemo(() => {
    const counts = new Map<string, number>();
    for (const target of Object.values(mapping)) {
      if (!target) continue;
      counts.set(target, (counts.get(target) ?? 0) + 1);
    }
    return Array.from(counts.entries()).filter(([, c]) => c > 1).map(([k]) => k);
  }, [mapping]);

  async function handleFileSelected(file: File | null) {
    if (!file) return;
    setError(null);
    try {
      const safeName = sanitizeUploadFilename(file.name);
      const buf = await file.arrayBuffer();
      const result = await parseImportFile(safeName, buf);
      setFilename(safeName);
      setFileSizeBytes(buf.byteLength);
      setParsed(result);
      setMapping(detectColumnMapping(result.headers, fields));
      setStep("mapping");
      showToast(`Parsed ${result.rows.length} row(s) from ${safeName}.`, "success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not parse uploaded file.");
    }
  }

  function downloadTemplate() {
    const csv = buildTemplateCsv(fields);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ddr-${entityType}-sample-template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function createAndValidate() {
    const client = getApiClient();
    if (!client || !parsed) return;
    setError(null);
    if (missingRequired.length > 0) {
      setError(`Map all required fields first: ${missingRequired.map((f) => f.label).join(", ")}`);
      return;
    }
    if (duplicateTargets.length > 0) {
      setError(`Each destination field can only be mapped once: ${duplicateTargets.join(", ")}`);
      return;
    }

    setBusy(true);
    setUploadPct(0);
    try {
      const cleanMapping: Record<string, string> = {};
      for (const [src, dst] of Object.entries(mapping)) {
        if (dst) cleanMapping[src] = dst;
      }

      const createdJob = (
        await client.adminCreateImportJob({
          collegeSlug: collegeScope || null,
          entityType,
          originalFilename: filename,
          mimeType: filename.endsWith(".xlsx")
            ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            : "text/csv",
          fileSizeBytes,
        })
      ).data;
      setJob(createdJob);

      // Upload rows in bounded chunks (<= 50 rows per request)
      const total = parsed.rows.length;
      for (let i = 0; i < total; i += IMPORT_MAX_CHUNK_ROWS) {
        const slice = parsed.rows.slice(i, i + IMPORT_MAX_CHUNK_ROWS);
        await client.adminUploadImportChunk(createdJob.id, {
          rows: slice.map((r) => ({ rowNumber: r.rowNumber, rawPayload: r.data })),
        });
        setUploadPct(Math.round(((i + slice.length) / total) * 100));
      }

      await client.adminSaveImportMapping(createdJob.id, { columnMapping: cleanMapping });
      const valRes = (await client.adminValidateImportJob(createdJob.id)).data;
      setValidation(valRes);
      setJob((await client.adminGetImportJob(createdJob.id)).data);
      setStep("preview");
      showToast("Validation complete. Review preview before executing.", "success");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Validation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function executeImportChunks() {
    const client = getApiClient();
    if (!client || !job) return;
    setError(null);
    setBusy(true);
    setStep("execute");
    try {
      let hasMore = true;
      while (hasMore) {
        const res = (
          await client.adminCommitImportChunk(job.id, { limit: IMPORT_RECOMMENDED_CHUNK_ROWS })
        ).data;
        setProgress(res);
        hasMore = res.hasMore;
      }
      setJob((await client.adminGetImportJob(job.id)).data);
      setStep("done");
      showToast("Import processing finished.", "success");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Batch execution interrupted.");
    } finally {
      setBusy(false);
    }
  }

  async function cancelCurrentJob() {
    const client = getApiClient();
    if (!client || !job) {
      setStep("upload");
      setParsed(null);
      return;
    }
    setBusy(true);
    try {
      setJob((await client.adminCancelImportJob(job.id, "Cancelled during preview")).data);
      showToast("Import job cancelled.", "info");
      setStep("done");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not cancel job.");
    } finally {
      setBusy(false);
    }
  }

  async function downloadErrorReport() {
    const client = getApiClient();
    if (!client || !job) return;
    try {
      const csv = await client.adminDownloadImportErrorsCsv(job.id);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `import-errors-${job.id.slice(0, 8)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Download failed.", "error");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center">
        <Link href="/bulk-import" className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-sm font-semibold">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Bulk Import
        </Link>
      </div>

      <PageHeader
        title={`${label} Bulk Import`}
        description={`Upload a .csv or .xlsx file (max 5 MB, 2,000 rows). Legacy .xls is rejected. Processed safely in bounded batches of up to ${IMPORT_MAX_CHUNK_ROWS} rows.`}
        actions={
          <button type="button" onClick={downloadTemplate} className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold">
            <Download className="h-4 w-4" aria-hidden="true" />
            Sample {label} Template
          </button>
        }
      />

      {/* Step Indicator */}
      <ol className="flex flex-wrap gap-2 text-xs font-semibold">
        {(["upload", "mapping", "preview", "execute", "done"] as const).map((s, idx) => (
          <li
            key={s}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 capitalize ${
              step === s ? "soft-btn-primary" : "soft-card text-on-surface-variant"
            }`}
          >
            <span className="font-mono-tabular">{idx + 1}.</span> {s}
          </li>
        ))}
      </ol>

      {error ? (
        <div role="alert" className="soft-card flex items-start gap-2.5 rounded-2xl border border-error/40 bg-error-container/60 p-4 text-xs font-medium text-on-error-container">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* STEP 1: UPLOAD */}
      {step === "upload" ? (
        <div className="soft-card space-y-5 rounded-2xl p-6">
          <FormField id="bi-scope" label="College Scope Restriction (Optional)">
            <select
              id="bi-scope"
              value={collegeScope}
              onChange={(e) => setCollegeScope(e.target.value as CollegeSlug | "")}
              className={`${SELECT_CLASS} max-w-md`}
            >
              {COLLEGE_OPTIONS.map((c) => (
                <option key={c.slug} value={c.slug}>{c.label}</option>
              ))}
            </select>
          </FormField>

          <label
            htmlFor="bi-file"
            className="soft-inset flex min-h-[180px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-primary/35 p-6 text-center transition-colors hover:border-primary"
          >
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-container text-on-accent-container">
              <Upload className="h-6 w-6" aria-hidden="true" />
            </span>
            <span className="mt-3 text-sm font-bold text-on-surface">Click to select a .csv or .xlsx file</span>
            <span className="mt-1 text-xs text-on-surface-variant">
              Sample template headers only · Max 5 MB · Max 2,000 rows · Formulas ignored safely
            </span>
            <input
              id="bi-file"
              type="file"
              accept=".csv,.xlsx"
              className="sr-only"
              onChange={(e) => void handleFileSelected(e.target.files?.[0] ?? null)}
            />
          </label>
        </div>
      ) : null}

      {/* STEP 2: COLUMN MAPPING */}
      {step === "mapping" && parsed ? (
        <div className="soft-card space-y-5 rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-on-surface">Column Mapping</h2>
              <p className="text-xs text-on-surface-variant">
                <FileSpreadsheet className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
                {filename} · {parsed.rows.length} row(s) · {parsed.headers.length} column(s)
              </p>
            </div>
            {missingRequired.length > 0 ? (
              <StatusBadge status="invalid" />
            ) : (
              <StatusBadge status="valid" />
            )}
          </div>

          {missingRequired.length > 0 ? (
            <p className="rounded-xl bg-warning-container/60 px-3 py-2 text-xs font-medium text-on-warning-container">
              Required field(s) still unmapped: <strong>{missingRequired.map((f) => f.label).join(", ")}</strong>
            </p>
          ) : null}

          <div className="grid gap-3 md:grid-cols-2">
            {parsed.headers.map((header) => (
              <div key={header} className="rounded-xl bg-surface-container-low p-3">
                <label className="mb-1 block text-xs font-semibold text-on-surface" htmlFor={`map-${header}`}>
                  Source: <span className="font-mono-tabular text-primary">{header}</span>
                </label>
                <select
                  id={`map-${header}`}
                  value={mapping[header] ?? ""}
                  onChange={(e) => setMapping((prev) => ({ ...prev, [header]: e.target.value }))}
                  className={SELECT_CLASS}
                >
                  <option value="">— Ignore / Unmapped —</option>
                  {fields.map((f) => (
                    <option key={f.key} value={f.key}>
                      {f.label} ({f.key}){f.required ? " *" : ""}
                    </option>
                  ))}
                </select>
                <p className="mt-1 truncate text-[11px] text-on-surface-variant">
                  Sample: {maskSensitiveValue(mapping[header] ?? header, parsed.rows[0]?.data[header] ?? "") || "—"}
                </p>
              </div>
            ))}
          </div>

          {busy ? (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-on-surface">Uploading chunks & validating on server ({uploadPct}%)...</p>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-container-high">
                <div className="h-full bg-primary transition-all" style={{ width: `${uploadPct}%` }} />
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setStep("upload")} className="soft-btn-secondary min-h-[44px] rounded-xl px-4 text-sm font-semibold">
              Back
            </button>
            <button
              type="button"
              disabled={busy || missingRequired.length > 0 || duplicateTargets.length > 0}
              onClick={() => void createAndValidate()}
              className="soft-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 text-sm font-semibold disabled:opacity-50"
            >
              Validate & Preview
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      {/* STEP 3: PREVIEW */}
      {step === "preview" && validation && job ? (
        <div className="space-y-4">
          <div className="soft-card grid gap-3 rounded-2xl p-5 sm:grid-cols-4">
            <div className="rounded-xl bg-surface-container-low p-3 text-center">
              <p className="font-mono-tabular text-2xl font-bold text-on-surface">{validation.totalRows}</p>
              <p className="text-xs text-on-surface-variant">Total Rows</p>
            </div>
            <div className="rounded-xl bg-success-container/35 p-3 text-center">
              <p className="font-mono-tabular text-2xl font-bold text-on-surface">{validation.validRows}</p>
              <p className="text-xs text-on-surface-variant">Valid (Ready)</p>
            </div>
            <div className="rounded-xl bg-warning-container/45 p-3 text-center">
              <p className="font-mono-tabular text-2xl font-bold text-on-surface">{validation.duplicateRows}</p>
              <p className="text-xs text-on-surface-variant">Duplicates / Conflicts</p>
            </div>
            <div className="rounded-xl bg-error-container/50 p-3 text-center">
              <p className="font-mono-tabular text-2xl font-bold text-on-surface">{validation.invalidRows}</p>
              <p className="text-xs text-on-surface-variant">Invalid Rows</p>
            </div>
          </div>

          <div className="soft-card flex items-start gap-2.5 rounded-2xl p-4 text-xs text-on-surface-variant">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <p>
              <strong>Zero accounts created yet.</strong> Preview only persists validation results inside{" "}
              <code>bulk_import_rows</code>. Click <strong>Execute Import</strong> to process valid rows in batches of{" "}
              {IMPORT_RECOMMENDED_CHUNK_ROWS}. Duplicates and invalid rows are safely skipped.
            </p>
          </div>

          {validation.sampleErrors.length > 0 ? (
            <div className="soft-card overflow-x-auto rounded-2xl">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-outline-variant bg-surface-container-low/70 uppercase tracking-wide text-on-surface-variant">
                  <tr>
                    <th className="px-4 py-3">Row #</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Codes</th>
                    <th className="px-4 py-3">Issue Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/60">
                  {validation.sampleErrors.map((e) => (
                    <tr key={e.id}>
                      <td className="font-mono-tabular px-4 py-2.5 font-semibold">{e.rowNumber}</td>
                      <td className="px-4 py-2.5"><StatusBadge status={e.status} /></td>
                      <td className="font-mono-tabular px-4 py-2.5 text-on-surface-variant">{e.errorCodes.join(", ")}</td>
                      <td className="px-4 py-2.5 text-on-surface">{e.errorMessage}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => void cancelCurrentJob()} className="soft-btn-secondary min-h-[44px] rounded-xl px-4 text-sm font-semibold">
              Cancel Job
            </button>
            {validation.invalidRows + validation.duplicateRows > 0 ? (
              <button type="button" onClick={() => void downloadErrorReport()} className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold">
                <Download className="h-4 w-4" aria-hidden="true" />
                Error Report CSV
              </button>
            ) : null}
            <button
              type="button"
              disabled={busy || validation.validRows === 0}
              onClick={() => void executeImportChunks()}
              className="soft-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 text-sm font-semibold disabled:opacity-50"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              Execute Import ({validation.validRows} valid row{validation.validRows === 1 ? "" : "s"})
            </button>
          </div>
        </div>
      ) : null}

      {/* STEP 4: EXECUTING */}
      {step === "execute" ? (
        <div className="soft-card space-y-3 rounded-2xl p-6 text-center">
          <p className="text-base font-bold text-on-surface">Processing bounded batches...</p>
          <p className="text-xs text-on-surface-variant">
            Imported: <strong className="font-mono-tabular">{progress?.importedRows ?? 0}</strong> · Skipped:{" "}
            <strong className="font-mono-tabular">{progress?.skippedRows ?? 0}</strong> · Remaining:{" "}
            <strong className="font-mono-tabular">{progress?.remainingValidRows ?? validation?.validRows ?? 0}</strong>
          </p>
        </div>
      ) : null}

      {/* STEP 5: DONE */}
      {step === "done" && job ? (
        <div className="soft-card space-y-4 rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-6 w-6 text-success" aria-hidden="true" />
              <h2 className="text-lg font-bold text-on-surface">Import Job Finished</h2>
            </div>
            <StatusBadge status={job.status} />
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-surface-container-low p-3 text-center">
              <p className="font-mono-tabular text-2xl font-bold text-on-surface">{job.totalRows}</p>
              <p className="text-xs text-on-surface-variant">Total</p>
            </div>
            <div className="rounded-xl bg-success-container/35 p-3 text-center">
              <p className="font-mono-tabular text-2xl font-bold text-on-surface">{job.importedRows}</p>
              <p className="text-xs text-on-surface-variant">Imported</p>
            </div>
            <div className="rounded-xl bg-warning-container/45 p-3 text-center">
              <p className="font-mono-tabular text-2xl font-bold text-on-surface">{job.skippedRows}</p>
              <p className="text-xs text-on-surface-variant">Skipped/Dup</p>
            </div>
            <div className="rounded-xl bg-error-container/50 p-3 text-center">
              <p className="font-mono-tabular text-2xl font-bold text-on-surface">{job.invalidRows + job.failedRows}</p>
              <p className="text-xs text-on-surface-variant">Invalid/Failed</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/bulk-import/${job.id}`} className="soft-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold">
              Inspect Job Details
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            {job.invalidRows + job.duplicateRows + job.failedRows > 0 ? (
              <button type="button" onClick={() => void downloadErrorReport()} className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold">
                <Download className="h-4 w-4" aria-hidden="true" />
                Download Error CSV
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
