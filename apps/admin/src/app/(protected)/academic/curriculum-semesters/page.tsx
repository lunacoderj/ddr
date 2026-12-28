"use client";

import { ApiClientError } from "@ddr/api-client";
import type {
  AcademicDependencySummary,
  CourseAcademicYearRecord,
  CourseCurriculumSemesterRecord,
  DynamicCourseRecord,
} from "@ddr/contracts";
import { Edit3, Plus, Save, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  AcademicTabs,
  BTN_DANGER,
  BTN_PRIMARY,
  BTN_SECONDARY,
  INPUT_CLS,
  TEXTAREA_CLS,
} from "@/components/academic/AcademicShared";
import { DependencyDeleteModal } from "@/components/academic/DependencyDeleteModal";
import { EmptyState, ErrorState, PageHeader, SkeletonGrid } from "@/components/StatusStates";
import { useAdminAuth } from "@/lib/admin-auth-context";

export default function CurriculumSemestersPage() {
  const { getApiClient } = useAdminAuth();
  const [courses, setCourses] = useState<DynamicCourseRecord[]>([]);
  const [years, setYears] = useState<CourseAcademicYearRecord[]>([]);
  const [semesters, setSemesters] = useState<CourseCurriculumSemesterRecord[]>([]);
  const [courseId, setCourseId] = useState("");
  const [academicYearId, setAcademicYearId] = useState("");
  const [semesterNumber, setSemesterNumber] = useState("1");
  const [semesterName, setSemesterName] = useState("");
  const [description, setDescription] = useState("");
  const [displayOrder, setDisplayOrder] = useState("0");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    semester: CourseCurriculumSemesterRecord;
    deps: AcademicDependencySummary;
  } | null>(null);

  const load = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoading(true);
    setError(null);
    try {
      const [cRes, yRes, sRes] = await Promise.all([
        client.listDynamicCourses({ includeArchived: false }),
        client.listCurriculumYears(),
        client.listCurriculumSemesters(),
      ]);
      setCourses(cRes.data);
      setYears(yRes.data);
      setSemesters(sRes.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to load semesters.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient]);

  useEffect(() => {
    void load();
  }, [load]);

  const availableYears = years.filter((y) => !courseId || y.courseId === courseId);

  function resetForm() {
    setEditingId(null);
    setSemesterNumber("1");
    setSemesterName("");
    setDescription("");
    setDisplayOrder("0");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const client = getApiClient();
    if (!client) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (editingId) {
        await client.updateCurriculumSemester(editingId, {
          semesterNumber: Number(semesterNumber),
          semesterName: semesterName.trim(),
          description: description.trim() || null,
          displayOrder: Number(displayOrder) || 0,
        });
        setNotice("Curriculum semester updated.");
      } else {
        await client.createCurriculumSemester({
          courseId,
          academicYearId,
          semesterNumber: Number(semesterNumber),
          semesterName: semesterName.trim(),
          description: description.trim() || null,
          displayOrder: Number(displayOrder) || 0,
        });
        setNotice("Curriculum semester created.");
      }
      resetForm();
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to save semester.");
    } finally {
      setSaving(false);
    }
  }

  async function openDelete(s: CourseCurriculumSemesterRecord) {
    const client = getApiClient();
    if (!client) return;
    try {
      const deps = await client.getCurriculumSemesterDependencies(s.id);
      setDeleteTarget({ semester: s, deps: deps.data });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to check dependencies.");
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const client = getApiClient();
    if (!client) return;
    setSaving(true);
    try {
      await client.deleteCurriculumSemester(deleteTarget.semester.id);
      setNotice("Curriculum semester deleted.");
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Delete failed.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Course Curriculum Semesters"
        description="Optional semester subdivisions nested inside course curriculum years. Courses that follow yearly curricula can skip semesters and assign subjects directly to a year."
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Academic Management", href: "/academic" },
          { label: "Curriculum Semesters" },
        ]}
      />
      <AcademicTabs />

      {notice ? (
        <div className="mb-4 rounded-xl border border-success/40 bg-success-container px-4 py-3 text-xs font-semibold text-on-success-container">
          {notice}
        </div>
      ) : null}
      {error ? <div className="mb-4"><ErrorState description={error} onRetry={() => void load()} /></div> : null}

      <form onSubmit={(e) => void handleSubmit(e)} className="soft-card mb-6 space-y-4 rounded-2xl p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-on-surface">
            {editingId ? "Edit Curriculum Semester" : "Add Curriculum Semester"}
          </h2>
          {editingId ? (
            <button type="button" className={BTN_SECONDARY} onClick={resetForm}>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Cancel Edit
            </button>
          ) : null}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {!editingId ? (
            <>
              <label className="space-y-1">
                <span className="text-xs font-semibold">Course *</span>
                <select required className={INPUT_CLS} value={courseId} onChange={(e) => { setCourseId(e.target.value); setAcademicYearId(""); }}>
                  <option value="">Select course</option>
                  {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold">Curriculum Year *</span>
                <select required className={INPUT_CLS} value={academicYearId} onChange={(e) => setAcademicYearId(e.target.value)}>
                  <option value="">Select year</option>
                  {availableYears.map((y) => <option key={y.id} value={y.id}>Year {y.yearNumber}: {y.yearTitle}</option>)}
                </select>
              </label>
            </>
          ) : null}
          <label className="space-y-1">
            <span className="text-xs font-semibold">Semester Number *</span>
            <input required type="number" min={1} className={INPUT_CLS} value={semesterNumber} onChange={(e) => setSemesterNumber(e.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Semester Name *</span>
            <input required className={INPUT_CLS} value={semesterName} onChange={(e) => setSemesterName(e.target.value)} placeholder="e.g. Semester I" />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Display Order</span>
            <input type="number" min={0} className={INPUT_CLS} value={displayOrder} onChange={(e) => setDisplayOrder(e.target.value)} />
          </label>
        </div>
        <label className="block space-y-1">
          <span className="text-xs font-semibold">Description</span>
          <textarea className={TEXTAREA_CLS} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <div className="flex justify-end">
          <button type="submit" className={BTN_PRIMARY} disabled={saving || (!editingId && (!courseId || !academicYearId))}>
            {editingId ? <Save className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
            {saving ? "Saving..." : editingId ? "Save Changes" : "Add Semester"}
          </button>
        </div>
      </form>

      {loading ? (
        <SkeletonGrid count={3} />
      ) : semesters.length === 0 ? (
        <EmptyState title="No curriculum semesters yet" description="Add optional semester subdivisions under a curriculum year." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {semesters.map((s) => (
            <article key={s.id} className="soft-card flex flex-col justify-between rounded-2xl p-5">
              <div>
                <p className="text-[11px] font-semibold text-primary">
                  {s.courseTitle} · {s.yearTitle}
                </p>
                <h3 className="mt-1 text-base font-bold text-on-surface">
                  Sem {s.semesterNumber}: {s.semesterName}
                </h3>
                {s.description ? <p className="mt-1 text-xs text-on-surface-variant">{s.description}</p> : null}
                <p className="mt-2 text-[11px] text-on-surface-variant">{s.subjectsCount} subject(s)</p>
              </div>
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  className={BTN_SECONDARY}
                  onClick={() => {
                    setEditingId(s.id);
                    setSemesterNumber(String(s.semesterNumber));
                    setSemesterName(s.semesterName);
                    setDescription(s.description ?? "");
                    setDisplayOrder(String(s.displayOrder));
                  }}
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit
                </button>
                <button type="button" className={BTN_DANGER} onClick={() => void openDelete(s)}>
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {deleteTarget ? (
        <DependencyDeleteModal
          title={`Delete "${deleteTarget.semester.semesterName}"?`}
          entityLabel={`${deleteTarget.semester.courseTitle} — ${deleteTarget.semester.yearTitle}`}
          dependencies={deleteTarget.deps}
          loading={saving}
          onConfirmDelete={() => void confirmDelete()}
          onClose={() => setDeleteTarget(null)}
        />
      ) : null}
    </>
  );
}
