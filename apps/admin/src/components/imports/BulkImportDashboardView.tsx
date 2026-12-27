"use client";

import { ApiClientError } from "@ddr/api-client";
import { FACULTY_IMPORT_FIELDS, STUDENT_IMPORT_FIELDS, type BulkImportDashboard } from "@ddr/contracts";
import { buildTemplateCsv, formatDateIst } from "@ddr/utils";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  GraduationCap,
  History,
  RefreshCw,
  Upload,
  Users,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { StatCard } from "@/components/StatCard";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StatusStates";
import { StatusBadge } from "@/components/students/student-ui";
import { useAdminAuth } from "@/lib/admin-auth-context";

function triggerDownload(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function BulkImportDashboardView() {
  const { getApiClient } = useAdminAuth();
  const [data, setData] = useState<BulkImportDashboard | null>(null);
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
      const res = await client.adminGetImportDashboard();
      setData(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Unable to load bulk import dashboard.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bulk Import"
        description="Upload validated CSV or XLSX files for Students or Faculty using bounded 25–50 row transactional chunks with column mapping, duplicate detection, preview, audit logs, and formula-safe error reports."
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void load()}
              className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Refresh
            </button>
            <Link
              href="/bulk-import/history"
              className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold"
            >
              <History className="h-4 w-4" aria-hidden="true" />
              Import History
            </Link>
          </div>
        }
      />

      {/* Import Type Selector Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        <article className="soft-card flex flex-col justify-between rounded-2xl p-6">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-primary">Student Import</p>
                <h2 className="mt-1 text-xl font-bold text-on-surface">Import Student Records</h2>
              </div>
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-accent-container text-on-accent-container">
                <GraduationCap className="h-5 w-5" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2 text-xs leading-5 text-on-surface-variant">
              Reuses existing Student Registration & RBAC provisioning. Supports CSV and XLSX (max 5 MB, 2,000 rows).
              Checks admission number, section roll number, mobile conflicts, and cross-college academic hierarchy.
              Default account status is <strong>pending</strong>; existing accounts are never overwritten.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <Link
              href="/bulk-import/students"
              className="soft-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              Start Student Import
            </Link>
            <button
              type="button"
              onClick={() => triggerDownload("ddr-student-import-sample-template.csv", buildTemplateCsv(STUDENT_IMPORT_FIELDS))}
              className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Sample Template
            </button>
          </div>
        </article>

        <article className="soft-card flex flex-col justify-between rounded-2xl p-6">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-primary">Faculty Import</p>
                <h2 className="mt-1 text-xl font-bold text-on-surface">Import Faculty Records</h2>
              </div>
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-info-container text-on-info-container">
                <Users className="h-5 w-5" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2 text-xs leading-5 text-on-surface-variant">
              Reuses existing Faculty Registration & department validation. Supports CSV and XLSX (max 5 MB, 2,000 rows).
              Does <strong>not</strong> auto-assign Course Teacher or Class Teacher roles. Default account status is{" "}
              <strong>pending</strong>.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <Link
              href="/bulk-import/faculty"
              className="soft-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              Start Faculty Import
            </Link>
            <button
              type="button"
              onClick={() => triggerDownload("ddr-faculty-import-sample-template.csv", buildTemplateCsv(FACULTY_IMPORT_FIELDS))}
              className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Sample Template
            </button>
          </div>
        </article>
      </div>

      {loading ? (
        <LoadingState label="Loading import metrics from centralized database..." />
      ) : error ? (
        <ErrorState description={error} onRetry={() => void load()} />
      ) : data ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Total Jobs" value={data.totalJobs} hint={`${data.studentJobs} student · ${data.facultyJobs} faculty`} icon={<FileSpreadsheet className="h-5 w-5" />} accent="purple" />
            <StatCard label="Completed" value={data.completedJobs} hint={`${data.totalImportedRows} total rows imported`} icon={<CheckCircle2 className="h-5 w-5" />} accent="teal" />
            <StatCard label="Partial / Pending" value={data.partiallyCompletedJobs + data.pendingJobs} hint={`${data.partiallyCompletedJobs} partial · ${data.pendingJobs} pending`} icon={<AlertTriangle className="h-5 w-5" />} accent="amber" />
            <StatCard label="Failed / Cancelled" value={data.failedJobs + data.cancelledJobs} hint={`${data.failedJobs} failed · ${data.cancelledJobs} cancelled`} icon={<XCircle className="h-5 w-5" />} accent="rose" />
          </div>

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-on-surface">Recent Import Activity</h2>
              <Link href="/bulk-import/history" className="text-xs font-semibold text-primary hover:underline">
                View all history
              </Link>
            </div>
            {data.recentJobs.length === 0 ? (
              <EmptyState
                title="No import jobs yet"
                description="Uploaded CSV or XLSX student and faculty import jobs will appear here with persisted database progress and audit logs."
              />
            ) : (
              <div className="soft-card overflow-x-auto rounded-2xl">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-outline-variant bg-surface-container-low/70 text-xs uppercase tracking-wide text-on-surface-variant">
                    <tr>
                      <th className="px-4 py-3">File / Type</th>
                      <th className="px-4 py-3">College</th>
                      <th className="px-4 py-3 text-right">Rows</th>
                      <th className="px-4 py-3 text-right">Imported</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/60">
                    {data.recentJobs.map((j) => (
                      <tr key={j.id} className="hover:bg-surface-container-low/40">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-on-surface">{j.originalFilename}</p>
                          <p className="text-xs capitalize text-on-surface-variant">{j.entityType}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-on-surface-variant">{j.collegeName ?? "Multi-College"}</td>
                        <td className="font-mono-tabular px-4 py-3 text-right">{j.totalRows}</td>
                        <td className="font-mono-tabular px-4 py-3 text-right font-semibold text-on-surface">{j.importedRows}</td>
                        <td className="px-4 py-3"><StatusBadge status={j.status} /></td>
                        <td className="font-mono-tabular whitespace-nowrap px-4 py-3 text-xs text-on-surface-variant">
                          <Clock className="mr-1 inline h-3 w-3" aria-hidden="true" />
                          {formatDateIst(j.createdAtIso)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            href={`/bulk-import/${j.id}`}
                            className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-1 rounded-xl px-3 text-xs font-semibold"
                          >
                            Open
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
