"use client";

import { ApiClientError } from "@ddr/api-client";
import type {
  AcademicCollegeRecord,
  CollegeSlug,
  CourseRecord,
  DepartmentRecord,
  FacultyListItem,
  FacultySummary,
} from "@ddr/contracts";
import {
  BookOpenCheck,
  Briefcase,
  FilterX,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Users,
  UserX,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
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
import { SELECT_CLASS, StatusBadge } from "@/components/students/student-ui";
import { useAdminAuth } from "@/lib/admin-auth-context";

export function FacultyListView() {
  const { getApiClient } = useAdminAuth();

  const [summary, setSummary] = useState<FacultySummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [rows, setRows] = useState<FacultyListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 20;
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  // Reference academic datasets
  const [colleges, setColleges] = useState<AcademicCollegeRecord[]>([]);
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [courses, setCourses] = useState<CourseRecord[]>([]);

  // Filters
  const [search, setSearch] = useState("");
  const [collegeSlug, setCollegeSlug] = useState<CollegeSlug | "">("");
  const [departmentId, setDepartmentId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [status, setStatus] = useState("");
  const [assignmentType, setAssignmentType] = useState("all");

  const loadRefs = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    try {
      const [colRes, deptRes, crsRes] = await Promise.all([
        client.adminAcademicColleges(),
        client.adminListDepartments({ limit: 100 }),
        client.adminListCourses({ limit: 100 }),
      ]);
      setColleges(colRes.data);
      setDepartments(deptRes.data);
      setCourses(crsRes.data);
    } catch {
      // Keep filters resilient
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
      const res = await client.adminFacultySummary();
      setSummary(res.data);
    } catch (err) {
      setSummary(null);
      setSummaryError(err instanceof ApiClientError ? err.message : "Unable to load faculty summary.");
    } finally {
      setSummaryLoading(false);
    }
  }, [getApiClient]);

  const loadFaculty = useCallback(async () => {
    const client = getApiClient();
    if (!client) {
      setListError("Backend API client is not configured.");
      setListLoading(false);
      return;
    }
    setListLoading(true);
    setListError(null);
    try {
      const res = await client.adminListFaculty({
        search: search.trim() || undefined,
        collegeSlug: collegeSlug || undefined,
        departmentId: departmentId || undefined,
        courseId: courseId || undefined,
        status: status || undefined,
        assignmentType: assignmentType !== "all" ? assignmentType : undefined,
        page,
        limit,
      });
      setRows(res.data);
      setTotal(res.meta?.total ?? res.data.length);
    } catch (err) {
      setRows([]);
      setTotal(0);
      setListError(err instanceof ApiClientError ? err.message : "Unable to load faculty directory.");
    } finally {
      setListLoading(false);
    }
  }, [getApiClient, search, collegeSlug, departmentId, courseId, status, assignmentType, page]);

  useEffect(() => {
    void loadRefs();
    void loadSummary();
  }, [loadRefs, loadSummary]);

  useEffect(() => {
    const handle = setTimeout(() => {
      void loadFaculty();
    }, 150);
    return () => clearTimeout(handle);
  }, [loadFaculty]);

  const filteredDepartments = useMemo(
    () => (collegeSlug ? departments.filter((d) => d.collegeSlug === collegeSlug) : departments),
    [departments, collegeSlug],
  );
  const filteredCourses = useMemo(
    () => (collegeSlug ? courses.filter((c) => c.collegeSlug === collegeSlug) : courses),
    [courses, collegeSlug],
  );

  const hasFilters = Boolean(
    search.trim() || collegeSlug || departmentId || courseId || status || assignmentType !== "all",
  );

  const clearFilters = () => {
    setSearch("");
    setCollegeSlug("");
    setDepartmentId("");
    setCourseId("");
    setStatus("");
    setAssignmentType("all");
    setPage(1);
  };

  const columns: readonly TableColumn<FacultyListItem>[] = [
    {
      key: "faculty",
      header: "Faculty Member",
      render: (row) => (
        <div className="min-w-0">
          <Link
            href={`/faculty/${row.id}`}
            className="inline-flex min-h-[44px] items-center font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
          >
            {row.fullName}
          </Link>
          <p className="text-xs text-on-surface-variant">
            <span className="font-mono-tabular font-medium text-on-surface">{row.employeeCode}</span>
            {` · ${row.designation}`}
          </p>
        </div>
      ),
    },
    {
      key: "affiliation",
      header: "College & Department",
      render: (row) => (
        <div>
          <p className="font-medium text-on-surface">{row.collegeName}</p>
          <p className="text-xs text-on-surface-variant">{row.departmentName ?? "No department"}</p>
        </div>
      ),
    },
    {
      key: "responsibilities",
      header: "Assignments",
      render: (row) => (
        <div className="flex flex-wrap gap-1.5 text-xs">
          {row.activeCourseAssignments > 0 ? (
            <span className="rounded-full bg-info-container px-2 py-0.5 font-semibold text-on-info-container">
              {row.activeCourseAssignments} Course
            </span>
          ) : null}
          {row.activeClassTeacherAssignments > 0 ? (
            <span className="rounded-full bg-accent-container px-2 py-0.5 font-semibold text-on-accent-container">
              {row.activeClassTeacherAssignments} Class Teacher
            </span>
          ) : null}
          {row.activeCourseAssignments === 0 && row.activeClassTeacherAssignments === 0 ? (
            <span className="text-on-surface-variant">Unassigned</span>
          ) : null}
        </div>
      ),
    },
    {
      key: "mobile",
      header: "Registered Mobile",
      render: (row) => (
        <span className="font-mono-tabular text-xs text-on-surface">{row.primaryMobile ?? "—"}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => <StatusBadge status={row.accountStatus ?? (row.isActive ? "active" : "deactivated")} />,
    },
    {
      key: "actions",
      header: "Profile",
      align: "right",
      render: (row) => (
        <Link
          href={`/faculty/${row.id}`}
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
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Faculty" }]}
        title="Faculty Management"
        description="Register faculty members, manage college and department affiliations, assign Course Teacher and single-active Class Teacher responsibilities, and control access status."
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                void loadSummary();
                void loadFaculty();
              }}
              aria-label="Refresh faculty data"
              className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs font-semibold text-on-surface hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-primary"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Refresh
            </button>
            <Link
              href="/faculty/new"
              className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl bg-primary px-4 text-xs font-semibold text-on-primary transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Register Faculty
            </Link>
          </>
        }
      />

      {summaryLoading ? (
        <SkeletonGrid count={5} />
      ) : summaryError ? (
        <ErrorState title="Summary unavailable" description={summaryError} onRetry={() => void loadSummary()} />
      ) : summary ? (
        <section aria-label="Faculty summary metrics" className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <StatCard label="Total Faculty" value={summary.total} hint="Centralized records" icon={<Users className="h-5 w-5" />} accent="purple" />
            <StatCard label="Active" value={summary.active} hint="Active non-login academic profiles" icon={<UserCheck className="h-5 w-5" />} accent="teal" />
            <StatCard label="Inactive / Pending" value={summary.inactive} hint="Pending or deactivated" icon={<UserX className="h-5 w-5" />} accent="amber" />
            <StatCard label="Course Teachers" value={summary.courseTeachers} hint="With active course duties" icon={<BookOpenCheck className="h-5 w-5" />} accent="blue" />
            <StatCard label="Class Teachers" value={summary.classTeachers} hint="1 active per section" icon={<ShieldCheck className="h-5 w-5" />} accent="purple" />
          </div>

          {summary.byCollege.length > 0 ? (
            <div className="soft-card rounded-2xl p-4">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                Faculty by College
              </h2>
              <div className="grid gap-3 sm:grid-cols-3">
                {summary.byCollege.map((c) => (
                  <div key={c.collegeSlug} className="soft-inset flex items-center justify-between gap-3 rounded-xl px-4 py-3">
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

      <section aria-label="Faculty directory">
        <FilterBar>
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <SearchInput
              id="faculty-search"
              label="Search faculty by name, employee code, or designation"
              placeholder="Search name, employee code..."
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
            />
            <select
              aria-label="Filter by college"
              value={collegeSlug}
              onChange={(e) => {
                setCollegeSlug(e.target.value as CollegeSlug | "");
                setDepartmentId("");
                setCourseId("");
                setPage(1);
              }}
              className={`${SELECT_CLASS} sm:w-44`}
            >
              <option value="">All Colleges</option>
              {colleges.map((c) => (
                <option key={c.slug} value={c.slug}>{c.name}</option>
              ))}
            </select>
            <select
              aria-label="Filter by department"
              value={departmentId}
              onChange={(e) => {
                setDepartmentId(e.target.value);
                setPage(1);
              }}
              className={`${SELECT_CLASS} sm:w-44`}
            >
              <option value="">All Departments</option>
              {filteredDepartments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <select
              aria-label="Filter by assigned course"
              value={courseId}
              onChange={(e) => {
                setCourseId(e.target.value);
                setPage(1);
              }}
              className={`${SELECT_CLASS} sm:w-44`}
            >
              <option value="">All Courses</option>
              {filteredCourses.map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>
            <select
              aria-label="Filter by assignment type"
              value={assignmentType}
              onChange={(e) => {
                setAssignmentType(e.target.value);
                setPage(1);
              }}
              className={`${SELECT_CLASS} sm:w-44`}
            >
              <option value="all">All Assignments</option>
              <option value="course_teacher">Course Teachers</option>
              <option value="class_teacher">Class Teachers</option>
              <option value="dual">Dual Responsibility</option>
              <option value="unassigned">Unassigned</option>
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
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-container-low px-3 text-xs font-semibold text-on-surface hover:bg-surface-container"
              >
                <FilterX className="h-4 w-4" aria-hidden="true" />
                Clear
              </button>
            ) : null}
          </div>
        </FilterBar>

        {listLoading ? (
          <LoadingState label="Loading faculty directory..." />
        ) : listError ? (
          <ErrorState description={listError} onRetry={() => void loadFaculty()} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<Briefcase className="h-5 w-5" aria-hidden="true" />}
            title={hasFilters ? "No matching faculty members" : "No faculty records yet"}
            description={
              hasFilters
                ? "Adjust or clear your search and filter selections."
                : "Register your first verified faculty member to manage teaching and Class Teacher assignments. Zero placeholder faculty records are preloaded."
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
                  href="/faculty/new"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 text-xs font-semibold text-on-primary hover:opacity-90"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Register Faculty
                </Link>
              )
            }
          />
        ) : (
          <>
            <DataTable caption="Faculty directory table" columns={columns} rows={rows} getRowKey={(r) => r.id} />
            <MobileDataList
              rows={rows}
              getRowKey={(r) => r.id}
              renderCard={(row) => (
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link href={`/faculty/${row.id}`} className="inline-flex min-h-[44px] items-center text-base font-bold text-primary hover:underline">
                        {row.fullName}
                      </Link>
                      <p className="text-xs text-on-surface-variant">
                        <span className="font-mono-tabular font-semibold text-on-surface">{row.employeeCode}</span>
                        {` · ${row.designation}`}
                      </p>
                    </div>
                    <StatusBadge status={row.accountStatus ?? (row.isActive ? "active" : "deactivated")} />
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-on-surface-variant">College</span>
                      <p className="font-medium text-on-surface">{row.collegeName}</p>
                    </div>
                    <div>
                      <span className="text-on-surface-variant">Department</span>
                      <p className="font-medium text-on-surface">{row.departmentName ?? "—"}</p>
                    </div>
                    <div>
                      <span className="text-on-surface-variant">Assignments</span>
                      <p className="font-medium text-on-surface">
                        {row.activeCourseAssignments} Course · {row.activeClassTeacherAssignments} CT
                      </p>
                    </div>
                    <div>
                      <span className="text-on-surface-variant">Mobile</span>
                      <p className="font-mono-tabular font-medium text-on-surface">{row.primaryMobile ?? "—"}</p>
                    </div>
                  </div>
                  <Link
                    href={`/faculty/${row.id}`}
                    className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-outline-variant bg-surface-container-low text-xs font-semibold text-on-surface hover:bg-surface-container"
                  >
                    Open Faculty Profile
                  </Link>
                </div>
              )}
            />
            <Pagination page={page} limit={limit} total={total} onPageChange={setPage} />
          </>
        )}
      </section>
    </div>
  );
}
