"use client";

import { ApiClientError } from "@ddr/api-client";
import {
  normalizeIndianPhoneE164,
  type AcademicCollegeRecord,
  type AcademicYearRecord,
  type AccountStatus,
  type ClassRecord,
  type CollegeSlug,
  type CourseRecord,
  type SectionRecord,
} from "@ddr/contracts";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FormField } from "@/components/FormControls";
import { ErrorState, LoadingState, PageHeader } from "@/components/StatusStates";
import { useToast } from "@/components/Toast";
import { useAdminAuth } from "@/lib/admin-auth-context";
import { INPUT_CLASS, SELECT_CLASS, TEXTAREA_CLASS } from "./student-ui";

const STEPS = [
  { id: 1, title: "Personal" },
  { id: 2, title: "Contact" },
  { id: 3, title: "Admission" },
  { id: 4, title: "Academic" },
  { id: 5, title: "Review" },
] as const;

export function StudentRegistrationWizard() {
  const router = useRouter();
  const { getApiClient } = useAdminAuth();
  const { showToast } = useToast();

  const [step, setStep] = useState(1);
  const [loadingRef, setLoadingRef] = useState(true);
  const [refError, setRefError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Reference data from Stage 3 Academic APIs
  const [colleges, setColleges] = useState<AcademicCollegeRecord[]>([]);
  const [courses, setCourses] = useState<CourseRecord[]>([]);
  const [years, setYears] = useState<AcademicYearRecord[]>([]);
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [sections, setSections] = useState<SectionRecord[]>([]);

  // Form values
  const [fullName, setFullName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [gender, setGender] = useState("");
  const [guardianName, setGuardianName] = useState("");

  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");

  const [collegeSlug, setCollegeSlug] = useState<CollegeSlug | "">("");
  const [admissionNumber, setAdmissionNumber] = useState("");
  const [admittedOn, setAdmittedOn] = useState(() => new Date().toISOString().slice(0, 10));
  const [quotaCategory, setQuotaCategory] = useState("");
  const [notes, setNotes] = useState("");
  const [initialStatus, setInitialStatus] = useState<AccountStatus>("active");

  const [courseId, setCourseId] = useState("");
  const [academicYearId, setAcademicYearId] = useState("");
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [rollNumber, setRollNumber] = useState("");

  const loadReferenceData = useCallback(async () => {
    const client = getApiClient();
    if (!client) {
      setRefError("Backend API client is not configured.");
      setLoadingRef(false);
      return;
    }
    setLoadingRef(true);
    setRefError(null);
    try {
      const [colRes, crsRes, yrRes, clsRes, secRes] = await Promise.all([
        client.adminAcademicColleges(),
        client.adminListCourses({ limit: 100 }),
        client.adminListAcademicYears({ limit: 100 }),
        client.adminListClasses({ limit: 100 }),
        client.adminListSections({ limit: 100 }),
      ]);
      setColleges(colRes.data);
      setCourses(crsRes.data);
      setYears(yrRes.data);
      setClasses(clsRes.data);
      setSections(secRes.data);
    } catch (err) {
      setRefError(
        err instanceof ApiClientError ? err.message : "Unable to load academic reference data.",
      );
    } finally {
      setLoadingRef(false);
    }
  }, [getApiClient]);

  useEffect(() => {
    void loadReferenceData();
  }, [loadReferenceData]);

  // Dynamic hierarchy filtering
  const filteredCourses = useMemo(
    () => (collegeSlug ? courses.filter((c) => c.collegeSlug === collegeSlug) : []),
    [courses, collegeSlug],
  );
  const filteredYears = years;
  const filteredClasses = useMemo(
    () =>
      classes.filter((cls) => {
        if (collegeSlug && cls.collegeSlug !== collegeSlug) return false;
        if (courseId && cls.courseId !== courseId) return false;
        if (academicYearId && cls.academicYearId !== academicYearId) return false;
        return true;
      }),
    [classes, collegeSlug, courseId, academicYearId],
  );
  const filteredSections = useMemo(
    () => (classId ? sections.filter((s) => s.classId === classId) : []),
    [sections, classId],
  );

  const selectedCollege = colleges.find((c) => c.slug === collegeSlug);
  const selectedCourse = courses.find((c) => c.id === courseId);
  const selectedYear = years.find((y) => y.id === academicYearId);
  const selectedClass = classes.find((c) => c.id === classId);
  const selectedSection = sections.find((s) => s.id === sectionId);

  const validateStep = (targetStep: number): boolean => {
    const errors: Record<string, string> = {};
    if (targetStep === 1) {
      if (fullName.trim().length < 2) errors.fullName = "Enter the student's full legal name.";
    } else if (targetStep === 2) {
      if (!normalizeIndianPhoneE164(phone)) {
        errors.phone = "Enter a valid 10-digit Indian mobile number.";
      }
      if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        errors.email = "Enter a valid email address or leave blank.";
      }
    } else if (targetStep === 3) {
      if (!collegeSlug) errors.collegeSlug = "Select the admitting institution.";
      if (admissionNumber.trim().length < 2) {
        errors.admissionNumber = "Enter the institutional admission number.";
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(admittedOn)) {
        errors.admittedOn = "Choose a valid admission date.";
      }
    } else if (targetStep === 4) {
      if (!courseId) errors.courseId = "Select a course offered by the chosen college.";
      if (!academicYearId) errors.academicYearId = "Select the academic year.";
      if (!classId) errors.classId = "Select a compatible class.";
      if (!sectionId) errors.sectionId = "Select a section in the chosen class.";
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleNext = () => {
    if (!validateStep(step)) return;
    setSubmitError(null);
    setStep((prev) => Math.min(5, prev + 1));
  };

  const handleBack = () => {
    setSubmitError(null);
    setStep((prev) => Math.max(1, prev - 1));
  };

  const handleSubmit = async () => {
    for (const s of [1, 2, 3, 4]) {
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
    setFieldErrors({});
    try {
      const res = await client.adminRegisterStudent({
        fullName: fullName.trim(),
        dateOfBirth: dateOfBirth.trim() || null,
        gender: gender.trim() || null,
        guardianName: guardianName.trim() || null,
        phone: phone.trim(),
        email: email.trim() || null,
        collegeSlug: collegeSlug as CollegeSlug,
        admissionNumber: admissionNumber.trim(),
        admittedOn,
        quotaCategory: quotaCategory.trim() || null,
        notes: notes.trim() || null,
        courseId,
        academicYearId,
        classId,
        sectionId,
        rollNumber: rollNumber.trim() || null,
        initialStatus,
      });
      showToast(`Registered ${res.data.fullName} (${res.data.admissionNumber}).`, "success");
      router.push(`/students/${res.data.id}`);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setSubmitError(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setSubmitError("Unable to complete student registration. Please try again.");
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
          { label: "Students", href: "/students" },
          { label: "Register Student" },
        ]}
        title="Register New Student"
        description="Complete all five steps to create a student account, admission record, and initial academic enrollment inside one database transaction."
        actions={
          <Link
            href="/students"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-4 text-sm font-semibold text-on-surface hover:bg-surface-container-low"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Directory
          </Link>
        }
      />

      {loadingRef ? (
        <LoadingState label="Loading academic hierarchy..." />
      ) : refError ? (
        <ErrorState description={refError} onRetry={() => void loadReferenceData()} />
      ) : (
        <div className="mx-auto max-w-3xl space-y-6">
          {/* Stepper */}
          <ol aria-label="Registration steps" className="grid grid-cols-5 gap-2">
            {STEPS.map((item) => {
              const active = step === item.id;
              const complete = step > item.id;
              return (
                <li
                  key={item.id}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center transition-colors ${
                    active
                      ? "border-primary bg-primary-container/50 text-on-surface"
                      : complete
                        ? "border-success/40 bg-success-container/40 text-on-success-container"
                        : "border-outline-variant bg-surface-container-lowest text-on-surface-variant"
                  }`}
                >
                  <span
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                      active
                        ? "bg-primary text-on-primary"
                        : complete
                          ? "bg-success text-on-primary"
                          : "bg-surface-container-high text-on-surface-variant"
                    }`}
                  >
                    {complete ? <Check className="h-4 w-4" aria-hidden="true" /> : item.id}
                  </span>
                  <span className="hidden text-xs font-semibold sm:block">{item.title}</span>
                </li>
              );
            })}
          </ol>

          {/* Form Card */}
          <div className="soft-card rounded-2xl p-5 sm:p-6">
            {submitError ? (
              <div role="alert" className="mb-5 rounded-xl border border-error/40 bg-error-container/60 p-3.5 text-xs font-medium text-on-error-container">
                {submitError}
              </div>
            ) : null}

            {step === 1 ? (
              <section aria-labelledby="step-1-heading" className="space-y-4">
                <h2 id="step-1-heading" className="text-lg font-bold text-on-surface">
                  Step 1 — Personal Information
                </h2>
                <FormField id="student-full-name" label="Full Name" required error={fieldErrors.fullName}>
                  <input
                    id="student-full-name"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter full legal name"
                    className={INPUT_CLASS}
                  />
                </FormField>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="student-dob" label="Date of Birth" error={fieldErrors.dateOfBirth}>
                    <input
                      id="student-dob"
                      type="date"
                      value={dateOfBirth}
                      onChange={(e) => setDateOfBirth(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </FormField>
                  <FormField id="student-gender" label="Gender" error={fieldErrors.gender}>
                    <select
                      id="student-gender"
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      className={SELECT_CLASS}
                    >
                      <option value="">Not specified</option>
                      <option value="female">Female</option>
                      <option value="male">Male</option>
                      <option value="other">Other</option>
                      <option value="prefer_not_to_say">Prefer not to say</option>
                    </select>
                  </FormField>
                </div>
                <FormField id="student-guardian" label="Parent / Guardian Name" error={fieldErrors.guardianName}>
                  <input
                    id="student-guardian"
                    type="text"
                    value={guardianName}
                    onChange={(e) => setGuardianName(e.target.value)}
                    placeholder="Optional guardian name"
                    className={INPUT_CLASS}
                  />
                </FormField>
              </section>
            ) : null}

            {step === 2 ? (
              <section aria-labelledby="step-2-heading" className="space-y-4">
                <h2 id="step-2-heading" className="text-lg font-bold text-on-surface">
                  Step 2 — Contact Information
                </h2>
                <div className="soft-inset flex items-start gap-2.5 rounded-xl p-3 text-xs text-on-surface-variant">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <span>
                    This registered mobile number receives login OTPs. Students cannot change their own mobile number; only authorized Super Admins may process a mobile-number change.
                  </span>
                </div>
                <FormField
                  id="student-phone"
                  label="Registered Mobile Number"
                  required
                  hint="Enter a 10-digit Indian mobile number (normalized to +91)."
                  error={fieldErrors.phone}
                >
                  <input
                    id="student-phone"
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+919876543210"
                    className={INPUT_CLASS}
                  />
                </FormField>
                <FormField id="student-email" label="Email Address" error={fieldErrors.email}>
                  <input
                    id="student-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Optional email address"
                    className={INPUT_CLASS}
                  />
                </FormField>
              </section>
            ) : null}

            {step === 3 ? (
              <section aria-labelledby="step-3-heading" className="space-y-4">
                <h2 id="step-3-heading" className="text-lg font-bold text-on-surface">
                  Step 3 — Admission Information
                </h2>
                <FormField id="student-college" label="College" required error={fieldErrors.collegeSlug}>
                  <select
                    id="student-college"
                    value={collegeSlug}
                    onChange={(e) => {
                      setCollegeSlug(e.target.value as CollegeSlug | "");
                      setCourseId("");
                      setAcademicYearId("");
                      setClassId("");
                      setSectionId("");
                    }}
                    className={SELECT_CLASS}
                  >
                    <option value="">Select college</option>
                    {colleges.map((col) => (
                      <option key={col.slug} value={col.slug}>
                        {col.name}
                      </option>
                    ))}
                  </select>
                </FormField>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    id="student-admission-number"
                    label="Admission Number"
                    required
                    hint="Used alongside OTP for student login (not a password)."
                    error={fieldErrors.admissionNumber}
                  >
                    <input
                      id="student-admission-number"
                      type="text"
                      value={admissionNumber}
                      onChange={(e) => setAdmissionNumber(e.target.value)}
                      placeholder="e.g. DDR-PM-2026-001"
                      className={INPUT_CLASS}
                    />
                  </FormField>
                  <FormField id="student-admitted-on" label="Admission Date" required error={fieldErrors.admittedOn}>
                    <input
                      id="student-admitted-on"
                      type="date"
                      value={admittedOn}
                      onChange={(e) => setAdmittedOn(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </FormField>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="student-quota" label="Quota / Category" error={fieldErrors.quotaCategory}>
                    <input
                      id="student-quota"
                      type="text"
                      value={quotaCategory}
                      onChange={(e) => setQuotaCategory(e.target.value)}
                      placeholder="Optional"
                      className={INPUT_CLASS}
                    />
                  </FormField>
                  <FormField id="student-initial-status" label="Initial Account Status" error={fieldErrors.initialStatus}>
                    <select
                      id="student-initial-status"
                      value={initialStatus}
                      onChange={(e) => setInitialStatus(e.target.value as AccountStatus)}
                      className={SELECT_CLASS}
                    >
                      <option value="active">Active</option>
                      <option value="pending">Pending</option>
                      <option value="suspended">Suspended</option>
                      <option value="deactivated">Deactivated</option>
                    </select>
                  </FormField>
                </div>
                <FormField id="student-notes" label="Admission Notes" error={fieldErrors.notes}>
                  <textarea
                    id="student-notes"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional internal admission notes"
                    className={TEXTAREA_CLASS}
                  />
                </FormField>
              </section>
            ) : null}

            {step === 4 ? (
              <section aria-labelledby="step-4-heading" className="space-y-4">
                <h2 id="step-4-heading" className="text-lg font-bold text-on-surface">
                  Step 4 — Academic Assignment
                </h2>
                <p className="text-xs leading-5 text-on-surface-variant">
                  Options are filtered to <span className="font-semibold text-on-surface">{selectedCollege?.name ?? "the selected college"}</span> and re-verified on the backend to block cross-college assignments.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="student-course" label="Course" required error={fieldErrors.courseId}>
                    <select
                      id="student-course"
                      value={courseId}
                      onChange={(e) => {
                        setCourseId(e.target.value);
                        setClassId("");
                        setSectionId("");
                      }}
                      className={SELECT_CLASS}
                    >
                      <option value="">Select course</option>
                      {filteredCourses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                  </FormField>
                  <FormField id="student-year" label="Academic Year" required error={fieldErrors.academicYearId}>
                    <select
                      id="student-year"
                      value={academicYearId}
                      onChange={(e) => {
                        setAcademicYearId(e.target.value);
                        setClassId("");
                        setSectionId("");
                      }}
                      className={SELECT_CLASS}
                    >
                      <option value="">Select academic year</option>
                      {filteredYears.map((y) => (
                        <option key={y.id} value={y.id}>
                          {y.label}
                        </option>
                      ))}
                    </select>
                  </FormField>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="student-class" label="Class" required error={fieldErrors.classId}>
                    <select
                      id="student-class"
                      value={classId}
                      onChange={(e) => {
                        setClassId(e.target.value);
                        setSectionId("");
                      }}
                      className={SELECT_CLASS}
                    >
                      <option value="">Select class</option>
                      {filteredClasses.map((cls) => (
                        <option key={cls.id} value={cls.id}>
                          {cls.name} ({cls.code})
                        </option>
                      ))}
                    </select>
                  </FormField>
                  <FormField id="student-section" label="Section" required error={fieldErrors.sectionId}>
                    <select
                      id="student-section"
                      value={sectionId}
                      onChange={(e) => setSectionId(e.target.value)}
                      className={SELECT_CLASS}
                    >
                      <option value="">Select section</option>
                      {filteredSections.map((s) => (
                        <option key={s.id} value={s.id}>
                          Section {s.label}
                        </option>
                      ))}
                    </select>
                  </FormField>
                </div>
                <FormField
                  id="student-roll-number"
                  label="Roll Number"
                  hint="Optional. Checked for duplicates within the selected section."
                  error={fieldErrors.rollNumber}
                >
                  <input
                    id="student-roll-number"
                    type="text"
                    value={rollNumber}
                    onChange={(e) => setRollNumber(e.target.value)}
                    placeholder="Optional roll number"
                    className={INPUT_CLASS}
                  />
                </FormField>
              </section>
            ) : null}

            {step === 5 ? (
              <section aria-labelledby="step-5-heading" className="space-y-4">
                <h2 id="step-5-heading" className="text-lg font-bold text-on-surface">
                  Step 5 — Review &amp; Confirm
                </h2>
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  <div className="soft-inset rounded-xl p-3">
                    <dt className="text-xs text-on-surface-variant">Full Name</dt>
                    <dd className="font-semibold text-on-surface">{fullName}</dd>
                  </div>
                  <div className="soft-inset rounded-xl p-3">
                    <dt className="text-xs text-on-surface-variant">Registered Mobile</dt>
                    <dd className="font-mono-tabular font-semibold text-on-surface">
                      {normalizeIndianPhoneE164(phone) ?? phone}
                    </dd>
                  </div>
                  <div className="soft-inset rounded-xl p-3">
                    <dt className="text-xs text-on-surface-variant">College</dt>
                    <dd className="font-semibold text-on-surface">{selectedCollege?.name ?? collegeSlug}</dd>
                  </div>
                  <div className="soft-inset rounded-xl p-3">
                    <dt className="text-xs text-on-surface-variant">Admission Number</dt>
                    <dd className="font-mono-tabular font-semibold text-on-surface">{admissionNumber}</dd>
                  </div>
                  <div className="soft-inset rounded-xl p-3">
                    <dt className="text-xs text-on-surface-variant">Course &amp; Year</dt>
                    <dd className="font-semibold text-on-surface">
                      {selectedCourse?.title ?? "—"} · {selectedYear?.label ?? "—"}
                    </dd>
                  </div>
                  <div className="soft-inset rounded-xl p-3">
                    <dt className="text-xs text-on-surface-variant">Class / Section / Roll</dt>
                    <dd className="font-semibold text-on-surface">
                      {selectedClass?.name ?? "—"} / Section {selectedSection?.label ?? "—"}
                      {rollNumber.trim() ? ` / Roll ${rollNumber.trim()}` : ""}
                    </dd>
                  </div>
                  <div className="soft-inset rounded-xl p-3">
                    <dt className="text-xs text-on-surface-variant">Admission Date</dt>
                    <dd className="font-medium text-on-surface">{admittedOn}</dd>
                  </div>
                  <div className="soft-inset rounded-xl p-3">
                    <dt className="text-xs text-on-surface-variant">Initial Status</dt>
                    <dd className="font-semibold capitalize text-on-surface">{initialStatus}</dd>
                  </div>
                </dl>
              </section>
            ) : null}

            {/* Wizard Controls */}
            <div className="mt-6 flex flex-col-reverse gap-2 border-t border-outline-variant pt-5 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={step === 1 ? () => router.push("/students") : handleBack}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-outline-variant bg-surface-container-low px-4 text-sm font-semibold text-on-surface hover:bg-surface-container"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                {step === 1 ? "Cancel" : "Previous"}
              </button>

              {step < 5 ? (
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
                  onClick={() => void handleSubmit()}
                  disabled={submitting}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-on-primary hover:opacity-90 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {submitting ? "Registering..." : "Confirm & Register Student"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
