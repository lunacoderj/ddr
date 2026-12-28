"use client";

import { ApiClientError } from "@ddr/api-client";
import {
  AUDIT_MODULE_LABELS,
  ROLE_LABELS,
  type AccountStatus,
  type AccountStatusHistoryRecord,
  type AdminActionHistoryRecord,
  type AuditEventDetail,
  type AuditEventSummary,
  type AuditModule,
  type AuditOutcome,
  type AuditOverviewStats,
  type CollegeSlug,
  type UserRole,
} from "@ddr/contracts";
import { formatDateIst } from "@ddr/utils";
import {
  Activity,
  AlertTriangle,
  History,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DataTable, MobileDataList, Pagination, type TableColumn } from "@/components/DataTable";
import { Modal } from "@/components/Dialogs";
import { FilterBar, SearchInput } from "@/components/FormControls";
import { StatCard } from "@/components/StatCard";
import {
  ErrorState,
  LoadingState,
  PageHeader,
  SkeletonGrid,
} from "@/components/StatusStates";
import { useToast } from "@/components/Toast";
import { StatusBadge } from "@/components/students/student-ui";
import { useAdminAuth } from "@/lib/admin-auth-context";

const FILTER_SELECT_CLASS =
  "min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface focus-visible:outline-2 focus-visible:outline-primary sm:w-auto sm:min-w-[135px]";

const FILTER_DATE_CLASS =
  "min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface focus-visible:outline-2 focus-visible:outline-primary sm:w-auto";

type AuditTab = "events" | "actions" | "status";

const MODULE_OPTIONS: readonly AuditModule[] = [
  "auth",
  "academic",
  "students",
  "faculty",
  "principal",
  "accountants",
  "workstations",
  "fees",
  "attendance",
  "imports",
  "administration",
  "public",
];

const ROLE_OPTIONS: readonly UserRole[] = [
  "super_admin",
  "principal",
  "accountant",
  "attendant",
  "student",
];

const COLLEGE_OPTIONS: readonly { value: CollegeSlug; label: string }[] = [
  { value: "paramedical", label: "Paramedical" },
  { value: "nursing", label: "Nursing" },
  { value: "physiotherapy", label: "Physiotherapy" },
];

function formatError(err: unknown): string {
  if (err instanceof ApiClientError) return err.message;
  if (err instanceof Error) return err.message;
  return "Unable to load audit records.";
}

