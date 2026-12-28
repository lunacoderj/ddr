"use client";

import { ApiClientError } from "@ddr/api-client";
import type {
  AcademicDependencySummary,
  AcademicEntityStatus,
  CourseDurationUnit,
  CourseVerificationStatus,
  DynamicCollegeRecord,
  DynamicCourseRecord,
} from "@ddr/contracts";
import { Archive, BookOpen, Edit3, Plus, RotateCcw, Save, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  AcademicTabs,
  BTN_DANGER,
  BTN_PRIMARY,
  BTN_SECONDARY,
  INPUT_CLS,
  StatusPill,
  TEXTAREA_CLS,
} from "@/components/academic/AcademicShared";
import { DependencyDeleteModal } from "@/components/academic/DependencyDeleteModal";
import { MediaUploadField } from "@/components/academic/MediaUploadField";
import { EmptyState, ErrorState, PageHeader, SkeletonGrid } from "@/components/StatusStates";
import { useAdminAuth } from "@/lib/admin-auth-context";

interface CourseFormState {
  collegeId: string;
  slug: string;
  code: string;
  title: string;
  shortName: string;
  level: string;
  courseCategory: string;
  summary: string;
  overview: string;
  eligibilityText: string;
  admissionInformation: string;
  durationValue: string;
  durationUnit: "" | CourseDurationUnit;
  durationText: string;
  intakeText: string;
  totalAcademicYears: string;
  totalSemesters: string;
  internshipDuration: string;
  internshipDescription: string;
  careerOpportunities: string;
  trainingOverview: string;
  syllabusDocumentUrl: string;
  courseCoverImageUrl: string;
  status: AcademicEntityStatus;
  verificationStatus: CourseVerificationStatus;
  displayOrder: string;
}

const emptyForm = (collegeId = ""): CourseFormState => ({
  collegeId,
  slug: "",
  code: "",
  title: "",
  shortName: "",
  level: "",
  courseCategory: "",
  summary: "",
  overview: "",
  eligibilityText: "",
  admissionInformation: "",
  durationValue: "",
  durationUnit: "",
  durationText: "",
  intakeText: "",
  totalAcademicYears: "",
  totalSemesters: "",
  internshipDuration: "",
  internshipDescription: "",
  careerOpportunities: "",
  trainingOverview: "",
  syllabusDocumentUrl: "",
  courseCoverImageUrl: "",
  status: "draft",
  verificationStatus: "pending",
  displayOrder: "0",
});

const emptyToNull = (s: string) => {
  const t = s.trim();
  return t.length > 0 ? t : null;
};

