"use client";

import { ApiClientError } from "@ddr/api-client";
import {
  COLLEGE_LABELS,
  COLLEGE_SLUGS,
  type AcademicProgramRecord,
  type CollegeSlug,
  type CourseRecord,
  type DepartmentRecord,
} from "@ddr/contracts";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { DataTable, MobileDataList, Pagination } from "@/components/DataTable";
import { ConfirmDialog, Modal } from "@/components/Dialogs";
import { FilterBar, FormField, SearchInput } from "@/components/FormControls";
import { ErrorState, LoadingState, PageHeader } from "@/components/StatusStates";
import { useToast } from "@/components/Toast";
import { useAdminAuth } from "@/lib/admin-auth-context";
import {
  AcademicTabs,
  BTN_DANGER,
  BTN_PRIMARY,
  BTN_SECONDARY,
  INPUT_CLS,
  StatusPill,
  TEXTAREA_CLS,
} from "./AcademicShared";

// ============================================================================
// Departments Manager
// ============================================================================

export function DepartmentsManager() {
  const { getApiClient } = useAdminAuth();
  const { showToast } = useToast();

  const [rows, setRows] = useState<DepartmentRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 20;
  const [search, setSearch] = useState("");
  const [collegeFilter, setCollegeFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DepartmentRecord | null>(null);
  const [deleting, setDeleting] = useState<DepartmentRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [collegeSlug, setCollegeSlug] = useState<CollegeSlug>("paramedical");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);

  const load = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoading(true);
    setError(null);
    try {
      const res = await client.adminListDepartments({
        page,
        limit,
        search: search || undefined,
        collegeSlug: collegeFilter || undefined,
      });
      setRows(res.data);
      setTotal(res.meta?.total ?? res.data.length);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to load departments.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient, page, search, collegeFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  function openCreate() {
    setEditing(null);
    setCollegeSlug((collegeFilter as CollegeSlug) || "paramedical");
    setCode("");
    setName("");
    setDescription("");
    setIsActive(true);
    setModalOpen(true);
  }

  function openEdit(r: DepartmentRecord) {
    setEditing(r);
    setCollegeSlug(r.collegeSlug);
    setCode(r.code);
    setName(r.name);
    setDescription(r.description ?? "");
    setIsActive(r.isActive);
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    const client = getApiClient();
    if (!client) return;
    setSaving(true);
    try {
      if (editing) {
        await client.adminUpdateDepartment(editing.id, {
          code: code.trim(),
          name: name.trim(),
          description: description.trim() || undefined,
          isActive,
        });
        showToast("Department updated.", "success");
      } else {
        await client.adminCreateDepartment({
          collegeSlug,
          code: code.trim(),
          name: name.trim(),
          description: description.trim() || undefined,
          isActive,
        });
        showToast("Department created.", "success");
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Failed to save department.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    const client = getApiClient();
    if (!client || !deleting) return;
    try {
      await client.adminDeleteDepartment(deleting.id);
      showToast("Department deleted.", "success");
      setDeleting(null);
      await load();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Unable to delete department.", "error");
      setDeleting(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Departments"
        description="Manage institution-scoped academic departments. Duplicate codes and names within the same college are blocked."
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Academic Management", href: "/academic" },
          { label: "Departments" },
        ]}
        actions={
          <button type="button" onClick={openCreate} className={BTN_PRIMARY}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Department
          </button>
        }
      />
      <AcademicTabs />

      <FilterBar>
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search name or code..." id="dept-search" />
        <select aria-label="Filter by college" value={collegeFilter} onChange={(e) => { setCollegeFilter(e.target.value); setPage(1); }} className="min-h-[44px] rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface">
          <option value="">All Colleges</option>
          {COLLEGE_SLUGS.map((s) => <option key={s} value={s}>{COLLEGE_LABELS[s]}</option>)}
        </select>
      </FilterBar>

      {loading ? <LoadingState label="Loading departments..." /> : error ? <ErrorState description={error} onRetry={() => void load()} /> : (
        <>
          <DataTable
            rows={rows}
            getRowKey={(r) => r.id}
            caption="Departments list"
            emptyTitle="No departments yet"
            emptyDescription="Create departments for Paramedical, Nursing, or Physiotherapy when institutional data is approved."
            columns={[
              { key: "code", header: "Code", render: (r) => <span className="font-mono-tabular text-xs font-bold">{r.code}</span> },
              { key: "name", header: "Department", render: (r) => <span className="font-semibold">{r.name}</span> },
              { key: "college", header: "College", render: (r) => COLLEGE_LABELS[r.collegeSlug] },
              { key: "status", header: "Status", render: (r) => <StatusPill active={r.isActive} trueLabel="Active" falseLabel="Inactive" /> },
              {
                key: "actions",
                header: "Actions",
                align: "right",
                render: (r) => (
                  <div className="inline-flex gap-2">
                    <button type="button" onClick={() => openEdit(r)} className={BTN_SECONDARY}><Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit</button>
                    <button type="button" onClick={() => setDeleting(r)} className={BTN_DANGER} aria-label={`Delete ${r.name}`}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
                  </div>
                ),
              },
            ]}
          />
          <MobileDataList
            rows={rows}
            getRowKey={(r) => r.id}
            emptyTitle="No departments yet"
            emptyDescription="Create departments when approved institutional data is available."
            renderCard={(r) => (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold">{r.name}</p>
                    <p className="font-mono-tabular text-xs text-on-surface-variant">{r.code} · {COLLEGE_LABELS[r.collegeSlug]}</p>
                  </div>
                  <StatusPill active={r.isActive} trueLabel="Active" falseLabel="Inactive" />
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => openEdit(r)} className={`${BTN_SECONDARY} flex-1`}><Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit</button>
                  <button type="button" onClick={() => setDeleting(r)} className={BTN_DANGER}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" />Delete</button>
                </div>
              </div>
            )}
          />
          {total > 0 ? <Pagination page={page} limit={limit} total={total} onPageChange={setPage} /> : null}
        </>
      )}

      <Modal
        open={modalOpen}
        title={editing ? "Edit Department" : "Add Department"}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>Cancel</button>
            <button type="submit" form="dept-form" disabled={saving} className={BTN_PRIMARY}>{saving ? "Saving..." : "Save"}</button>
          </>
        }
      >
        <form id="dept-form" onSubmit={handleSave} className="space-y-4">
          {!editing ? (
            <FormField id="dept-col" label="College" required>
              <select id="dept-col" className={INPUT_CLS} value={collegeSlug} onChange={(e) => setCollegeSlug(e.target.value as CollegeSlug)}>
                {COLLEGE_SLUGS.map((s) => <option key={s} value={s}>{COLLEGE_LABELS[s]}</option>)}
              </select>
            </FormField>
          ) : null}
          <FormField id="dept-code" label="Department Code" required>
            <input id="dept-code" className={INPUT_CLS} required maxLength={32} value={code} onChange={(e) => setCode(e.target.value)} />
          </FormField>
          <FormField id="dept-name" label="Department Name" required>
            <input id="dept-name" className={INPUT_CLS} required maxLength={160} value={name} onChange={(e) => setName(e.target.value)} />
          </FormField>
          <FormField id="dept-desc" label="Description">
            <textarea id="dept-desc" className={TEXTAREA_CLS} value={description} onChange={(e) => setDescription(e.target.value)} />
          </FormField>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="h-4 w-4 accent-primary" />
            Active department
          </label>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete Department"
        message={`Delete "${deleting?.name}"? Deletion is automatically blocked if programs, courses, or faculty reference this department.`}
        confirmLabel="Delete"
        destructive
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleting(null)}
      />
    </>
  );
}

