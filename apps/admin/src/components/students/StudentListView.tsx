"use client";

import { ApiClientError } from "@ddr/api-client";
import {
  STUDENT_IMPORT_TEMPLATE_HEADERS,
  type AcademicCollegeRecord,
  type AcademicYearRecord,
  type ClassRecord,
  type CollegeSlug,
  type CourseRecord,
  type SectionRecord,
  type StudentListItem,
  type StudentSummary,
} from "@ddr/contracts";
import {
  Building2,
  Download,
  FileSpreadsheet,
  FilterX,
  GraduationCap,
  Plus,
  RefreshCw,
  UserCheck,
  Users,
  UserX,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DataTable, MobileDataList, Pagination, type TableColumn } from "@/components/DataTable";
import { Modal } from "@/components/Dialogs";
import { FilterBar, SearchInput } from "@/components/FormControls";
import { StatCard } from "@/components/StatCard";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  SkeletonGrid,
} from "@/components/StatusStates";
import { useAdminAuth } from "@/lib/admin-auth-context";
import { SELECT_CLASS, StatusBadge } from "./student-ui";

export function StudentListView() {
  const { getApiClient } = useAdminAuth();

  const [summary, setSummary] = useState<StudentSummary | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);

  const [students, setStudents] = useState<StudentListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 20;
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  // Reference academic datasets for filter dropdowns (Stage 3 centralized APIs)
  const [colleges, setColleges] = useState<AcademicCollegeRecord[]>([]);
  const [courses, setCourses] = useState<CourseRecord[]>([]);
  const [years, setYears] = useState<AcademicYearRecord[]>([]);
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [sections, setSections] = useState<SectionRecord[]>([]);

  // Filter state
  const [search, setSearch] = useState("");
  const [collegeSlug, setCollegeSlug] = useState<CollegeSlug | "">("");
  const [courseId, setCourseId] = useState("");
  const [academicYearId, setAcademicYearId] = useState("");
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [status, setStatus] = useState("");

  // Import preparation modal (NO bulk execution — Stage 8)
  const [importPrepOpen, setImportPrepOpen] = useState(false);

  const loadReferenceData = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    try {
      const [colRes, crsRes, yrRes, clsRes, secRes] = await Promise.all([
        client.adminAcademicColleges(),
        client.adminListCourses({ limit: 100 }),
        client.adminListAcademicYears({ limit: 100 }),
        client.adminListClasses({ limit: 100 }),
        client.adminListSections({ limit: 100 }),
      ]);
      setColleges(colRes.data);
      setCourses(crsRes.data);
      setYears(yrRes.data);
      setClasses(clsRes.data);
      setSections(secRes.data);
    } catch {
      // Keep filters resilient if academic lists are temporarily unavailable
    }
  }, [getApiClient]);

  const loadSummary = useCallback(async () => {
    const client = getApiClient();
    if (!client) {
      setSummaryError("Backend API client is not configured.");
      setSummaryLoading(false);
      return;
    }
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const res = await client.adminStudentSummary();
      setSummary(res.data);
    } catch (err) {
      setSummary(null);
      setSummaryError(
        err instanceof ApiClientError ? err.message : "Unable to load student summary.",
      );
    } finally {
      setSummaryLoading(false);
    }
  }, [getApiClient]);

  const loadStudents = useCallback(async () => {
    const client = getApiClient();
    if (!client) {
      setListError("Backend API client is not configured.");
      setListLoading(false);
      return;
    }
    setListLoading(true);
    setListError(null);
    try {
      const res = await client.adminListStudents({
        search: search.trim() || undefined,
        collegeSlug: collegeSlug || undefined,
        courseId: courseId || undefined,
        academicYearId: academicYearId || undefined,
        classId: classId || undefined,
        sectionId: sectionId || undefined,
        status: status || undefined,
        page,
        limit,
      });
      setStudents(res.data);
      setTotal(res.meta?.total ?? res.data.length);
    } catch (err) {
      setStudents([]);
      setTotal(0);
      setListError(
        err instanceof ApiClientError ? err.message : "Unable to load student records.",
      );
    } finally {
      setListLoading(false);
    }
  }, [getApiClient, search, collegeSlug, courseId, academicYearId, classId, sectionId, status, page]);

  useEffect(() => {
    void loadReferenceData();
    void loadSummary();
  }, [loadReferenceData, loadSummary]);

  useEffect(() => {
    const handle = setTimeout(() => {
      void loadStudents();
    }, 150);
    return () => clearTimeout(handle);
  }, [loadStudents]);

  // Dependent filter option cascades
  const filteredCourses = useMemo(
    () => (collegeSlug ? courses.filter((c) => c.collegeSlug === collegeSlug) : courses),
    [courses, collegeSlug],
  );
  const filteredYears = years;
  const filteredClasses = useMemo(
    () =>
      classes.filter((cls) => {
        if (collegeSlug && cls.collegeSlug !== collegeSlug) return false;
        if (courseId && cls.courseId !== courseId) return false;
        if (academicYearId && cls.academicYearId !== academicYearId) return false;
        return true;
      }),
    [classes, collegeSlug, courseId, academicYearId],
  );
  const filteredSections = useMemo(
    () => (classId ? sections.filter((s) => s.classId === classId) : sections),
    [sections, classId],
  );

  const hasFilters = Boolean(
    search.trim() || collegeSlug || courseId || academicYearId || classId || sectionId || status,
  );

  const clearFilters = () => {
    setSearch("");
    setCollegeSlug("");
    setCourseId("");
    setAcademicYearId("");
    setClassId("");
    setSectionId("");
    setStatus("");
    setPage(1);
  };

  const downloadTemplateHeaders = () => {
    const csv = `${STUDENT_IMPORT_TEMPLATE_HEADERS.join(",")}\n`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "ddr-student-import-headers-template.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const columns: readonly TableColumn<StudentListItem>[] = [
    {
      key: "student",
      header: "Student",
      render: (row) => (
        <div className="min-w-0">
          <Link
            href={`/students/${row.id}`}
            className="inline-flex min-h-[44px] items-center font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
          >
            {row.fullName}
          </Link>
          <p className="text-xs text-on-surface-variant">
            Adm: <span className="font-mono-tabular font-medium text-on-surface">{row.admissionNumber}</span>
            {row.rollNumber ? ` · Roll: ${row.rollNumber}` : ""}
          </p>
        </div>
      ),
    },
    {
      key: "college",
      header: "College",
      render: (row) => (
        <div>
          <p className="font-medium text-on-surface">{row.collegeName}</p>
          <p className="text-xs text-on-surface-variant">{row.courseTitle ?? "Not enrolled"}</p>
        </div>
      ),
    },
    {
      key: "assignment",
      header: "Class & Section",
      render: (row) =>
        row.className ? (
          <div>
            <p className="text-on-surface">
              {row.className}
              {row.sectionLabel ? ` — ${row.sectionLabel}` : ""}
            </p>
            <p className="text-xs text-on-surface-variant">{row.academicYearLabel ?? "—"}</p>
          </div>
        ) : (
          <span className="text-xs text-on-surface-variant">Unassigned</span>
        ),
    },
    {
      key: "mobile",
      header: "Registered Mobile",
      render: (row) => (
        <span className="font-mono-tabular text-xs text-on-surface">
          {row.primaryMobile ?? "—"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => <StatusBadge status={row.accountStatus ?? row.status} />,
    },
    {
      key: "actions",
      header: "Profile",
      align: "right",
      render: (row) => (
        <Link
          href={`/students/${row.id}`}
          className="inline-flex min-h-[44px] items-center rounded-xl border border-outline-variant bg-surface-container-low px-3 text-xs font-semibold text-on-surface hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-primary"
        >
          View
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Students" }]}
        title="Student Management"
        description="Register students, manage academic enrollments across all three institutions, administer account status, and govern mobile-number changes using the centralized database."
        actions={
          <>
            <button
              type="button"
              onClick={() => setImportPrepOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-xs font-semibold text-on-surface hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-primary"
            >
              <FileSpreadsheet className="h-4 w-4 text-primary" aria-hidden="true" />
              Import Template
            </button>
            <button
              type="button"
              onClick={() => {
                void loadSummary();
                void loadStudents();
              }}
              aria-label="Refresh student data"
              className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs font-semibold text-on-surface hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-primary"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Refresh
            </button>
            <Link
              href="/students/new"
              className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl bg-primary px-4 text-xs font-semibold text-on-primary transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Register Student
            </Link>
          </>
        }
      />

      {/* Summary KPIs */}
      {summaryLoading ? (
        <SkeletonGrid count={4} />
      ) : summaryError ? (
        <ErrorState title="Summary unavailable" description={summaryError} onRetry={() => void loadSummary()} />
      ) : summary ? (
        <section aria-label="Student summary metrics" className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total Students"
              value={summary.total}
              hint="Records in centralized database"
              icon={<Users className="h-5 w-5" />}
              accent="purple"
            />
            <StatCard
              label="Active Students"
              value={summary.active}
              hint="Eligible for OTP portal access"
              icon={<UserCheck className="h-5 w-5" />}
              accent="teal"
            />
            <StatCard
              label="Inactive / Pending"
              value={summary.inactive}
              hint="Pending, suspended, or deactivated"
              icon={<UserX className="h-5 w-5" />}
              accent="amber"
            />
            <StatCard
              label="Institutions Tracked"
              value={summary.byCollege.length}
              hint="Centralized multi-college scope"
              icon={<Building2 className="h-5 w-5" />}
              accent="blue"
            />
          </div>

          {summary.byCollege.length > 0 ? (
            <div className="soft-card rounded-2xl p-4">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                Students by College
              </h2>
              <div className="grid gap-3 sm:grid-cols-3">
                {summary.byCollege.map((c) => (
                  <div
                    key={c.collegeSlug}
                    className="soft-inset flex items-center justify-between gap-3 rounded-xl px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-on-surface">{c.name}</p>
                      <p className="text-xs text-on-surface-variant">{c.active} active</p>
                    </div>
                    <span className="font-mono-tabular text-xl font-bold text-primary">{c.total}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Safe Import Preparation Callout */}
      <div className="soft-inset flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-container text-on-accent-container">
            <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-on-surface">CSV / XLSX Import Preparation</p>
            <p className="text-xs leading-5 text-on-surface-variant">
              Standardized column headers are ready for future imports. Automated bulk upload and bounded chunk execution arrive in Phase 6 — Stage 8.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setImportPrepOpen(true)}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-outline-variant bg-surface-container-lowest px-4 text-xs font-semibold text-on-surface hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-primary"
        >
          View Expected Headers
        </button>
      </div>

      {/* Filters & Search */}
      <section aria-label="Student directory">
        <FilterBar>
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <SearchInput
              id="student-search"
              label="Search students by name, admission number, or roll number"
              placeholder="Search name, admission, or roll..."
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
            />

            <select
              aria-label="Filter by college"
              value={collegeSlug}
              onChange={(e) => {
                setCollegeSlug(e.target.value as CollegeSlug | "");
                setCourseId("");
                setAcademicYearId("");
                setClassId("");
                setSectionId("");
                setPage(1);
              }}
              className={`${SELECT_CLASS} sm:w-44`}
            >
              <option value="">All Colleges</option>
              {colleges.map((col) => (
                <option key={col.slug} value={col.slug}>
                  {col.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by course"
              value={courseId}
              onChange={(e) => {
                setCourseId(e.target.value);
                setClassId("");
                setSectionId("");
                setPage(1);
              }}
              className={`${SELECT_CLASS} sm:w-44`}
            >
              <option value="">All Courses</option>
              {filteredCourses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by academic year"
              value={academicYearId}
              onChange={(e) => {
                setAcademicYearId(e.target.value);
                setClassId("");
                setSectionId("");
                setPage(1);
              }}
              className={`${SELECT_CLASS} sm:w-40`}
            >
              <option value="">All Years</option>
              {filteredYears.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by class"
              value={classId}
              onChange={(e) => {
                setClassId(e.target.value);
                setSectionId("");
                setPage(1);
              }}
              className={`${SELECT_CLASS} sm:w-40`}
            >
              <option value="">All Classes</option>
              {filteredClasses.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by section"
              value={sectionId}
              onChange={(e) => {
                setSectionId(e.target.value);
                setPage(1);
              }}
              className={`${SELECT_CLASS} sm:w-36`}
            >
              <option value="">All Sections</option>
              {filteredSections.map((s) => (
                <option key={s.id} value={s.id}>
                  Section {s.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className={`${SELECT_CLASS} sm:w-36`}
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="pending">Pending</option>
              <option value="suspended">Suspended</option>
              <option value="deactivated">Deactivated</option>
            </select>

            {hasFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-container-low px-3 text-xs font-semibold text-on-surface hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-primary"
              >
                <FilterX className="h-4 w-4" aria-hidden="true" />
                Clear
              </button>
            ) : null}
          </div>
        </FilterBar>

        {listLoading ? (
          <LoadingState label="Loading student directory..." />
        ) : listError ? (
          <ErrorState description={listError} onRetry={() => void loadStudents()} />
        ) : students.length === 0 ? (
          <EmptyState
            icon={<GraduationCap className="h-5 w-5" aria-hidden="true" />}
            title={hasFilters ? "No matching students" : "No student records yet"}
            description={
              hasFilters
                ? "Adjust or clear your search and filter selections to view students."
                : "Register your first verified student to begin managing enrollments. No synthetic or placeholder student records are preloaded."
            }
            action={
              hasFilters ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-outline-variant bg-surface-container-lowest px-4 text-xs font-semibold text-on-surface hover:bg-surface-container-low"
                >
                  Clear Filters
                </button>
              ) : (
                <Link
                  href="/students/new"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 text-xs font-semibold text-on-primary hover:opacity-90"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Register Student
                </Link>
              )
            }
          />
        ) : (
          <>
            <DataTable
              caption="Student directory table"
              columns={columns}
              rows={students}
              getRowKey={(row) => row.id}
            />
            <MobileDataList
              rows={students}
              getRowKey={(row) => row.id}
              renderCard={(row) => (
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/students/${row.id}`}
                        className="inline-flex min-h-[44px] items-center text-base font-bold text-primary hover:underline"
                      >
                        {row.fullName}
                      </Link>
                      <p className="text-xs text-on-surface-variant">
                        Adm: <span className="font-mono-tabular font-semibold text-on-surface">{row.admissionNumber}</span>
                        {row.rollNumber ? ` · Roll: ${row.rollNumber}` : ""}
                      </p>
                    </div>
                    <StatusBadge status={row.accountStatus ?? row.status} />
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-on-surface-variant">College</span>
                      <p className="font-medium text-on-surface">{row.collegeName}</p>
                    </div>
                    <div>
                      <span className="text-on-surface-variant">Course</span>
                      <p className="font-medium text-on-surface">{row.courseTitle ?? "Not enrolled"}</p>
                    </div>
                    <div>
                      <span className="text-on-surface-variant">Class / Section</span>
                      <p className="font-medium text-on-surface">
                        {row.className ? `${row.className}${row.sectionLabel ? ` — ${row.sectionLabel}` : ""}` : "Unassigned"}
                      </p>
                    </div>
                    <div>
                      <span className="text-on-surface-variant">Mobile</span>
                      <p className="font-mono-tabular font-medium text-on-surface">{row.primaryMobile ?? "—"}</p>
                    </div>
                  </div>
                  <Link
                    href={`/students/${row.id}`}
                    className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-outline-variant bg-surface-container-low text-xs font-semibold text-on-surface hover:bg-surface-container"
                  >
                    Open Student Profile
                  </Link>
                </div>
              )}
            />
            <Pagination page={page} limit={limit} total={total} onPageChange={setPage} />
          </>
        )}
      </section>

      {/* Import Preparation Modal */}
      <Modal
        open={importPrepOpen}
        title="Student Import Header Specification"
        description="Reference template for preparing institutional spreadsheets. Bulk upload, column mapping, validation preview, and bounded chunk commits will be delivered in Phase 6 — Stage 8."
        onClose={() => setImportPrepOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setImportPrepOpen(false)}
              className="min-h-[44px] rounded-xl border border-outline-variant bg-surface-container-low px-4 text-sm font-semibold text-on-surface hover:bg-surface-container"
            >
              Close
            </button>
            <button
              type="button"
              onClick={downloadTemplateHeaders}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary hover:opacity-90"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download Header CSV
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-xs leading-5 text-on-surface-variant">
            Do not upload real student files yet. When Stage 8 opens, each row will validate against the centralized academic structure before transactional commit.
          </p>
          <div className="flex flex-wrap gap-2">
            {STUDENT_IMPORT_TEMPLATE_HEADERS.map((header) => (
              <code
                key={header}
                className="rounded-lg border border-outline-variant bg-surface-container-low px-2.5 py-1 text-xs font-medium text-on-surface"
              >
                {header}
              </code>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
}
