"use client";

import { ApiClientError } from "@ddr/api-client";
import {
  normalizeIndianPhoneE164,
  type AcademicCollegeRecord,
  type AcademicYearRecord,
  type AccountStatus,
  type ClassRecord,
  type ClassTeacherAssignmentDetail,
  type CollegeSlug,
  type CourseRecord,
  type DepartmentRecord,
  type SectionRecord,
  type SubjectRecord,
} from "@ddr/contracts";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FormField } from "@/components/FormControls";
import { ErrorState, LoadingState, PageHeader } from "@/components/StatusStates";
import { useToast } from "@/components/Toast";
import { INPUT_CLASS, SELECT_CLASS } from "@/components/students/student-ui";
import { useAdminAuth } from "@/lib/admin-auth-context";

const STEPS = [
  { id: 1, title: "Personal" },
  { id: 2, title: "Contact" },
  { id: 3, title: "Employment" },
  { id: 4, title: "Affiliation" },
  { id: 5, title: "Assignments" },
  { id: 6, title: "Review" },
] as const;

interface QueuedCourseAssignment {
  courseId: string;
  academicYearId: string;
  subjectId: string;
  sectionId: string;
}

export function FacultyRegistrationWizard() {
  const router = useRouter();
  const { getApiClient } = useAdminAuth();
  const { showToast } = useToast();

  const [step, setStep] = useState(1);
  const [loadingRef, setLoadingRef] = useState(true);
  const [refError, setRefError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Reference academic datasets
  const [colleges, setColleges] = useState<AcademicCollegeRecord[]>([]);
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [courses, setCourses] = useState<CourseRecord[]>([]);
  const [years, setYears] = useState<AcademicYearRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [sections, setSections] = useState<SectionRecord[]>([]);

  // Step 1: Personal
  const [fullName, setFullName] = useState("");
  const [qualification, setQualification] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");

  // Step 2: Contact
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");

  // Step 3: Employment
  const [employeeCode, setEmployeeCode] = useState("");
  const [designation, setDesignation] = useState("");
  const [isPublicListed, setIsPublicListed] = useState(false);
  const [initialStatus, setInitialStatus] = useState<AccountStatus>("active");

  // Step 4: College & Department
  const [collegeSlug, setCollegeSlug] = useState<CollegeSlug | "">("");
  const [departmentId, setDepartmentId] = useState("");

  // Step 5: Optional Initial Assignments
  const [courseQueue, setCourseQueue] = useState<QueuedCourseAssignment[]>([]);
  const [draftCourseId, setDraftCourseId] = useState("");
  const [draftYearId, setDraftYearId] = useState("");
  const [draftSubjectId, setDraftSubjectId] = useState("");
  const [draftSectionId, setDraftSectionId] = useState("");

  const [ctYearId, setCtYearId] = useState("");
  const [ctClassId, setCtClassId] = useState("");
  const [ctSectionId, setCtSectionId] = useState("");
  const [ctExisting, setCtExisting] = useState<ClassTeacherAssignmentDetail | null>(null);
  const [ctReplaceConfirmed, setCtReplaceConfirmed] = useState(false);

  const loadRefs = useCallback(async () => {
    const client = getApiClient();
    if (!client) {
      setRefError("Backend API client is not configured.");
      setLoadingRef(false);
      return;
    }
    setLoadingRef(true);
    setRefError(null);
    try {
      const [colRes, deptRes, crsRes, yrRes, subRes, clsRes, secRes] = await Promise.all([
        client.adminAcademicColleges(),
        client.adminListDepartments({ limit: 100 }),
        client.adminListCourses({ limit: 100 }),
        client.adminListAcademicYears({ limit: 100 }),
        client.adminListSubjects({ limit: 100 }),
        client.adminListClasses({ limit: 100 }),
        client.adminListSections({ limit: 100 }),
      ]);
      setColleges(colRes.data);
      setDepartments(deptRes.data);
      setCourses(crsRes.data);
      setYears(yrRes.data);
      setSubjects(subRes.data);
      setClasses(clsRes.data);
      setSections(secRes.data);
    } catch (err) {
      setRefError(err instanceof ApiClientError ? err.message : "Unable to load academic datasets.");
    } finally {
      setLoadingRef(false);
    }
  }, [getApiClient]);

  useEffect(() => {
    void loadRefs();
  }, [loadRefs]);

  // Live lookup of current active Class Teacher whenever a section is picked
  useEffect(() => {
    const client = getApiClient();
    if (!client || !ctSectionId) {
      setCtExisting(null);
      setCtReplaceConfirmed(false);
      return;
    }
    let active = true;
    (async () => {
      try {
        const res = await client.adminLookupActiveClassTeacher(ctSectionId);
        if (!active) return;
        setCtExisting(res.data);
        setCtReplaceConfirmed(false);
      } catch {
        if (active) setCtExisting(null);
      }
    })();
    return () => {
      active = false;
    };
  }, [getApiClient, ctSectionId]);

  const filteredDepartments = useMemo(
    () => (collegeSlug ? departments.filter((d) => d.collegeSlug === collegeSlug) : []),
    [departments, collegeSlug],
  );
  const filteredCourses = useMemo(
    () => (collegeSlug ? courses.filter((c) => c.collegeSlug === collegeSlug) : []),
    [courses, collegeSlug],
  );
  const draftSubjects = useMemo(
    () => (draftCourseId ? subjects.filter((s) => s.courseId === draftCourseId) : []),
    [subjects, draftCourseId],
  );
  const draftSections = useMemo(
    () =>
      sections.filter((sec) => {
        const cls = classes.find((c) => c.id === sec.classId);
        if (!cls) return false;
        if (collegeSlug && cls.collegeSlug !== collegeSlug) return false;
        if (draftCourseId && cls.courseId !== draftCourseId) return false;
        if (draftYearId && cls.academicYearId !== draftYearId) return false;
        return true;
      }),
    [sections, classes, collegeSlug, draftCourseId, draftYearId],
  );
  const ctClasses = useMemo(
    () =>
      classes.filter((cls) => {
        if (collegeSlug && cls.collegeSlug !== collegeSlug) return false;
        if (ctYearId && cls.academicYearId !== ctYearId) return false;
        return true;
      }),
    [classes, collegeSlug, ctYearId],
  );
  const ctSections = useMemo(
    () => (ctClassId ? sections.filter((s) => s.classId === ctClassId) : []),
    [sections, ctClassId],
  );

  const selectedCollege = colleges.find((c) => c.slug === collegeSlug);
  const selectedDept = departments.find((d) => d.id === departmentId);

  const addQueuedCourse = () => {
    if (!draftCourseId || !draftYearId) {
      setSubmitError("Select both Course and Academic Year before adding a Course Teacher assignment.");
      return;
    }
    const exists = courseQueue.some(
      (q) =>
        q.courseId === draftCourseId &&
        q.academicYearId === draftYearId &&
        q.subjectId === draftSubjectId &&
        q.sectionId === draftSectionId,
    );
    if (exists) {
      setSubmitError("That identical Course Teacher assignment is already queued.");
      return;
    }
    setSubmitError(null);
    setCourseQueue((prev) => [
      ...prev,
      { courseId: draftCourseId, academicYearId: draftYearId, subjectId: draftSubjectId, sectionId: draftSectionId },
    ]);
    setDraftSubjectId("");
    setDraftSectionId("");
  };

  const validateStep = (targetStep: number): boolean => {
    const errors: Record<string, string> = {};
    if (targetStep === 1) {
      if (fullName.trim().length < 2) errors.fullName = "Enter the faculty member's full name.";
    } else if (targetStep === 2) {
      if (!normalizeIndianPhoneE164(phone)) errors.phone = "Enter a valid 10-digit Indian mobile number.";
      if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        errors.email = "Enter a valid email address or leave blank.";
      }
    } else if (targetStep === 3) {
      if (employeeCode.trim().length < 2) errors.employeeCode = "Enter the institutional employee code.";
      if (designation.trim().length < 2) errors.designation = "Enter the faculty designation.";
    } else if (targetStep === 4) {
      if (!collegeSlug) errors.collegeSlug = "Select the primary college affiliation.";
    } else if (targetStep === 5) {
      if (ctSectionId && ctExisting && !ctReplaceConfirmed) {
        errors.classTeacher = "Confirm explicit replacement of the existing Class Teacher, or clear the section.";
      }
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleNext = () => {
    if (!validateStep(step)) return;
    setSubmitError(null);
    setStep((prev) => Math.min(6, prev + 1));
  };

  const handleSubmit = async () => {
    for (const s of [1, 2, 3, 4, 5]) {
      if (!validateStep(s)) {
        setStep(s);
        return;
      }
    }
    const client = getApiClient();
    if (!client) {
      setSubmitError("Backend API client is not configured.");
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await client.adminRegisterFaculty({
        fullName: fullName.trim(),
        qualification: qualification.trim() || null,
        photoUrl: photoUrl.trim() || null,
        phone: phone.trim(),
        email: email.trim() || null,
        employeeCode: employeeCode.trim(),
        designation: designation.trim(),
        isPublicListed,
        initialStatus,
        collegeSlug: collegeSlug as CollegeSlug,
        departmentId: departmentId || null,
        courseAssignments: courseQueue.map((q) => ({
          courseId: q.courseId,
          academicYearId: q.academicYearId,
          subjectId: q.subjectId || null,
          sectionId: q.sectionId || null,
        })),
        classTeacherAssignment:
          ctYearId && ctClassId && ctSectionId
            ? {
                academicYearId: ctYearId,
                classId: ctClassId,
                sectionId: ctSectionId,
                replaceExisting: ctReplaceConfirmed,
              }
            : null,
      });
      showToast(`Registered ${res.data.fullName} (${res.data.employeeCode}).`, "success");
      router.push(`/faculty/${res.data.id}`);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setSubmitError(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setSubmitError("Unable to register faculty member. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Faculty", href: "/faculty" },
          { label: "Register Faculty" },
        ]}
        title="Register New Faculty"
        description="Complete the six steps to provision a faculty OTP login account, employment profile, department affiliation, and optional initial teaching responsibilities atomically."
        actions={
          <Link
            href="/faculty"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-4 text-xs font-semibold text-on-surface hover:bg-surface-container-low"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Directory
          </Link>
        }
      />

      {loadingRef ? (
        <LoadingState label="Loading academic hierarchy..." />
      ) : refError ? (
        <ErrorState description={refError} onRetry={() => void loadRefs()} />
      ) : (
        <div className="mx-auto max-w-3xl space-y-6">
          <ol aria-label="Faculty registration steps" className="grid grid-cols-6 gap-1.5 sm:gap-2">
            {STEPS.map((item) => {
              const active = step === item.id;
              const complete = step > item.id;
              return (
                <li
                  key={item.id}
                  className={`flex flex-col items-center gap-1 rounded-2xl border p-2 text-center ${
                    active
                      ? "border-primary bg-primary-container/50 text-on-surface"
                      : complete
                        ? "border-success/40 bg-success-container/40 text-on-success-container"
                        : "border-outline-variant bg-surface-container-lowest text-on-surface-variant"
                  }`}
                >
                  <span
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                      active ? "bg-primary text-on-primary" : complete ? "bg-success text-on-primary" : "bg-surface-container-high"
                    }`}
                  >
                    {complete ? <Check className="h-4 w-4" aria-hidden="true" /> : item.id}
                  </span>
                  <span className="hidden text-[11px] font-semibold sm:block">{item.title}</span>
                </li>
              );
            })}
          </ol>

          <div className="soft-card rounded-2xl p-5 sm:p-6">
            {submitError ? (
              <div role="alert" className="mb-5 rounded-xl border border-error/40 bg-error-container/60 p-3.5 text-xs font-medium text-on-error-container">
                {submitError}
              </div>
            ) : null}

            {step === 1 ? (
              <section className="space-y-4">
                <h2 className="text-lg font-bold text-on-surface">Step 1 — Personal Information</h2>
                <FormField id="fac-full-name" label="Full Name" required error={fieldErrors.fullName}>
                  <input id="fac-full-name" className={INPUT_CLASS} value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Enter full legal name" />
                </FormField>
                <FormField id="fac-qualification" label="Qualification">
                  <input id="fac-qualification" className={INPUT_CLASS} value={qualification} onChange={(e) => setQualification(e.target.value)} placeholder="Optional academic qualification" />
                </FormField>
                <FormField id="fac-photo" label="Photo URL" hint="Optional external HTTPS or relative path reference.">
                  <input id="fac-photo" className={INPUT_CLASS} value={photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} placeholder="https://..." />
                </FormField>
              </section>
            ) : null}

            {step === 2 ? (
              <section className="space-y-4">
                <h2 className="text-lg font-bold text-on-surface">Step 2 — Contact Information</h2>
                <div className="soft-inset flex items-start gap-2.5 rounded-xl p-3 text-xs text-on-surface-variant">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <span>Faculty sign in using this registered mobile number and OTP verification. No separate password is created.</span>
                </div>
                <FormField id="fac-phone" label="Registered Mobile Number" required hint="10-digit Indian mobile number (normalized to +91)." error={fieldErrors.phone}>
                  <input id="fac-phone" type="tel" className={INPUT_CLASS} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+919876543210" />
                </FormField>
                <FormField id="fac-email" label="Email Address" error={fieldErrors.email}>
                  <input id="fac-email" type="email" className={INPUT_CLASS} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Optional email address" />
                </FormField>
              </section>
            ) : null}

            {step === 3 ? (
              <section className="space-y-4">
                <h2 className="text-lg font-bold text-on-surface">Step 3 — Employment Information</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="fac-emp-code" label="Employee Code" required hint="Must be unique across DDR institutions." error={fieldErrors.employeeCode}>
                    <input id="fac-emp-code" className={INPUT_CLASS} value={employeeCode} onChange={(e) => setEmployeeCode(e.target.value)} placeholder="Enter employee identifier" />
                  </FormField>
                  <FormField id="fac-designation" label="Designation" required error={fieldErrors.designation}>
                    <input id="fac-designation" className={INPUT_CLASS} value={designation} onChange={(e) => setDesignation(e.target.value)} placeholder="e.g. Assistant Professor" />
                  </FormField>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="fac-status" label="Initial Account Status">
                    <select id="fac-status" className={SELECT_CLASS} value={initialStatus} onChange={(e) => setInitialStatus(e.target.value as AccountStatus)}>
                      <option value="active">Active</option>
                      <option value="pending">Pending</option>
                      <option value="suspended">Suspended</option>
                      <option value="deactivated">Deactivated</option>
                    </select>
                  </FormField>
                  <div className="flex items-center pt-6">
                    <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium text-on-surface">
                      <input
                        type="checkbox"
                        checked={isPublicListed}
                        onChange={(e) => setIsPublicListed(e.target.checked)}
                        className="h-5 w-5 rounded border-outline-variant accent-primary"
                      />
                      Approve for public website listing
                    </label>
                  </div>
                </div>
              </section>
            ) : null}

            {step === 4 ? (
              <section className="space-y-4">
                <h2 className="text-lg font-bold text-on-surface">Step 4 — College &amp; Department</h2>
                <FormField id="fac-college" label="Primary College" required error={fieldErrors.collegeSlug}>
                  <select
                    id="fac-college"
                    className={SELECT_CLASS}
                    value={collegeSlug}
                    onChange={(e) => {
                      setCollegeSlug(e.target.value as CollegeSlug | "");
                      setDepartmentId("");
                      setCourseQueue([]);
                      setDraftCourseId("");
                      setDraftSectionId("");
                      setCtClassId("");
                      setCtSectionId("");
                    }}
                  >
                    <option value="">Select college</option>
                    {colleges.map((c) => (
                      <option key={c.slug} value={c.slug}>{c.name}</option>
                    ))}
                  </select>
                </FormField>
                <FormField id="fac-dept" label="Department" hint="Optional. Filtered to the selected college.">
                  <select id="fac-dept" className={SELECT_CLASS} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                    <option value="">No department assigned</option>
                    {filteredDepartments.map((d) => (
                      <option key={d.id} value={d.id}>{d.name} ({d.code})</option>
                    ))}
                  </select>
                </FormField>
              </section>
            ) : null}

            {step === 5 ? (
              <section className="space-y-6">
                <h2 className="text-lg font-bold text-on-surface">Step 5 — Initial Academic Assignments (Optional)</h2>

                {/* Course Teacher Queue */}
                <div className="soft-inset space-y-4 rounded-2xl p-4">
                  <h3 className="text-sm font-bold text-on-surface">Course Teacher Assignments</h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField id="draft-ct-course" label="Course">
                      <select id="draft-ct-course" className={SELECT_CLASS} value={draftCourseId} onChange={(e) => { setDraftCourseId(e.target.value); setDraftSubjectId(""); setDraftSectionId(""); }}>
                        <option value="">Select course</option>
                        {filteredCourses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                      </select>
                    </FormField>
                    <FormField id="draft-ct-year" label="Academic Year">
                      <select id="draft-ct-year" className={SELECT_CLASS} value={draftYearId} onChange={(e) => { setDraftYearId(e.target.value); setDraftSectionId(""); }}>
                        <option value="">Select academic year</option>
                        {years.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}
                      </select>
                    </FormField>
                    <FormField id="draft-ct-subject" label="Subject (optional)">
                      <select id="draft-ct-subject" className={SELECT_CLASS} value={draftSubjectId} onChange={(e) => setDraftSubjectId(e.target.value)}>
                        <option value="">All / general</option>
                        {draftSubjects.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.title}</option>)}
                      </select>
                    </FormField>
                    <FormField id="draft-ct-section" label="Section (optional)">
                      <select id="draft-ct-section" className={SELECT_CLASS} value={draftSectionId} onChange={(e) => setDraftSectionId(e.target.value)}>
                        <option value="">Any section</option>
                        {draftSections.map((s) => <option key={s.id} value={s.id}>{s.className} — Section {s.label}</option>)}
                      </select>
                    </FormField>
                  </div>
                  <button
                    type="button"
                    onClick={addQueuedCourse}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-4 text-xs font-semibold text-on-surface hover:bg-surface-container-low"
                  >
                    <Plus className="h-4 w-4 text-primary" aria-hidden="true" />
                    Add Course Assignment
                  </button>
                  {courseQueue.length > 0 ? (
                    <ul className="space-y-2">
                      {courseQueue.map((q, idx) => (
                        <li key={`${q.courseId}-${idx}`} className="flex items-center justify-between gap-2 rounded-xl bg-surface-container-lowest px-3 py-2 text-xs">
                          <span>
                            {courses.find((c) => c.id === q.courseId)?.title} · {years.find((y) => y.id === q.academicYearId)?.label}
                            {q.subjectId ? ` · ${subjects.find((s) => s.id === q.subjectId)?.code ?? ""}` : ""}
                            {q.sectionId ? ` · Sec ${sections.find((s) => s.id === q.sectionId)?.label ?? ""}` : ""}
                          </span>
                          <button
                            type="button"
                            aria-label="Remove assignment"
                            onClick={() => setCourseQueue((prev) => prev.filter((_, i) => i !== idx))}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-error hover:bg-error-container/50"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>

                {/* Optional Class Teacher */}
                <div className="soft-inset space-y-4 rounded-2xl p-4">
                  <h3 className="text-sm font-bold text-on-surface">Class Teacher Responsibility (Optional)</h3>
                  <p className="text-xs text-on-surface-variant">Strictly one active Class Teacher is permitted per class/section.</p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <FormField id="wiz-ct-year" label="Academic Year">
                      <select id="wiz-ct-year" className={SELECT_CLASS} value={ctYearId} onChange={(e) => { setCtYearId(e.target.value); setCtClassId(""); setCtSectionId(""); }}>
                        <option value="">None</option>
                        {years.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}
                      </select>
                    </FormField>
                    <FormField id="wiz-ct-class" label="Class">
                      <select id="wiz-ct-class" className={SELECT_CLASS} value={ctClassId} onChange={(e) => { setCtClassId(e.target.value); setCtSectionId(""); }}>
                        <option value="">Select class</option>
                        {ctClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </FormField>
                    <FormField id="wiz-ct-section" label="Section">
                      <select id="wiz-ct-section" className={SELECT_CLASS} value={ctSectionId} onChange={(e) => setCtSectionId(e.target.value)}>
                        <option value="">Select section</option>
                        {ctSections.map((s) => <option key={s.id} value={s.id}>Section {s.label}</option>)}
                      </select>
                    </FormField>
                  </div>
                  {ctExisting ? (
                    <div role="alert" className="rounded-xl border border-warning/50 bg-warning-container/60 p-3 text-xs text-on-warning-container">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <div className="space-y-2">
                          <p>
                            Active Class Teacher already assigned: <strong>{ctExisting.facultyName}</strong> ({ctExisting.employeeCode}).
                          </p>
                          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 font-semibold">
                            <input type="checkbox" checked={ctReplaceConfirmed} onChange={(e) => setCtReplaceConfirmed(e.target.checked)} className="h-5 w-5 accent-primary" />
                            Explicitly replace {ctExisting.facultyName} and preserve history
                          </label>
                        </div>
                      </div>
                    </div>
                  ) : null}
                  {fieldErrors.classTeacher ? <p role="alert" className="text-xs font-medium text-error">{fieldErrors.classTeacher}</p> : null}
                </div>
              </section>
            ) : null}

            {step === 6 ? (
              <section className="space-y-4">
                <h2 className="text-lg font-bold text-on-surface">Step 6 — Review &amp; Confirm</h2>
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  <div className="soft-inset rounded-xl p-3">
                    <dt className="text-xs text-on-surface-variant">Full Name</dt>
                    <dd className="font-semibold text-on-surface">{fullName}</dd>
                  </div>
                  <div className="soft-inset rounded-xl p-3">
                    <dt className="text-xs text-on-surface-variant">Employee Code</dt>
                    <dd className="font-mono-tabular font-semibold text-on-surface">{employeeCode}</dd>
                  </div>
                  <div className="soft-inset rounded-xl p-3">
                    <dt className="text-xs text-on-surface-variant">Registered Mobile (OTP)</dt>
                    <dd className="font-mono-tabular font-semibold text-on-surface">{normalizeIndianPhoneE164(phone) ?? phone}</dd>
                  </div>
                  <div className="soft-inset rounded-xl p-3">
                    <dt className="text-xs text-on-surface-variant">Designation</dt>
                    <dd className="font-semibold text-on-surface">{designation}</dd>
                  </div>
                  <div className="soft-inset rounded-xl p-3">
                    <dt className="text-xs text-on-surface-variant">College &amp; Department</dt>
                    <dd className="font-semibold text-on-surface">{selectedCollege?.name ?? collegeSlug} · {selectedDept?.name ?? "No department"}</dd>
                  </div>
                  <div className="soft-inset rounded-xl p-3">
                    <dt className="text-xs text-on-surface-variant">Initial Assignments</dt>
                    <dd className="font-semibold text-on-surface">
                      {courseQueue.length} Course Teacher · {ctSectionId ? "1 Class Teacher" : "0 Class Teacher"}
                    </dd>
                  </div>
                </dl>
              </section>
            ) : null}

            <div className="mt-6 flex flex-col-reverse gap-2 border-t border-outline-variant pt-5 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={step === 1 ? () => router.push("/faculty") : () => setStep((p) => Math.max(1, p - 1))}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-outline-variant bg-surface-container-low px-4 text-sm font-semibold text-on-surface hover:bg-surface-container"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                {step === 1 ? "Cancel" : "Previous"}
              </button>
              {step < 6 ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-on-primary hover:opacity-90"
                >
                  Continue
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSubmit()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-on-primary hover:opacity-90 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {submitting ? "Registering..." : "Confirm & Register Faculty"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