// ============================================================================
// Academic Programs Manager
// ============================================================================

export function ProgramsManager() {
  const { getApiClient } = useAdminAuth();
  const { showToast } = useToast();

  const [rows, setRows] = useState<AcademicProgramRecord[]>([]);
  const [depts, setDepts] = useState<DepartmentRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 20;
  const [search, setSearch] = useState("");
  const [collegeFilter, setCollegeFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AcademicProgramRecord | null>(null);
  const [deleting, setDeleting] = useState<AcademicProgramRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [collegeSlug, setCollegeSlug] = useState<CollegeSlug>("paramedical");
  const [departmentId, setDepartmentId] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [level, setLevel] = useState("");
  const [isPublished, setIsPublished] = useState(false);

  const load = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoading(true);
    setError(null);
    try {
      const [pRes, dRes] = await Promise.all([
        client.adminListPrograms({ page, limit, search: search || undefined, collegeSlug: collegeFilter || undefined }),
        client.adminListDepartments({ page: 1, limit: 100 }),
      ]);
      setRows(pRes.data);
      setTotal(pRes.meta?.total ?? pRes.data.length);
      setDepts(dRes.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to load programs.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient, page, search, collegeFilter]);

  useEffect(() => { void load(); }, [load]);

  const scopedDepts = depts.filter((d) => d.collegeSlug === (editing ? editing.collegeSlug : collegeSlug));

  function openCreate() {
    setEditing(null);
    setCollegeSlug((collegeFilter as CollegeSlug) || "paramedical");
    setDepartmentId("");
    setCode("");
    setName("");
    setLevel("");
    setIsPublished(false);
    setModalOpen(true);
  }

  function openEdit(r: AcademicProgramRecord) {
    setEditing(r);
    setCollegeSlug(r.collegeSlug);
    setDepartmentId(r.departmentId ?? "");
    setCode(r.code);
    setName(r.name);
    setLevel(r.level ?? "");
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
        await client.adminUpdateProgram(editing.id, {
          departmentId: departmentId || null,
          code: code.trim(),
          name: name.trim(),
          level: level.trim() || undefined,
          isPublished,
        });
        showToast("Program updated.", "success");
      } else {
        await client.adminCreateProgram({
          collegeSlug,
          departmentId: departmentId || null,
          code: code.trim(),
          name: name.trim(),
          level: level.trim() || undefined,
          isPublished,
        });
        showToast("Program created.", "success");
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Failed to save program.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    const client = getApiClient();
    if (!client || !deleting) return;
    try {
      await client.adminDeleteProgram(deleting.id);
      showToast("Program deleted.", "success");
      setDeleting(null);
      await load();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Unable to delete program.", "error");
      setDeleting(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Academic Programs"
        description="Manage degree, diploma, and certificate programs scoped to each institution and optional department."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Academic Management", href: "/academic" }, { label: "Programs" }]}
        actions={<button type="button" onClick={openCreate} className={BTN_PRIMARY}><Plus className="h-4 w-4" aria-hidden="true" />Add Program</button>}
      />
      <AcademicTabs />

      <FilterBar>
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search program..." id="prog-search" />
        <select aria-label="Filter by college" value={collegeFilter} onChange={(e) => { setCollegeFilter(e.target.value); setPage(1); }} className="min-h-[44px] rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm">
          <option value="">All Colleges</option>
          {COLLEGE_SLUGS.map((s) => <option key={s} value={s}>{COLLEGE_LABELS[s]}</option>)}
        </select>
      </FilterBar>

      {loading ? <LoadingState label="Loading programs..." /> : error ? <ErrorState description={error} onRetry={() => void load()} /> : (
        <>
          <DataTable
            rows={rows}
            getRowKey={(r) => r.id}
            caption="Academic programs"
            emptyTitle="No academic programs yet"
            emptyDescription="Add verified academic programs for each college when approved."
            columns={[
              { key: "code", header: "Code", render: (r) => <span className="font-mono-tabular text-xs font-bold">{r.code}</span> },
              { key: "name", header: "Program", render: (r) => <span className="font-semibold">{r.name}</span> },
              { key: "college", header: "College", render: (r) => COLLEGE_LABELS[r.collegeSlug] },
              { key: "dept", header: "Department", render: (r) => r.departmentName ?? "—" },
              { key: "status", header: "Status", render: (r) => <StatusPill active={r.isPublished} /> },
              {
                key: "actions",
                header: "Actions",
                align: "right",
                render: (r) => (
                  <div className="inline-flex gap-2">
                    <button type="button" onClick={() => openEdit(r)} className={BTN_SECONDARY}><Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit</button>
                    <button type="button" onClick={() => setDeleting(r)} className={BTN_DANGER} aria-label={`Delete ${r.name}`}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
                  </div>
                ),
              },
            ]}
          />
          <MobileDataList
            rows={rows}
            getRowKey={(r) => r.id}
            emptyTitle="No academic programs yet"
            emptyDescription="Add verified academic programs when available."
            renderCard={(r) => (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold">{r.name}</p>
                    <p className="font-mono-tabular text-xs text-on-surface-variant">{r.code} · {COLLEGE_LABELS[r.collegeSlug]}</p>
                  </div>
                  <StatusPill active={r.isPublished} />
                </div>
                <p className="text-xs text-on-surface-variant">Department: {r.departmentName ?? "Unassigned"}</p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => openEdit(r)} className={`${BTN_SECONDARY} flex-1`}><Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit</button>
                  <button type="button" onClick={() => setDeleting(r)} className={BTN_DANGER}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" />Delete</button>
                </div>
              </div>
            )}
          />
          {total > 0 ? <Pagination page={page} limit={limit} total={total} onPageChange={setPage} /> : null}
        </>
      )}

      <Modal open={modalOpen} title={editing ? "Edit Program" : "Add Program"} onClose={() => setModalOpen(false)} footer={<><button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>Cancel</button><button type="submit" form="prog-form" disabled={saving} className={BTN_PRIMARY}>{saving ? "Saving..." : "Save"}</button></>}>
        <form id="prog-form" onSubmit={handleSave} className="space-y-4">
          {!editing ? (
            <FormField id="prog-col" label="College" required>
              <select id="prog-col" className={INPUT_CLS} value={collegeSlug} onChange={(e) => { setCollegeSlug(e.target.value as CollegeSlug); setDepartmentId(""); }}>
                {COLLEGE_SLUGS.map((s) => <option key={s} value={s}>{COLLEGE_LABELS[s]}</option>)}
              </select>
            </FormField>
          ) : null}
          <FormField id="prog-dept" label="Department (optional)">
            <select id="prog-dept" className={INPUT_CLS} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
              <option value="">None</option>
              {scopedDepts.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.code})</option>)}
            </select>
          </FormField>
          <FormField id="prog-code" label="Program Code" required>
            <input id="prog-code" className={INPUT_CLS} required maxLength={40} value={code} onChange={(e) => setCode(e.target.value)} />
          </FormField>
          <FormField id="prog-name" label="Program Name" required>
            <input id="prog-name" className={INPUT_CLS} required maxLength={180} value={name} onChange={(e) => setName(e.target.value)} />
          </FormField>
          <FormField id="prog-lvl" label="Level (optional)">
            <input id="prog-lvl" className={INPUT_CLS} maxLength={64} value={level} onChange={(e) => setLevel(e.target.value)} placeholder="e.g., Undergraduate / Diploma" />
          </FormField>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium">
            <input type="checkbox" checked={isPublished} onChange={(e) => setIsPublished(e.target.checked)} className="h-4 w-4 accent-primary" />
            Published
          </label>
        </form>
      </Modal>

      <ConfirmDialog open={Boolean(deleting)} title="Delete Academic Program" message={`Delete "${deleting?.name}"? Blocked if courses depend on this program.`} confirmLabel="Delete" destructive onConfirm={() => void handleDelete()} onCancel={() => setDeleting(null)} />
    </>
  );
}

