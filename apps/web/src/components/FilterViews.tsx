"use client";

import {
  COLLEGE_LABELS,
  COLLEGE_SLUGS,
  type CollegeSlug,
  type PublicCourse,
  type PublicEvent,
  type PublicFacultyMember,
  type PublicNotice,
} from "@ddr/contracts";
import { Search, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CollegeBadge } from "./CollegeBadge";
import { ElevatedCard, SoftInput } from "./SoftUi";
import { EmptyState } from "./StatusState";

function CollegeFilterBar({
  selected,
  onSelect,
  query,
  onQuery,
  placeholder,
}: {
  selected: CollegeSlug | "all";
  onSelect: (next: CollegeSlug | "all") => void;
  query: string;
  onQuery: (next: string) => void;
  placeholder: string;
}) {
  const hasFilters = selected !== "all" || query.trim().length > 0;
  return (
    <div className="soft-card mb-6 flex flex-col gap-4 rounded-[22px] p-4 sm:p-5">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant"
          aria-hidden="true"
        />
        <SoftInput
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className="pl-10 pr-10"
        />
        {query ? (
          <button
            type="button"
            onClick={() => onQuery("")}
            aria-label="Clear search"
            className="absolute right-1.5 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-low"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onSelect("all")}
          aria-pressed={selected === "all"}
          className={`min-h-[44px] rounded-full px-4 text-xs font-semibold transition-all ${
            selected === "all" ? "soft-btn-primary" : "soft-btn-secondary"
          }`}
        >
          All Colleges
        </button>
        {COLLEGE_SLUGS.map((slug) => (
          <button
            key={slug}
            type="button"
            onClick={() => onSelect(slug)}
            aria-pressed={selected === slug}
            className={`min-h-[44px] rounded-full px-4 text-xs font-semibold transition-all ${
              selected === slug ? "soft-btn-primary" : "soft-btn-secondary"
            }`}
          >
            {COLLEGE_LABELS[slug]}
          </button>
        ))}
        {hasFilters ? (
          <button
            type="button"
            onClick={() => {
              onSelect("all");
              onQuery("");
            }}
            className="ml-auto min-h-[44px] px-3 text-xs font-semibold text-secondary hover:underline"
          >
            Clear filters
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function CoursesExplorer({ courses }: { courses: PublicCourse[] }) {
  const [selected, setSelected] = useState<CollegeSlug | "all">("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return courses.filter((c) => {
      if (selected !== "all" && c.collegeSlug !== selected) return false;
      if (!q) return true;
      return c.title.toLowerCase().includes(q) || (c.summary ?? "").toLowerCase().includes(q);
    });
  }, [courses, selected, query]);

  return (
    <div>
      <CollegeFilterBar selected={selected} onSelect={setSelected} query={query} onQuery={setQuery} placeholder="Search published courses…" />
      {filtered.length === 0 ? (
        <EmptyState
          title="No published courses available yet"
          description={
            courses.length === 0
              ? "Official course titles, durations, intake capacities, and eligibility criteria will be published here once supplied and verified by DDR Group of Institutions."
              : "No courses match the active search or college filter."
          }
          actionLabel="Submit Enquiry"
          actionHref="/admissions"
        />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((course) => (
            <ElevatedCard key={course.id} interactive accentTone={course.collegeSlug === "nursing" ? "teal" : course.collegeSlug === "physiotherapy" ? "blue" : "purple"} className="flex flex-col">
              <CollegeBadge slug={course.collegeSlug} />
              <h2 className="mt-3 text-lg font-bold text-on-surface">{course.title}</h2>
              {course.summary ? <p className="mt-2 text-sm text-on-surface-variant">{course.summary}</p> : null}
              <Link href={`/courses/${course.slug}`} className="mt-auto pt-4 text-sm font-semibold text-primary hover:underline">
                View course details →
              </Link>
            </ElevatedCard>
          ))}
        </div>
      )}
    </div>
  );
}

export function FacultyExplorer({ faculty }: { faculty: PublicFacultyMember[] }) {
  const [selected, setSelected] = useState<CollegeSlug | "all">("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return faculty.filter((f) => {
      if (selected !== "all" && f.collegeSlug !== selected) return false;
      if (!q) return true;
      return f.fullName.toLowerCase().includes(q) || f.designation.toLowerCase().includes(q);
    });
  }, [faculty, selected, query]);

  return (
    <div>
      <CollegeFilterBar selected={selected} onSelect={setSelected} query={query} onQuery={setQuery} placeholder="Search faculty profiles…" />
      {filtered.length === 0 ? (
        <EmptyState
          title="Faculty directory is awaiting official publication"
          description="Only verified, approved faculty profiles will be displayed here. No placeholder or invented names are shown."
        />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((member) => (
            <ElevatedCard key={member.id} interactive>
              <CollegeBadge slug={member.collegeSlug} />
              <h2 className="mt-3 text-lg font-bold text-on-surface">{member.fullName}</h2>
              <p className="text-sm font-medium text-on-surface-variant">{member.designation}</p>
            </ElevatedCard>
          ))}
        </div>
      )}
    </div>
  );
}

export function NoticesExplorer({ notices }: { notices: PublicNotice[] }) {
  const [selected, setSelected] = useState<CollegeSlug | "all">("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notices.filter((n) => {
      if (selected !== "all" && n.collegeSlug !== "group" && n.collegeSlug !== selected) return false;
      if (!q) return true;
      return n.title.toLowerCase().includes(q) || n.summary.toLowerCase().includes(q);
    });
  }, [notices, selected, query]);

  return (
    <div>
      <CollegeFilterBar selected={selected} onSelect={setSelected} query={query} onQuery={setQuery} placeholder="Search notices and announcements…" />
      {filtered.length === 0 ? (
        <EmptyState
          title="No public notices published yet"
          description="Official circulars, admission dates, and institutional announcements will appear here once published."
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((notice) => (
            <ElevatedCard key={notice.id}>
              <div className="flex flex-wrap items-center gap-2">
                <CollegeBadge slug={notice.collegeSlug} />
                <span className="font-mono-tabular text-xs text-on-surface-variant">{notice.publishedAtIso.slice(0, 10)}</span>
              </div>
              <h2 className="mt-2 text-lg font-bold text-on-surface">{notice.title}</h2>
              <p className="mt-1 text-sm text-on-surface-variant">{notice.summary}</p>
            </ElevatedCard>
          ))}
        </div>
      )}
    </div>
  );
}

export function EventsExplorer({ events }: { events: PublicEvent[] }) {
  const [selected, setSelected] = useState<CollegeSlug | "all">("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((e) => {
      if (selected !== "all" && e.collegeSlug !== "group" && e.collegeSlug !== selected) return false;
      if (!q) return true;
      return e.title.toLowerCase().includes(q) || e.summary.toLowerCase().includes(q);
    });
  }, [events, selected, query]);

  return (
    <div>
      <CollegeFilterBar selected={selected} onSelect={setSelected} query={query} onQuery={setQuery} placeholder="Search events and achievements…" />
      {filtered.length === 0 ? (
        <EmptyState
          title="No events or achievements published yet"
          description="Verified campus events, academic milestones, and institutional achievements will be listed here once approved and published."
        />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <ElevatedCard key={item.id} interactive>
              <CollegeBadge slug={item.collegeSlug} />
              <h2 className="mt-3 text-lg font-bold text-on-surface">{item.title}</h2>
              <p className="mt-1 text-sm text-on-surface-variant">{item.summary}</p>
            </ElevatedCard>
          ))}
        </div>
      )}
    </div>
  );
}
