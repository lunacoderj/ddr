"use client";

import { ApiClientError } from "@ddr/api-client";
import type {
  AcademicDependencySummary,
  AcademicEntityStatus,
  CourseAcademicYearRecord,
  CourseCurriculumSemesterRecord,
  DynamicCourseRecord,
  DynamicSubjectRecord,
  SubjectType,
} from "@ddr/contracts";
import { Edit3, Plus, Save, Trash2, X } from "lucide-react";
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

const SUBJECT_TYPES: SubjectType[] = ["Theory", "Practical", "Clinical", "Internship", "Other"];

export default function DynamicSubjectsPage() {
  const { getApiClient } = useAdminAuth();
  const [courses, setCourses] = useState<DynamicCourseRecord[]>([]);
  const [years, setYears] = useState<CourseAcademicYearRecord[]>([]);
  const [semesters, setSemesters] = useState<CourseCurriculumSemesterRecord[]>([]);
  const [subjects, setSubjects] = useState<DynamicSubjectRecord[]>([]);
  const [courseFilter, setCourseFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [courseId, setCourseId] = useState("");
  const [yearId, setYearId] = useState("");
  const [semId, setSemId] = useState("");
  const [semesterNumber, setSemesterNumber] = useState("1");
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [subjectType, setSubjectType] = useState<SubjectType>("Theory");
  const [credits, setCredits] = useState("0");
  const [theoryHours, setTheoryHours] = useState("");
  const [practicalHours, setPracticalHours] = useState("");
  const [clinicalHours, setClinicalHours] = useState("");
  const [syllabusUrl, setSyllabusUrl] = useState("");
  const [status, setStatus] = useState<AcademicEntityStatus>("draft");
  const [isElective, setIsElective] = useState(false);
  const [displayOrder, setDisplayOrder] = useState("0");
  const [deleteTarget, setDeleteTarget] = useState<{
    subject: DynamicSubjectRecord;
    deps: AcademicDependencySummary;
  } | null>(null);

  const load = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoading(true);
    setError(null);
    try {
      const [cRes, yRes, smRes, sRes] = await Promise.all([
        client.listDynamicCourses({ includeArchived: false }),
        client.listCurriculumYears(),
        client.listCurriculumSemesters(),
        client.listDynamicSubjects({ courseId: courseFilter || undefined }),
      ]);
      setCourses(cRes.data);
      setYears(yRes.data);
      setSemesters(smRes.data);
      setSubjects(sRes.data);
      if (!courseId && cRes.data[0]) setCourseId(cRes.data[0].id);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to load subjects.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient, courseFilter, courseId]);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredYears = years.filter((y) => y.courseId === courseId);
  const filteredSems = semesters.filter(
    (sm) => sm.courseId === courseId && (!yearId || sm.academicYearId === yearId),
  );

  function resetForm() {
    setEditingId(null);
    setYearId("");
    setSemId("");
    setSemesterNumber("1");
    setCode("");
    setTitle("");
    setDescription("");
    setSubjectType("Theory");
    setCredits("0");
    setTheoryHours("");
    setPracticalHours("");
    setClinicalHours("");
    setSyllabusUrl("");
    setStatus("draft");
    setIsElective(false);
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
      curriculumSemesterId: semId || null,
      semesterNumber: Number(semesterNumber) || 1,
      code: code.trim(),
      title: title.trim(),
      description: description.trim() || null,
      subjectType,
      credits: Number(credits) || 0,
      isElective,
      theoryHours: theoryHours.trim() ? Number(theoryHours) : null,
      practicalHours: practicalHours.trim() ? Number(practicalHours) : null,
      clinicalHours: clinicalHours.trim() ? Number(clinicalHours) : null,
      syllabusUrl: syllabusUrl.trim() || null,
      status,
      displayOrder: Number(displayOrder) || 0,
    };
    try {
      if (editingId) {
        await client.updateDynamicSubject(editingId, payload);
        setNotice("Subject updated.");
      } else {
        await client.createDynamicSubject({ ...payload, courseId });
        setNotice("Subject created.");
      }
      resetForm();
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to save subject.");
    } finally {
      setSaving(false);
    }
  }

  async function openDelete(s: DynamicSubjectRecord) {
    const client = getApiClient();
    if (!client) return;
    try {
      const deps = await client.getDynamicSubjectDependencies(s.id);
      setDeleteTarget({ subject: s, deps: deps.data });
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
      await client.deleteDynamicSubject(deleteTarget.subject.id);
      setNotice("Subject deleted.");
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
        title="Subjects Management"
        description="Manage course subjects with curriculum year/semester assignment, classification, theory/practical/clinical hours, syllabus PDF upload, and publication status."
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Academic Management", href: "/academic" },
          { label: "Subjects" },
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
            {editingId ? "Edit Subject" : "Add Subject"}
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
              <select required className={INPUT_CLS} value={courseId} onChange={(e) => { setCourseId(e.target.value); setYearId(""); setSemId(""); }}>
                <option value="">Select course</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </label>
          ) : null}
          <label className="space-y-1">
            <span className="text-xs font-semibold">Curriculum Year</span>
            <select className={INPUT_CLS} value={yearId} onChange={(e) => { setYearId(e.target.value); setSemId(""); }}>
              <option value="">Unassigned</option>
              {filteredYears.map((y) => <option key={y.id} value={y.id}>{y.yearTitle}</option>)}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Curriculum Semester</span>
            <select className={INPUT_CLS} value={semId} onChange={(e) => setSemId(e.target.value)}>
              <option value="">None (Year-level)</option>
              {filteredSems.map((sm) => <option key={sm.id} value={sm.id}>{sm.semesterName}</option>)}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Subject Code *</span>
            <input required className={INPUT_CLS} value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="text-xs font-semibold">Subject Title *</span>
            <input required className={INPUT_CLS} value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Type</span>
            <select className={INPUT_CLS} value={subjectType} onChange={(e) => setSubjectType(e.target.value as SubjectType)}>
              {SUBJECT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Status</span>
            <select className={INPUT_CLS} value={status} onChange={(e) => setStatus(e.target.value as AcademicEntityStatus)}>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="inactive">Inactive</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Credits</span>
            <input type="number" step="0.5" min={0} className={INPUT_CLS} value={credits} onChange={(e) => setCredits(e.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Theory Hours</span>
            <input type="number" min={0} className={INPUT_CLS} value={theoryHours} onChange={(e) => setTheoryHours(e.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Practical Hours</span>
            <input type="number" min={0} className={INPUT_CLS} value={practicalHours} onChange={(e) => setPracticalHours(e.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Clinical Hours</span>
            <input type="number" min={0} className={INPUT_CLS} value={clinicalHours} onChange={(e) => setClinicalHours(e.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Legacy Sem #</span>
            <input type="number" min={1} className={INPUT_CLS} value={semesterNumber} onChange={(e) => setSemesterNumber(e.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Display Order</span>
            <input type="number" min={0} className={INPUT_CLS} value={displayOrder} onChange={(e) => setDisplayOrder(e.target.value)} />
          </label>
          <label className="flex items-center gap-2 self-end pb-3 text-xs font-semibold">
            <input type="checkbox" checked={isElective} onChange={(e) => setIsElective(e.target.checked)} />
            Elective Subject
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold">Description</span>
          <textarea className={TEXTAREA_CLS} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>

        <MediaUploadField
          label="Subject Syllabus (PDF)"
          purpose="subject_syllabus"
          value={syllabusUrl}
          accept="application/pdf"
          hint="PDF up to 10 MB."
          onUploaded={() => {}}
          onChangeUrl={(next) => setSyllabusUrl(next)}
        />

        <div className="flex justify-end">
          <button type="submit" className={BTN_PRIMARY} disabled={saving || (!editingId && !courseId)}>
            {editingId ? <Save className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
            {saving ? "Saving..." : editingId ? "Save Changes" : "Add Subject"}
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
      ) : subjects.length === 0 ? (
        <EmptyState title="No subjects added yet" description="Create verified subjects for your courses above." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {subjects.map((s) => (
            <article key={s.id} className="soft-card flex flex-col justify-between rounded-2xl p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold text-primary">
                      {s.courseTitle}
                      {s.yearTitle ? ` · ${s.yearTitle}` : ""}
                      {s.semesterName ? ` · ${s.semesterName}` : ""}
                    </p>
                    <h3 className="mt-0.5 text-sm font-bold text-on-surface">
                      {s.code} — {s.title}
                    </h3>
                  </div>
                  <StatusPill active={s.status === "published"} trueLabel="Published" falseLabel={s.status} />
                </div>
                <p className="mt-1.5 text-xs text-on-surface-variant">
                  {s.subjectType} · Credits: {s.credits}
                  {s.theoryHours !== null ? ` · Theory: ${s.theoryHours}h` : ""}
                  {s.practicalHours !== null ? ` · Practical: ${s.practicalHours}h` : ""}
                  {s.clinicalHours !== null ? ` · Clinical: ${s.clinicalHours}h` : ""}
                </p>
                {s.description ? <p className="mt-1.5 text-xs text-on-surface-variant">{s.description}</p> : null}
                <p className="mt-2 text-[11px] text-on-surface-variant">{s.resourcesCount} resource(s)</p>
              </div>
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  className={BTN_SECONDARY}
                  onClick={() => {
                    setEditingId(s.id);
                    setCourseId(s.courseId);
                    setYearId(s.courseAcademicYearId ?? "");
                    setSemId(s.curriculumSemesterId ?? "");
                    setSemesterNumber(String(s.semesterNumber));
                    setCode(s.code);
                    setTitle(s.title);
                    setDescription(s.description ?? "");
                    setSubjectType(s.subjectType);
                    setCredits(s.credits);
                    setTheoryHours(s.theoryHours !== null ? String(s.theoryHours) : "");
                    setPracticalHours(s.practicalHours !== null ? String(s.practicalHours) : "");
                    setClinicalHours(s.clinicalHours !== null ? String(s.clinicalHours) : "");
                    setSyllabusUrl(s.syllabusUrl ?? "");
                    setStatus(s.status);
                    setIsElective(s.isElective);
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
          title={`Delete "${deleteTarget.subject.title}"?`}
          entityLabel={deleteTarget.subject.courseTitle}
          dependencies={deleteTarget.deps}
          loading={saving}
          onConfirmDelete={() => void confirmDelete()}
          onClose={() => setDeleteTarget(null)}
        />
      ) : null}
    </>
  );
}
