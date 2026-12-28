"use client";

import { ApiClientError } from "@ddr/api-client";
import type {
  CourseAcademicYearRecord,
  CourseTrainingRecord,
  CourseTrainingType,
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
import { EmptyState, ErrorState, PageHeader, SkeletonGrid } from "@/components/StatusStates";
import { useAdminAuth } from "@/lib/admin-auth-context";

const TRAINING_TYPES: CourseTrainingType[] = [
  "Laboratory",
  "Clinical",
  "Hospital",
  "Practical",
  "Field Training",
  "Community Training",
  "Industrial Training",
  "Internship",
  "Other",
];

export default function CourseTrainingPage() {
  const { getApiClient } = useAdminAuth();
  const [courses, setCourses] = useState<DynamicCourseRecord[]>([]);
  const [years, setYears] = useState<CourseAcademicYearRecord[]>([]);
  const [items, setItems] = useState<CourseTrainingRecord[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [courseId, setCourseId] = useState("");
  const [yearId, setYearId] = useState("");
  const [trainingTitle, setTrainingTitle] = useState("");
  const [trainingType, setTrainingType] = useState<CourseTrainingType>("Clinical");
  const [trainingDescription, setTrainingDescription] = useState("");
  const [learningObjectives, setLearningObjectives] = useState("");
  const [trainingLocation, setTrainingLocation] = useState("");
  const [duration, setDuration] = useState("");
  const [assessmentMethod, setAssessmentMethod] = useState("");
  const [displayOrder, setDisplayOrder] = useState("0");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoading(true);
    setError(null);
    try {
      const [cRes, yRes, tRes] = await Promise.all([
        client.listDynamicCourses({ includeArchived: false }),
        client.listCurriculumYears(),
        client.listCourseTraining(),
      ]);
      setCourses(cRes.data);
      setYears(yRes.data);
      setItems(tRes.data);
      if (!courseId && cRes.data[0]) setCourseId(cRes.data[0].id);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to load training records.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient, courseId]);

  useEffect(() => {
    void load();
  }, [load]);

  function resetForm() {
    setEditingId(null);
    setYearId("");
    setTrainingTitle("");
    setTrainingType("Clinical");
    setTrainingDescription("");
    setLearningObjectives("");
    setTrainingLocation("");
    setDuration("");
    setAssessmentMethod("");
    setDisplayOrder("0");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const client = getApiClient();
    if (!client) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    const payload = {
      courseAcademicYearId: yearId || null,
      trainingTitle: trainingTitle.trim(),
      trainingType,
      trainingDescription: trainingDescription.trim() || null,
      learningObjectives: learningObjectives.trim() || null,
      trainingLocation: trainingLocation.trim() || null,
      duration: duration.trim() || null,
      assessmentMethod: assessmentMethod.trim() || null,
      displayOrder: Number(displayOrder) || 0,
    };
    try {
      if (editingId) {
        await client.updateCourseTraining(editingId, payload);
        setNotice("Training record updated.");
      } else {
        await client.createCourseTraining({ ...payload, courseId });
        setNotice("Training record created.");
      }
      resetForm();
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to save training record.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    const client = getApiClient();
    if (!client) return;
    try {
      await client.deleteCourseTraining(id);
      setNotice("Training record deleted.");
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Delete failed.");
    }
  }

  return (
    <>
      <PageHeader
        title="Training & Internship Management"
        description="Manage laboratory, clinical, hospital, practical, field, community, and internship modules per course."
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Academic Management", href: "/academic" },
          { label: "Training & Internship" },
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
            {editingId ? "Edit Training Record" : "Add Training / Internship Module"}
          </h2>
          {editingId ? (
            <button type="button" className={BTN_SECONDARY} onClick={resetForm}>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Cancel Edit
            </button>
          ) : null}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {!editingId ? (
            <label className="space-y-1">
              <span className="text-xs font-semibold">Course *</span>
              <select required className={INPUT_CLS} value={courseId} onChange={(e) => { setCourseId(e.target.value); setYearId(""); }}>
                <option value="">Select course</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </label>
          ) : null}
          <label className="space-y-1">
            <span className="text-xs font-semibold">Curriculum Year (optional)</span>
            <select className={INPUT_CLS} value={yearId} onChange={(e) => setYearId(e.target.value)}>
              <option value="">Entire Course</option>
              {years.filter((y) => y.courseId === courseId).map((y) => (
                <option key={y.id} value={y.id}>{y.yearTitle}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Training Type *</span>
            <select className={INPUT_CLS} value={trainingType} onChange={(e) => setTrainingType(e.target.value as CourseTrainingType)}>
              {TRAINING_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="text-xs font-semibold">Title *</span>
            <input required className={INPUT_CLS} value={trainingTitle} onChange={(e) => setTrainingTitle(e.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Duration</span>
            <input className={INPUT_CLS} value={duration} onChange={(e) => setDuration(e.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Location</span>
            <input className={INPUT_CLS} value={trainingLocation} onChange={(e) => setTrainingLocation(e.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Display Order</span>
            <input type="number" min={0} className={INPUT_CLS} value={displayOrder} onChange={(e) => setDisplayOrder(e.target.value)} />
          </label>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <label className="space-y-1">
            <span className="text-xs font-semibold">Description</span>
            <textarea className={TEXTAREA_CLS} value={trainingDescription} onChange={(e) => setTrainingDescription(e.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Learning Objectives</span>
            <textarea className={TEXTAREA_CLS} value={learningObjectives} onChange={(e) => setLearningObjectives(e.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Assessment Method</span>
            <textarea className={TEXTAREA_CLS} value={assessmentMethod} onChange={(e) => setAssessmentMethod(e.target.value)} />
          </label>
        </div>
        <div className="flex justify-end">
          <button type="submit" className={BTN_PRIMARY} disabled={saving || (!editingId && !courseId)}>
            {editingId ? <Save className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
            {saving ? "Saving..." : editingId ? "Save Changes" : "Add Training"}
          </button>
        </div>
      </form>

      {loading ? (
        <SkeletonGrid count={3} />
      ) : items.length === 0 ? (
        <EmptyState title="No training records yet" description="Add practical, clinical, hospital, or internship records above." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((t) => (
            <article key={t.id} className="soft-card flex flex-col justify-between rounded-2xl p-5">
              <div>
                <p className="text-[11px] font-semibold text-primary">
                  {t.courseTitle} · {t.trainingType}
                  {t.yearTitle ? ` · ${t.yearTitle}` : ""}
                </p>
                <h3 className="mt-1 text-base font-bold text-on-surface">{t.trainingTitle}</h3>
                <p className="text-xs text-on-surface-variant">
                  {[t.duration, t.trainingLocation].filter(Boolean).join(" · ") || "Duration/location pending"}
                </p>
                {t.trainingDescription ? (
                  <p className="mt-2 text-xs text-on-surface-variant">{t.trainingDescription}</p>
                ) : null}
              </div>
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  className={BTN_SECONDARY}
                  onClick={() => {
                    setEditingId(t.id);
                    setCourseId(t.courseId);
                    setYearId(t.courseAcademicYearId ?? "");
                    setTrainingTitle(t.trainingTitle);
                    setTrainingType(t.trainingType);
                    setTrainingDescription(t.trainingDescription ?? "");
                    setLearningObjectives(t.learningObjectives ?? "");
                    setTrainingLocation(t.trainingLocation ?? "");
                    setDuration(t.duration ?? "");
                    setAssessmentMethod(t.assessmentMethod ?? "");
                    setDisplayOrder(String(t.displayOrder));
                  }}
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit
                </button>
                <button type="button" className={BTN_DANGER} onClick={() => void handleDelete(t.id)}>
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