export default function DynamicCoursesPage() {
  const { getApiClient } = useAdminAuth();
  const [colleges, setColleges] = useState<DynamicCollegeRecord[]>([]);
  const [courses, setCourses] = useState<DynamicCourseRecord[]>([]);
  const [collegeFilter, setCollegeFilter] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editorMode, setEditorMode] = useState<"closed" | "create" | "edit">("closed");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CourseFormState>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    course: DynamicCourseRecord;
    deps: AcademicDependencySummary;
  } | null>(null);

  const load = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoading(true);
    setError(null);
    try {
      const [colsRes, coursesRes] = await Promise.all([
        client.listDynamicColleges(true),
        client.listDynamicCourses({
          collegeId: collegeFilter || undefined,
          includeArchived,
        }),
      ]);
      setColleges(colsRes.data);
      setCourses(coursesRes.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to load courses.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient, collegeFilter, includeArchived]);

  useEffect(() => {
    void load();
  }, [load]);

  function openCreate() {
    setForm(emptyForm(collegeFilter || colleges[0]?.id || ""));
    setEditingId(null);
    setEditorMode("create");
    setError(null);
  }

  function openEdit(c: DynamicCourseRecord) {
    setEditingId(c.id);
    setForm({
      collegeId: c.collegeId,
      slug: c.slug,
      code: c.code,
      title: c.title,
      shortName: c.shortName ?? "",
      level: c.level ?? "",
      courseCategory: c.courseCategory ?? "",
      summary: c.summary ?? "",
      overview: c.overview ?? "",
      eligibilityText: c.eligibilityText ?? "",
      admissionInformation: c.admissionInformation ?? "",
      durationValue: c.durationValue ? String(c.durationValue) : "",
      durationUnit: c.durationUnit ?? "",
      durationText: c.durationText ?? "",
      intakeText: c.intakeText ?? "",
      totalAcademicYears: c.totalAcademicYears ? String(c.totalAcademicYears) : "",
      totalSemesters: c.totalSemesters ? String(c.totalSemesters) : "",
      internshipDuration: c.internshipDuration ?? "",
      internshipDescription: c.internshipDescription ?? "",
      careerOpportunities: c.careerOpportunities ?? "",
      trainingOverview: c.trainingOverview ?? "",
      syllabusDocumentUrl: c.syllabusDocumentUrl ?? "",
      courseCoverImageUrl: c.courseCoverImageUrl ?? "",
      status: c.status,
      verificationStatus: c.verificationStatus,
      displayOrder: String(c.displayOrder),
    });
    setEditorMode("edit");
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const client = getApiClient();
    if (!client) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    const payload = {
      slug: form.slug.trim(),
      code: form.code.trim(),
      title: form.title.trim(),
      shortName: emptyToNull(form.shortName),
      level: emptyToNull(form.level),
      courseCategory: emptyToNull(form.courseCategory),
      summary: emptyToNull(form.summary),
      overview: emptyToNull(form.overview),
      eligibilityText: emptyToNull(form.eligibilityText),
      admissionInformation: emptyToNull(form.admissionInformation),
      durationValue: form.durationValue.trim() ? Number(form.durationValue) : null,
      durationUnit: form.durationUnit || null,
      durationText: emptyToNull(form.durationText),
      intakeText: emptyToNull(form.intakeText),
      totalAcademicYears: form.totalAcademicYears.trim() ? Number(form.totalAcademicYears) : null,
      totalSemesters: form.totalSemesters.trim() ? Number(form.totalSemesters) : null,
      internshipDuration: emptyToNull(form.internshipDuration),
      internshipDescription: emptyToNull(form.internshipDescription),
      careerOpportunities: emptyToNull(form.careerOpportunities),
      trainingOverview: emptyToNull(form.trainingOverview),
      syllabusDocumentUrl: emptyToNull(form.syllabusDocumentUrl),
      courseCoverImageUrl: emptyToNull(form.courseCoverImageUrl),
      status: form.status,
      verificationStatus: form.verificationStatus,
      displayOrder: Number(form.displayOrder) || 0,
    };
    try {
      if (editorMode === "create") {
        await client.createDynamicCourse({
          ...payload,
          collegeId: form.collegeId,
          syllabusHighlights: [],
        });
        setNotice(`Created course ${form.title}.`);
      } else if (editingId) {
        await client.updateDynamicCourse(editingId, payload);
        setNotice(`Updated course ${form.title}.`);
      }
      setEditorMode("closed");
      setEditingId(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to save course.");
    } finally {
      setSaving(false);
    }
  }

  async function openDeleteModal(course: DynamicCourseRecord) {
    const client = getApiClient();
    if (!client) return;
    try {
      const deps = await client.getDynamicCourseDependencies(course.id);
      setDeleteTarget({ course, deps: deps.data });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Unable to check dependencies.");
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const client = getApiClient();
    if (!client) return;
    setSaving(true);
    try {
      await client.deleteDynamicCourse(deleteTarget.course.id);
      setNotice(`Deleted course ${deleteTarget.course.title}.`);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Delete failed.");
    } finally {
      setSaving(false);
    }
  }

  async function confirmArchive(id: string) {
    const client = getApiClient();
    if (!client) return;
    setSaving(true);
    try {
      await client.archiveDynamicCourse(id);
      setNotice("Course archived safely.");
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Archive failed.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRestore(id: string) {
    const client = getApiClient();
    if (!client) return;
    try {
      await client.restoreDynamicCourse(id);
      setNotice("Course restored as draft.");
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Restore failed.");
    }
  }

  return (
    <>
      <PageHeader
        title="Courses Management"
        description="Add, edit, verify, publish, archive, or delete courses per college. Unverified or draft courses are never visible on the public website or mobile app."
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Academic Management", href: "/academic" },
          { label: "Courses" },
        ]}
        actions={
          <button type="button" className={BTN_PRIMARY} onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Course
          </button>
        }
      />
      <AcademicTabs />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <select
          className={`${INPUT_CLS} max-w-xs`}
          value={collegeFilter}
          onChange={(e) => setCollegeFilter(e.target.value)}
          aria-label="Filter by college"
        >
          <option value="">All Colleges</option>
          {colleges.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-xs font-semibold text-on-surface">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(e) => setIncludeArchived(e.target.checked)}
          />
          Show Archived
        </label>
      </div>

      {notice ? (
        <div className="mb-4 rounded-xl border border-success/40 bg-success-container px-4 py-3 text-xs font-semibold text-on-success-container">
          {notice}
        </div>
      ) : null}

      {editorMode !== "closed" ? (
        <form onSubmit={(e) => void handleSubmit(e)} className="soft-card mb-6 space-y-5 rounded-2xl p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-on-surface">
              {editorMode === "create" ? "Add New Course" : "Edit Course"}
            </h2>
            <button type="button" className={BTN_SECONDARY} onClick={() => setEditorMode("closed")}>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Close
            </button>
          </div>
          {error ? (
            <p className="rounded-xl bg-error-container px-3.5 py-2.5 text-xs font-medium text-on-error-container">
              {error}
            </p>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {editorMode === "create" ? (
              <label className="space-y-1">
                <span className="text-xs font-semibold">College *</span>
                <select
                  required
                  className={INPUT_CLS}
                  value={form.collegeId}
                  onChange={(e) => setForm({ ...form, collegeId: e.target.value })}
                >
                  <option value="">Select college</option>
                  {colleges.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label className="space-y-1">
              <span className="text-xs font-semibold">Course Title *</span>
              <input required className={INPUT_CLS} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Short Name</span>
              <input className={INPUT_CLS} value={form.shortName} onChange={(e) => setForm({ ...form, shortName: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Course Code *</span>
              <input required className={INPUT_CLS} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">URL Slug *</span>
              <input required className={INPUT_CLS} value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} placeholder="lowercase-with-hyphens" />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Level</span>
              <input className={INPUT_CLS} value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })} placeholder="Diploma / UG / PG" />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Category</span>
              <input className={INPUT_CLS} value={form.courseCategory} onChange={(e) => setForm({ ...form, courseCategory: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Duration Value</span>
              <input type="number" min={1} className={INPUT_CLS} value={form.durationValue} onChange={(e) => setForm({ ...form, durationValue: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Duration Unit</span>
              <select className={INPUT_CLS} value={form.durationUnit} onChange={(e) => setForm({ ...form, durationUnit: e.target.value as "" | CourseDurationUnit })}>
                <option value="">Not specified</option>
                <option value="months">Months</option>
                <option value="years">Years</option>
                <option value="semesters">Semesters</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Duration Display Text</span>
              <input className={INPUT_CLS} value={form.durationText} onChange={(e) => setForm({ ...form, durationText: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Total Academic Years</span>
              <input type="number" min={1} className={INPUT_CLS} value={form.totalAcademicYears} onChange={(e) => setForm({ ...form, totalAcademicYears: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Total Semesters</span>
              <input type="number" min={1} className={INPUT_CLS} value={form.totalSemesters} onChange={(e) => setForm({ ...form, totalSemesters: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Internship Duration</span>
              <input className={INPUT_CLS} value={form.internshipDuration} onChange={(e) => setForm({ ...form, internshipDuration: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Publish Status</span>
              <select className={INPUT_CLS} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as AcademicEntityStatus })}>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Verification Status</span>
              <select className={INPUT_CLS} value={form.verificationStatus} onChange={(e) => setForm({ ...form, verificationStatus: e.target.value as CourseVerificationStatus })}>
                <option value="pending">Pending Verification</option>
                <option value="verified">Verified</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Display Order</span>
              <input type="number" min={0} className={INPUT_CLS} value={form.displayOrder} onChange={(e) => setForm({ ...form, displayOrder: e.target.value })} />
            </label>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <label className="space-y-1">
              <span className="text-xs font-semibold">Summary</span>
              <textarea className={TEXTAREA_CLS} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Overview</span>
              <textarea className={TEXTAREA_CLS} value={form.overview} onChange={(e) => setForm({ ...form, overview: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Eligibility</span>
              <textarea className={TEXTAREA_CLS} value={form.eligibilityText} onChange={(e) => setForm({ ...form, eligibilityText: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Admission Information</span>
              <textarea className={TEXTAREA_CLS} value={form.admissionInformation} onChange={(e) => setForm({ ...form, admissionInformation: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Training Overview</span>
              <textarea className={TEXTAREA_CLS} value={form.trainingOverview} onChange={(e) => setForm({ ...form, trainingOverview: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold">Internship Description</span>
              <textarea className={TEXTAREA_CLS} value={form.internshipDescription} onChange={(e) => setForm({ ...form, internshipDescription: e.target.value })} />
            </label>
            <label className="space-y-1 lg:col-span-2">
              <span className="text-xs font-semibold">Career Opportunities</span>
              <textarea className={TEXTAREA_CLS} value={form.careerOpportunities} onChange={(e) => setForm({ ...form, careerOpportunities: e.target.value })} />
            </label>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <MediaUploadField
              label="Course Cover Image"
              purpose="course_cover"
              value={form.courseCoverImageUrl}
              accept="image/jpeg,image/png,image/webp"
              hint="JPEG, PNG, or WebP up to 5 MB."
              onUploaded={() => {}}
              onChangeUrl={(next) => setForm({ ...form, courseCoverImageUrl: next })}
            />
            <MediaUploadField
              label="Syllabus Document (PDF)"
              purpose="course_syllabus"
              value={form.syllabusDocumentUrl}
              accept="application/pdf"
              hint="PDF up to 10 MB."
              onUploaded={() => {}}
              onChangeUrl={(next) => setForm({ ...form, syllabusDocumentUrl: next })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className={BTN_SECONDARY} onClick={() => setEditorMode("closed")}>
              Cancel
            </button>
            <button type="submit" className={BTN_PRIMARY} disabled={saving}>
              <Save className="h-4 w-4" aria-hidden="true" />
              {saving ? "Saving..." : editorMode === "create" ? "Create Course" : "Save Course"}
            </button>
          </div>
        </form>
      ) : null}

      {error && editorMode === "closed" ? (
        <div className="mb-4">
          <ErrorState description={error} onRetry={() => void load()} />
        </div>
      ) : null}

      {loading ? (
        <SkeletonGrid count={4} />
      ) : courses.length === 0 ? (
        <EmptyState
          title="No courses added yet"
          description="Add courses for your colleges using the button above. No hardcoded or fabricated courses are shown."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {courses.map((c) => (
            <article key={c.id} className="soft-card flex flex-col justify-between rounded-2xl p-5">
              <div>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-accent-container text-on-accent-container">
                      <BookOpen className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-[11px] font-semibold text-primary">{c.collegeName}</p>
                      <h2 className="text-sm font-bold text-on-surface">{c.title}</h2>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <StatusPill
                      active={c.status === "published" && !c.deletedAtIso}
                      trueLabel="Published"
                      falseLabel={c.deletedAtIso ? "Archived" : c.status}
                    />
                    <StatusPill
                      active={c.verificationStatus === "verified"}
                      trueLabel="Verified"
                      falseLabel="Pending"
                    />
                  </div>
                </div>
                <p className="mt-2 text-xs text-on-surface-variant">
                  Code: {c.code} · Slug: <code>{c.slug}</code>
                  {c.durationText ? ` · ${c.durationText}` : c.durationValue && c.durationUnit ? ` · ${c.durationValue} ${c.durationUnit}` : ""}
                </p>
                <div className="mt-3 grid grid-cols-4 gap-2 text-center text-[11px]">
                  <div className="rounded-lg bg-surface-container-low p-1.5">
                    <span className="block font-bold text-on-surface">{c.yearsCount}</span>Years
                  </div>
                  <div className="rounded-lg bg-surface-container-low p-1.5">
                    <span className="block font-bold text-on-surface">{c.subjectsCount}</span>Subjects
                  </div>
                  <div className="rounded-lg bg-surface-container-low p-1.5">
                    <span className="block font-bold text-on-surface">{c.trainingCount}</span>Training
                  </div>
                  <div className="rounded-lg bg-surface-container-low p-1.5">
                    <span className="block font-bold text-on-surface">{c.imagesCount}</span>Images
                  </div>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" className={BTN_SECONDARY} onClick={() => openEdit(c)}>
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit
                </button>
                {c.deletedAtIso ? (
                  <button type="button" className={BTN_SECONDARY} onClick={() => void handleRestore(c.id)}>
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Restore
                  </button>
                ) : (
                  <button type="button" className={BTN_DANGER} onClick={() => void openDeleteModal(c)}>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Delete / Archive
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {deleteTarget ? (
        <DependencyDeleteModal
          title={`Delete or archive "${deleteTarget.course.title}"?`}
          entityLabel="Courses with curriculum years, subjects, images, training records, or enrollments cannot be permanently deleted."
          dependencies={deleteTarget.deps}
          loading={saving}
          canArchive
          onConfirmArchive={() => void confirmArchive(deleteTarget.course.id)}
          onConfirmDelete={() => void confirmDelete()}
          onClose={() => setDeleteTarget(null)}
        />
      ) : null}
    </>
  );
}
