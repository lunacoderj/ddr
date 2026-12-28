"use client";

import { ApiClientError } from "@ddr/api-client";
import {
  COLLEGE_LABELS,
  FEEDBACK_CATEGORY_LABELS,
  ROLE_LABELS,
  type CollegeSlug,
  type FeedbackCategory,
  type FeedbackDashboardStats,
  type FeedbackStatus,
  type FeedbackTicketSummary,
  type PaymentFeedbackSummary,
} from "@ddr/contracts";
import { formatDateIst } from "@ddr/utils";
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Inbox,
  MessageSquareText,
  RefreshCw,
  Star,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DataTable, MobileDataList, Pagination, type TableColumn } from "@/components/DataTable";
import { FilterBar, SearchInput } from "@/components/FormControls";
import { StatCard } from "@/components/StatCard";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  SkeletonGrid,
} from "@/components/StatusStates";
import { StatusBadge } from "@/components/students/student-ui";
import { useAdminAuth } from "@/lib/admin-auth-context";

type FeedbackTab = "tickets" | "payment-feedback";

const FILTER_SELECT_CLASS =
  "min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface focus-visible:outline-2 focus-visible:outline-primary sm:w-auto sm:min-w-[140px]";

function formatError(err: unknown): string {
  if (err instanceof ApiClientError) return err.message;
  if (err instanceof Error) return err.message;
  return "Unable to load feedback data.";
}

function displayRoleLabel(role: string): string {
  if (role === "faculty") return "Faculty (Historical)";
  return ROLE_LABELS[role as keyof typeof ROLE_LABELS] ?? role;
}

const PRIORITY_COLORS: Record<string, string> = {
  low: "bg-surface-container text-on-surface-variant",
  normal: "bg-info-container text-on-info-container",
  high: "bg-warning-container text-on-warning-container",
  urgent: "bg-error-container text-on-error-container",
};