export function AuditHistoryView() {
  const { getApiClient } = useAdminAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<AuditTab>("events");
  const [overview, setOverview] = useState<AuditOverviewStats | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  // Events filters & list
  const [events, setEvents] = useState<AuditEventSummary[]>([]);
  const [eventsTotal, setEventsTotal] = useState(0);
  const [eventsPage, setEventsPage] = useState(1);
  const [search, setSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState<AuditModule | "">("");
  const [roleFilter, setRoleFilter] = useState<UserRole | "">("");
  const [collegeFilter, setCollegeFilter] = useState<CollegeSlug | "">("");
  const [outcomeFilter, setOutcomeFilter] = useState<AuditOutcome | "">("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [eventsError, setEventsError] = useState<string | null>(null);

  // Event detail modal
  const [selectedEvent, setSelectedEvent] = useState<AuditEventDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Admin actions
  const [actions, setActions] = useState<AdminActionHistoryRecord[]>([]);
  const [actionsTotal, setActionsTotal] = useState(0);
  const [actionsPage, setActionsPage] = useState(1);
  const [actionsSearch, setActionsSearch] = useState("");
  const [actionsCollege, setActionsCollege] = useState<CollegeSlug | "">("");
  const [loadingActions, setLoadingActions] = useState(false);
  const [actionsError, setActionsError] = useState<string | null>(null);

  // Account status history
  const [statusRows, setStatusRows] = useState<AccountStatusHistoryRecord[]>([]);
  const [statusTotal, setStatusTotal] = useState(0);
  const [statusPage, setStatusPage] = useState(1);
  const [statusSearch, setStatusSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<AccountStatus | "">("");
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoadingOverview(true);
    setOverviewError(null);
    try {
      const res = await client.adminGetAuditOverview();
      setOverview(res.data);
    } catch (err) {
      setOverviewError(formatError(err));
    } finally {
      setLoadingOverview(false);
    }
  }, [getApiClient]);

  const loadEvents = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoadingEvents(true);
    setEventsError(null);
    try {
      const res = await client.adminListAuditEvents({
        search: search.trim() || undefined,
        module: moduleFilter || undefined,
        actorRole: roleFilter || undefined,
        collegeSlug: collegeFilter || undefined,
        outcome: outcomeFilter || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        page: eventsPage,
        limit: 20,
      });
      setEvents(res.data.items);
      setEventsTotal(res.data.total);
    } catch (err) {
      setEventsError(formatError(err));
    } finally {
      setLoadingEvents(false);
    }
  }, [
    getApiClient,
    search,
    moduleFilter,
    roleFilter,
    collegeFilter,
    outcomeFilter,
    fromDate,
    toDate,
    eventsPage,
  ]);

  const loadActions = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoadingActions(true);
    setActionsError(null);
    try {
      const res = await client.adminListAdminActionHistory({
        search: actionsSearch.trim() || undefined,
        collegeSlug: actionsCollege || undefined,
        page: actionsPage,
        limit: 20,
      });
      setActions(res.data.items);
      setActionsTotal(res.data.total);
    } catch (err) {
      setActionsError(formatError(err));
    } finally {
      setLoadingActions(false);
    }
  }, [getApiClient, actionsSearch, actionsCollege, actionsPage]);

  const loadStatusHistory = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoadingStatus(true);
    setStatusError(null);
    try {
      const res = await client.adminListAccountStatusHistory({
        search: statusSearch.trim() || undefined,
        newStatus: statusFilter || undefined,
        page: statusPage,
        limit: 20,
      });
      setStatusRows(res.data.items);
      setStatusTotal(res.data.total);
    } catch (err) {
      setStatusError(formatError(err));
    } finally {
      setLoadingStatus(false);
    }
  }, [getApiClient, statusSearch, statusFilter, statusPage]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (tab === "events") void loadEvents();
    if (tab === "actions") void loadActions();
    if (tab === "status") void loadStatusHistory();
  }, [tab, loadEvents, loadActions, loadStatusHistory]);

  async function openEventDetail(id: string) {
    const client = getApiClient();
    if (!client) return;
    setLoadingDetail(true);
    try {
      const res = await client.adminGetAuditEventDetail(id);
      setSelectedEvent(res.data);
    } catch (err) {
      showToast(formatError(err), "error");
    } finally {
      setLoadingDetail(false);
    }
  }

  const eventColumns: TableColumn<AuditEventSummary>[] = [
    {
      key: "time",
      header: "Time (IST)",
      render: (e) => (
        <span className="whitespace-nowrap text-xs text-on-surface-variant">
          {formatDateIst(e.createdAtIso)}
        </span>
      ),
    },
    {
      key: "module",
      header: "Module & Action",
      render: (e) => (
        <div className="min-w-0">
          <p className="font-mono-tabular text-xs font-semibold text-on-surface">{e.action}</p>
          <p className="text-[11px] text-on-surface-variant">{AUDIT_MODULE_LABELS[e.module]}</p>
        </div>
      ),
    },
    {
      key: "actor",
      header: "Actor",
      render: (e) => (
        <div>
          <p className="text-xs font-semibold text-on-surface">{e.actorName ?? "System / Unauth"}</p>
          <p className="text-[11px] text-on-surface-variant">
            {e.actorRole ? ROLE_LABELS[e.actorRole] : "—"}
          </p>
        </div>
      ),
    },
    {
      key: "scope",
      header: "Scope / Entity",
      render: (e) => (
        <div>
          <p className="text-xs font-medium text-on-surface">{e.entityType}</p>
          <p className="text-[11px] text-on-surface-variant capitalize">
            {e.collegeSlug ?? "Platform-wide"}
          </p>
        </div>
      ),
    },
    {
      key: "outcome",
      header: "Outcome",
      render: (e) => <StatusBadge status={e.outcome} />,
    },
    {
      key: "actions",
      header: "Inspect",
      align: "right",
      render: (e) => (
        <button
          type="button"
          onClick={() => void openEventDetail(e.id)}
          className="soft-btn-secondary inline-flex min-h-[44px] items-center rounded-xl px-3 text-xs font-semibold"
        >
          View Details
        </button>
      ),
    },
  ];

  const actionColumns: TableColumn<AdminActionHistoryRecord>[] = [
    {
      key: "time",
      header: "Performed (IST)",
      render: (a) => (
        <span className="whitespace-nowrap text-xs text-on-surface-variant">
          {formatDateIst(a.performedAtIso)}
        </span>
      ),
    },
    {
      key: "action",
      header: "Action Type",
      render: (a) => <span className="font-mono-tabular text-xs font-semibold">{a.actionType}</span>,
    },
    {
      key: "people",
      header: "Actor → Target",
      render: (a) => (
        <span className="text-xs text-on-surface-variant">
          {a.actorName ?? "System"} → {a.targetName ?? a.collegeSlug ?? "Institutional"}
        </span>
      ),
    },
    {
      key: "reason",
      header: "Reason",
      render: (a) => <span className="text-xs text-on-surface">{a.reason}</span>,
    },
  ];

  const statusColumns: TableColumn<AccountStatusHistoryRecord>[] = [
    {
      key: "time",
      header: "Changed (IST)",
      render: (h) => (
        <span className="whitespace-nowrap text-xs text-on-surface-variant">
          {formatDateIst(h.changedAtIso)}
        </span>
      ),
    },
    {
      key: "user",
      header: "Account",
      render: (h) => <span className="text-xs font-semibold text-on-surface">{h.userName}</span>,
    },
    {
      key: "transition",
      header: "Transition",
      render: (h) => (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-on-surface-variant">{h.previousStatus ?? "new"}</span>
          <span aria-hidden="true">→</span>
          <StatusBadge status={h.newStatus} />
        </div>
      ),
    },
    {
      key: "reason",
      header: "Reason & Actor",
      render: (h) => (
        <div>
          <p className="text-xs text-on-surface">{h.reason}</p>
          <p className="text-[11px] text-on-surface-variant">By {h.changedByName ?? "System"}</p>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Audit History" }]}
        eyebrow={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-info-container px-3 py-1 text-xs font-semibold text-on-info-container">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Append-Only · Read-Only · Sensitive Fields Redacted
          </span>
        }
        title="Audit History"
        description="Chronological security and operational audit trail spanning authentication, academics, students, faculty, leadership, workstations, fees, attendance, bulk imports, and administration."
        actions={
          <>
            <Link
              href="/administration"
              className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Administration
            </Link>
            <button
              type="button"
              onClick={() => {
                void loadOverview();
                if (tab === "events") void loadEvents();
                if (tab === "actions") void loadActions();
                if (tab === "status") void loadStatusHistory();
              }}
              className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Refresh
            </button>
          </>
        }
      />

      {/* Live Overview KPIs */}
      {loadingOverview ? (
        <SkeletonGrid count={4} />
      ) : overviewError ? (
        <ErrorState description={overviewError} onRetry={() => void loadOverview()} />
      ) : overview ? (
        <div className="space-y-4">
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Audit statistics">
            <StatCard
              label="Total Audit Events"
              value={overview.totalEvents}
              hint={`${overview.eventsLast24h} logged in last 24h`}
              icon={<ShieldAlert className="h-5 w-5" />}
              accent="purple"
            />
            <StatCard
              label="Failure Events (7d)"
              value={overview.failureEventsLast7d}
              hint="Rejected, blocked, or failed actions"
              icon={<AlertTriangle className="h-5 w-5" />}
              accent="rose"
            />
            <StatCard
              label="Active Actors (30d)"
              value={overview.distinctActorsLast30d}
              hint="Distinct authenticated actors"
              icon={<Users className="h-5 w-5" />}
              accent="blue"
            />
            <StatCard
              label="Admin / Status Logs"
              value={overview.adminActionsTotal + overview.statusHistoryTotal}
              hint={`${overview.adminActionsTotal} actions · ${overview.statusHistoryTotal} status transitions`}
              icon={<History className="h-5 w-5" />}
              accent="teal"
            />
          </section>

          <section className="soft-card rounded-2xl p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-on-surface">
                <Activity className="h-4 w-4 text-primary" aria-hidden="true" />
                By Module:
              </span>
              {overview.byModule.map((m) => (
                <button
                  key={m.module}
                  type="button"
                  onClick={() => {
                    setTab("events");
                    setModuleFilter(moduleFilter === m.module ? "" : m.module);
                    setEventsPage(1);
                  }}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors ${
                    moduleFilter === m.module
                      ? "soft-btn-primary"
                      : "soft-inset text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  <span>{m.label}</span>
                  <span className="font-mono-tabular rounded-full bg-surface-container-lowest px-1.5 py-0.5 text-[10px] font-bold text-on-surface">
                    {m.count}
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>
      ) : null}

      {/* Tabs */}
      <nav aria-label="Audit history logs" className="flex gap-2 overflow-x-auto pb-1">
        {(
          [
            ["events", "Audit Events"],
            ["actions", "Admin Action History"],
            ["status", "Account Status History"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            aria-current={tab === id ? "page" : undefined}
            className={`inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-xl px-4 text-xs font-semibold ${
              tab === id ? "soft-btn-primary" : "soft-btn-secondary text-on-surface-variant"
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {/* AUDIT EVENTS TAB */}
      {tab === "events" ? (
        <section>
          <FilterBar>
            <SearchInput
              id="audit-search"
              label="Search audit events"
              value={search}
              onChange={(v) => {
                setSearch(v);
                setEventsPage(1);
              }}
              placeholder="Search action, actor, entity, request ID..."
            />
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Filter by module"
                value={moduleFilter}
                onChange={(e) => {
                  setModuleFilter(e.target.value as AuditModule | "");
                  setEventsPage(1);
                }}
                className={FILTER_SELECT_CLASS}
              >
                <option value="">All modules</option>
                {MODULE_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {AUDIT_MODULE_LABELS[m]}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by actor role"
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value as UserRole | "");
                  setEventsPage(1);
                }}
                className={FILTER_SELECT_CLASS}
              >
                <option value="">All roles</option>
                {ROLE_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by college"
                value={collegeFilter}
                onChange={(e) => {
                  setCollegeFilter(e.target.value as CollegeSlug | "");
                  setEventsPage(1);
                }}
                className={FILTER_SELECT_CLASS}
              >
                <option value="">All colleges</option>
                {COLLEGE_OPTIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by outcome"
                value={outcomeFilter}
                onChange={(e) => {
                  setOutcomeFilter(e.target.value as AuditOutcome | "");
                  setEventsPage(1);
                }}
                className={FILTER_SELECT_CLASS}
              >
                <option value="">All outcomes</option>
                <option value="success">Success</option>
                <option value="failure">Failure</option>
                <option value="info">Info</option>
              </select>
              <input
                type="date"
                aria-label="From date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setEventsPage(1);
                }}
                className={FILTER_DATE_CLASS}
              />
              <input
                type="date"
                aria-label="To date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setEventsPage(1);
                }}
                className={FILTER_DATE_CLASS}
              />
            </div>
          </FilterBar>

          {loadingEvents ? (
            <LoadingState label="Loading audit trail..." />
          ) : eventsError ? (
            <ErrorState description={eventsError} onRetry={() => void loadEvents()} />
          ) : (
            <>
              <DataTable
                caption="Centralized append-only audit events"
                columns={eventColumns}
                rows={events}
                getRowKey={(e) => e.id}
                emptyTitle="No audit events found"
                emptyDescription="No audit records match the active filters yet."
              />
              <MobileDataList
                rows={events}
                getRowKey={(e) => e.id}
                emptyTitle="No audit events found"
                emptyDescription="No audit records match the active filters."
                renderCard={(e) => (
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-mono-tabular break-all text-xs font-bold text-on-surface">
                        {e.action}
                      </p>
                      <StatusBadge status={e.outcome} />
                    </div>
                    <p className="text-xs text-on-surface-variant">
                      {AUDIT_MODULE_LABELS[e.module]} · {e.actorName ?? "System"}
                    </p>
                    <p className="text-[11px] text-on-surface-variant">
                      {formatDateIst(e.createdAtIso)} · {e.collegeSlug ?? "Platform-wide"}
                    </p>
                    <button
                      type="button"
                      onClick={() => void openEventDetail(e.id)}
                      className="soft-btn-secondary inline-flex min-h-[44px] items-center rounded-xl px-3.5 text-xs font-semibold"
                    >
                      View Details
                    </button>
                  </div>
                )}
              />
              <Pagination
                page={eventsPage}
                limit={20}
                total={eventsTotal}
                onPageChange={setEventsPage}
              />
            </>
          )}
        </section>
      ) : null}

      {/* ADMIN ACTION HISTORY TAB */}
      {tab === "actions" ? (
        <section>
          <FilterBar>
            <SearchInput
              id="admin-actions-search"
              label="Search admin action history"
              value={actionsSearch}
              onChange={(v) => {
                setActionsSearch(v);
                setActionsPage(1);
              }}
              placeholder="Search action, reason, actor, target..."
            />
            <select
              aria-label="Filter admin actions by college"
              value={actionsCollege}
              onChange={(e) => {
                setActionsCollege(e.target.value as CollegeSlug | "");
                setActionsPage(1);
              }}
              className={FILTER_SELECT_CLASS}
            >
              <option value="">All colleges</option>
              {COLLEGE_OPTIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </FilterBar>

          {loadingActions ? (
            <LoadingState label="Loading admin action history..." />
          ) : actionsError ? (
            <ErrorState description={actionsError} onRetry={() => void loadActions()} />
          ) : (
            <>
              <DataTable
                caption="Administrative action history"
                columns={actionColumns}
                rows={actions}
                getRowKey={(a) => a.id}
                emptyTitle="No administrative actions logged"
                emptyDescription="Administrative governance actions performed through this console appear here."
              />
              <MobileDataList
                rows={actions}
                getRowKey={(a) => a.id}
                emptyTitle="No administrative actions logged"
                emptyDescription="Administrative actions appear here once executed."
                renderCard={(a) => (
                  <div className="space-y-1.5 text-xs">
                    <p className="font-mono-tabular font-bold text-on-surface">{a.actionType}</p>
                    <p className="text-on-surface">{a.reason}</p>
                    <p className="text-on-surface-variant">
                      {a.actorName ?? "System"} → {a.targetName ?? a.collegeSlug ?? "Institutional"}
                    </p>
                    <p className="text-[11px] text-on-surface-variant">
                      {formatDateIst(a.performedAtIso)}
                    </p>
                  </div>
                )}
              />
              <Pagination
                page={actionsPage}
                limit={20}
                total={actionsTotal}
                onPageChange={setActionsPage}
              />
            </>
          )}
        </section>
      ) : null}

      {/* ACCOUNT STATUS HISTORY TAB */}
      {tab === "status" ? (
        <section>
          <FilterBar>
            <SearchInput
              id="status-history-search"
              label="Search account status history"
              value={statusSearch}
              onChange={(v) => {
                setStatusSearch(v);
                setStatusPage(1);
              }}
              placeholder="Search user, actor, or reason..."
            />
            <select
              aria-label="Filter by new status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as AccountStatus | "");
                setStatusPage(1);
              }}
              className={FILTER_SELECT_CLASS}
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="pending">Pending</option>
              <option value="suspended">Suspended</option>
              <option value="deactivated">Deactivated</option>
            </select>
          </FilterBar>

          {loadingStatus ? (
            <LoadingState label="Loading status history..." />
          ) : statusError ? (
            <ErrorState description={statusError} onRetry={() => void loadStatusHistory()} />
          ) : (
            <>
              <DataTable
                caption="Account status transitions"
                columns={statusColumns}
                rows={statusRows}
                getRowKey={(h) => h.id}
                emptyTitle="No status transitions found"
                emptyDescription="Account activation, suspension, and deactivation events appear here."
              />
              <MobileDataList
                rows={statusRows}
                getRowKey={(h) => h.id}
                emptyTitle="No status transitions found"
                emptyDescription="Account status transitions appear here."
                renderCard={(h) => (
                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-on-surface">{h.userName}</span>
                      <StatusBadge status={h.newStatus} />
                    </div>
                    <p className="text-on-surface-variant">
                      {h.previousStatus ?? "new"} → {h.newStatus} · {h.reason}
                    </p>
                    <p className="text-[11px] text-on-surface-variant">
                      By {h.changedByName ?? "System"} · {formatDateIst(h.changedAtIso)}
                    </p>
                  </div>
                )}
              />
              <Pagination
                page={statusPage}
                limit={20}
                total={statusTotal}
                onPageChange={setStatusPage}
              />
            </>
          )}
        </section>
      ) : null}

      {/* EVENT DETAIL MODAL */}
      <Modal
        open={loadingDetail || Boolean(selectedEvent)}
        title={selectedEvent ? selectedEvent.action : "Loading audit event..."}
        description={
          selectedEvent
            ? `${AUDIT_MODULE_LABELS[selectedEvent.module]} · ${formatDateIst(selectedEvent.createdAtIso)}`
            : undefined
        }
        onClose={() => setSelectedEvent(null)}
        footer={
          <button
            type="button"
            onClick={() => setSelectedEvent(null)}
            className="soft-btn-secondary min-h-[44px] rounded-xl px-4 text-sm font-semibold"
          >
            Close
          </button>
        }
      >
        {loadingDetail ? (
          <LoadingState label="Fetching redacted event payload..." />
        ) : selectedEvent ? (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={selectedEvent.outcome} />
              <span className="rounded-full bg-surface-container-high px-2.5 py-1 font-semibold">
                {selectedEvent.actorRole ? ROLE_LABELS[selectedEvent.actorRole] : "System"}
              </span>
              <span className="rounded-full bg-surface-container-high px-2.5 py-1 font-medium capitalize">
                {selectedEvent.collegeSlug ?? "Platform-wide"}
              </span>
            </div>
            <dl className="soft-inset grid gap-2 rounded-xl p-3 sm:grid-cols-2">
              <div>
                <dt className="text-[11px] text-on-surface-variant">Actor</dt>
                <dd className="font-semibold text-on-surface">
                  {selectedEvent.actorName ?? "System / Unauthenticated"}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-on-surface-variant">Entity</dt>
                <dd className="font-mono-tabular break-all font-semibold text-on-surface">
                  {selectedEvent.entityType}
                  {selectedEvent.entityId ? ` / ${selectedEvent.entityId}` : ""}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-on-surface-variant">Request ID</dt>
                <dd className="font-mono-tabular break-all text-on-surface">
                  {selectedEvent.requestId ?? "—"}
                </dd>
              </div>
              {selectedEvent.ipAddress ? (
                <div>
                  <dt className="text-[11px] text-on-surface-variant">Client IP (Super Admin only)</dt>
                  <dd className="font-mono-tabular text-on-surface">{selectedEvent.ipAddress}</dd>
                </div>
              ) : null}
            </dl>
            {selectedEvent.previousState ? (
              <div>
                <h3 className="mb-1 font-bold text-on-surface">Previous State (Redacted)</h3>
                <pre className="soft-inset overflow-x-auto rounded-xl p-3 font-mono-tabular text-[11px] leading-5">
                  {JSON.stringify(selectedEvent.previousState, null, 2)}
                </pre>
              </div>
            ) : null}
            {selectedEvent.newState ? (
              <div>
                <h3 className="mb-1 font-bold text-on-surface">New State (Redacted)</h3>
                <pre className="soft-inset overflow-x-auto rounded-xl p-3 font-mono-tabular text-[11px] leading-5">
                  {JSON.stringify(selectedEvent.newState, null, 2)}
                </pre>
              </div>
            ) : null}
            {selectedEvent.relatedAdminActions.length > 0 ? (
              <div>
                <h3 className="mb-1.5 font-bold text-on-surface">Related Admin Actions</h3>
                <ul className="space-y-1.5">
                  {selectedEvent.relatedAdminActions.map((ra) => (
                    <li key={ra.id} className="soft-inset rounded-xl px-3 py-2">
                      <span className="font-mono-tabular font-semibold">{ra.actionType}</span> —{" "}
                      {ra.reason}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
