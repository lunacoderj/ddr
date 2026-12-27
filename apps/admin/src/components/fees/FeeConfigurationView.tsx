"use client";

import { ApiClientError } from "@ddr/api-client";
import {
  formatPaiseToInr,
  parseInrToPaise,
  type AcademicYearRecord,
  type CollegeSlug,
  type ConfigAuditHistoryItem,
  type CourseRecord,
  type FeeConfigurationOverview,
  type FeeStructureListItem,
  type FeeStructureStatus,
  type FineFrequency,
  type FinePenaltyPolicyRecord,
  type FineType,
} from "@ddr/contracts";
import { formatDateIst } from "@ddr/utils";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Edit3,
  History,
  IndianRupee,
  Layers,
  ListChecks,
  Plus,
  Power,
  RefreshCw,
  ScrollText,
  Search,
  ShieldAlert,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ConfirmDialog, Modal } from "@/components/Dialogs";
import { FormField } from "@/components/FormControls";
import { StatCard } from "@/components/StatCard";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StatusStates";
import { useToast } from "@/components/Toast";
import { INPUT_CLASS, SELECT_CLASS, StatusBadge, TEXTAREA_CLASS } from "@/components/students/student-ui";
import { useAdminAuth } from "@/lib/admin-auth-context";

type TabId = "overview" | "structures" | "policies" | "history";

const COLLEGE_OPTIONS: ReadonlyArray<{ slug: CollegeSlug; label: string }> = [
  { slug: "paramedical", label: "DDR Paramedical College" },
  { slug: "nursing", label: "DDR College of Nursing" },
  { slug: "physiotherapy", label: "DDR College of Physiotherapy" },
];

function formatInrDisplay(amount: string): string {
  try {
    return `INR ${formatPaiseToInr(parseInrToPaise(amount))}`;
  } catch {
    return `INR ${amount}`;
  }
}

function formatTsIst(iso: string): string {
  try {
    return `${formatDateIst(iso)} ${new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: true }).format(new Date(iso))}`;
  } catch {
    return iso;
  }
}

