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
  GraduationCap,
  ImageIcon,
  Layers,
  LayoutGrid,
  Library,
  Network,
  Paperclip,
  Rows3,
  Stethoscope,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { StatCard } from "@/components/StatCard";
import { ErrorState, PageHeader, SkeletonGrid } from "@/components/StatusStates";
import { useAdminAuth } from "@/lib/admin-auth-context";
import { AcademicTabs } from "@/components/academic/AcademicShared";

const MODULES = [
  { href: "/academic/colleges", title: "Colleges", desc: "Full college profile, contacts, logo/cover, publish status & associated hospital.", icon: Building2 },
  { href: "/academic/images", title: "Galleries & Media", desc: "Upload, categorize, reorder, and feature college & course photographs.", icon: ImageIcon },
  { href: "/academic/courses", title: "Courses", desc: "Rich course catalog, duration, eligibility, verification & archive workflows.", icon: BookOpen },
  { href: "/academic/curriculum-years", title: "Curriculum Years", desc: "Per-course academic years (First Year, Second Year, ...) independent of cohorts.", icon: GraduationCap },
  { href: "/academic/curriculum-semesters", title: "Curriculum Semesters", desc: "Optional semester subdivisions nested inside course curriculum years.", icon: Rows3 },
  { href: "/academic/subjects", title: "Subjects", desc: "Extended subjects with curriculum link, type, theory/practical/clinical hours & syllabus PDF.", icon: Library },
  { href: "/academic/training", title: "Training & Internship", desc: "Laboratory, clinical, hospital, field training & internship modules per course.", icon: Stethoscope },
  { href: "/academic/resources", title: "Subject Resources", desc: "Upload PDFs, images, videos, or external study links mapped to subjects.", icon: Paperclip },
  { href: "/academic/departments", title: "Departments", desc: "Institution-scoped departments with duplicate-name protection.", icon: Network },
  { href: "/academic/programs", title: "Academic Programs", desc: "Degree/diploma programs linked to college & department.", icon: FolderKanban },
  { href: "/academic/years", title: "Cohort Academic Years", desc: "Calendar cohort session timelines with single current-year selection.", icon: CalendarRange },
  { href: "/academic/semesters", title: "Cohort Semesters", desc: "Calendar cohort-scoped semester structure.", icon: Rows3 },
  { href: "/academic/classes", title: "Classes", desc: "College, course, academic year, and semester-linked classes.", icon: Layers },
  { href: "/academic/sections", title: "Sections", desc: "Class sections and optional seat capacity configuration.", icon: LayoutGrid },
  { href: "/academic/syllabus", title: "Syllabus Records", desc: "Legacy syllabus document metadata & storage key references.", icon: FileText },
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
