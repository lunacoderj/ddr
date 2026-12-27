"use client";

import { ApiClientError } from "@ddr/api-client";
import type {
  BulkImportEntity,
  BulkImportJobStatus,
  BulkImportJobSummary,
  CollegeSlug,
} from "@ddr/contracts";
import { formatDateIst } from "@ddr/utils";
import { ArrowLeft, ArrowRight, Download, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StatusStates";
import { useToast } from "@/components/Toast";
import { SELECT_CLASS, StatusBadge } from "@/components/students/student-ui";
import { useAdminAuth } from "@/lib/admin-auth-context";

export function ImportHistoryView() {
  const { getApiClient } = useAdminAuth();
  const { showToast } = useToast();

  const [jobs, setJobs] = useState<BulkImportJobSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [entityFilter, setEntityFilter] = useState<BulkImportEntity | "">("");
  const [statusFilter, setStatusFilter] = useState<BulkImportJobStatus | "">("");
  const [collegeFilter, setCollegeFilter] = useState<CollegeSlug | "">("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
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
      const res = await client.adminListImportJobs({
        entityType: entityFilter || undefined,
        status: statusFilter || undefined,
        collegeSlug: collegeFilter || undefined,
        page,
        limit: 20,
      });
      setJobs(res.data.items);
      setTotal(res.data.total);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Unable to load import history.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient, entityFilter, statusFilter, collegeFilter, page]);

  useEffect(() => {
    void load();
  }, [load]);

  async function downloadErrors(id: string) {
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

  return (
    <div className="space-y-6">
      <div className="flex items-center">
        <Link href="/bulk-import" className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-sm font-semibold">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Bulk Import
        </Link>
      </div>

      <PageHeader
        title="Import History"
        description={`Persistent database-backed log of all bulk import jobs (${total} total). Audit and history records are never silently deleted.`}
        actions={
          <button type="button" onClick={() => void load()} className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </button>
        }
      />

      <div className="soft-card flex flex-col gap-3 rounded-2xl p-4 sm:flex-row">
        <select value={entityFilter} onChange={(e) => { setEntityFilter(e.target.value as BulkImportEntity | ""); setPage(1); }} className={`${SELECT_CLASS} sm:w-44`} aria-label="Filter by type">
          <option value="">All Types</option>
          <option value="students">Students</option>
          <option value="faculty">Faculty</option>
        </select>
        <select value={collegeFilter} onChange={(e) => { setCollegeFilter(e.target.value as CollegeSlug | ""); setPage(1); }} className={`${SELECT_CLASS} sm:w-52`} aria-label="Filter by college">
          <option value="">All Colleges</option>
          <option value="paramedical">Paramedical</option>
          <option value="nursing">Nursing</option>
          <option value="physiotherapy">Physiotherapy</option>
        </select>
        <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value as BulkImportJobStatus | ""); setPage(1); }} className={`${SELECT_CLASS} sm:w-52`} aria-label="Filter by status">
          <option value="">All Statuses</option>
          <option value="uploaded">Uploaded</option>
          <option value="mapped">Mapped</option>
          <option value="preview_ready">Preview Ready</option>
          <option value="committing">Committing</option>
          <option value="completed">Completed</option>
          <option value="completed_with_errors">Completed With Errors</option>
          <option value="failed">Failed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {loading ? (
        <LoadingState label="Loading import history..." />
      ) : error ? (
        <ErrorState description={error} onRetry={() => void load()} />
      ) : jobs.length === 0 ? (
        <EmptyState title="No matching import jobs" description="Start a Student or Faculty CSV/XLSX import to see job records here." />
      ) : (
        <>
          <div className="soft-card hidden overflow-x-auto rounded-2xl md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-outline-variant bg-surface-container-low/70 text-xs uppercase tracking-wide text-on-surface-variant">
                <tr>
                  <th className="px-4 py-3">File / Type</th>
                  <th className="px-4 py-3">College</th>
                  <th className="px-4 py-3">Uploaded By</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Imported</th>
                  <th className="px-4 py-3 text-right">Issues</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/60">
                {jobs.map((j) => {
                  const issueCount = j.invalidRows + j.duplicateRows + j.failedRows;
                  return (
                    <tr key={j.id} className="hover:bg-surface-container-low/40">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-on-surface">{j.originalFilename}</p>
                        <p className="text-xs capitalize text-on-surface-variant">{j.entityType} · {formatDateIst(j.createdAtIso)}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-on-surface-variant">{j.collegeName ?? "Multi-College"}</td>
                      <td className="px-4 py-3 text-xs text-on-surface-variant">{j.createdByName ?? "Super Admin"}</td>
                      <td className="font-mono-tabular px-4 py-3 text-right">{j.totalRows}</td>
                      <td className="font-mono-tabular px-4 py-3 text-right font-semibold text-success">{j.importedRows}</td>
                      <td className="font-mono-tabular px-4 py-3 text-right text-warning">{issueCount}</td>
                      <td className="px-4 py-3"><StatusBadge status={j.status} /></td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          {issueCount > 0 ? (
                            <button type="button" onClick={() => void downloadErrors(j.id)} className="soft-btn-secondary inline-flex h-11 w-11 items-center justify-center rounded-xl" aria-label="Download error CSV">
                              <Download className="h-4 w-4" aria-hidden="true" />
                            </button>
                          ) : null}
                          <Link href={`/bulk-import/${j.id}`} className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-1 rounded-xl px-3 text-xs font-semibold">
                            Details <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid gap-3 md:hidden">
            {jobs.map((j) => (
              <article key={j.id} className="soft-card rounded-2xl p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate font-bold text-on-surface">{j.originalFilename}</h3>
                    <p className="text-xs capitalize text-on-surface-variant">{j.entityType} · {j.collegeName ?? "Multi-College"}</p>
                  </div>
                  <StatusBadge status={j.status} />
                </div>
                <div className="mt-3 flex items-center justify-between text-xs">
                  <span className="font-mono-tabular text-on-surface-variant">
                    {j.importedRows}/{j.totalRows} imported
                  </span>
                  <Link href={`/bulk-import/${j.id}`} className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-1 rounded-xl px-3 font-semibold">
                    Details <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