export function FeeConfigurationView() {
  const { getApiClient } = useAdminAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<TabId>("overview");
  const [overview, setOverview] = useState<FeeConfigurationOverview | null>(null);
  const [structures, setStructures] = useState<FeeStructureListItem[]>([]);
  const [structuresTotal, setStructuresTotal] = useState(0);
  const [policies, setPolicies] = useState<FinePenaltyPolicyRecord[]>([]);
  const [policiesTotal, setPoliciesTotal] = useState(0);
  const [history, setHistory] = useState<ConfigAuditHistoryItem[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);

  const [courses, setCourses] = useState<CourseRecord[]>([]);
  const [years, setYears] = useState<AcademicYearRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [collegeFilter, setCollegeFilter] = useState<CollegeSlug | "">("");
  const [statusFilter, setStatusFilter] = useState<FeeStructureStatus | "">("");
  const [page, setPage] = useState(1);

  // Create Fee Structure Modal
  const [structModalOpen, setStructModalOpen] = useState(false);
  const [structError, setStructError] = useState<string | null>(null);
  const [newStructCollege, setNewStructCollege] = useState<CollegeSlug>("nursing");
  const [newStructCourseId, setNewStructCourseId] = useState("");
  const [newStructYearId, setNewStructYearId] = useState("");
  const [newStructName, setNewStructName] = useState("");
  const [newStructDesc, setNewStructDesc] = useState("");
  const [newStructTotal, setNewStructTotal] = useState("");
  const [newStructEffectiveDate, setNewStructEffectiveDate] = useState("");
  const [newStructStatus, setNewStructStatus] = useState<FeeStructureStatus>("draft");

  // Create/Edit Fine Policy Modal
  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<FinePenaltyPolicyRecord | null>(null);
  const [policyError, setPolicyError] = useState<string | null>(null);
  const [polCollege, setPolCollege] = useState<CollegeSlug>("nursing");
  const [polYearId, setPolYearId] = useState("");
  const [polName, setPolName] = useState("");
  const [polDesc, setPolDesc] = useState("");
  const [polType, setPolType] = useState<FineType>("fixed");
  const [polFlat, setPolFlat] = useState("0.00");
  const [polDaily, setPolDaily] = useState("0.00");
  const [polPct, setPolPct] = useState("0.00");
  const [polFreq, setPolFreq] = useState<FineFrequency>("one_time");
  const [polGraceDays, setPolGraceDays] = useState("0");
  const [polMax, setPolMax] = useState("");
  const [polEffDate, setPolEffDate] = useState("");
  const [polDueDate, setPolDueDate] = useState("");
  const [polConfirmed, setPolConfirmed] = useState(false);
  const [polActive, setPolActive] = useState(true);

  const [togglePolicyTarget, setTogglePolicyTarget] = useState<FinePenaltyPolicyRecord | null>(null);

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
      if (yRes.data[0] && !newStructYearId) {
        const current = yRes.data.find((y) => y.isCurrent) ?? yRes.data[0];
        setNewStructYearId(current.id);
      }
    } catch {
      // Non-fatal reference load error surfaced inside modals
    }
  }, [getApiClient, newStructYearId]);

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
      const [ovRes, stRes, polRes, histRes] = await Promise.all([
        client.adminGetFeeOverview(),
        client.adminListFeeStructures({
          search: search.trim() || undefined,
          collegeSlug: collegeFilter || undefined,
          status: statusFilter || undefined,
          page,
          limit: 20,
        }),
        client.adminListFinePolicies({
          collegeSlug: collegeFilter || undefined,
          page: 1,
          limit: 50,
        }),
        client.adminListFeeConfigHistory({
          collegeSlug: collegeFilter || undefined,
          page: 1,
          limit: 30,
        }),
      ]);
      setOverview(ovRes.data);
      setStructures(stRes.data.items);
      setStructuresTotal(stRes.data.total);
      setPolicies(polRes.data.items);
      setPoliciesTotal(polRes.data.total);
      setHistory(histRes.data.items);
      setHistoryTotal(histRes.data.total);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Unable to load fee configuration.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient, search, collegeFilter, statusFilter, page]);

  useEffect(() => {
    void loadReferenceData();
  }, [loadReferenceData]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredCoursesForCollege = courses.filter((c) => c.collegeSlug === newStructCollege);

  function openCreateStructure() {
    setStructError(null);
    setNewStructName("");
    setNewStructDesc("");
    setNewStructTotal("");
    setNewStructEffectiveDate("");
    setNewStructStatus("draft");
    setNewStructCourseId(courses.find((c) => c.collegeSlug === newStructCollege)?.id ?? "");
    const curYear = years.find((y) => y.isCurrent) ?? years[0];
    if (curYear) setNewStructYearId(curYear.id);
    setStructModalOpen(true);
  }

  async function submitCreateStructure() {
    const client = getApiClient();
    if (!client) return;
    setStructError(null);
    if (!newStructCourseId || !newStructYearId || !newStructName.trim() || !newStructTotal.trim()) {
      setStructError("Course, academic year, structure name, and total INR amount are required.");
      return;
    }
    try {
      parseInrToPaise(newStructTotal);
    } catch {
      setStructError("Enter a valid non-negative INR decimal amount (up to 2 decimal places).");
      return;
    }
    setBusy(true);
    try {
      await client.adminCreateFeeStructure({
        collegeSlug: newStructCollege,
        courseId: newStructCourseId,
        academicYearId: newStructYearId,
        name: newStructName.trim(),
        description: newStructDesc.trim() || null,
        effectiveDate: newStructEffectiveDate || null,
        totalAmount: newStructTotal.trim(),
        currency: "INR",
        status: newStructStatus,
        components: [],
      });
      setStructModalOpen(false);
      showToast("Fee structure created.", "success");
      setTab("structures");
      await loadAll();
    } catch (err) {
      setStructError(err instanceof ApiClientError ? err.message : "Could not create fee structure.");
    } finally {
      setBusy(false);
    }
  }

  function openCreatePolicy() {
    setEditingPolicy(null);
    setPolicyError(null);
    setPolCollege("nursing");
    setPolYearId("");
    setPolName("");
    setPolDesc("");
    setPolType("fixed");
    setPolFlat("0.00");
    setPolDaily("0.00");
    setPolPct("0.00");
    setPolFreq("one_time");
    setPolGraceDays("0");
    setPolMax("");
    setPolEffDate("");
    setPolDueDate("");
    setPolConfirmed(false);
    setPolActive(true);
    setPolicyModalOpen(true);
  }

  function openEditPolicy(p: FinePenaltyPolicyRecord) {
    setEditingPolicy(p);
    setPolicyError(null);
    setPolCollege(p.collegeSlug);
    setPolYearId(p.academicYearId ?? "");
    setPolName(p.name);
    setPolDesc(p.description ?? "");
    setPolType(p.fineType);
    setPolFlat(p.flatAmount);
    setPolDaily(p.dailyRateAmount);
    setPolPct(p.percentageRate);
    setPolFreq(p.applicationFrequency);
    setPolGraceDays(String(p.graceDays));
    setPolMax(p.maxPenaltyAmount ?? "");
    setPolEffDate(p.effectiveDate ?? "");
    setPolDueDate(p.defaultDueDate ?? "");
    setPolConfirmed(p.isInstitutionConfirmed);
    setPolActive(p.isActive);
    setPolicyModalOpen(true);
  }

  async function submitPolicy() {
    const client = getApiClient();
    if (!client) return;
    setPolicyError(null);
    if (!polName.trim()) {
      setPolicyError("Policy name is required.");
      return;
    }
    const grace = Number(polGraceDays);
    if (!Number.isInteger(grace) || grace < 0 || grace > 365) {
      setPolicyError("Grace period must be an integer between 0 and 365 days.");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        academicYearId: polYearId || null,
        name: polName.trim(),
        description: polDesc.trim() || null,
        fineType: polType,
        flatAmount: polFlat.trim() || "0.00",
        dailyRateAmount: polDaily.trim() || "0.00",
        percentageRate: polPct.trim() || "0.00",
        applicationFrequency: polFreq,
        graceDays: grace,
        maxPenaltyAmount: polMax.trim() ? polMax.trim() : null,
        effectiveDate: polEffDate || null,
        defaultDueDate: polDueDate || null,
        isInstitutionConfirmed: polConfirmed,
        isActive: polActive,
      };
      if (editingPolicy) {
        await client.adminUpdateFinePolicy(editingPolicy.id, payload);
        showToast("Fee penalty policy updated.", "success");
      } else {
        await client.adminCreateFinePolicy({ collegeSlug: polCollege, ...payload });
        showToast("Fee penalty policy created.", "success");
      }
      setPolicyModalOpen(false);
      setTab("policies");
      await loadAll();
    } catch (err) {
      setPolicyError(err instanceof ApiClientError ? err.message : "Could not save policy.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmTogglePolicyStatus() {
    if (!togglePolicyTarget) return;
    const client = getApiClient();
    if (!client) return;
    setBusy(true);
    try {
      const next = !togglePolicyTarget.isActive;
      await client.adminUpdateFinePolicyStatus(
        togglePolicyTarget.id,
        next,
        next ? "Activated by Super Admin" : "Deactivated by Super Admin",
      );
      showToast(next ? "Policy activated." : "Policy deactivated.", "success");
      setTogglePolicyTarget(null);
      await loadAll();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Status update failed.", "error");
    } finally {
      setBusy(false);
    }
  }

  const tabs: ReadonlyArray<{ id: TabId; label: string; icon: typeof Layers; count?: number }> = [
    { id: "overview", label: "Overview", icon: Layers },
    { id: "structures", label: "Fee Structures", icon: IndianRupee, count: structuresTotal },
    { id: "policies", label: "Fee Policies", icon: ScrollText, count: policiesTotal },
    { id: "history", label: "Audit History", icon: History, count: historyTotal },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fee Configuration"
        description="Configure college-scoped fee structures, components, installment schedule templates, and fine policies using exact INR decimals (NUMERIC 14,2). Payment collection is NOT processed in this module."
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
              onClick={openCreatePolicy}
              className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Policy
            </button>
            <button
              type="button"
              onClick={openCreateStructure}
              className="soft-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Fee Structure
            </button>
          </div>
        }
      />

      {/* Explicit Unconfirmed Policy Notice */}
      <div className="soft-card flex items-start gap-3 rounded-2xl border border-warning/35 bg-warning-container/35 p-4 text-sm text-on-surface">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
        <p className="leading-5">
          <strong>Configuration Boundary:</strong> No institutional fee amounts or penalty rules are hardcoded or pre-seeded.
          Any default values shown during setup remain marked <strong>Unconfirmed Default</strong> until explicitly confirmed by DDR leadership.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Fee configuration sections">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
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
        <LoadingState label="Loading fee configuration from centralized database..." />
      ) : error ? (
        <ErrorState description={error} onRetry={() => void loadAll()} />
      ) : (
        <>
          {/* ================= OVERVIEW TAB ================= */}
          {tab === "overview" && overview ? (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                  label="Active Structures"
                  value={overview.activeStructures}
                  hint={`${overview.draftStructures} draft · ${overview.inactiveStructures} inactive · ${overview.archivedStructures} archived`}
                  icon={<IndianRupee className="h-5 w-5" />}
                  accent="purple"
                />
                <StatCard
                  label="Fee Components"
                  value={overview.totalComponents}
                  hint="Configured line items across structures"
                  icon={<ListChecks className="h-5 w-5" />}
                  accent="blue"
                />
                <StatCard
                  label="Installment Templates"
                  value={overview.totalInstallmentTemplates}
                  hint="Exact-sum verified payment schedules"
                  icon={<Layers className="h-5 w-5" />}
                  accent="teal"
                />
                <StatCard
                  label="Fee Policies"
                  value={overview.activePolicies}
                  hint={
                    overview.unconfirmedPolicies > 0
                      ? `${overview.unconfirmedPolicies} unconfirmed default(s)`
                      : "All configured policies confirmed"
                  }
                  icon={<ScrollText className="h-5 w-5" />}
                  accent={overview.unconfirmedPolicies > 0 ? "amber" : "teal"}
                />
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                {overview.byCollege.map((col) => (
                  <article key={col.collegeSlug} className="soft-card rounded-2xl p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                          {col.collegeSlug}
                        </p>
                        <h2 className="mt-1 text-base font-bold text-on-surface">{col.collegeName}</h2>
                      </div>
                      <Building2 className="h-5 w-5 text-on-surface-variant" aria-hidden="true" />
                    </div>
                    <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl bg-surface-container-low p-2.5">
                        <p className="font-mono-tabular text-lg font-bold text-on-surface">{col.activeStructures}</p>
                        <p className="text-[11px] text-on-surface-variant">Active</p>
                      </div>
                      <div className="rounded-xl bg-surface-container-low p-2.5">
                        <p className="font-mono-tabular text-lg font-bold text-on-surface">{col.draftStructures}</p>
                        <p className="text-[11px] text-on-surface-variant">Draft</p>
                      </div>
                      <div className="rounded-xl bg-surface-container-low p-2.5">
                        <p className="font-mono-tabular text-lg font-bold text-on-surface">{col.activePolicies}</p>
                        <p className="text-[11px] text-on-surface-variant">Policies</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCollegeFilter(col.collegeSlug);
                        setPage(1);
                        setTab("structures");
                      }}
                      className="soft-btn-secondary mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold"
                    >
                      Inspect Structures
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </article>
                ))}
              </div>
            </div>
          ) : null}

          {/* ================= STRUCTURES TAB ================= */}
          {tab === "structures" ? (
            <div className="space-y-4">
              <div className="soft-card flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-on-surface-variant" aria-hidden="true" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search structure name or course..."
                    className={`${INPUT_CLASS} pl-9`}
                    aria-label="Search fee structures"
                  />
                </div>
                <select
                  value={collegeFilter}
                  onChange={(e) => {
                    setCollegeFilter(e.target.value as CollegeSlug | "");
                    setPage(1);
                  }}
                  className={`${SELECT_CLASS} sm:w-56`}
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
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as FeeStructureStatus | "");
                    setPage(1);
                  }}
                  className={`${SELECT_CLASS} sm:w-44`}
                  aria-label="Filter by status"
                >
                  <option value="">All Statuses</option>
                  <option value="draft">Draft</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="archived">Archived</option>
                </select>
              </div>

              {structures.length === 0 ? (
                <EmptyState
                  title="No fee structures configured yet"
                  description="Create your first college- and course-scoped fee structure to configure fee components and exact-sum installment templates. No fabricated fee data is preloaded."
                  action={
                    <button
                      type="button"
                      onClick={openCreateStructure}
                      className="soft-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 text-sm font-semibold"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Create Fee Structure
                    </button>
                  }
                />
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="soft-card hidden overflow-x-auto rounded-2xl md:block">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-outline-variant bg-surface-container-low/70 text-xs uppercase tracking-wide text-on-surface-variant">
                        <tr>
                          <th className="px-4 py-3">Structure</th>
                          <th className="px-4 py-3">College / Course</th>
                          <th className="px-4 py-3">Academic Year</th>
                          <th className="px-4 py-3 text-right">Total (INR)</th>
                          <th className="px-4 py-3">Components</th>
                          <th className="px-4 py-3">Installments</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant/60">
                        {structures.map((s) => (
                          <tr key={s.id} className="hover:bg-surface-container-low/40">
                            <td className="px-4 py-3 font-semibold text-on-surface">{s.name}</td>
                            <td className="px-4 py-3 text-xs text-on-surface-variant">
                              <span className="font-semibold text-on-surface">{s.collegeName}</span>
                              <br />
                              {s.courseCode} · {s.courseTitle}
                            </td>
                            <td className="px-4 py-3 text-xs text-on-surface-variant">
                              {s.academicYearLabel}
                              {s.semesterLabel ? ` · ${s.semesterLabel}` : ""}
                            </td>
                            <td className="font-mono-tabular px-4 py-3 text-right font-semibold text-on-surface">
                              {formatInrDisplay(s.totalAmount)}
                            </td>
                            <td className="px-4 py-3 text-xs text-on-surface-variant">
                              {s.componentCount} item(s)
                            </td>
                            <td className="px-4 py-3 text-xs">
                              {s.installmentCount === 0 ? (
                                <span className="text-on-surface-variant">Not set</span>
                              ) : s.installmentsMatched ? (
                                <span className="inline-flex items-center gap-1 text-success">
                                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  {s.installmentCount} matched
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-warning">
                                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                                  Mismatch
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge status={s.status} />
                            </td>
                            <td className="px-4 py-3 text-right">
                              <Link
                                href={`/fees/${s.id}`}
                                className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold"
                              >
                                Manage
                                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Cards */}
                  <div className="grid gap-3 md:hidden">
                    {structures.map((s) => (
                      <article key={s.id} className="soft-card rounded-2xl p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="font-bold text-on-surface">{s.name}</h3>
                            <p className="mt-0.5 text-xs text-on-surface-variant">{s.collegeName}</p>
                            <p className="text-xs text-on-surface-variant">{s.courseTitle} · {s.academicYearLabel}</p>
                          </div>
                          <StatusBadge status={s.status} />
                        </div>
                        <div className="mt-3 flex items-center justify-between border-t border-outline-variant/60 pt-3">
                          <span className="font-mono-tabular text-base font-bold text-on-surface">
                            {formatInrDisplay(s.totalAmount)}
                          </span>
                          <Link
                            href={`/fees/${s.id}`}
                            className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold"
                          >
                            Manage
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        </div>
                      </article>
                    ))}
                  </div>
                </>
              )}
            </div>
          ) : null}

          {/* ================= POLICIES TAB ================= */}
          {tab === "policies" ? (
            <div className="space-y-4">
              {policies.length === 0 ? (
                <EmptyState
                  title="No fee penalty policies configured yet"
                  description="Configure college-level due dates, grace periods, and fixed or percentage late-fee rules. No default fines are assumed or preloaded."
                  action={
                    <button
                      type="button"
                      onClick={openCreatePolicy}
                      className="soft-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 text-sm font-semibold"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Create Fee Policy
                    </button>
                  }
                />
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {policies.map((p) => (
                    <article key={p.id} className="soft-card flex flex-col rounded-2xl p-5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-bold text-on-surface">{p.name}</h3>
                          <p className="mt-0.5 text-xs text-on-surface-variant">
                            {p.collegeName}
                            {p.academicYearLabel ? ` · ${p.academicYearLabel}` : " · All Academic Years"}
                          </p>
                        </div>
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <StatusBadge status={p.isActive ? "active" : "inactive"} />
                          {!p.isInstitutionConfirmed ? (
                            <StatusBadge status="unconfirmed" />
                          ) : null}
                        </div>
                      </div>
                      <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-surface-container-low p-3 text-xs">
                        <div>
                          <dt className="text-on-surface-variant">Fine Type</dt>
                          <dd className="font-semibold capitalize text-on-surface">{p.fineType}</dd>
                        </div>
                        <div>
                          <dt className="text-on-surface-variant">Frequency</dt>
                          <dd className="font-semibold capitalize text-on-surface">
                            {p.applicationFrequency.replace("_", " ")}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-on-surface-variant">
                            {p.fineType === "percentage" ? "Rate (%)" : "Flat / Daily (INR)"}
                          </dt>
                          <dd className="font-mono-tabular font-semibold text-on-surface">
                            {p.fineType === "percentage"
                              ? `${p.percentageRate}%`
                              : `${p.flatAmount} / ${p.dailyRateAmount}`}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-on-surface-variant">Grace Days</dt>
                          <dd className="font-mono-tabular font-semibold text-on-surface">{p.graceDays} day(s)</dd>
                        </div>
                      </dl>
                      {p.maxPenaltyAmount ? (
                        <p className="mt-2 text-xs text-on-surface-variant">
                          Cap: <span className="font-mono-tabular font-semibold text-on-surface">INR {p.maxPenaltyAmount}</span>
                        </p>
                      ) : null}
                      <div className="mt-4 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => openEditPolicy(p)}
                          className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setTogglePolicyTarget(p)}
                          className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold"
                        >
                          <Power className="h-3.5 w-3.5" aria-hidden="true" />
                          {p.isActive ? "Deactivate" : "Activate"}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {/* ================= HISTORY TAB ================= */}
          {tab === "history" ? (
            history.length === 0 ? (
              <EmptyState
                title="No fee configuration history yet"
                description="Every creation, edit, component change, installment update, and policy transition is recorded here automatically."
              />
            ) : (
              <div className="soft-card overflow-x-auto rounded-2xl">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-outline-variant bg-surface-container-low/70 uppercase tracking-wide text-on-surface-variant">
                    <tr>
                      <th className="px-4 py-3">Timestamp</th>
                      <th className="px-4 py-3">Action</th>
                      <th className="px-4 py-3">Entity</th>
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
                        <td className="px-4 py-3 text-on-surface-variant">{h.entityType}</td>
                        <td className="px-4 py-3 capitalize text-on-surface-variant">{h.collegeSlug ?? "—"}</td>
                        <td className="px-4 py-3 text-on-surface-variant">
                          {h.actorName ?? h.actorRole ?? "System"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : null}
        </>
      )}

      {/* Create Fee Structure Modal */}
      <Modal
        open={structModalOpen}
        title="New Fee Structure"
        description="Define a college-, course-, and academic-year-scoped fee structure using exact INR decimals."
        onClose={() => setStructModalOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setStructModalOpen(false)}
              className="soft-btn-secondary min-h-[44px] rounded-xl px-4 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void submitCreateStructure()}
              className="soft-btn-primary min-h-[44px] rounded-xl px-5 text-sm font-semibold disabled:opacity-50"
            >
              {busy ? "Saving..." : "Create Structure"}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          {structError ? (
            <p className="rounded-xl bg-error-container px-3 py-2 text-xs font-medium text-on-error-container">
              {structError}
            </p>
          ) : null}
          <FormField id="fs-college" label="College" required>
            <select
              id="fs-college"
              value={newStructCollege}
              onChange={(e) => {
                const slug = e.target.value as CollegeSlug;
                setNewStructCollege(slug);
                setNewStructCourseId(courses.find((c) => c.collegeSlug === slug)?.id ?? "");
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
          <FormField id="fs-course" label="Course" required>
            <select
              id="fs-course"
              value={newStructCourseId}
              onChange={(e) => setNewStructCourseId(e.target.value)}
              className={SELECT_CLASS}
            >
              <option value="">Select course...</option>
              {filteredCoursesForCollege.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.title}
                </option>
              ))}
            </select>
          </FormField>
          <FormField id="fs-year" label="Academic Year" required>
            <select
              id="fs-year"
              value={newStructYearId}
              onChange={(e) => setNewStructYearId(e.target.value)}
              className={SELECT_CLASS}
            >
              <option value="">Select academic year...</option>
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.label} {y.isCurrent ? "(Current)" : ""}
                </option>
              ))}
            </select>
          </FormField>
          <FormField id="fs-name" label="Structure Name" required>
            <input
              id="fs-name"
              value={newStructName}
              onChange={(e) => setNewStructName(e.target.value)}
              placeholder="e.g. Annual Fee Structure"
              className={INPUT_CLASS}
            />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="fs-total" label="Total Fee (INR)" required>
              <input
                id="fs-total"
                value={newStructTotal}
                onChange={(e) => setNewStructTotal(e.target.value)}
                placeholder="0.00"
                className={`${INPUT_CLASS} font-mono-tabular`}
              />
            </FormField>
            <FormField id="fs-eff" label="Effective Date">
              <input
                id="fs-eff"
                type="date"
                value={newStructEffectiveDate}
                onChange={(e) => setNewStructEffectiveDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>
          </div>
          <FormField id="fs-status" label="Initial Status">
            <select
              id="fs-status"
              value={newStructStatus}
              onChange={(e) => setNewStructStatus(e.target.value as FeeStructureStatus)}
              className={SELECT_CLASS}
            >
              <option value="draft">Draft (Recommended)</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </FormField>
          <FormField id="fs-desc" label="Description">
            <textarea
              id="fs-desc"
              rows={2}
              value={newStructDesc}
              onChange={(e) => setNewStructDesc(e.target.value)}
              className={TEXTAREA_CLASS}
            />
          </FormField>
        </div>
      </Modal>

      {/* Create/Edit Fine Policy Modal */}
      <Modal
        open={policyModalOpen}
        title={editingPolicy ? "Edit Fee Penalty Policy" : "New Fee Penalty Policy"}
        description="Leave 'Confirmed by Institution' unchecked until DDR management formally approves these rules."
        onClose={() => setPolicyModalOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setPolicyModalOpen(false)}
              className="soft-btn-secondary min-h-[44px] rounded-xl px-4 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void submitPolicy()}
              className="soft-btn-primary min-h-[44px] rounded-xl px-5 text-sm font-semibold disabled:opacity-50"
            >
              {busy ? "Saving..." : editingPolicy ? "Save Changes" : "Create Policy"}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          {policyError ? (
            <p className="rounded-xl bg-error-container px-3 py-2 text-xs font-medium text-on-error-container">
              {policyError}
            </p>
          ) : null}
          {!editingPolicy ? (
            <FormField id="fp-college" label="College" required>
              <select
                id="fp-college"
                value={polCollege}
                onChange={(e) => setPolCollege(e.target.value as CollegeSlug)}
                className={SELECT_CLASS}
              >
                {COLLEGE_OPTIONS.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.label}
                  </option>
                ))}
              </select>
            </FormField>
          ) : null}
          <FormField id="fp-year" label="Academic Year (Optional)">
            <select
              id="fp-year"
              value={polYearId}
              onChange={(e) => setPolYearId(e.target.value)}
              className={SELECT_CLASS}
            >
              <option value="">All Academic Years</option>
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.label}
                </option>
              ))}
            </select>
          </FormField>
          <FormField id="fp-name" label="Policy Name" required>
            <input id="fp-name" value={polName} onChange={(e) => setPolName(e.target.value)} className={INPUT_CLASS} />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="fp-type" label="Fine Type">
              <select id="fp-type" value={polType} onChange={(e) => setPolType(e.target.value as FineType)} className={SELECT_CLASS}>
                <option value="fixed">Fixed INR Amount</option>
                <option value="percentage">Percentage (%)</option>
              </select>
            </FormField>
            <FormField id="fp-freq" label="Application Frequency">
              <select id="fp-freq" value={polFreq} onChange={(e) => setPolFreq(e.target.value as FineFrequency)} className={SELECT_CLASS}>
                <option value="one_time">One Time</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </FormField>
          </div>
          {polType === "percentage" ? (
            <FormField id="fp-pct" label="Percentage Rate (0.00 - 100.00)">
              <input id="fp-pct" value={polPct} onChange={(e) => setPolPct(e.target.value)} className={`${INPUT_CLASS} font-mono-tabular`} />
            </FormField>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id="fp-flat" label="Flat Amount (INR)">
                <input id="fp-flat" value={polFlat} onChange={(e) => setPolFlat(e.target.value)} className={`${INPUT_CLASS} font-mono-tabular`} />
              </FormField>
              <FormField id="fp-daily" label="Daily Rate (INR)">
                <input id="fp-daily" value={polDaily} onChange={(e) => setPolDaily(e.target.value)} className={`${INPUT_CLASS} font-mono-tabular`} />
              </FormField>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="fp-grace" label="Grace Period (days)">
              <input id="fp-grace" type="number" min={0} max={365} value={polGraceDays} onChange={(e) => setPolGraceDays(e.target.value)} className={INPUT_CLASS} />
            </FormField>
            <FormField id="fp-max" label="Max Penalty Cap (INR)">
              <input id="fp-max" value={polMax} onChange={(e) => setPolMax(e.target.value)} placeholder="Optional" className={`${INPUT_CLASS} font-mono-tabular`} />
            </FormField>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="fp-eff" label="Effective Date">
              <input id="fp-eff" type="date" value={polEffDate} onChange={(e) => setPolEffDate(e.target.value)} className={INPUT_CLASS} />
            </FormField>
            <FormField id="fp-due" label="Default Due Date">
              <input id="fp-due" type="date" value={polDueDate} onChange={(e) => setPolDueDate(e.target.value)} className={INPUT_CLASS} />
            </FormField>
          </div>
          <FormField id="fp-desc" label="Notes / Description">
            <textarea id="fp-desc" rows={2} value={polDesc} onChange={(e) => setPolDesc(e.target.value)} className={TEXTAREA_CLASS} />
          </FormField>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl bg-surface-container-low px-3 text-sm text-on-surface">
            <input type="checkbox" checked={polConfirmed} onChange={(e) => setPolConfirmed(e.target.checked)} className="h-4 w-4 accent-primary" />
            <span>Confirmed by DDR Institutional Leadership</span>
          </label>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(togglePolicyTarget)}
        title={togglePolicyTarget?.isActive ? "Deactivate Fee Policy?" : "Activate Fee Policy?"}
        message={
          togglePolicyTarget
            ? `Change status of "${togglePolicyTarget.name}" to ${togglePolicyTarget.isActive ? "inactive" : "active"}? This action is audited.`
            : ""
        }
        confirmLabel={togglePolicyTarget?.isActive ? "Deactivate" : "Activate"}
        destructive={Boolean(togglePolicyTarget?.isActive)}
        onConfirm={() => void confirmTogglePolicyStatus()}
        onCancel={() => setTogglePolicyTarget(null)}
      />
    </div>
  );
}
