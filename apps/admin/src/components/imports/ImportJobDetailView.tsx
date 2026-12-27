"use client";

import { ApiClientError } from "@ddr/api-client";
import type { BulkImportJobSummary, BulkImportRowRecord, BulkImportRowStatus } from "@ddr/contracts";
import { formatDateIst } from "@ddr/utils";
import { ArrowLeft, Download, Play, RefreshCw, RotateCcw, XCircle } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StatusStates";
import { useToast } from "@/components/Toast";
import { StatusBadge } from "@/components/students/student-ui";
import { useAdminAuth } from "@/lib/admin-auth-context";

export function ImportJobDetailView({ id }: { id: string }) {
  const { getApiClient } = useAdminAuth();
  const { showToast } = useToast();

  const [job, setJob] = useState<BulkImportJobSummary | null>(null);
  const [rows, setRows] = useState<BulkImportRowRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<BulkImportRowStatus | "">("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const client = getApiClient();
    if (!client) {
      setError("Backend API client is not configured.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [jRes, rRes] = await Promise.all([
        client.adminGetImportJob(id),
        client.adminListImportRows(id, { status: statusFilter || undefined, page: 1, limit: 100 }),
      ]);
      setJob(jRes.data);
      setRows(rRes.data.items);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not load import job.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient, id, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function retryFailed() {
    const client = getApiClient();
    if (!client) return;
    setBusy(true);
    try {
      await client.adminRetryImportJob(id);
      showToast("Eligible failed rows reset to valid for retry.", "success");
      await load();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Retry failed.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function runRemainingChunks() {
    const client = getApiClient();
    if (!client) return;
    setBusy(true);
    try {
      let hasMore = true;
      while (hasMore) {
        const res = (await client.adminCommitImportChunk(id, { limit: 25 })).data;
        hasMore = res.hasMore;
      }
      showToast("Batch execution completed.", "success");
      await load();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Commit failed.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function cancelJob() {
    const client = getApiClient();
    if (!client) return;
    setBusy(true);
    try {
      await client.adminCancelImportJob(id, "Cancelled from job detail screen");
      showToast("Import job cancelled.", "info");
      await load();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Cancel failed.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function downloadErrors() {
    const client = getApiClient();
    if (!client) return;
    try {
      const csv = await client.adminDownloadImportErrorsCsv(id);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `import-errors-${id.slice(0, 8)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Download failed.", "error");
    }
  }

  if (loading) return <LoadingState label="Loading import job details..." />;
  if (error || !job) return <ErrorState description={error ?? "Job not found."} onRetry={() => void load()} />;

  const processed = job.importedRows + job.skippedRows + job.invalidRows + job.failedRows;
  const pct = job.totalRows > 0 ? Math.min(100, Math.round((processed / job.totalRows) * 100)) : 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center">
        <Link href="/bulk-import/history" className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-sm font-semibold">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Import History
        </Link>
      </div>

      <PageHeader
        title={job.originalFilename}
        description={`Type: ${job.entityType} · College: ${job.collegeName ?? "Multi-College"} · Created ${formatDateIst(job.createdAtIso)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={job.status} />
            <button type="button" onClick={() => void load()} className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Refresh
            </button>
            {job.invalidRows + job.duplicateRows + job.failedRows > 0 ? (
              <button type="button" onClick={() => void downloadErrors()} className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold">
                <Download className="h-4 w-4" aria-hidden="true" />
                Error CSV
              </button>
            ) : null}
            {job.failedRows > 0 && job.status !== "cancelled" ? (
              <button type="button" disabled={busy} onClick={() => void retryFailed()} className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold">
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Retry Failed ({job.failedRows})
              </button>
            ) : null}
            {job.validRows > 0 && ["preview_ready", "committing"].includes(job.status) ? (
              <button type="button" disabled={busy} onClick={() => void runRemainingChunks()} className="soft-btn-primary inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold">
                <Play className="h-4 w-4" aria-hidden="true" />
                Run Valid ({job.validRows})
              </button>
            ) : null}
            {!["completed", "completed_with_errors", "cancelled"].includes(job.status) ? (
              <button type="button" disabled={busy} onClick={() => void cancelJob()} className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold">
                <XCircle className="h-4 w-4" aria-hidden="true" />
                Cancel
              </button>
            ) : null}
          </div>
        }
      />

      {/* Persisted Progress Card */}
      <div className="soft-card space-y-3 rounded-2xl p-5">
        <div className="flex items-center justify-between text-xs font-semibold text-on-surface">
          <span>Persisted Processing Progress</span>
          <span className="font-mono-tabular">{pct}% ({processed}/{job.totalRows} finalized)</span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-container-high">
          <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
        </div>
        <div className="grid grid-cols-2 gap-3 pt-1 sm:grid-cols-5">
          <div className="rounded-xl bg-surface-container-low p-2.5 text-center">
            <p className="font-mono-tabular text-lg font-bold">{job.totalRows}</p>
            <p className="text-[11px] text-on-surface-variant">Total</p>
          </div>
          <div className="rounded-xl bg-success-container/35 p-2.5 text-center">
            <p className="font-mono-tabular text-lg font-bold">{job.importedRows}</p>
            <p className="text-[11px] text-on-surface-variant">Imported</p>
          </div>
          <div className="rounded-xl bg-accent-container/40 p-2.5 text-center">
            <p className="font-mono-tabular text-lg font-bold">{job.validRows}</p>
            <p className="text-[11px] text-on-surface-variant">Valid Queue</p>
          </div>
          <div className="rounded-xl bg-warning-container/45 p-2.5 text-center">
            <p className="font-mono-tabular text-lg font-bold">{job.duplicateRows}</p>
            <p className="text-[11px] text-on-surface-variant">Duplicates</p>
          </div>
          <div className="rounded-xl bg-error-container/50 p-2.5 text-center">
            <p className="font-mono-tabular text-lg font-bold">{job.invalidRows + job.failedRows}</p>
            <p className="text-[11px] text-on-surface-variant">Invalid / Failed</p>
          </div>
        </div>
      </div>

      {/* Row Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {(["", "imported", "valid", "duplicate", "invalid", "failed"] as const).map((s) => (
          <button
            key={s || "all"}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`min-h-[44px] rounded-xl px-4 text-xs font-semibold capitalize ${
              statusFilter === s ? "soft-btn-primary" : "soft-btn-secondary"
            }`}
          >
            {s || "All Rows"}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <EmptyState title="No rows match this filter" description="Select another status filter to inspect other rows in this job." />
      ) : (
        <div className="soft-card overflow-x-auto rounded-2xl">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-outline-variant bg-surface-container-low/70 uppercase tracking-wide text-on-surface-variant">
              <tr>
                <th className="px-4 py-3">Row #</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Codes</th>
                <th className="px-4 py-3">Details / Masked Preview</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/60">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="font-mono-tabular px-4 py-3 font-semibold">{r.rowNumber}</td>
                  <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                  <td className="font-mono-tabular px-4 py-3 text-on-surface-variant">{r.errorCodes.join(", ") || "—"}</td>
                  <td className="px-4 py-3 text-on-surface">
                    {r.errorMessage ? (
                      <p className="font-medium text-error">{r.errorMessage}</p>
                    ) : (
                      <p className="text-on-surface-variant">
                        {Object.entries(r.rawPayload)
                          .slice(0, 4)
                          .map(([k, v]) => `${k}: ${String(v ?? "")}`)
                          .join(" · ")}
                      </p>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
