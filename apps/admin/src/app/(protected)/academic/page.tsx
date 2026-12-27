"use client";

import { ApiClientError } from "@ddr/api-client";
import type { AdminDashboardSummary } from "@ddr/contracts";
import {
  ArrowRight,
  BookOpen,
  Building2,
  CalendarRange,
  FileText,
  FolderKanban,
  Layers,
  LayoutGrid,
  Library,
  Network,
  Rows3,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { StatCard } from "@/components/StatCard";
import { ErrorState, PageHeader, SkeletonGrid } from "@/components/StatusStates";
import { useAdminAuth } from "@/lib/admin-auth-context";
import { AcademicTabs } from "@/components/academic/AcademicShared";

const MODULES = [
  { href: "/academic/colleges", title: "Colleges", desc: "Verified metadata & publish status for all three colleges.", icon: Building2 },
  { href: "/academic/departments", title: "Departments", desc: "Institution-scoped departments with duplicate-name protection.", icon: Network },
  { href: "/academic/programs", title: "Academic Programs", desc: "Degree/diploma programs linked to college & department.", icon: FolderKanban },
  { href: "/academic/courses", title: "Courses", desc: "Course catalog metadata, duration, intake, and publication.", icon: BookOpen },
  { href: "/academic/years", title: "Academic Years", desc: "Session timelines with atomic single current-year selection.", icon: CalendarRange },
  { href: "/academic/semesters", title: "Semesters", desc: "Academic-year & course-scoped semester structure.", icon: Rows3 },
  { href: "/academic/subjects", title: "Subjects", desc: "Course subjects, semester mapping, credits, and electives.", icon: Library },
  { href: "/academic/classes", title: "Classes", desc: "College, course, academic year, and semester-linked classes.", icon: Layers },
  { href: "/academic/sections", title: "Sections", desc: "Class sections and optional seat capacity configuration.", icon: LayoutGrid },
  { href: "/academic/syllabus", title: "Syllabus Documents", desc: "Document metadata & storage key references (no binary upload yet).", icon: FileText },
] as const;

export default function AcademicHubPage() {
  const { getApiClient } = useAdminAuth();
  const [summary, setSummary] = useState<AdminDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoading(true);
    setError(null);
    try {
      const res = await client.getAdminDashboardSummary();
      setSummary(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Unable to load academic summary.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <PageHeader
        title="Academic Management"
        description="Manage the centralized institutional academic structure across Paramedical, Nursing, and Physiotherapy. All counts reflect live database records only."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Academic Management" }]}
      />
      <AcademicTabs />

      {loading ? (
        <SkeletonGrid count={4} />
      ) : error ? (
        <ErrorState description={error} onRetry={() => void load()} />
      ) : summary ? (
        <section className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard label="Colleges" value={summary.institutions.total} icon={<Building2 className="h-5 w-5" />} accent="purple" />
          <StatCard label="Courses" value={summary.academic.courses} icon={<BookOpen className="h-5 w-5" />} accent="blue" />
          <StatCard label="Academic Years" value={summary.academic.academicYears} icon={<CalendarRange className="h-5 w-5" />} accent="teal" />
          <StatCard label="Classes / Sections" value={`${summary.academic.classes} / ${summary.academic.sections}`} icon={<Layers className="h-5 w-5" />} accent="purple" />
          <StatCard label="Subjects" value={summary.academic.subjects} icon={<Library className="h-5 w-5" />} accent="amber" />
        </section>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {MODULES.map((mod) => {
          const Icon = mod.icon;
          return (
            <Link
              key={mod.href}
              href={mod.href}
              className="soft-card group flex min-h-[124px] flex-col justify-between rounded-2xl p-5 transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-primary"
            >
              <div>
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent-container text-on-accent-container">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 className="mt-3 text-sm font-bold text-on-surface">{mod.title}</h2>
                <p className="mt-1 text-xs leading-5 text-on-surface-variant">{mod.desc}</p>
              </div>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary">
                Manage
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </Link>
          );
        })}
      </section>
    </>
  );
}