export function FeedbackConsoleView() {
  const { getApiClient } = useAdminAuth();
  const [tab, setTab] = useState<FeedbackTab>("tickets");

  const [stats, setStats] = useState<FeedbackDashboardStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);

  const [tickets, setTickets] = useState<FeedbackTicketSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [college, setCollege] = useState<CollegeSlug | "">("");
  const [role, setRole] = useState<"student" | "attendant" | "faculty" | "">("");
  const [category, setCategory] = useState<FeedbackCategory | "">("");
  const [status, setStatus] = useState<FeedbackStatus | "">("");
  const [loadingTickets, setLoadingTickets] = useState(true);
  const [ticketsError, setTicketsError] = useState<string | null>(null);

  const [paymentSummary, setPaymentSummary] = useState<PaymentFeedbackSummary | null>(null);
  const [loadingPayment, setLoadingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoadingStats(true);
    setStatsError(null);
    try {
      const res = await client.adminFeedbackOverview();
      setStats(res.data);
    } catch (err) {
      setStatsError(formatError(err));
    } finally {
      setLoadingStats(false);
    }
  }, [getApiClient]);

  const loadTickets = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoadingTickets(true);
    setTicketsError(null);
    try {
      const res = await client.adminFeedbackListTickets({
        search: search.trim() || undefined,
        collegeSlug: college || undefined,
        role: role || undefined,
        category: category || undefined,
        status: status || undefined,
        page,
        limit: 15,
      });
      setTickets(res.data.items);
      setTotal(res.data.total);
    } catch (err) {
      setTicketsError(formatError(err));
    } finally {
      setLoadingTickets(false);
    }
  }, [getApiClient, search, college, role, category, status, page]);

  const loadPaymentSummary = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoadingPayment(true);
    setPaymentError(null);
    try {
      const res = await client.adminPaymentFeedbackSummary();
      setPaymentSummary(res.data);
    } catch (err) {
      setPaymentError(formatError(err));
    } finally {
      setLoadingPayment(false);
    }
  }, [getApiClient]);

  useEffect(() => {
    void loadStats();
    void loadTickets();
  }, [loadStats, loadTickets]);

  useEffect(() => {
    if (tab === "payment-feedback" && !paymentSummary && !loadingPayment) {
      void loadPaymentSummary();
    }
  }, [tab, paymentSummary, loadingPayment, loadPaymentSummary]);

  const columns: TableColumn<FeedbackTicketSummary>[] = [
    {
      key: "ticket",
      header: "Ticket",
      render: (t) => (
        <div className="min-w-[180px]">
          <Link
            href={`/feedback/${t.id}`}
            className="font-mono-tabular text-xs font-bold text-primary hover:underline"
          >
            {t.ticketNumber}
          </Link>
          <p className="mt-0.5 line-clamp-1 font-semibold text-on-surface">{t.subject}</p>
        </div>
      ),
    },
    {
      key: "sender",
      header: "Submitted By",
      render: (t) => (
        <div>
          <p className="text-sm font-medium text-on-surface">{t.userName}</p>
          <p className="text-xs text-on-surface-variant">
            {displayRoleLabel(t.userRole)}
            {t.collegeSlug ? ` · ${COLLEGE_LABELS[t.collegeSlug]}` : ""}
          </p>
        </div>
      ),
    },
    {
      key: "category",
      header: "Category",
      render: (t) => (
        <span className="text-xs text-on-surface-variant">
          {FEEDBACK_CATEGORY_LABELS[t.category]}
        </span>
      ),
    },
    {
      key: "priority",
      header: "Priority",
      render: (t) => (
        <span
          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
            PRIORITY_COLORS[t.priority] ?? PRIORITY_COLORS.normal
          }`}
        >
          {t.priority}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (t) => <StatusBadge status={t.status} />,
    },
    {
      key: "updated",
      header: "Updated",
      render: (t) => (
        <span className="text-xs text-on-surface-variant">{formatDateIst(t.updatedAtIso)}</span>
      ),
    },
    {
      key: "action",
      header: "Action",
      align: "right",
      render: (t) => (
        <Link
          href={`/feedback/${t.id}`}
          className="soft-btn-secondary inline-flex min-h-[44px] items-center rounded-xl px-3.5 text-xs font-semibold"
        >
          Open ({t.messagesCount})
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Feedback & Support" }]}
        eyebrow={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-container px-3 py-1 text-xs font-semibold text-on-accent-container">
            <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
            Super Admin Support Inbox
          </span>
        }
        title="Feedback & Support"
        description="Review student and faculty support tickets with private attachments, respond inside append-only conversation threads, and monitor first fee payment experience feedback."
        actions={
          <button
            type="button"
            onClick={() => {
              void loadStats();
              if (tab === "tickets") void loadTickets();
              else void loadPaymentSummary();
            }}
            className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </button>
        }
      />

      {loadingStats ? (
        <SkeletonGrid count={4} />
      ) : statsError ? (
        <ErrorState description={statsError} onRetry={() => void loadStats()} />
      ) : stats ? (
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Support metrics">
          <StatCard
            label="Total Tickets"
            value={stats.total}
            hint="Centralized student & faculty queue"
            icon={<Inbox className="h-5 w-5" />}
            accent="purple"
          />
          <StatCard
            label="Open"
            value={stats.open}
            hint="Awaiting initial Super Admin review"
            icon={<MessageSquareText className="h-5 w-5" />}
            accent="amber"
          />
          <StatCard
            label="In Progress"
            value={stats.inProgress + stats.waitingForUser}
            hint={`${stats.waitingForUser} waiting for user`}
            icon={<Clock className="h-5 w-5" />}
            accent="blue"
          />
          <StatCard
            label="Resolved & Closed"
            value={stats.resolved + stats.closed}
            hint={`${stats.resolved} resolved · ${stats.closed} closed`}
            icon={<CheckCircle2 className="h-5 w-5" />}
            accent="teal"
          />
        </section>
      ) : null}

      <nav aria-label="Feedback views" className="flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setTab("tickets")}
          aria-current={tab === "tickets" ? "page" : undefined}
          className={`inline-flex min-h-[44px] shrink-0 items-center rounded-xl px-4 text-xs font-semibold ${
            tab === "tickets" ? "soft-btn-primary" : "soft-btn-secondary text-on-surface-variant"
          }`}
        >
          Support Tickets
        </button>
        <button
          type="button"
          onClick={() => setTab("payment-feedback")}
          aria-current={tab === "payment-feedback" ? "page" : undefined}
          className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold ${
            tab === "payment-feedback"
              ? "soft-btn-primary"
              : "soft-btn-secondary text-on-surface-variant"
          }`}
        >
          <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
          First Payment Feedback
        </button>
      </nav>

      {tab === "tickets" ? (
        <section>
          <FilterBar>
            <SearchInput
              id="admin-feedback-search"
              label="Search support tickets"
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search ticket number, subject, or user..."
            />
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Filter by college"
                value={college}
                onChange={(e) => {
                  setCollege(e.target.value as CollegeSlug | "");
                  setPage(1);
                }}
                className={FILTER_SELECT_CLASS}
              >
                <option value="">All colleges</option>
                <option value="paramedical">Paramedical</option>
                <option value="nursing">Nursing</option>
                <option value="physiotherapy">Physiotherapy</option>
              </select>
              <select
                aria-label="Filter by sender role"
                value={role}
                onChange={(e) => {
                  setRole(e.target.value as "student" | "attendant" | "faculty" | "");
                  setPage(1);
                }}
                className={FILTER_SELECT_CLASS}
              >
                <option value="">All roles</option>
                <option value="student">Student</option>
                <option value="attendant">Attendant</option>
                <option value="faculty">Faculty (Historical)</option>
              </select>
              <select
                aria-label="Filter by category"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value as FeedbackCategory | "");
                  setPage(1);
                }}
                className={FILTER_SELECT_CLASS}
              >
                <option value="">All categories</option>
                {(Object.keys(FEEDBACK_CATEGORY_LABELS) as FeedbackCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {FEEDBACK_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by status"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value as FeedbackStatus | "");
                  setPage(1);
                }}
                className={FILTER_SELECT_CLASS}
              >
                <option value="">All statuses</option>
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="waiting_for_user">Waiting for User</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>
            </div>
          </FilterBar>

          {loadingTickets ? (
            <LoadingState label="Loading support tickets..." />
          ) : ticketsError ? (
            <ErrorState description={ticketsError} onRetry={() => void loadTickets()} />
          ) : (
            <>
              <DataTable
                caption="Student and faculty support tickets"
                columns={columns}
                rows={tickets}
                getRowKey={(t) => t.id}
                emptyTitle="No support tickets submitted"
                emptyDescription="When students or faculty submit feedback or support tickets, they appear here in real time."
              />
              <MobileDataList
                rows={tickets}
                getRowKey={(t) => t.id}
                emptyTitle="No support tickets submitted"
                emptyDescription="No tickets match the active filters."
                renderCard={(t) => (
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono-tabular text-xs font-bold text-primary">
                          {t.ticketNumber}
                        </p>
                        <p className="font-semibold text-on-surface">{t.subject}</p>
                      </div>
                      <StatusBadge status={t.status} />
                    </div>
                    <p className="text-xs text-on-surface-variant">
                      {t.userName} · {displayRoleLabel(t.userRole)} · {FEEDBACK_CATEGORY_LABELS[t.category]}
                    </p>
                    <Link
                      href={`/feedback/${t.id}`}
                      className="soft-btn-secondary inline-flex min-h-[44px] items-center rounded-xl px-4 text-xs font-semibold"
                    >
                      Open Ticket ({t.messagesCount} msg)
                    </Link>
                  </div>
                )}
              />
              <Pagination page={page} limit={15} total={total} onPageChange={setPage} />
            </>
          )}
        </section>
      ) : loadingPayment ? (
        <LoadingState label="Loading payment feedback summary..." />
      ) : paymentError ? (
        <ErrorState description={paymentError} onRetry={() => void loadPaymentSummary()} />
      ) : paymentSummary ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total Submissions"
              value={paymentSummary.totalSubmitted}
              hint="Append-only first-payment feedback"
              icon={<CreditCard className="h-5 w-5" />}
              accent="purple"
            />
            <StatCard
              label="Average Rating"
              value={
                paymentSummary.averageRating !== null
                  ? `${paymentSummary.averageRating.toFixed(1)} / 5`
                  : "—"
              }
              hint="Derived from captured payments"
              icon={<Star className="h-5 w-5" />}
              accent="amber"
            />
            <StatCard
              label="Found Easy / Fast"
              value={
                paymentSummary.easyPct !== null ? `${Math.round(paymentSummary.easyPct)}%` : "—"
              }
              hint={
                paymentSummary.fastPct !== null
                  ? `${Math.round(paymentSummary.fastPct)}% reported fast`
                  : "No submissions yet"
              }
              icon={<CheckCircle2 className="h-5 w-5" />}
              accent="teal"
            />
            <StatCard
              label="Reported Problems"
              value={paymentSummary.hadProblemsCount}
              hint={
                paymentSummary.clearInstructionsPct !== null
                  ? `${Math.round(paymentSummary.clearInstructionsPct)}% clear instructions`
                  : "Awaiting first responses"
              }
              icon={<MessageSquareText className="h-5 w-5" />}
              accent="rose"
            />
          </div>

          {paymentSummary.recent.length === 0 ? (
            <EmptyState
              title="No first-payment feedback yet"
              description="Feedback appears automatically once students complete their first captured fee payment and submit the one-time experience survey. Live Razorpay processing is not enabled in this local environment."
            />
          ) : (
            <section className="soft-card rounded-2xl p-5">
              <h2 className="text-base font-bold text-on-surface">Recent Submissions</h2>
              <div className="mt-4 space-y-3">
                {paymentSummary.recent.map((r) => (
                  <article key={r.id} className="soft-inset rounded-xl p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tabular rounded-full bg-warning-container px-2.5 py-0.5 text-xs font-bold text-on-warning-container">
                          {r.rating} / 5
                        </span>
                        <span className="text-xs font-semibold text-on-surface">
                          {COLLEGE_LABELS[r.collegeSlug]}
                        </span>
                      </div>
                      <span className="text-xs text-on-surface-variant">
                        {formatDateIst(r.submittedAtIso)}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-semibold">
                      <span className="rounded-full bg-surface-container-lowest px-2 py-0.5">
                        Easy: {r.wasEasy ? "Yes" : "No"}
                      </span>
                      <span className="rounded-full bg-surface-container-lowest px-2 py-0.5">
                        Fast: {r.wasFast ? "Yes" : "No"}
                      </span>
                      <span className="rounded-full bg-surface-container-lowest px-2 py-0.5">
                        Clear: {r.instructionsClear ? "Yes" : "No"}
                      </span>
                      {r.hadProblems ? (
                        <span className="rounded-full bg-error-container px-2 py-0.5 text-on-error-container">
                          Reported issue
                        </span>
                      ) : null}
                    </div>
                    {r.comments ? (
                      <p className="mt-2 text-sm text-on-surface-variant">{r.comments}</p>
                    ) : null}
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : null}
    </div>
  );
}
