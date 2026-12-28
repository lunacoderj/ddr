"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export const ACADEMIC_SUB_NAV = [
  { href: "/academic", label: "Overview" },
  { href: "/academic/colleges", label: "Colleges" },
  { href: "/academic/images", label: "Galleries & Media" },
  { href: "/academic/courses", label: "Courses" },
  { href: "/academic/curriculum-years", label: "Curriculum Years" },
  { href: "/academic/curriculum-semesters", label: "Curriculum Semesters" },
  { href: "/academic/subjects", label: "Subjects" },
  { href: "/academic/training", label: "Training & Internship" },
  { href: "/academic/resources", label: "Subject Resources" },
  { href: "/academic/departments", label: "Departments" },
  { href: "/academic/programs", label: "Programs" },
  { href: "/academic/years", label: "Cohort Years" },
  { href: "/academic/semesters", label: "Cohort Semesters" },
  { href: "/academic/classes", label: "Classes" },
  { href: "/academic/sections", label: "Sections" },
  { href: "/academic/syllabus", label: "Syllabus Records" },
] as const;

export function AcademicTabs() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Academic management sections"
      className="mb-6 flex gap-2 overflow-x-auto pb-1"
    >
      {ACADEMIC_SUB_NAV.map((tab) => {
        const active =
          tab.href === "/academic" ? pathname === "/academic" : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`inline-flex min-h-[44px] shrink-0 items-center rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
              active
                ? "bg-primary text-on-primary shadow-sm"
                : "border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function StatusPill({ active, trueLabel = "Published", falseLabel = "Draft" }: { active: boolean; trueLabel?: string; falseLabel?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
        active
          ? "bg-success-container text-on-success-container"
          : "bg-surface-container text-on-surface-variant"
      }`}
    >
      {active ? trueLabel : falseLabel}
    </span>
  );
}

export const INPUT_CLS =
  "min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface focus-visible:outline-2 focus-visible:outline-primary";

export const TEXTAREA_CLS =
  "min-h-[88px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest p-3 text-sm text-on-surface focus-visible:outline-2 focus-visible:outline-primary";

export const BTN_PRIMARY =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

export const BTN_SECONDARY =
  "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-xs font-semibold text-on-surface hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-primary";

export const BTN_DANGER =
  "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-error/40 bg-error-container/50 px-3.5 text-xs font-semibold text-on-error-container hover:bg-error-container focus-visible:outline-2 focus-visible:outline-error";
