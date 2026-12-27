"use client";

import { ApiClientError } from "@ddr/api-client";
import {
  COLLEGE_LABELS,
  COLLEGE_SLUGS,
  type AcademicYearRecord,
  type CourseRecord,
  type SemesterRecord,
  type SubjectRecord,
} from "@ddr/contracts";
import { CheckCircle2, Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { DataTable, MobileDataList, Pagination } from "@/components/DataTable";
import { ConfirmDialog, Modal } from "@/components/Dialogs";
import { FilterBar, FormField, SearchInput } from "@/components/FormControls";
import { ErrorState, LoadingState, PageHeader } from "@/components/StatusStates";
import { useToast } from "@/components/Toast";
import { useAdminAuth } from "@/lib/admin-auth-context";
import { AcademicTabs, BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, INPUT_CLS, StatusPill } from "./AcademicShared";

// ============================================================================
// Academic Years Manager (Atomic Single Current Year)
// ============================================================================

export function AcademicYearsManager() {
  const { getApiClient } = useAdminAuth();
  const { showToast } = useToast();

  const [rows, setRows] = useState<AcademicYearRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 20;
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AcademicYearRecord | null>(null);
  const [settingCurrent, setSettingCurrent] = useState<AcademicYearRecord | null>(null);
  const [deleting, setDeleting] = useState<AcademicYearRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [label, setLabel] = useState("");
  const [startsOn, setStartsOn] = useState("");
  const [endsOn, setEndsOn] = useState("");
  const [isCurrent, setIsCurrent] = useState(false);

  const load = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoading(true);
    setError(null);
    try {
      const res = await client.adminListAcademicYears({ page, limit, search: search || undefined });
      setRows(res.data);
      setTotal(res.meta?.total ?? res.data.length);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to load academic years.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient, page, search]);

  useEffect(() => { void load(); }, [load]);

  function openCreate() { setEditing(null); setLabel(""); setStartsOn(""); setEndsOn(""); setIsCurrent(false); setModalOpen(true); }
  function openEdit(r: AcademicYearRecord) { setEditing(r); setLabel(r.label); setStartsOn(r.startsOn); setEndsOn(r.endsOn); setIsCurrent(r.isCurrent); setModalOpen(true); }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    const client = getApiClient();
    if (!client) return;
    setSaving(true);
    try {
      if (editing) {
        await client.adminUpdateAcademicYear(editing.id, { label: label.trim(), startsOn, endsOn, isCurrent });
        showToast("Academic year updated.", "success");
      } else {
        await client.adminCreateAcademicYear({ label: label.trim(), startsOn, endsOn, isCurrent });
        showToast("Academic year created.", "success");
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Failed to save academic year.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleSetCurrent() {
    const client = getApiClient();
    if (!client || !settingCurrent) return;
    try {
      await client.adminSetCurrentAcademicYear(settingCurrent.id);
      showToast(`${settingCurrent.label} is now the current academic year.`, "success");
      setSettingCurrent(null);
      await load();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Failed to update current year.", "error");
      setSettingCurrent(null);
    }
  }

  async function handleDelete() {
    const client = getApiClient();
    if (!client || !deleting) return;
    try {
      await client.adminDeleteAcademicYear(deleting.id);
      showToast("Academic year deleted.", "success");
      setDeleting(null);
      await load();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Unable to delete academic year.", "error");
      setDeleting(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Academic Years"
        description="Manage centralized institutional academic years. A database partial unique index guarantees at most one current academic year atomically."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Academic Management", href: "/academic" }, { label: "Academic Years" }]}
        actions={<button type="button" onClick={openCreate} className={BTN_PRIMARY}><Plus className="h-4 w-4" aria-hidden="true" />Add Academic Year</button>}
      />
      <AcademicTabs />

      <FilterBar>
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search label (e.g. 2026-27)..." id="yr-search" />
      </FilterBar>

      {loading ? <LoadingState label="Loading academic years..." /> : error ? <ErrorState description={error} onRetry={() => void load()} /> : (
        <>
          <DataTable
            rows={rows}
            getRowKey={(r) => r.id}
            caption="Academic years"
            emptyTitle="No academic years configured"
            emptyDescription="Create academic sessions before configuring semesters and classes."
            columns={[
              { key: "label", header: "Label", render: (r) => <span className="font-mono-tabular font-bold">{r.label}</span> },
              { key: "range", header: "Dates", render: (r) => <span className="font-mono-tabular text-xs">{r.startsOn} → {r.endsOn}</span> },
              { key: "current", header: "Status", render: (r) => <StatusPill active={r.isCurrent} trueLabel="Current" falseLabel="Inactive" /> },
              {
                key: "actions",
                header: "Actions",
                align: "right",
                render: (r) => (
                  <div className="inline-flex gap-2">
                    {!r.isCurrent ? (
                      <button type="button" onClick={() => setSettingCurrent(r)} className={BTN_SECONDARY}>
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Set Current
                      </button>
                    ) : null}
                    <button type="button" onClick={() => openEdit(r)} className={BTN_SECONDARY}><Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit</button>
                    <button type="button" onClick={() => setDeleting(r)} className={BTN_DANGER} aria-label={`Delete ${r.label}`}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
                  </div>
                ),
              },
            ]}
          />
          <MobileDataList
            rows={rows}
            getRowKey={(r) => r.id}
            emptyTitle="No academic years configured"
            emptyDescription="Create academic sessions when approved."
            renderCard={(r) => (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono-tabular text-sm font-bold">{r.label}</p>
                    <p className="font-mono-tabular text-xs text-on-surface-variant">{r.startsOn} → {r.endsOn}</p>
                  </div>
                  <StatusPill active={r.isCurrent} trueLabel="Current" falseLabel="Inactive" />
                </div>
                <div className="flex flex-wrap gap-2">
                  {!r.isCurrent ? <button type="button" onClick={() => setSettingCurrent(r)} className={`${BTN_SECONDARY} flex-1`}><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />Set Current</button> : null}
                  <button type="button" onClick={() => openEdit(r)} className={BTN_SECONDARY}><Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit</button>
                  <button type="button" onClick={() => setDeleting(r)} className={BTN_DANGER}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" />Delete</button>
                </div>
              </div>
            )}
          />
          {total > 0 ? <Pagination page={page} limit={limit} total={total} onPageChange={setPage} /> : null}
        </>
      )}

      <Modal open={modalOpen} title={editing ? "Edit Academic Year" : "Add Academic Year"} onClose={() => setModalOpen(false)} footer={<><button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>Cancel</button><button type="submit" form="yr-form" disabled={saving} className={BTN_PRIMARY}>{saving ? "Saving..." : "Save"}</button></>}>
        <form id="yr-form" onSubmit={handleSave} className="space-y-4">
          <FormField id="yr-label" label="Label" required hint="e.g., 2026-27">
            <input id="yr-label" className={INPUT_CLS} required maxLength={32} value={label} onChange={(e) => setLabel(e.target.value)} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="yr-start" label="Start Date" required><input id="yr-start" type="date" className={INPUT_CLS} required value={startsOn} onChange={(e) => setStartsOn(e.target.value)} /></FormField>
            <FormField id="yr-end" label="End Date" required><input id="yr-end" type="date" className={INPUT_CLS} required value={endsOn} onChange={(e) => setEndsOn(e.target.value)} /></FormField>
          </div>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium">
            <input type="checkbox" checked={isCurrent} onChange={(e) => setIsCurrent(e.target.checked)} className="h-4 w-4 accent-primary" />
            Mark as current academic year (atomically replaces any previous current year)
          </label>
        </form>
      </Modal>

      <ConfirmDialog open={Boolean(settingCurrent)} title="Set Current Academic Year" message={`Atomically switch the active academic year to "${settingCurrent?.label}"? The previous current year will be unmarked.`} confirmLabel="Set Current" onConfirm={() => void handleSetCurrent()} onCancel={() => setSettingCurrent(null)} />
      <ConfirmDialog open={Boolean(deleting)} title="Delete Academic Year" message={`Delete "${deleting?.label}"? Blocked if semesters or classes depend on it.`} confirmLabel="Delete" destructive onConfirm={() => void handleDelete()} onCancel={() => setDeleting(null)} />
    </>
  );
}

// ============================================================================
// Semesters Manager
// ============================================================================

export function SemestersManager() {
  const { getApiClient } = useAdminAuth();
  const { showToast } = useToast();

  const [rows, setRows] = useState<SemesterRecord[]>([]);
  const [years, setYears] = useState<AcademicYearRecord[]>([]);
  const [courses, setCourses] = useState<CourseRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 20;
  const [search, setSearch] = useState("");
  const [collegeFilter, setCollegeFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SemesterRecord | null>(null);
  const [deleting, setDeleting] = useState<SemesterRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [academicYearId, setAcademicYearId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [semesterNumber, setSemesterNumber] = useState("1");
  const [label, setLabel] = useState("");
  const [startsOn, setStartsOn] = useState("");
  const [endsOn, setEndsOn] = useState("");

  const load = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoading(true);
    setError(null);
    try {
      const [sRes, yRes, cRes] = await Promise.all([
        client.adminListSemesters({ page, limit, search: search || undefined, collegeSlug: collegeFilter || undefined }),
        client.adminListAcademicYears({ page: 1, limit: 100 }),
        client.adminListCourses({ page: 1, limit: 100 }),
      ]);
      setRows(sRes.data);
      setTotal(sRes.meta?.total ?? sRes.data.length);
      setYears(yRes.data);
      setCourses(cRes.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to load semesters.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient, page, search, collegeFilter]);

  useEffect(() => { void load(); }, [load]);

  function openCreate() {
    setEditing(null);
    setAcademicYearId(years[0]?.id ?? "");
    setCourseId(courses[0]?.id ?? "");
    setSemesterNumber("1");
    setLabel("");
    setStartsOn("");
    setEndsOn("");
    setModalOpen(true);
  }

  function openEdit(r: SemesterRecord) {
    setEditing(r);
    setAcademicYearId(r.academicYearId);
    setCourseId(r.courseId);
    setSemesterNumber(String(r.semesterNumber));
    setLabel(r.label);
    setStartsOn(r.startsOn ?? "");
    setEndsOn(r.endsOn ?? "");
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    const client = getApiClient();
    if (!client) return;
    setSaving(true);
    try {
      if (editing) {
        await client.adminUpdateSemester(editing.id, { label: label.trim(), startsOn: startsOn || null, endsOn: endsOn || null });
        showToast("Semester updated.", "success");
      } else {
        await client.adminCreateSemester({ academicYearId, courseId, semesterNumber: Number(semesterNumber), label: label.trim(), startsOn: startsOn || null, endsOn: endsOn || null });
        showToast("Semester created.", "success");
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Failed to save semester.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    const client = getApiClient();
    if (!client || !deleting) return;
    try {
      await client.adminDeleteSemester(deleting.id);
      showToast("Semester deleted.", "success");
      setDeleting(null);
      await load();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Unable to delete semester.", "error");
      setDeleting(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Semesters"
        description="Manage semesters scoped to academic year and course. Duplicate semester numbers within the same year and course are blocked."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Academic Management", href: "/academic" }, { label: "Semesters" }]}
        actions={<button type="button" onClick={openCreate} disabled={years.length === 0 || courses.length === 0} className={BTN_PRIMARY}><Plus className="h-4 w-4" aria-hidden="true" />Add Semester</button>}
      />
      <AcademicTabs />

      <FilterBar>
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search semester label..." id="sem-search" />
        <select aria-label="Filter by college" value={collegeFilter} onChange={(e) => { setCollegeFilter(e.target.value); setPage(1); }} className="min-h-[44px] rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm">
          <option value="">All Colleges</option>
          {COLLEGE_SLUGS.map((s) => <option key={s} value={s}>{COLLEGE_LABELS[s]}</option>)}
        </select>
      </FilterBar>

      {loading ? <LoadingState label="Loading semesters..." /> : error ? <ErrorState description={error} onRetry={() => void load()} /> : (
        <>
          <DataTable
            rows={rows}
            getRowKey={(r) => r.id}
            caption="Semesters"
            emptyTitle="No semesters configured"
            emptyDescription="Create an academic year and course first, then add semesters."
            columns={[
              { key: "label", header: "Semester", render: (r) => <span className="font-semibold">{r.label} (#{r.semesterNumber})</span> },
              { key: "course", header: "Course", render: (r) => `${r.courseTitle} (${COLLEGE_LABELS[r.collegeSlug]})` },
              { key: "year", header: "Academic Year", render: (r) => <span className="font-mono-tabular text-xs">{r.academicYearLabel}</span> },
              { key: "actions", header: "Actions", align: "right", render: (r) => <div className="inline-flex gap-2"><button type="button" onClick={() => openEdit(r)} className={BTN_SECONDARY}><Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit</button><button type="button" onClick={() => setDeleting(r)} className={BTN_DANGER} aria-label={`Delete ${r.label}`}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button></div> },
            ]}
          />
          <MobileDataList
            rows={rows}
            getRowKey={(r) => r.id}
            emptyTitle="No semesters configured"
            emptyDescription="Create an academic year and course first."
            renderCard={(r) => (
              <div className="space-y-3">
                <div><p className="text-sm font-bold">{r.label} (#{r.semesterNumber})</p><p className="text-xs text-on-surface-variant">{r.courseTitle} · {r.academicYearLabel}</p></div>
                <div className="flex gap-2"><button type="button" onClick={() => openEdit(r)} className={`${BTN_SECONDARY} flex-1`}><Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit</button><button type="button" onClick={() => setDeleting(r)} className={BTN_DANGER}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" />Delete</button></div>
              </div>
            )}
          />
          {total > 0 ? <Pagination page={page} limit={limit} total={total} onPageChange={setPage} /> : null}
        </>
      )}

      <Modal open={modalOpen} title={editing ? "Edit Semester" : "Add Semester"} onClose={() => setModalOpen(false)} footer={<><button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>Cancel</button><button type="submit" form="sem-form" disabled={saving} className={BTN_PRIMARY}>{saving ? "Saving..." : "Save"}</button></>}>
        <form id="sem-form" onSubmit={handleSave} className="space-y-4">
          {!editing ? (
            <>
              <FormField id="sem-yr" label="Academic Year" required><select id="sem-yr" className={INPUT_CLS} value={academicYearId} onChange={(e) => setAcademicYearId(e.target.value)}>{years.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}</select></FormField>
              <FormField id="sem-course" label="Course" required><select id="sem-course" className={INPUT_CLS} value={courseId} onChange={(e) => setCourseId(e.target.value)}>{courses.map((c) => <option key={c.id} value={c.id}>{c.title} ({COLLEGE_LABELS[c.collegeSlug]})</option>)}</select></FormField>
              <FormField id="sem-num" label="Semester Number" required><input id="sem-num" type="number" min={1} max={20} className={INPUT_CLS} required value={semesterNumber} onChange={(e) => setSemesterNumber(e.target.value)} /></FormField>
            </>
          ) : null}
          <FormField id="sem-label" label="Label" required><input id="sem-label" className={INPUT_CLS} required maxLength={64} value={label} onChange={(e) => setLabel(e.target.value)} /></FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="sem-start" label="Start Date (optional)"><input id="sem-start" type="date" className={INPUT_CLS} value={startsOn} onChange={(e) => setStartsOn(e.target.value)} /></FormField>
            <FormField id="sem-end" label="End Date (optional)"><input id="sem-end" type="date" className={INPUT_CLS} value={endsOn} onChange={(e) => setEndsOn(e.target.value)} /></FormField>
          </div>
        </form>
      </Modal>

      <ConfirmDialog open={Boolean(deleting)} title="Delete Semester" message={`Delete "${deleting?.label}"? Blocked if classes or syllabus documents reference it.`} confirmLabel="Delete" destructive onConfirm={() => void handleDelete()} onCancel={() => setDeleting(null)} />
    </>
  );
}

// ============================================================================
// Subjects Manager
// ============================================================================

export function SubjectsManager() {
  const { getApiClient } = useAdminAuth();
  const { showToast } = useToast();

  const [rows, setRows] = useState<SubjectRecord[]>([]);
  const [courses, setCourses] = useState<CourseRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 20;
  const [search, setSearch] = useState("");
  const [collegeFilter, setCollegeFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SubjectRecord | null>(null);
  const [deleting, setDeleting] = useState<SubjectRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [courseId, setCourseId] = useState("");
  const [semesterNumber, setSemesterNumber] = useState("1");
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [credits, setCredits] = useState("0");
  const [isElective, setIsElective] = useState(false);

  const load = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoading(true);
    setError(null);
    try {
      const [sRes, cRes] = await Promise.all([
        client.adminListSubjects({ page, limit, search: search || undefined, collegeSlug: collegeFilter || undefined }),
        client.adminListCourses({ page: 1, limit: 100 }),
      ]);
      setRows(sRes.data);
      setTotal(sRes.meta?.total ?? sRes.data.length);
      setCourses(cRes.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to load subjects.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient, page, search, collegeFilter]);

  useEffect(() => { void load(); }, [load]);

  function openCreate() { setEditing(null); setCourseId(courses[0]?.id ?? ""); setSemesterNumber("1"); setCode(""); setTitle(""); setCredits("0"); setIsElective(false); setModalOpen(true); }
  function openEdit(r: SubjectRecord) { setEditing(r); setCourseId(r.courseId); setSemesterNumber(String(r.semesterNumber)); setCode(r.code); setTitle(r.title); setCredits(r.credits); setIsElective(r.isElective); setModalOpen(true); }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    const client = getApiClient();
    if (!client) return;
    setSaving(true);
    try {
      if (editing) {
        await client.adminUpdateSubject(editing.id, { semesterNumber: Number(semesterNumber), code: code.trim(), title: title.trim(), credits: credits.trim(), isElective });
        showToast("Subject updated.", "success");
      } else {
        await client.adminCreateSubject({ courseId, semesterNumber: Number(semesterNumber), code: code.trim(), title: title.trim(), credits: credits.trim(), isElective });
        showToast("Subject created.", "success");
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Failed to save subject.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    const client = getApiClient();
    if (!client || !deleting) return;
    try {
      await client.adminDeleteSubject(deleting.id);
      showToast("Subject deleted.", "success");
      setDeleting(null);
      await load();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Unable to delete subject.", "error");
      setDeleting(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Subjects"
        description="Manage course-scoped subjects, semester placement, credits, and elective flags. Duplicate codes per course are blocked."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Academic Management", href: "/academic" }, { label: "Subjects" }]}
        actions={<button type="button" onClick={openCreate} disabled={courses.length === 0} className={BTN_PRIMARY}><Plus className="h-4 w-4" aria-hidden="true" />Add Subject</button>}
      />
      <AcademicTabs />

      <FilterBar>
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search subject title or code..." id="sub-search" />
        <select aria-label="Filter by college" value={collegeFilter} onChange={(e) => { setCollegeFilter(e.target.value); setPage(1); }} className="min-h-[44px] rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm">
          <option value="">All Colleges</option>
          {COLLEGE_SLUGS.map((s) => <option key={s} value={s}>{COLLEGE_LABELS[s]}</option>)}
        </select>
      </FilterBar>

      {loading ? <LoadingState label="Loading subjects..." /> : error ? <ErrorState description={error} onRetry={() => void load()} /> : (
        <>
          <DataTable
            rows={rows}
            getRowKey={(r) => r.id}
            caption="Subjects"
            emptyTitle="No subjects configured"
            emptyDescription="Create a course first, then add verified subjects."
            columns={[
              { key: "code", header: "Code", render: (r) => <span className="font-mono-tabular text-xs font-bold">{r.code}</span> },
              { key: "title", header: "Subject", render: (r) => <span className="font-semibold">{r.title}</span> },
              { key: "course", header: "Course", render: (r) => `${r.courseTitle} (Sem ${r.semesterNumber})` },
              { key: "credits", header: "Credits", render: (r) => <span className="font-mono-tabular">{r.credits}</span> },
              { key: "type", header: "Type", render: (r) => <StatusPill active={!r.isElective} trueLabel="Core" falseLabel="Elective" /> },
              { key: "actions", header: "Actions", align: "right", render: (r) => <div className="inline-flex gap-2"><button type="button" onClick={() => openEdit(r)} className={BTN_SECONDARY}><Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit</button><button type="button" onClick={() => setDeleting(r)} className={BTN_DANGER} aria-label={`Delete ${r.title}`}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button></div> },
            ]}
          />
          <MobileDataList
            rows={rows}
            getRowKey={(r) => r.id}
            emptyTitle="No subjects configured"
            emptyDescription="Create a course first, then add subjects."
            renderCard={(r) => (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div><p className="text-sm font-bold">{r.title}</p><p className="font-mono-tabular text-xs text-on-surface-variant">{r.code} · Sem {r.semesterNumber} · {r.credits} cr</p></div>
                  <StatusPill active={!r.isElective} trueLabel="Core" falseLabel="Elective" />
                </div>
                <div className="flex gap-2"><button type="button" onClick={() => openEdit(r)} className={`${BTN_SECONDARY} flex-1`}><Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit</button><button type="button" onClick={() => setDeleting(r)} className={BTN_DANGER}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" />Delete</button></div>
              </div>
            )}
          />
          {total > 0 ? <Pagination page={page} limit={limit} total={total} onPageChange={setPage} /> : null}
        </>
      )}

      <Modal open={modalOpen} title={editing ? "Edit Subject" : "Add Subject"} onClose={() => setModalOpen(false)} footer={<><button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>Cancel</button><button type="submit" form="sub-form" disabled={saving} className={BTN_PRIMARY}>{saving ? "Saving..." : "Save"}</button></>}>
        <form id="sub-form" onSubmit={handleSave} className="space-y-4">
          {!editing ? (
            <FormField id="sub-course" label="Course" required><select id="sub-course" className={INPUT_CLS} value={courseId} onChange={(e) => setCourseId(e.target.value)}>{courses.map((c) => <option key={c.id} value={c.id}>{c.title} ({COLLEGE_LABELS[c.collegeSlug]})</option>)}</select></FormField>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField id="sub-code" label="Code" required><input id="sub-code" className={INPUT_CLS} required maxLength={40} value={code} onChange={(e) => setCode(e.target.value)} /></FormField>
            <FormField id="sub-sem" label="Semester #" required><input id="sub-sem" type="number" min={1} max={20} className={INPUT_CLS} required value={semesterNumber} onChange={(e) => setSemesterNumber(e.target.value)} /></FormField>
            <FormField id="sub-cred" label="Credits" required><input id="sub-cred" className={INPUT_CLS} required value={credits} onChange={(e) => setCredits(e.target.value)} /></FormField>
          </div>
          <FormField id="sub-title" label="Subject Title" required><input id="sub-title" className={INPUT_CLS} required maxLength={180} value={title} onChange={(e) => setTitle(e.target.value)} /></FormField>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium">
            <input type="checkbox" checked={isElective} onChange={(e) => setIsElective(e.target.checked)} className="h-4 w-4 accent-primary" />
            Elective subject
          </label>
        </form>
      </Modal>

      <ConfirmDialog open={Boolean(deleting)} title="Delete Subject" message={`Delete "${deleting?.title}"? Blocked if syllabus documents reference it.`} confirmLabel="Delete" destructive onConfirm={() => void handleDelete()} onCancel={() => setDeleting(null)} />
    </>
  );
}