// ============================================================================
// Courses Manager
// ============================================================================

export function CoursesManager() {
  const { getApiClient } = useAdminAuth();
  const { showToast } = useToast();

  const [rows, setRows] = useState<CourseRecord[]>([]);
  const [depts, setDepts] = useState<DepartmentRecord[]>([]);
  const [programs, setPrograms] = useState<AcademicProgramRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 20;
  const [search, setSearch] = useState("");
  const [collegeFilter, setCollegeFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CourseRecord | null>(null);
  const [deleting, setDeleting] = useState<CourseRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [collegeSlug, setCollegeSlug] = useState<CollegeSlug>("paramedical");
  const [departmentId, setDepartmentId] = useState("");
  const [programId, setProgramId] = useState("");
  const [slug, setSlug] = useState("");
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [level, setLevel] = useState("");
  const [durationText, setDurationText] = useState("");
  const [intakeText, setIntakeText] = useState("");
  const [summary, setSummary] = useState("");
  const [isPublished, setIsPublished] = useState(false);

  const load = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoading(true);
    setError(null);
    try {
      const [cRes, dRes, pRes] = await Promise.all([
        client.adminListCourses({ page, limit, search: search || undefined, collegeSlug: collegeFilter || undefined }),
        client.adminListDepartments({ page: 1, limit: 100 }),
        client.adminListPrograms({ page: 1, limit: 100 }),
      ]);
      setRows(cRes.data);
      setTotal(cRes.meta?.total ?? cRes.data.length);
      setDepts(dRes.data);
      setPrograms(pRes.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to load courses.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient, page, search, collegeFilter]);

  useEffect(() => { void load(); }, [load]);

  const activeCollege = editing ? editing.collegeSlug : collegeSlug;
  const scopedDepts = depts.filter((d) => d.collegeSlug === activeCollege);
  const scopedPrograms = programs.filter((p) => p.collegeSlug === activeCollege);

  function openCreate() {
    setEditing(null);
    setCollegeSlug((collegeFilter as CollegeSlug) || "paramedical");
    setDepartmentId("");
    setProgramId("");
    setSlug("");
    setCode("");
    setTitle("");
    setLevel("");
    setDurationText("");
    setIntakeText("");
    setSummary("");
    setIsPublished(false);
    setModalOpen(true);
  }

  function openEdit(r: CourseRecord) {
    setEditing(r);
    setCollegeSlug(r.collegeSlug);
    setDepartmentId(r.departmentId ?? "");
    setProgramId(r.programId ?? "");
    setSlug(r.slug);
    setCode(r.code);
    setTitle(r.title);
    setLevel(r.level ?? "");
    setDurationText(r.durationText ?? "");
    setIntakeText(r.intakeText ?? "");
    setSummary(r.summary ?? "");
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
        await client.adminUpdateCourse(editing.id, {
          departmentId: departmentId || null,
          programId: programId || null,
          slug: slug.trim(),
          code: code.trim(),
          title: title.trim(),
          level: level.trim() || undefined,
          durationText: durationText.trim() || undefined,
          intakeText: intakeText.trim() || undefined,
          summary: summary.trim() || undefined,
          isPublished,
        });
        showToast("Course updated.", "success");
      } else {
        await client.adminCreateCourse({
          collegeSlug,
          departmentId: departmentId || null,
          programId: programId || null,
          slug: slug.trim(),
          code: code.trim(),
          title: title.trim(),
          level: level.trim() || undefined,
          durationText: durationText.trim() || undefined,
          intakeText: intakeText.trim() || undefined,
          summary: summary.trim() || undefined,
          syllabusHighlights: [],
          isPublished,
        });
        showToast("Course created.", "success");
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Failed to save course.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    const client = getApiClient();
    if (!client || !deleting) return;
    try {
      await client.adminDeleteCourse(deleting.id);
      showToast("Course deleted.", "success");
      setDeleting(null);
      await load();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Unable to delete course.", "error");
      setDeleting(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Courses"
        description="Manage verified courses, durations, intake metadata, and publication status. No hardcoded course catalogs are included."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Academic Management", href: "/academic" }, { label: "Courses" }]}
        actions={<button type="button" onClick={openCreate} className={BTN_PRIMARY}><Plus className="h-4 w-4" aria-hidden="true" />Add Course</button>}
      />
      <AcademicTabs />

      <FilterBar>
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search title, code, slug..." id="course-search" />
        <select aria-label="Filter by college" value={collegeFilter} onChange={(e) => { setCollegeFilter(e.target.value); setPage(1); }} className="min-h-[44px] rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm">
          <option value="">All Colleges</option>
          {COLLEGE_SLUGS.map((s) => <option key={s} value={s}>{COLLEGE_LABELS[s]}</option>)}
        </select>
      </FilterBar>

      {loading ? <LoadingState label="Loading courses..." /> : error ? <ErrorState description={error} onRetry={() => void load()} /> : (
        <>
          <DataTable
            rows={rows}
            getRowKey={(r) => r.id}
            caption="Courses list"
            emptyTitle="No courses configured"
            emptyDescription="Add verified courses once supplied by the institution."
            columns={[
              { key: "code", header: "Code", render: (r) => <span className="font-mono-tabular text-xs font-bold">{r.code}</span> },
              { key: "title", header: "Course", render: (r) => <div><p className="font-semibold">{r.title}</p><p className="font-mono-tabular text-xs text-on-surface-variant">{r.slug}</p></div> },
              { key: "college", header: "College", render: (r) => COLLEGE_LABELS[r.collegeSlug] },
              { key: "duration", header: "Duration", render: (r) => r.durationText ?? "—" },
              { key: "status", header: "Status", render: (r) => <StatusPill active={r.isPublished} /> },
              {
                key: "actions",
                header: "Actions",
                align: "right",
                render: (r) => (
                  <div className="inline-flex gap-2">
                    <button type="button" onClick={() => openEdit(r)} className={BTN_SECONDARY}><Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit</button>
                    <button type="button" onClick={() => setDeleting(r)} className={BTN_DANGER} aria-label={`Delete ${r.title}`}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
                  </div>
                ),
              },
            ]}
          />
          <MobileDataList
            rows={rows}
            getRowKey={(r) => r.id}
            emptyTitle="No courses configured"
            emptyDescription="Add verified courses once supplied."
            renderCard={(r) => (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold">{r.title}</p>
                    <p className="font-mono-tabular text-xs text-on-surface-variant">{r.code} · {COLLEGE_LABELS[r.collegeSlug]}</p>
                  </div>
                  <StatusPill active={r.isPublished} />
                </div>
                <p className="text-xs text-on-surface-variant">Duration: {r.durationText ?? "Not set"}</p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => openEdit(r)} className={`${BTN_SECONDARY} flex-1`}><Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit</button>
                  <button type="button" onClick={() => setDeleting(r)} className={BTN_DANGER}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" />Delete</button>
                </div>
              </div>
            )}
          />
          {total > 0 ? <Pagination page={page} limit={limit} total={total} onPageChange={setPage} /> : null}
        </>
      )}

      <Modal open={modalOpen} title={editing ? "Edit Course" : "Add Course"} onClose={() => setModalOpen(false)} footer={<><button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>Cancel</button><button type="submit" form="course-form" disabled={saving} className={BTN_PRIMARY}>{saving ? "Saving..." : "Save"}</button></>}>
        <form id="course-form" onSubmit={handleSave} className="space-y-4">
          {!editing ? (
            <FormField id="course-col" label="College" required>
              <select id="course-col" className={INPUT_CLS} value={collegeSlug} onChange={(e) => { setCollegeSlug(e.target.value as CollegeSlug); setDepartmentId(""); setProgramId(""); }}>
                {COLLEGE_SLUGS.map((s) => <option key={s} value={s}>{COLLEGE_LABELS[s]}</option>)}
              </select>
            </FormField>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="course-dept" label="Department (optional)">
              <select id="course-dept" className={INPUT_CLS} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                <option value="">None</option>
                {scopedDepts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </FormField>
            <FormField id="course-prog" label="Program (optional)">
              <select id="course-prog" className={INPUT_CLS} value={programId} onChange={(e) => setProgramId(e.target.value)}>
                <option value="">None</option>
                {scopedPrograms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="course-code" label="Course Code" required>
              <input id="course-code" className={INPUT_CLS} required maxLength={40} value={code} onChange={(e) => setCode(e.target.value)} />
            </FormField>
            <FormField id="course-slug" label="URL Slug" required hint="Lowercase letters, digits, hyphens">
              <input id="course-slug" className={INPUT_CLS} required pattern="^[a-z0-9][a-z0-9-]{0,119}$" value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} />
            </FormField>
          </div>
          <FormField id="course-title" label="Course Title" required>
            <input id="course-title" className={INPUT_CLS} required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField id="course-lvl" label="Level">
              <input id="course-lvl" className={INPUT_CLS} value={level} onChange={(e) => setLevel(e.target.value)} />
            </FormField>
            <FormField id="course-dur" label="Duration">
              <input id="course-dur" className={INPUT_CLS} value={durationText} onChange={(e) => setDurationText(e.target.value)} />
            </FormField>
            <FormField id="course-int" label="Intake">
              <input id="course-int" className={INPUT_CLS} value={intakeText} onChange={(e) => setIntakeText(e.target.value)} />
            </FormField>
          </div>
          <FormField id="course-sum" label="Summary">
            <textarea id="course-sum" className={TEXTAREA_CLS} value={summary} onChange={(e) => setSummary(e.target.value)} />
          </FormField>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium">
            <input type="checkbox" checked={isPublished} onChange={(e) => setIsPublished(e.target.checked)} className="h-4 w-4 accent-primary" />
            Published on public site
          </label>
        </form>
      </Modal>

      <ConfirmDialog open={Boolean(deleting)} title="Delete Course" message={`Delete "${deleting?.title}"? Automatically blocked if semesters, subjects, classes, syllabus docs, or student records depend on it.`} confirmLabel="Delete" destructive onConfirm={() => void handleDelete()} onCancel={() => setDeleting(null)} />
    </>
  );
}
