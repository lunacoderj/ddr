"use client";

import { ApiClientError } from "@ddr/api-client";
import {
  COLLEGE_LABELS,
  COLLEGE_SLUGS,
  type AcademicYearRecord,
  type ClassRecord,
  type CollegeSlug,
  type CourseRecord,
  type SectionRecord,
  type SemesterRecord,
  type SubjectRecord,
  type SyllabusDocumentRecord,
} from "@ddr/contracts";
import { HardDrive, Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { DataTable, MobileDataList, Pagination } from "@/components/DataTable";
import { ConfirmDialog, Modal } from "@/components/Dialogs";
import { FilterBar, FormField, SearchInput } from "@/components/FormControls";
import { ErrorState, LoadingState, PageHeader } from "@/components/StatusStates";
import { useToast } from "@/components/Toast";
import { useAdminAuth } from "@/lib/admin-auth-context";
import { AcademicTabs, BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, INPUT_CLS, StatusPill } from "./AcademicShared";

// ============================================================================
// Classes Manager
// ============================================================================

export function ClassesManager() {
  const { getApiClient } = useAdminAuth();
  const { showToast } = useToast();

  const [rows, setRows] = useState<ClassRecord[]>([]);
  const [courses, setCourses] = useState<CourseRecord[]>([]);
  const [years, setYears] = useState<AcademicYearRecord[]>([]);
  const [semesters, setSemesters] = useState<SemesterRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 20;
  const [search, setSearch] = useState("");
  const [collegeFilter, setCollegeFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ClassRecord | null>(null);
  const [deleting, setDeleting] = useState<ClassRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [collegeSlug, setCollegeSlug] = useState<CollegeSlug>("paramedical");
  const [courseId, setCourseId] = useState("");
  const [academicYearId, setAcademicYearId] = useState("");
  const [semesterId, setSemesterId] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");

  const load = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoading(true);
    setError(null);
    try {
      const [clsRes, cRes, yRes, sRes] = await Promise.all([
        client.adminListClasses({ page, limit, search: search || undefined, collegeSlug: collegeFilter || undefined }),
        client.adminListCourses({ page: 1, limit: 100 }),
        client.adminListAcademicYears({ page: 1, limit: 100 }),
        client.adminListSemesters({ page: 1, limit: 100 }),
      ]);
      setRows(clsRes.data);
      setTotal(clsRes.meta?.total ?? clsRes.data.length);
      setCourses(cRes.data);
      setYears(yRes.data);
      setSemesters(sRes.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to load classes.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient, page, search, collegeFilter]);

  useEffect(() => { void load(); }, [load]);

  const scopedCourses = courses.filter((c) => c.collegeSlug === collegeSlug);
  const scopedSemesters = semesters.filter((s) => s.courseId === (editing ? editing.courseId : courseId) && s.academicYearId === (editing ? editing.academicYearId : academicYearId));

  function openCreate() {
    const slug = (collegeFilter as CollegeSlug) || "paramedical";
    setEditing(null);
    setCollegeSlug(slug);
    setCourseId(courses.find((c) => c.collegeSlug === slug)?.id ?? "");
    setAcademicYearId(years[0]?.id ?? "");
    setSemesterId("");
    setCode("");
    setName("");
    setModalOpen(true);
  }

  function openEdit(r: ClassRecord) {
    setEditing(r);
    setCollegeSlug(r.collegeSlug);
    setCourseId(r.courseId);
    setAcademicYearId(r.academicYearId);
    setSemesterId(r.semesterId ?? "");
    setCode(r.code);
    setName(r.name);
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    const client = getApiClient();
    if (!client) return;
    setSaving(true);
    try {
      if (editing) {
        await client.adminUpdateClass(editing.id, { semesterId: semesterId || null, code: code.trim(), name: name.trim() });
        showToast("Class updated.", "success");
      } else {
        await client.adminCreateClass({ collegeSlug, courseId, academicYearId, semesterId: semesterId || null, code: code.trim(), name: name.trim() });
        showToast("Class created.", "success");
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Failed to save class.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    const client = getApiClient();
    if (!client || !deleting) return;
    try {
      await client.adminDeleteClass(deleting.id);
      showToast("Class deleted.", "success");
      setDeleting(null);
      await load();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Unable to delete class.", "error");
      setDeleting(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Classes"
        description="Manage classes linked strictly to matching college, course, academic year, and optional semester."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Academic Management", href: "/academic" }, { label: "Classes" }]}
        actions={<button type="button" onClick={openCreate} disabled={courses.length === 0 || years.length === 0} className={BTN_PRIMARY}><Plus className="h-4 w-4" aria-hidden="true" />Add Class</button>}
      />
      <AcademicTabs />

      <FilterBar>
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search class name or code..." id="cls-search" />
        <select aria-label="Filter by college" value={collegeFilter} onChange={(e) => { setCollegeFilter(e.target.value); setPage(1); }} className="min-h-[44px] rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm">
          <option value="">All Colleges</option>
          {COLLEGE_SLUGS.map((s) => <option key={s} value={s}>{COLLEGE_LABELS[s]}</option>)}
        </select>
      </FilterBar>

      {loading ? <LoadingState label="Loading classes..." /> : error ? <ErrorState description={error} onRetry={() => void load()} /> : (
        <>
          <DataTable
            rows={rows}
            getRowKey={(r) => r.id}
            caption="Classes"
            emptyTitle="No classes configured"
            emptyDescription="Create a course and academic year before adding classes."
            columns={[
              { key: "code", header: "Code", render: (r) => <span className="font-mono-tabular text-xs font-bold">{r.code}</span> },
              { key: "name", header: "Class", render: (r) => <span className="font-semibold">{r.name}</span> },
              { key: "course", header: "Course", render: (r) => `${r.courseTitle} (${COLLEGE_LABELS[r.collegeSlug]})` },
              { key: "year", header: "Year", render: (r) => <span className="font-mono-tabular text-xs">{r.academicYearLabel}</span> },
              { key: "sections", header: "Sections", render: (r) => <span className="font-mono-tabular">{r.sectionsCount}</span> },
              { key: "actions", header: "Actions", align: "right", render: (r) => <div className="inline-flex gap-2"><button type="button" onClick={() => openEdit(r)} className={BTN_SECONDARY}><Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit</button><button type="button" onClick={() => setDeleting(r)} className={BTN_DANGER} aria-label={`Delete ${r.name}`}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button></div> },
            ]}
          />
          <MobileDataList
            rows={rows}
            getRowKey={(r) => r.id}
            emptyTitle="No classes configured"
            emptyDescription="Create a course and academic year first."
            renderCard={(r) => (
              <div className="space-y-3">
                <div><p className="text-sm font-bold">{r.name} ({r.code})</p><p className="text-xs text-on-surface-variant">{r.courseTitle} · {r.academicYearLabel} · {r.sectionsCount} sections</p></div>
                <div className="flex gap-2"><button type="button" onClick={() => openEdit(r)} className={`${BTN_SECONDARY} flex-1`}><Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit</button><button type="button" onClick={() => setDeleting(r)} className={BTN_DANGER}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" />Delete</button></div>
              </div>
            )}
          />
          {total > 0 ? <Pagination page={page} limit={limit} total={total} onPageChange={setPage} /> : null}
        </>
      )}

      <Modal open={modalOpen} title={editing ? "Edit Class" : "Add Class"} onClose={() => setModalOpen(false)} footer={<><button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>Cancel</button><button type="submit" form="cls-form" disabled={saving} className={BTN_PRIMARY}>{saving ? "Saving..." : "Save"}</button></>}>
        <form id="cls-form" onSubmit={handleSave} className="space-y-4">
          {!editing ? (
            <>
              <FormField id="cls-col" label="College" required><select id="cls-col" className={INPUT_CLS} value={collegeSlug} onChange={(e) => { const next = e.target.value as CollegeSlug; setCollegeSlug(next); setCourseId(courses.find((c) => c.collegeSlug === next)?.id ?? ""); setSemesterId(""); }}>{COLLEGE_SLUGS.map((s) => <option key={s} value={s}>{COLLEGE_LABELS[s]}</option>)}</select></FormField>
              <FormField id="cls-course" label="Course" required><select id="cls-course" className={INPUT_CLS} value={courseId} onChange={(e) => { setCourseId(e.target.value); setSemesterId(""); }}>{scopedCourses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></FormField>
              <FormField id="cls-yr" label="Academic Year" required><select id="cls-yr" className={INPUT_CLS} value={academicYearId} onChange={(e) => { setAcademicYearId(e.target.value); setSemesterId(""); }}>{years.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}</select></FormField>
            </>
          ) : null}
          <FormField id="cls-sem" label="Semester (optional)"><select id="cls-sem" className={INPUT_CLS} value={semesterId} onChange={(e) => setSemesterId(e.target.value)}><option value="">None</option>{scopedSemesters.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></FormField>
          <FormField id="cls-code" label="Class Code" required><input id="cls-code" className={INPUT_CLS} required maxLength={40} value={code} onChange={(e) => setCode(e.target.value)} /></FormField>
          <FormField id="cls-name" label="Class Name" required><input id="cls-name" className={INPUT_CLS} required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></FormField>
        </form>
      </Modal>

      <ConfirmDialog open={Boolean(deleting)} title="Delete Class" message={`Delete "${deleting?.name}"? Blocked if sections depend on this class.`} confirmLabel="Delete" destructive onConfirm={() => void handleDelete()} onCancel={() => setDeleting(null)} />
    </>
  );
}

// ============================================================================
// Sections Manager
// ============================================================================

export function SectionsManager() {
  const { getApiClient } = useAdminAuth();
  const { showToast } = useToast();

  const [rows, setRows] = useState<SectionRecord[]>([]);
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 20;
  const [search, setSearch] = useState("");
  const [collegeFilter, setCollegeFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SectionRecord | null>(null);
  const [deleting, setDeleting] = useState<SectionRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [classId, setClassId] = useState("");
  const [label, setLabel] = useState("");
  const [capacity, setCapacity] = useState("");

  const load = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoading(true);
    setError(null);
    try {
      const [sRes, cRes] = await Promise.all([
        client.adminListSections({ page, limit, search: search || undefined, collegeSlug: collegeFilter || undefined }),
        client.adminListClasses({ page: 1, limit: 100 }),
      ]);
      setRows(sRes.data);
      setTotal(sRes.meta?.total ?? sRes.data.length);
      setClasses(cRes.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to load sections.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient, page, search, collegeFilter]);

  useEffect(() => { void load(); }, [load]);

  function openCreate() { setEditing(null); setClassId(classes[0]?.id ?? ""); setLabel(""); setCapacity(""); setModalOpen(true); }
  function openEdit(r: SectionRecord) { setEditing(r); setClassId(r.classId); setLabel(r.label); setCapacity(r.capacity ? String(r.capacity) : ""); setModalOpen(true); }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    const client = getApiClient();
    if (!client) return;
    setSaving(true);
    try {
      if (editing) {
        await client.adminUpdateSection(editing.id, { label: label.trim(), capacity: capacity.trim() ? Number(capacity) : null });
        showToast("Section updated.", "success");
      } else {
        await client.adminCreateSection({ classId, label: label.trim(), capacity: capacity.trim() ? Number(capacity) : null });
        showToast("Section created.", "success");
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Failed to save section.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    const client = getApiClient();
    if (!client || !deleting) return;
    try {
      await client.adminDeleteSection(deleting.id);
      showToast("Section deleted.", "success");
      setDeleting(null);
      await load();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Unable to delete section.", "error");
      setDeleting(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Sections"
        description="Manage sections within classes. Duplicate section labels per class are blocked."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Academic Management", href: "/academic" }, { label: "Sections" }]}
        actions={<button type="button" onClick={openCreate} disabled={classes.length === 0} className={BTN_PRIMARY}><Plus className="h-4 w-4" aria-hidden="true" />Add Section</button>}
      />
      <AcademicTabs />

      <FilterBar>
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search section label..." id="sec-search" />
        <select aria-label="Filter by college" value={collegeFilter} onChange={(e) => { setCollegeFilter(e.target.value); setPage(1); }} className="min-h-[44px] rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm">
          <option value="">All Colleges</option>
          {COLLEGE_SLUGS.map((s) => <option key={s} value={s}>{COLLEGE_LABELS[s]}</option>)}
        </select>
      </FilterBar>

      {loading ? <LoadingState label="Loading sections..." /> : error ? <ErrorState description={error} onRetry={() => void load()} /> : (
        <>
          <DataTable
            rows={rows}
            getRowKey={(r) => r.id}
            caption="Sections"
            emptyTitle="No sections configured"
            emptyDescription="Create a class first, then add sections."
            columns={[
              { key: "label", header: "Section", render: (r) => <span className="font-mono-tabular font-bold">{r.label}</span> },
              { key: "class", header: "Class", render: (r) => `${r.className} (${r.classCode})` },
              { key: "college", header: "College", render: (r) => COLLEGE_LABELS[r.collegeSlug] },
              { key: "cap", header: "Capacity", render: (r) => <span className="font-mono-tabular">{r.capacity ?? "—"}</span> },
              { key: "actions", header: "Actions", align: "right", render: (r) => <div className="inline-flex gap-2"><button type="button" onClick={() => openEdit(r)} className={BTN_SECONDARY}><Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit</button><button type="button" onClick={() => setDeleting(r)} className={BTN_DANGER} aria-label={`Delete ${r.label}`}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button></div> },
            ]}
          />
          <MobileDataList
            rows={rows}
            getRowKey={(r) => r.id}
            emptyTitle="No sections configured"
            emptyDescription="Create a class first."
            renderCard={(r) => (
              <div className="space-y-3">
                <div><p className="text-sm font-bold">Section {r.label}</p><p className="text-xs text-on-surface-variant">{r.className} · {COLLEGE_LABELS[r.collegeSlug]} · Cap: {r.capacity ?? "—"}</p></div>
                <div className="flex gap-2"><button type="button" onClick={() => openEdit(r)} className={`${BTN_SECONDARY} flex-1`}><Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit</button><button type="button" onClick={() => setDeleting(r)} className={BTN_DANGER}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" />Delete</button></div>
              </div>
            )}
          />
          {total > 0 ? <Pagination page={page} limit={limit} total={total} onPageChange={setPage} /> : null}
        </>
      )}

      <Modal open={modalOpen} title={editing ? "Edit Section" : "Add Section"} onClose={() => setModalOpen(false)} footer={<><button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>Cancel</button><button type="submit" form="sec-form" disabled={saving} className={BTN_PRIMARY}>{saving ? "Saving..." : "Save"}</button></>}>
        <form id="sec-form" onSubmit={handleSave} className="space-y-4">
          {!editing ? (
            <FormField id="sec-cls" label="Class" required><select id="sec-cls" className={INPUT_CLS} value={classId} onChange={(e) => setClassId(e.target.value)}>{classes.map((c) => <option key={c.id} value={c.id}>{c.name} ({COLLEGE_LABELS[c.collegeSlug]} · {c.academicYearLabel})</option>)}</select></FormField>
          ) : null}
          <FormField id="sec-lbl" label="Section Label" required><input id="sec-lbl" className={INPUT_CLS} required maxLength={32} value={label} onChange={(e) => setLabel(e.target.value)} /></FormField>
          <FormField id="sec-cap" label="Capacity (optional)"><input id="sec-cap" type="number" min={1} max={1000} className={INPUT_CLS} value={capacity} onChange={(e) => setCapacity(e.target.value)} /></FormField>
        </form>
      </Modal>

      <ConfirmDialog open={Boolean(deleting)} title="Delete Section" message={`Delete Section "${deleting?.label}"? Blocked if student enrollments reference it.`} confirmLabel="Delete" destructive onConfirm={() => void handleDelete()} onCancel={() => setDeleting(null)} />
    </>
  );
}

// ============================================================================
// Syllabus Documents Manager (Metadata & Storage Boundary Only)
// ============================================================================

export function SyllabusDocumentsManager() {
  const { getApiClient } = useAdminAuth();
  const { showToast } = useToast();

  const [rows, setRows] = useState<SyllabusDocumentRecord[]>([]);
  const [courses, setCourses] = useState<CourseRecord[]>([]);
  const [semesters, setSemesters] = useState<SemesterRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 20;
  const [search, setSearch] = useState("");
  const [collegeFilter, setCollegeFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SyllabusDocumentRecord | null>(null);
  const [deleting, setDeleting] = useState<SyllabusDocumentRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [courseId, setCourseId] = useState("");
  const [semesterId, setSemesterId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [title, setTitle] = useState("");
  const [storageKey, setStorageKey] = useState("");
  const [mimeType, setMimeType] = useState("application/pdf");
  const [isPublished, setIsPublished] = useState(false);

  const load = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoading(true);
    setError(null);
    try {
      const [dRes, cRes, semRes, subRes] = await Promise.all([
        client.adminListSyllabusDocuments({ page, limit, search: search || undefined, collegeSlug: collegeFilter || undefined }),
        client.adminListCourses({ page: 1, limit: 100 }),
        client.adminListSemesters({ page: 1, limit: 100 }),
        client.adminListSubjects({ page: 1, limit: 100 }),
      ]);
      setRows(dRes.data);
      setTotal(dRes.meta?.total ?? dRes.data.length);
      setCourses(cRes.data);
      setSemesters(semRes.data);
      setSubjects(subRes.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to load syllabus documents.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient, page, search, collegeFilter]);

  useEffect(() => { void load(); }, [load]);

  const activeCourseId = editing ? editing.courseId : courseId;
  const scopedSemesters = semesters.filter((s) => s.courseId === activeCourseId);
  const scopedSubjects = subjects.filter((s) => s.courseId === activeCourseId);

  function openCreate() {
    setEditing(null);
    setCourseId(courses[0]?.id ?? "");
    setSemesterId("");
    setSubjectId("");
    setTitle("");
    setStorageKey("");
    setMimeType("application/pdf");
    setIsPublished(false);
    setModalOpen(true);
  }

  function openEdit(r: SyllabusDocumentRecord) {
    setEditing(r);
    setCourseId(r.courseId);
    setSemesterId(r.semesterId ?? "");
    setSubjectId(r.subjectId ?? "");
    setTitle(r.title);
    setStorageKey(r.storageKey);
    setMimeType(r.mimeType);
    setIsPublished(r.isPublished);
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    const client = getApiClient();
    if (!client) return;
    setSaving(true);
    try {
      if (editing) {
        await client.adminUpdateSyllabusDocument(editing.id, {
          semesterId: semesterId || null,
          subjectId: subjectId || null,
          title: title.trim(),
          storageKey: storageKey.trim(),
          mimeType: mimeType.trim(),
          isPublished,
        });
        showToast("Syllabus metadata updated.", "success");
      } else {
        await client.adminCreateSyllabusDocument({
          courseId,
          semesterId: semesterId || null,
          subjectId: subjectId || null,
          title: title.trim(),
          storageKey: storageKey.trim(),
          mimeType: mimeType.trim(),
          fileSizeBytes: 0,
          isPublished,
        });
        showToast("Syllabus metadata saved (file upload not linked).", "success");
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Failed to save syllabus metadata.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    const client = getApiClient();
    if (!client || !deleting) return;
    try {
      await client.adminDeleteSyllabusDocument(deleting.id);
      showToast("Syllabus metadata deleted.", "success");
      setDeleting(null);
      await load();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Unable to delete syllabus metadata.", "error");
      setDeleting(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Syllabus Documents"
        description="Manage syllabus document metadata and storage key references. Real binary file uploads require Cloudflare R2 or approved storage."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Academic Management", href: "/academic" }, { label: "Syllabus" }]}
        actions={<button type="button" onClick={openCreate} disabled={courses.length === 0} className={BTN_PRIMARY}><Plus className="h-4 w-4" aria-hidden="true" />Add Metadata</button>}
      />
      <AcademicTabs />

      <div role="status" className="soft-inset mb-4 flex items-start gap-3 rounded-2xl p-4 text-xs text-on-surface-variant">
        <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <p>
          <strong className="text-on-surface">Storage Integration Boundary:</strong> Only metadata and
          storage references are stored here. No files are uploaded or fabricated until Cloudflare R2
          storage is provisioned.
        </p>
      </div>

      <FilterBar>
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search syllabus title..." id="syl-search" />
        <select aria-label="Filter by college" value={collegeFilter} onChange={(e) => { setCollegeFilter(e.target.value); setPage(1); }} className="min-h-[44px] rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm">
          <option value="">All Colleges</option>
          {COLLEGE_SLUGS.map((s) => <option key={s} value={s}>{COLLEGE_LABELS[s]}</option>)}
        </select>
      </FilterBar>

      {loading ? <LoadingState label="Loading syllabus records..." /> : error ? <ErrorState description={error} onRetry={() => void load()} /> : (
        <>
          <DataTable
            rows={rows}
            getRowKey={(r) => r.id}
            caption="Syllabus documents metadata"
            emptyTitle="No syllabus records yet"
            emptyDescription="Add syllabus metadata linked to an existing course when ready."
            columns={[
              { key: "title", header: "Title", render: (r) => <div><p className="font-semibold">{r.title}</p><p className="font-mono-tabular text-xs text-on-surface-variant">{r.storageKey}</p></div> },
              { key: "course", header: "Course", render: (r) => r.courseTitle },
              { key: "scope", header: "Semester / Subject", render: (r) => `${r.semesterLabel ?? "—"} / ${r.subjectTitle ?? "—"}` },
              { key: "status", header: "Status", render: (r) => <StatusPill active={r.isPublished} /> },
              { key: "actions", header: "Actions", align: "right", render: (r) => <div className="inline-flex gap-2"><button type="button" onClick={() => openEdit(r)} className={BTN_SECONDARY}><Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit</button><button type="button" onClick={() => setDeleting(r)} className={BTN_DANGER} aria-label={`Delete ${r.title}`}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button></div> },
            ]}
          />
          <MobileDataList
            rows={rows}
            getRowKey={(r) => r.id}
            emptyTitle="No syllabus records yet"
            emptyDescription="Add syllabus metadata when ready."
            renderCard={(r) => (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div><p className="text-sm font-bold">{r.title}</p><p className="font-mono-tabular text-xs text-on-surface-variant">{r.courseTitle}</p></div>
                  <StatusPill active={r.isPublished} />
                </div>
                <p className="font-mono-tabular text-[11px] text-on-surface-variant break-all">{r.storageKey}</p>
                <div className="flex gap-2"><button type="button" onClick={() => openEdit(r)} className={`${BTN_SECONDARY} flex-1`}><Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit</button><button type="button" onClick={() => setDeleting(r)} className={BTN_DANGER}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" />Delete</button></div>
              </div>
            )}
          />
          {total > 0 ? <Pagination page={page} limit={limit} total={total} onPageChange={setPage} /> : null}
        </>
      )}

      <Modal open={modalOpen} title={editing ? "Edit Syllabus Metadata" : "Add Syllabus Metadata"} description="Binary uploads are not connected yet; enter a planned storage key reference only." onClose={() => setModalOpen(false)} footer={<><button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>Cancel</button><button type="submit" form="syl-form" disabled={saving} className={BTN_PRIMARY}>{saving ? "Saving..." : "Save"}</button></>}>
        <form id="syl-form" onSubmit={handleSave} className="space-y-4">
          {!editing ? (
            <FormField id="syl-course" label="Course" required><select id="syl-course" className={INPUT_CLS} value={courseId} onChange={(e) => { setCourseId(e.target.value); setSemesterId(""); setSubjectId(""); }}>{courses.map((c) => <option key={c.id} value={c.id}>{c.title} ({COLLEGE_LABELS[c.collegeSlug]})</option>)}</select></FormField>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="syl-sem" label="Semester (optional)"><select id="syl-sem" className={INPUT_CLS} value={semesterId} onChange={(e) => setSemesterId(e.target.value)}><option value="">None</option>{scopedSemesters.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></FormField>
            <FormField id="syl-sub" label="Subject (optional)"><select id="syl-sub" className={INPUT_CLS} value={subjectId} onChange={(e) => setSubjectId(e.target.value)}><option value="">None</option>{scopedSubjects.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></FormField>
          </div>
          <FormField id="syl-title" label="Document Title" required><input id="syl-title" className={INPUT_CLS} required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} /></FormField>
          <FormField id="syl-key" label="Storage Key Reference" required hint="e.g., syllabi/course/file.pdf (not uploaded yet)"><input id="syl-key" className={INPUT_CLS} required maxLength={500} value={storageKey} onChange={(e) => setStorageKey(e.target.value)} /></FormField>
          <FormField id="syl-mime" label="MIME Type" required><input id="syl-mime" className={INPUT_CLS} required maxLength={120} value={mimeType} onChange={(e) => setMimeType(e.target.value)} /></FormField>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium">
            <input type="checkbox" checked={isPublished} onChange={(e) => setIsPublished(e.target.checked)} className="h-4 w-4 accent-primary" />
            Mark metadata as published
          </label>
        </form>
      </Modal>

      <ConfirmDialog open={Boolean(deleting)} title="Delete Syllabus Metadata" message={`Delete metadata record "${deleting?.title}"?`} confirmLabel="Delete" destructive onConfirm={() => void handleDelete()} onCancel={() => setDeleting(null)} />
    </>
  );
}
