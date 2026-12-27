"use client";

import { ApiClientError } from "@ddr/api-client";
import type {
  AcademicYearRecord,
  AttendancePolicyDetail,
  AttendancePolicyOverview,
  AttendancePolicyRecord,
  CollegeSlug,
  ConfigAuditHistoryItem,
  CourseRecord,
} from "@ddr/contracts";
import { formatDateIst } from "@ddr/utils";

function formatTsIst(iso: string): string {
  try {
    return `${formatDateIst(iso)} ${new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: true }).format(new Date(iso))}`;
  } catch {
    return iso;
  }
}
import {
  Building2,
  CalendarCheck2,
  Clock,
  Edit3,
  Eye,
  History,
  Layers,
  Plus,
  Power,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ConfirmDialog, Modal } from "@/components/Dialogs";
import { FormField } from "@/components/FormControls";
import { StatCard } from "@/components/StatCard";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StatusStates";
import { useToast } from "@/components/Toast";
import { INPUT_CLASS, SELECT_CLASS, StatusBadge, TEXTAREA_CLASS } from "@/components/students/student-ui";
import { useAdminAuth } from "@/lib/admin-auth-context";

type TabId = "overview" | "policies" | "history";

const COLLEGE_OPTIONS: ReadonlyArray<{ slug: CollegeSlug; label: string }> = [
  { slug: "paramedical", label: "DDR Paramedical College" },
  { slug: "nursing", label: "DDR College of Nursing" },
  { slug: "physiotherapy", label: "DDR College of Physiotherapy" },
];

