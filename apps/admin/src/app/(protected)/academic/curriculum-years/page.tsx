"use client";

import { ApiClientError } from "@ddr/api-client";
import type {
  AcademicDependencySummary,
  CourseAcademicYearRecord,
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

export default function CurriculumYearsPage() {
  const { getApiClient } = useAdminAuth();
  const [courses, setCourses] = useState<DynamicCourseRecord[]>([]);
  const [years, setYears] = useState<CourseAcademicYearRecord[]>([]);
  const [courseFilter, setCourseFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [courseId, setCourseId] = useState("");
  const [yearNumber, setYearNumber] = useState("1");
  const [yearTitle, setYearTitle] = useState("");
  const [description, setDescription] = useState("");
  const [duration, setDuration] = useState("");
  const [displayOrder, setDisplayOrder] = useState("0");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    year: CourseAcademicYearRecord;
    deps: AcademicDependencySummary;
  } | null>(null);

  const load = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoading(true);
    setError(null);
    try {
      const [cRes, yRes] = await Promise.all([
        client.listDynamicCourses({ includeArchived: false }),
        client.listCurriculumYears(courseFilter || undefined),
      ]);
      setCourses(cRes.data);
      setYears(yRes.data);
      if (!courseId && cRes.data[0]) setCourseId(cRes.data[0].id);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to load curriculum years.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient, courseFilter, courseId]);

  useEffect(() => {
    void load();
  }, [load]);

  function resetForm() {
    setEditingId(null);
    setYearNumber("1");
    setYearTitle("");
    setDescription("");
    setDuration("");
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
        await client.updateCurriculumYear(editingId, {
          yearNumber: Number(yearNumber),
          yearTitle: yearTitle.trim(),
          description: description.trim() || null,
          duration: duration.trim() || null,
          displayOrder: Number(displayOrder) || 0,
        });
        setNotice("Curriculum year updated.");
      } else {
        await client.createCurriculumYear({
          courseId,
          yearNumber: Number(yearNumber),
          yearTitle: yearTitle.trim(),
          description: description.trim() || null,
          duration: duration.trim() || null,
          displayOrder: Number(displayOrder) || 0,
        });
        setNotice("Curriculum year created.");
      }
      resetForm();
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to save curriculum year.");
    } finally {
      setSaving(false);
    }
  }

  async function openDelete(y: CourseAcademicYearRecord) {
    const client = getApiClient();
    if (!client) return;
    try {
      const deps = await client.getCurriculumYearDependencies(y.id);
      setDeleteTarget({ year: y, deps: deps.data });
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
      await client.deleteCurriculumYear(deleteTarget.year.id);
      setNotice("Curriculum year deleted.");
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
        title="Course Curriculum Years"
        description="Define flexible per-course academic years (First Year, Second Year, Third Year, Internship Year, etc.) independently from calendar cohort years."
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Academic Management", href: "/academic" },
          { label: "Curriculum Years" },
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
            {editingId ? "Edit Curriculum Year" : "Add Curriculum Year"}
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
            <label className="space-y-1">
              <span className="text-xs font-semibold">Course *</span>
              <select required className={INPUT_CLS} value={courseId} onChange={(e) => setCourseId(e.target.value)}>
                <option value="">Select course</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </label>
          ) : null}
          <label className="space-y-1">
            <span className="text-xs font-semibold">Year Number *</span>
            <input required type="number" min={1} max={20} className={INPUT_CLS} value={yearNumber} onChange={(e) => setYearNumber(e.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Year Title *</span>
            <input required className={INPUT_CLS} value={yearTitle} onChange={(e) => setYearTitle(e.target.value)} placeholder="e.g. First Year" />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Duration</span>
            <input className={INPUT_CLS} value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="e.g. 12 months" />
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
          <button type="submit" className={BTN_PRIMARY} disabled={saving || (!editingId && !courseId)}>
            {editingId ? <Save className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
            {saving ? "Saving..." : editingId ? "Save Changes" : "Add Year"}
          </button>
        </div>
      </form>

      <div className="mb-4">
        <select className={`${INPUT_CLS} max-w-xs`} value={courseFilter} onChange={(e) => setCourseFilter(e.target.value)}>
          <option value="">All Courses</option>
          {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
      </div>

      {loading ? (
        <SkeletonGrid count={3} />
      ) : years.length === 0 ? (
        <EmptyState title="No curriculum years yet" description="Add academic years for a course above." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {years.map((y) => (
            <article key={y.id} className="soft-card flex flex-col justify-between rounded-2xl p-5">
              <div>
                <p className="text-[11px] font-semibold text-primary">{y.courseTitle}</p>
                <h3 className="mt-1 text-base font-bold text-on-surface">
                  Year {y.yearNumber}: {y.yearTitle}
                </h3>
                {y.duration ? <p className="text-xs text-on-surface-variant">{y.duration}</p> : null}
                {y.description ? <p className="mt-2 text-xs text-on-surface-variant">{y.description}</p> : null}
                <p className="mt-2 text-[11px] text-on-surface-variant">
                  {y.semestersCount} semester(s) · {y.subjectsCount} subject(s) · Order {y.displayOrder}
                </p>
              </div>
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  className={BTN_SECONDARY}
                  onClick={() => {
                    setEditingId(y.id);
                    setCourseId(y.courseId);
                    setYearNumber(String(y.yearNumber));
                    setYearTitle(y.yearTitle);
                    setDescription(y.description ?? "");
                    setDuration(y.duration ?? "");
                    setDisplayOrder(String(y.displayOrder));
                  }}
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit
                </button>
                <button type="button" className={BTN_DANGER} onClick={() => void openDelete(y)}>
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
          title={`Delete "${deleteTarget.year.yearTitle}"?`}
          entityLabel={deleteTarget.year.courseTitle}
          dependencies={deleteTarget.deps}
          loading={saving}
          onConfirmDelete={() => void confirmDelete()}
          onClose={() => setDeleteTarget(null)}
        />
      ) : null}
    </>
  );
}
