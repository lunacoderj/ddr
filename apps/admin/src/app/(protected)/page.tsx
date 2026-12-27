"use client";

import { ApiClientError } from "@ddr/api-client";
import type { AdminDashboardSummary } from "@ddr/contracts";
import { formatDateIst } from "@ddr/utils";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Building2,
  CalendarRange,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  GraduationCap,
  Layers,
  Library,
  RefreshCw,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { StatCard } from "@/components/StatCard";
import { EmptyState, ErrorState, PageHeader, SkeletonGrid } from "@/components/StatusStates";
import { useAdminAuth } from "@/lib/admin-auth-context";
import { ADMIN_NAV_ITEMS } from "@/lib/navigation";

function getTodayLabel(): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
}

export default function DashboardPage() {
  const { user, getApiClient } = useAdminAuth();
  const [data, setData] = useState<AdminDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    const client = getApiClient();
    if (!client) {
      setError("Backend API client is not configured.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await client.getAdminDashboardSummary();
      setData(res.data);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(
          err.code === "DATABASE_UNAVAILABLE"
            ? "Database is currently unavailable. No placeholder numbers are displayed."
            : err.message,
        );
      } else {
        setError("Unable to reach the dashboard API. Please try again.");
      }
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [getApiClient]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const moduleLinks = ADMIN_NAV_ITEMS.filter((item) => item.id !== "dashboard");

  const hasNoInstitutions = data !== null && data.institutions.total === 0;
  const hasNoAcademic =
    data !== null &&
    data.academic.courses === 0 &&
    data.academic.academicYears === 0 &&
    data.academic.classes === 0 &&
    data.academic.sections === 0 &&
    data.academic.subjects === 0;
  const hasNoPeople =
    data !== null &&
    data.people.students === 0 &&
    data.people.faculty === 0 &&
    data.people.principals === 0 &&
    data.people.accountants === 0;
  const hasNoImports = data !== null && data.imports.total === 0;

  return (
    <>
      <PageHeader
        title="Super Admin Dashboard"
        description={`Centralized institutional overview for DDR Group of Institutions (Paramedical, Nursing, and Physiotherapy). Welcome, ${user?.fullName ?? "Super Admin"}.`}
        breadcrumbs={[{ label: "Dashboard" }]}
        eyebrow={
          <span className="inline-flex items-center rounded-full bg-accent-container px-3 py-1 text-xs font-semibold text-on-accent-container">
            {getTodayLabel()}
          </span>
        }
        actions={
          <button
            type="button"
            onClick={() => void loadSummary()}
            disabled={loading}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-4 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container-low disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-primary"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>
        }
      />

      {loading ? (
        <div className="space-y-8">
          <section>
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-on-surface-variant">
              Institution & Academic Overview
            </h2>
            <SkeletonGrid count={4} />
          </section>
          <section>
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-on-surface-variant">
              People Overview
            </h2>
            <SkeletonGrid count={4} />
          </section>
          <section>
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-on-surface-variant">
              Bulk Import Overview
            </h2>
            <SkeletonGrid count={4} />
          </section>
        </div>
      ) : error ? (
        <ErrorState
          title="Dashboard summary unavailable"
          description={error}
          onRetry={() => void loadSummary()}
        />
      ) : data ? (
        <div className="space-y-8">
          {/* B. Institution & Academic Overview */}
          <section aria-labelledby="heading-academic">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 id="heading-academic" className="text-sm font-bold uppercase tracking-wide text-on-surface-variant">
                Institution & Academic Overview
              </h2>
              <span className="text-xs text-on-surface-variant">
                Synced {formatDateIst(data.generatedAtIso)}
              </span>
            </div>

            {hasNoInstitutions ? (
              <div className="mb-4">
                <EmptyState
                  title="No institutions registered yet"
                  description="Run the verified colleges seed (Paramedical, Nursing, Physiotherapy) to populate the institutional registry."
                />
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              <StatCard
                label="Institutions"
                value={data.institutions.total}
                hint="Constituent colleges"
                icon={<Building2 className="h-5 w-5" />}
                accent="purple"
              />
              <StatCard
                label="Courses"
                value={data.academic.courses}
                hint="All configured courses"
                icon={<BookOpen className="h-5 w-5" />}
                accent="blue"
              />
              <StatCard
                label="Academic Years"
                value={data.academic.academicYears}
                hint="Configured sessions"
                icon={<CalendarRange className="h-5 w-5" />}
                accent="teal"
              />
              <StatCard
                label="Classes & Sections"
                value={`${data.academic.classes} / ${data.academic.sections}`}
                hint="Classes / sections"
                icon={<Layers className="h-5 w-5" />}
                accent="purple"
              />
              <StatCard
                label="Subjects"
                value={data.academic.subjects}
                hint="Catalog subjects"
                icon={<Library className="h-5 w-5" />}
                accent="amber"
              />
            </div>

            {hasNoAcademic ? (
              <div className="mt-4">
                <EmptyState
                  title="Academic structure is empty"
                  description="Courses, academic years, classes, sections, and subjects will be configured in Phase 6 — Stage 3."
                />
              </div>
            ) : null}
          </section>

          {/* C. People Overview */}
          <section aria-labelledby="heading-people">
            <h2 id="heading-people" className="mb-3 text-sm font-bold uppercase tracking-wide text-on-surface-variant">
              People Overview
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Students"
                value={data.people.students}
                hint="Active student profiles"
                icon={<GraduationCap className="h-5 w-5" />}
                accent="blue"
              />
              <StatCard
                label="Faculty"
                value={data.people.faculty}
                hint="Active faculty profiles"
                icon={<Users className="h-5 w-5" />}
                accent="teal"
              />
              <StatCard
                label="Principal"
                value={data.people.principals}
                hint="Active oversight accounts"
                icon={<UserCheck className="h-5 w-5" />}
                accent="purple"
              />
              <StatCard
                label="Accountants"
                value={data.people.accountants}
                hint="Active finance accounts"
                icon={<Wallet className="h-5 w-5" />}
                accent="amber"
              />
            </div>

            {hasNoPeople ? (
              <div className="mt-4">
                <EmptyState
                  title="No active institutional accounts"
                  description="Students, faculty, principal, and accountant counts reflect active database records only."
                />
              </div>
            ) : null}
          </section>

          {/* D. Import Overview */}
          <section aria-labelledby="heading-imports">
            <h2 id="heading-imports" className="mb-3 text-sm font-bold uppercase tracking-wide text-on-surface-variant">
              Bulk Import Overview
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Total Imports"
                value={data.imports.total}
                hint="All recorded jobs"
                icon={<FileSpreadsheet className="h-5 w-5" />}
                accent="purple"
              />
              <StatCard
                label="Pending"
                value={data.imports.pending}
                hint="Queued or in progress"
                icon={<Clock className="h-5 w-5" />}
                accent="amber"
              />
              <StatCard
                label="Completed"
                value={data.imports.completed}
                hint="Finished import jobs"
                icon={<CheckCircle2 className="h-5 w-5" />}
                accent="teal"
              />
              <StatCard
                label="Failed"
                value={data.imports.failed}
                hint="Requires attention"
                icon={<AlertTriangle className="h-5 w-5" />}
                accent="rose"
              />
            </div>

            {hasNoImports ? (
              <div className="mt-4">
                <EmptyState
                  title="No bulk import jobs yet"
                  description="Validated Excel/CSV bulk imports will be enabled in Phase 6 — Stage 8."
                />
              </div>
            ) : null}
          </section>

          {/* F. Recent Activity */}
          <section aria-labelledby="heading-activity">
            <h2 id="heading-activity" className="mb-3 text-sm font-bold uppercase tracking-wide text-on-surface-variant">
              Recent Activity
            </h2>
            {data.recentActivity.length === 0 ? (
              <EmptyState
                title="No administrative activity recorded"
                description="Administrative activity will appear here when audit integration is implemented."
              />
            ) : (
              <div className="soft-card overflow-hidden rounded-2xl">
                <ul className="divide-y divide-outline-variant/60">
                  {data.recentActivity.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span className="text-sm font-semibold text-on-surface">
                        {item.actionType}
                      </span>
                      <span className="font-mono-tabular text-xs text-on-surface-variant">
                        {formatDateIst(item.performedAtIso)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* E. Quick Navigation */}
          <section aria-labelledby="heading-modules">
            <h2 id="heading-modules" className="mb-3 text-sm font-bold uppercase tracking-wide text-on-surface-variant">
              Administrative Modules
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {moduleLinks.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  className="soft-card group flex min-h-[116px] flex-col justify-between rounded-2xl p-4 transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-on-surface">{item.label}</h3>
                      <span className="rounded-full bg-surface-container px-2 py-0.5 text-[10px] font-semibold uppercase text-on-surface-variant">
                        {item.plannedStage?.replace("Phase 6 — ", "") ?? "Upcoming"}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-5 text-on-surface-variant">
                      {item.description}
                    </p>
                  </div>
                  <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary">
                    View status
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </span>
                </Link>
              ))}
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