export function AttendanceConfigurationView() {
  const { getApiClient } = useAdminAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<TabId>("overview");
  const [overview, setOverview] = useState<AttendancePolicyOverview | null>(null);
  const [policies, setPolicies] = useState<AttendancePolicyRecord[]>([]);
  const [policiesTotal, setPoliciesTotal] = useState(0);
  const [history, setHistory] = useState<ConfigAuditHistoryItem[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);

  const [courses, setCourses] = useState<CourseRecord[]>([]);
  const [years, setYears] = useState<AcademicYearRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Filters
  const [collegeFilter, setCollegeFilter] = useState<CollegeSlug | "">("");
  const [activeFilter, setActiveFilter] = useState<"" | "true" | "false">("");

  // Create / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AttendancePolicyRecord | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [collegeSlug, setCollegeSlug] = useState<CollegeSlug>("nursing");
  const [courseId, setCourseId] = useState("");
  const [academicYearId, setAcademicYearId] = useState("");
  const [minPct, setMinPct] = useState("75.00");
  const [lateWeight, setLateWeight] = useState("1.00");
  const [excusedPresent, setExcusedPresent] = useState(true);
  const [editWindowHours, setEditWindowHours] = useState("24");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [notes, setNotes] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [isActive, setIsActive] = useState(true);

  // Detail modal
  const [detailTarget, setDetailTarget] = useState<AttendancePolicyDetail | null>(null);
  const [toggleTarget, setToggleTarget] = useState<AttendancePolicyRecord | null>(null);

  const loadReferenceData = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    try {
      const [cRes, yRes] = await Promise.all([
        client.adminListCourses({ limit: 100 }),
        client.adminListAcademicYears({ limit: 100 }),
      ]);
      setCourses(cRes.data);
      setYears(yRes.data);
      if (yRes.data[0] && !academicYearId) {
        const current = yRes.data.find((y) => y.isCurrent) ?? yRes.data[0];
        setAcademicYearId(current.id);
      }
    } catch {
      // Non-fatal reference load
    }
  }, [getApiClient, academicYearId]);

  const loadAll = useCallback(async () => {
    const client = getApiClient();
    if (!client) {
      setError("Backend API client is not configured.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [ovRes, pRes, hRes] = await Promise.all([
        client.adminGetAttendancePolicyOverview(),
        client.adminListAttendancePolicies({
          collegeSlug: collegeFilter || undefined,
          isActive: activeFilter || undefined,
          page: 1,
          limit: 50,
        }),
        client.adminListAttendanceConfigHistory({
          collegeSlug: collegeFilter || undefined,
          page: 1,
          limit: 30,
        }),
      ]);
      setOverview(ovRes.data);
      setPolicies(pRes.data.items);
      setPoliciesTotal(pRes.data.total);
      setHistory(hRes.data.items);
      setHistoryTotal(hRes.data.total);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Unable to load attendance policies.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient, collegeFilter, activeFilter]);

  useEffect(() => {
    void loadReferenceData();
  }, [loadReferenceData]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  function openCreate() {
    setEditing(null);
    setFormError(null);
    setCollegeSlug("nursing");
    setCourseId("");
    const curYear = years.find((y) => y.isCurrent) ?? years[0];
    setAcademicYearId(curYear?.id ?? "");
    setMinPct("75.00");
    setLateWeight("1.00");
    setExcusedPresent(true);
    setEditWindowHours("24");
    setEffectiveDate("");
    setNotes("");
    setConfirmed(false);
    setIsActive(true);
    setModalOpen(true);
  }

  function openEdit(p: AttendancePolicyRecord) {
    setEditing(p);
    setFormError(null);
    setCollegeSlug(p.collegeSlug);
    setCourseId(p.courseId ?? "");
    setAcademicYearId(p.academicYearId);
    setMinPct(p.minimumAttendancePct);
    setLateWeight(p.lateAttendanceWeight);
    setExcusedPresent(p.excusedCountsAsPresent);
    setEditWindowHours(String(p.editWindowHours));
    setEffectiveDate(p.effectiveDate ?? "");
    setNotes(p.notes ?? "");
    setConfirmed(p.isInstitutionConfirmed);
    setIsActive(p.isActive);
    setModalOpen(true);
  }

  async function openDetail(p: AttendancePolicyRecord) {
    const client = getApiClient();
    if (!client) return;
    try {
      const res = await client.adminGetAttendancePolicy(p.id);
      setDetailTarget(res.data);
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Could not load policy details.", "error");
    }
  }

  async function submitPolicy() {
    const client = getApiClient();
    if (!client) return;
    setFormError(null);
    const hrs = Number(editWindowHours);
    if (!Number.isInteger(hrs) || hrs < 0 || hrs > 720) {
      setFormError("Attendance edit window must be an integer between 0 and 720 hours.");
      return;
    }
    if (!editing && !academicYearId) {
      setFormError("Select an academic year.");
      return;
    }
    setBusy(true);
    try {
      if (editing) {
        await client.adminUpdateAttendancePolicy(editing.id, {
          minimumAttendancePct: minPct.trim(),
          lateAttendanceWeight: lateWeight.trim(),
          excusedCountsAsPresent: excusedPresent,
          editWindowHours: hrs,
          effectiveDate: effectiveDate || null,
          notes: notes.trim() || null,
          isInstitutionConfirmed: confirmed,
        });
        showToast("Attendance policy updated.", "success");
      } else {
        await client.adminCreateAttendancePolicy({
          collegeSlug,
          courseId: courseId || null,
          academicYearId,
          minimumAttendancePct: minPct.trim(),
          lateAttendanceWeight: lateWeight.trim(),
          excusedCountsAsPresent: excusedPresent,
          editWindowHours: hrs,
          effectiveDate: effectiveDate || null,
          notes: notes.trim() || null,
          isInstitutionConfirmed: confirmed,
          isActive,
        });
        showToast("Attendance policy created.", "success");
      }
      setModalOpen(false);
      setTab("policies");
      await loadAll();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : "Could not save attendance policy.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmToggle() {
    if (!toggleTarget) return;
    const client = getApiClient();
    if (!client) return;
    setBusy(true);
    try {
      const next = !toggleTarget.isActive;
      await client.adminUpdateAttendancePolicyStatus(toggleTarget.id, {
        isActive: next,
        reason: next ? "Activated by Super Admin" : "Deactivated by Super Admin",
      });
      showToast(next ? "Attendance policy activated." : "Attendance policy deactivated.", "success");
      setToggleTarget(null);
      await loadAll();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Status update failed.", "error");
    } finally {
      setBusy(false);
    }
  }

  const courseOptionsForCollege = courses.filter((c) => c.collegeSlug === collegeSlug);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance Configuration"
        description="Manage college-wide defaults and course-level overrides in the centralized attendance_policies table. Live attendance recording is NOT performed in this module."
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void loadAll()}
              className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Refresh
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="soft-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Attendance Policy
            </button>
          </div>
        }
      />

      {/* Explicit Unconfirmed Default Notice */}
      <div className="soft-card flex items-start gap-3 rounded-2xl border border-warning/35 bg-warning-container/35 p-4 text-sm text-on-surface">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
        <p className="leading-5">
          <strong>Default Policy Notice:</strong> Schema defaults (such as <strong>75.00%</strong> minimum attendance,{" "}
          <strong>1.00</strong> late weight, excused = present, and <strong>24h</strong> edit window) are{" "}
          <strong>unconfirmed defaults</strong> until explicitly verified and marked confirmed by DDR institutional leadership.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Attendance configuration sections">
        {[
          { id: "overview" as const, label: "Overview", icon: Layers },
          { id: "policies" as const, label: "Attendance Policies", icon: CalendarCheck2, count: policiesTotal },
          { id: "history" as const, label: "Audit History", icon: History, count: historyTotal },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold ${
                active ? "soft-btn-primary" : "soft-btn-secondary"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{t.label}</span>
              {typeof t.count === "number" ? (
                <span className="font-mono-tabular rounded-full bg-black/10 px-2 py-0.5 text-xs dark:bg-white/15">
                  {t.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {loading ? (
        <LoadingState label="Loading attendance policies from centralized database..." />
      ) : error ? (
        <ErrorState description={error} onRetry={() => void loadAll()} />
      ) : (
        <>
          {tab === "overview" && overview ? (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                  label="Active Policies"
                  value={overview.activePolicies}
                  hint={`${overview.inactivePolicies} inactive archived rule(s)`}
                  icon={<CalendarCheck2 className="h-5 w-5" />}
                  accent="teal"
                />
                <StatCard
                  label="College Defaults"
                  value={overview.collegeDefaultPolicies}
                  hint="Base policies per college & year"
                  icon={<Building2 className="h-5 w-5" />}
                  accent="purple"
                />
                <StatCard
                  label="Course Overrides"
                  value={overview.courseOverridePolicies}
                  hint="Course-specific threshold rules"
                  icon={<Clock className="h-5 w-5" />}
                  accent="blue"
                />
                <StatCard
                  label="Unconfirmed Policies"
                  value={overview.unconfirmedPolicies}
                  hint="Pending institutional approval"
                  icon={<ShieldAlert className="h-5 w-5" />}
                  accent={overview.unconfirmedPolicies > 0 ? "amber" : "teal"}
                />
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                {overview.byCollege.map((col) => (
                  <article key={col.collegeSlug} className="soft-card rounded-2xl p-5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                      {col.collegeSlug}
                    </p>
                    <h2 className="mt-1 text-base font-bold text-on-surface">{col.collegeName}</h2>
                    <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl bg-surface-container-low p-2.5">
                        <p className="font-mono-tabular text-lg font-bold text-on-surface">{col.activeDefaultCount}</p>
                        <p className="text-[11px] text-on-surface-variant">Default</p>
                      </div>
                      <div className="rounded-xl bg-surface-container-low p-2.5">
                        <p className="font-mono-tabular text-lg font-bold text-on-surface">{col.activeOverrideCount}</p>
                        <p className="text-[11px] text-on-surface-variant">Overrides</p>
                      </div>
                      <div className="rounded-xl bg-surface-container-low p-2.5">
                        <p className="font-mono-tabular text-lg font-bold text-on-surface">{col.inactiveCount}</p>
                        <p className="text-[11px] text-on-surface-variant">Inactive</p>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          ) : null}

          {tab === "policies" ? (
            <div className="space-y-4">
              <div className="soft-card flex flex-col gap-3 rounded-2xl p-4 sm:flex-row">
                <select
                  value={collegeFilter}
                  onChange={(e) => setCollegeFilter(e.target.value as CollegeSlug | "")}
                  className={`${SELECT_CLASS} sm:w-64`}
                  aria-label="Filter by college"
                >
                  <option value="">All Colleges</option>
                  {COLLEGE_OPTIONS.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <select
                  value={activeFilter}
                  onChange={(e) => setActiveFilter(e.target.value as "" | "true" | "false")}
                  className={`${SELECT_CLASS} sm:w-48`}
                  aria-label="Filter by status"
                >
                  <option value="">All Statuses</option>
                  <option value="true">Active Only</option>
                  <option value="false">Inactive Only</option>
                </select>
              </div>

              {policies.length === 0 ? (
                <EmptyState
                  title="No attendance policies configured yet"
                  description="Create a college-wide default or course-level override policy. Only one active policy is permitted per college, course scope, and academic year."
                  action={
                    <button
                      type="button"
                      onClick={openCreate}
                      className="soft-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 text-sm font-semibold"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Create Attendance Policy
                    </button>
                  }
                />
              ) : (
                <>
                  {/* Desktop table */}
                  <div className="soft-card hidden overflow-x-auto rounded-2xl md:block">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-outline-variant bg-surface-container-low/70 text-xs uppercase tracking-wide text-on-surface-variant">
                        <tr>
                          <th className="px-4 py-3">College / Scope</th>
                          <th className="px-4 py-3">Year</th>
                          <th className="px-4 py-3 text-right">Min %</th>
                          <th className="px-4 py-3 text-right">Late Wt.</th>
                          <th className="px-4 py-3">Excused Rule</th>
                          <th className="px-4 py-3 text-right">Edit Window</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant/60">
                        {policies.map((p) => (
                          <tr key={p.id} className="hover:bg-surface-container-low/40">
                            <td className="px-4 py-3">
                              <p className="font-semibold text-on-surface">{p.collegeName}</p>
                              <p className="text-xs text-on-surface-variant">
                                {p.courseTitle ? `Course Override: ${p.courseCode}` : "College-Wide Default"}
                              </p>
                            </td>
                            <td className="px-4 py-3 text-xs text-on-surface-variant">{p.academicYearLabel}</td>
                            <td className="font-mono-tabular px-4 py-3 text-right font-semibold text-on-surface">
                              {p.minimumAttendancePct}%
                            </td>
                            <td className="font-mono-tabular px-4 py-3 text-right text-on-surface-variant">
                              {p.lateAttendanceWeight}
                            </td>
                            <td className="px-4 py-3 text-xs text-on-surface-variant">
                              {p.excusedCountsAsPresent ? "Counts as present" : "Excluded"}
                            </td>
                            <td className="font-mono-tabular px-4 py-3 text-right text-xs text-on-surface-variant">
                              {p.editWindowHours}h
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap gap-1">
                                <StatusBadge status={p.isActive ? "active" : "inactive"} />
                                {!p.isInstitutionConfirmed ? (
                                  <StatusBadge status="unconfirmed" />
                                ) : null}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex gap-1">
                                <button
                                  type="button"
                                  onClick={() => void openDetail(p)}
                                  className="soft-btn-secondary inline-flex h-11 w-11 items-center justify-center rounded-xl"
                                  aria-label="View policy details"
                                >
                                  <Eye className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEdit(p)}
                                  className="soft-btn-secondary inline-flex h-11 w-11 items-center justify-center rounded-xl"
                                  aria-label="Edit policy"
                                >
                                  <Edit3 className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setToggleTarget(p)}
                                  className="soft-btn-secondary inline-flex h-11 w-11 items-center justify-center rounded-xl"
                                  aria-label={p.isActive ? "Deactivate policy" : "Activate policy"}
                                >
                                  <Power className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile cards */}
                  <div className="grid gap-3 md:hidden">
                    {policies.map((p) => (
                      <article key={p.id} className="soft-card rounded-2xl p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-bold text-on-surface">{p.collegeName}</h3>
                            <p className="text-xs text-on-surface-variant">
                              {p.courseTitle ? `Course: ${p.courseCode}` : "College Default"} · {p.academicYearLabel}
                            </p>
                          </div>
                          <StatusBadge status={p.isActive ? "active" : "inactive"} />
                        </div>
                        <dl className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-surface-container-low p-3 text-xs">
                          <div>
                            <dt className="text-on-surface-variant">Minimum</dt>
                            <dd className="font-mono-tabular font-bold text-on-surface">{p.minimumAttendancePct}%</dd>
                          </div>
                          <div>
                            <dt className="text-on-surface-variant">Late Weight</dt>
                            <dd className="font-mono-tabular font-bold text-on-surface">{p.lateAttendanceWeight}</dd>
                          </div>
                          <div>
                            <dt className="text-on-surface-variant">Excused</dt>
                            <dd className="font-semibold text-on-surface">
                              {p.excusedCountsAsPresent ? "Present" : "Excluded"}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-on-surface-variant">Edit Window</dt>
                            <dd className="font-mono-tabular font-bold text-on-surface">{p.editWindowHours}h</dd>
                          </div>
                        </dl>
                        <div className="mt-3 flex gap-2">
                          <button type="button" onClick={() => void openDetail(p)} className="soft-btn-secondary min-h-[44px] flex-1 rounded-xl text-xs font-semibold">
                            Details
                          </button>
                          <button type="button" onClick={() => openEdit(p)} className="soft-btn-secondary min-h-[44px] flex-1 rounded-xl text-xs font-semibold">
                            Edit
                          </button>
                          <button type="button" onClick={() => setToggleTarget(p)} className="soft-btn-secondary min-h-[44px] flex-1 rounded-xl text-xs font-semibold">
                            {p.isActive ? "Deactivate" : "Activate"}
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                </>
              )}
            </div>
          ) : null}

          {tab === "history" ? (
            history.length === 0 ? (
              <EmptyState
                title="No attendance policy history yet"
                description="Policy creations, updates, activations, and deactivations are audited automatically here."
              />
            ) : (
              <div className="soft-card overflow-x-auto rounded-2xl">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-outline-variant bg-surface-container-low/70 uppercase tracking-wide text-on-surface-variant">
                    <tr>
                      <th className="px-4 py-3">Timestamp</th>
                      <th className="px-4 py-3">Action</th>
                      <th className="px-4 py-3">College</th>
                      <th className="px-4 py-3">Actor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/60">
                    {history.map((h) => (
                      <tr key={h.id}>
                        <td className="font-mono-tabular whitespace-nowrap px-4 py-3 text-on-surface-variant">
                          {formatTsIst(h.createdAtIso)}
                        </td>
                        <td className="px-4 py-3 font-semibold text-on-surface">{h.action}</td>
                        <td className="px-4 py-3 capitalize text-on-surface-variant">{h.collegeSlug ?? "—"}</td>
                        <td className="px-4 py-3 text-on-surface-variant">{h.actorName ?? h.actorRole ?? "System"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : null}
        </>
      )}

      {/* Create/Edit Policy Modal */}
      <Modal
        open={modalOpen}
        title={editing ? "Edit Attendance Policy" : "New Attendance Policy"}
        description="Schema defaults (75.00%, late 1.00, excused = present, 24h edit window) remain unconfirmed until leadership approves them."
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="soft-btn-secondary min-h-[44px] rounded-xl px-4 text-sm font-semibold">
              Cancel
            </button>
            <button type="button" disabled={busy} onClick={() => void submitPolicy()} className="soft-btn-primary min-h-[44px] rounded-xl px-5 text-sm font-semibold disabled:opacity-50">
              {busy ? "Saving..." : editing ? "Save Policy" : "Create Policy"}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          {formError ? (
            <p className="rounded-xl bg-error-container px-3 py-2 text-xs font-medium text-on-error-container">
              {formError}
            </p>
          ) : null}
          {!editing ? (
            <>
              <FormField id="ap-college" label="College" required>
                <select
                  id="ap-college"
                  value={collegeSlug}
                  onChange={(e) => {
                    setCollegeSlug(e.target.value as CollegeSlug);
                    setCourseId("");
                  }}
                  className={SELECT_CLASS}
                >
                  {COLLEGE_OPTIONS.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField id="ap-year" label="Academic Year" required>
                <select id="ap-year" value={academicYearId} onChange={(e) => setAcademicYearId(e.target.value)} className={SELECT_CLASS}>
                  <option value="">Select academic year...</option>
                  {years.map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.label} {y.isCurrent ? "(Current)" : ""}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField id="ap-course" label="Course Override (Blank = College-Wide Default)">
                <select id="ap-course" value={courseId} onChange={(e) => setCourseId(e.target.value)} className={SELECT_CLASS}>
                  <option value="">College-Wide Default</option>
                  {courseOptionsForCollege.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.title}
                    </option>
                  ))}
                </select>
              </FormField>
            </>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="ap-min" label="Minimum Attendance % (0.00 - 100.00)" required>
              <input id="ap-min" value={minPct} onChange={(e) => setMinPct(e.target.value)} className={`${INPUT_CLASS} font-mono-tabular`} />
            </FormField>
            <FormField id="ap-late" label="Late Attendance Weight (0.00 - 1.00)" required>
              <input id="ap-late" value={lateWeight} onChange={(e) => setLateWeight(e.target.value)} className={`${INPUT_CLASS} font-mono-tabular`} />
            </FormField>
          </div>
          <p className="text-[11px] leading-4 text-on-surface-variant">
            Late weight: <code className="font-mono-tabular">1.00</code> counts as full present credit,{" "}
            <code className="font-mono-tabular">0.50</code> counts as half credit, <code className="font-mono-tabular">0.00</code> counts as absent.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="ap-window" label="Edit Window (Hours, 0 - 720)" required>
              <input id="ap-window" type="number" min={0} max={720} value={editWindowHours} onChange={(e) => setEditWindowHours(e.target.value)} className={INPUT_CLASS} />
            </FormField>
            <FormField id="ap-eff" label="Effective Date">
              <input id="ap-eff" type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} className={INPUT_CLASS} />
            </FormField>
          </div>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl bg-surface-container-low px-3 text-sm text-on-surface">
            <input type="checkbox" checked={excusedPresent} onChange={(e) => setExcusedPresent(e.target.checked)} className="h-4 w-4 accent-primary" />
            <span>Excused absences count as present</span>
          </label>
          <p className="text-[11px] leading-4 text-on-surface-variant">
            When enabled, approved excused records count toward present credit. When unchecked, excused records do not add present credit.
          </p>
          <FormField id="ap-notes" label="Notes">
            <textarea id="ap-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={TEXTAREA_CLASS} />
          </FormField>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl bg-surface-container-low px-3 text-sm text-on-surface">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="h-4 w-4 accent-primary" />
            <span>Confirmed by DDR Institutional Leadership</span>
          </label>
          {!editing ? (
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl bg-surface-container-low px-3 text-sm text-on-surface">
              <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="h-4 w-4 accent-primary" />
              <span>Activate immediately (fails with 409 if another active policy occupies this scope)</span>
            </label>
          ) : null}
        </div>
      </Modal>

      {/* Policy Detail Modal */}
      <Modal
        open={Boolean(detailTarget)}
        title="Attendance Policy Details"
        description={
          detailTarget
            ? `${detailTarget.collegeName} · ${detailTarget.courseTitle ?? "College-Wide Default"} · ${detailTarget.academicYearLabel}`
            : undefined
        }
        onClose={() => setDetailTarget(null)}
        footer={
          <button type="button" onClick={() => setDetailTarget(null)} className="soft-btn-secondary min-h-[44px] rounded-xl px-4 text-sm font-semibold">
            Close
          </button>
        }
      >
        {detailTarget ? (
          <div className="space-y-4">
            <dl className="grid grid-cols-2 gap-3 rounded-xl bg-surface-container-low p-4 text-xs">
              <div>
                <dt className="text-on-surface-variant">Minimum Attendance</dt>
                <dd className="font-mono-tabular text-base font-bold text-on-surface">{detailTarget.minimumAttendancePct}%</dd>
              </div>
              <div>
                <dt className="text-on-surface-variant">Late Weight</dt>
                <dd className="font-mono-tabular text-base font-bold text-on-surface">{detailTarget.lateAttendanceWeight}</dd>
              </div>
              <div>
                <dt className="text-on-surface-variant">Excused Treatment</dt>
                <dd className="font-semibold text-on-surface">
                  {detailTarget.excusedCountsAsPresent ? "Counts as present" : "Excluded"}
                </dd>
              </div>
              <div>
                <dt className="text-on-surface-variant">Edit Window</dt>
                <dd className="font-mono-tabular font-bold text-on-surface">{detailTarget.editWindowHours} hours</dd>
              </div>
              <div>
                <dt className="text-on-surface-variant">Effective Date</dt>
                <dd className="text-on-surface">{detailTarget.effectiveDate ?? "Not set"}</dd>
              </div>
              <div>
                <dt className="text-on-surface-variant">Institutional Approval</dt>
                <dd className="font-semibold text-on-surface">
                  {detailTarget.isInstitutionConfirmed ? "Confirmed" : "Unconfirmed Default"}
                </dd>
              </div>
            </dl>
            {detailTarget.notes ? <p className="text-xs text-on-surface-variant">{detailTarget.notes}</p> : null}
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-on-surface-variant">
                Audit History ({detailTarget.auditHistory.length})
              </h3>
              {detailTarget.auditHistory.length === 0 ? (
                <p className="text-xs text-on-surface-variant">No history recorded yet.</p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {detailTarget.auditHistory.map((h) => (
                    <li key={h.id} className="flex items-center justify-between rounded-lg bg-surface-container-low px-3 py-2">
                      <span className="font-semibold text-on-surface">{h.action}</span>
                      <span className="font-mono-tabular text-on-surface-variant">{formatTsIst(h.createdAtIso)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title={toggleTarget?.isActive ? "Deactivate Attendance Policy?" : "Activate Attendance Policy?"}
        message={
          toggleTarget
            ? toggleTarget.isActive
              ? `Deactivate the policy for ${toggleTarget.collegeName} (${toggleTarget.courseCode ?? "College Default"})? Existing attendance records are NOT altered.`
              : `Activate the policy for ${toggleTarget.collegeName} (${toggleTarget.courseCode ?? "College Default"})? Activation is rejected if another active policy occupies the same scope.`
            : ""
        }
        confirmLabel={toggleTarget?.isActive ? "Deactivate" : "Activate"}
        destructive={Boolean(toggleTarget?.isActive)}
        onConfirm={() => void confirmToggle()}
        onCancel={() => setToggleTarget(null)}
      />
    </div>
  );
}
