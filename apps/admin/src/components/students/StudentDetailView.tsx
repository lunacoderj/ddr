"use client";

import { ApiClientError } from "@ddr/api-client";
import type {
  AcademicCollegeRecord,
  AcademicYearRecord,
  AccountStatus,
  ClassRecord,
  CollegeSlug,
  CourseRecord,
  SectionRecord,
  StudentDetail,
} from "@ddr/contracts";
import { formatDateIst } from "@ddr/utils";
import {
  ArrowLeft,
  CalendarRange,
  Edit3,
  History,
  Phone,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ConfirmDialog, Modal } from "@/components/Dialogs";
import { FormField } from "@/components/FormControls";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StatusStates";
import { useToast } from "@/components/Toast";
import { useAdminAuth } from "@/lib/admin-auth-context";
import { INPUT_CLASS, SELECT_CLASS, StatusBadge, TEXTAREA_CLASS } from "./student-ui";

type DetailTab = "overview" | "personal" | "academic" | "enrollments" | "activity";

const TABS: readonly { id: DetailTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "personal", label: "Personal Information" },
  { id: "academic", label: "Academic Information" },
  { id: "enrollments", label: "Enrollment History" },
  { id: "activity", label: "Activity History" },
];

export function StudentDetailView({ studentId }: { studentId: string }) {
  const { getApiClient } = useAdminAuth();
  const { showToast } = useToast();

  const [student, setStudent] = useState<StudentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>("overview");

  // Reference academic datasets for assignment modal
  const [colleges, setColleges] = useState<AcademicCollegeRecord[]>([]);
  const [courses, setCourses] = useState<CourseRecord[]>([]);
  const [years, setYears] = useState<AcademicYearRecord[]>([]);
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [sections, setSections] = useState<SectionRecord[]>([]);

  // Modal states
  const [editOpen, setEditOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [statusConfirmOpen, setStatusConfirmOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [completeMobileReqId, setCompleteMobileReqId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Edit profile form
  const [editFullName, setEditFullName] = useState("");
  const [editDob, setEditDob] = useState("");
  const [editGender, setEditGender] = useState("");
  const [editGuardian, setEditGuardian] = useState("");
  const [editEmail, setEditEmail] = useState("");

  // Assignment form
  const [assignCollege, setAssignCollege] = useState<CollegeSlug>("paramedical");
  const [assignCourseId, setAssignCourseId] = useState("");
  const [assignYearId, setAssignYearId] = useState("");
  const [assignClassId, setAssignClassId] = useState("");
  const [assignSectionId, setAssignSectionId] = useState("");
  const [assignRoll, setAssignRoll] = useState("");

  // Status form
  const [nextStatus, setNextStatus] = useState<AccountStatus>("active");
  const [statusReason, setStatusReason] = useState("");

  // Mobile change form
  const [newPhone, setNewPhone] = useState("");
  const [mobileReason, setMobileReason] = useState("");

  const loadStudent = useCallback(async () => {
    const client = getApiClient();
    if (!client) {
      setError("Backend API client is not configured.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await client.adminGetStudent(studentId);
      setStudent(res.data);
    } catch (err) {
      setStudent(null);
      setError(err instanceof ApiClientError ? err.message : "Unable to load student profile.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient, studentId]);

  const loadAcademicRefs = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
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
    } catch {
      // Ignore background ref errors
    }
  }, [getApiClient]);

  useEffect(() => {
    void loadStudent();
    void loadAcademicRefs();
  }, [loadStudent, loadAcademicRefs]);

  const openEditModal = () => {
    if (!student) return;
    setEditFullName(student.fullName);
    setEditDob(student.dateOfBirth ?? "");
    setEditGender(student.gender ?? "");
    setEditGuardian(student.guardianName ?? "");
    setEditEmail(student.email ?? "");
    setModalError(null);
    setEditOpen(true);
  };

  const openAssignModal = () => {
    if (!student) return;
    setAssignCollege(student.collegeSlug);
    setAssignCourseId(student.currentEnrollment?.courseId ?? "");
    setAssignYearId(student.currentEnrollment?.academicYearId ?? "");
    setAssignClassId(student.currentEnrollment?.classId ?? "");
    setAssignSectionId(student.currentEnrollment?.sectionId ?? "");
    setAssignRoll(student.currentEnrollment?.rollNumber ?? "");
    setModalError(null);
    setAssignOpen(true);
  };

  const openStatusModal = () => {
    if (!student) return;
    setNextStatus((student.accountStatus ?? "active") as AccountStatus);
    setStatusReason("");
    setModalError(null);
    setStatusOpen(true);
  };

  const openMobileModal = () => {
    setNewPhone("");
    setMobileReason("");
    setModalError(null);
    setMobileOpen(true);
  };

  const filteredCourses = useMemo(
    () => courses.filter((c) => c.collegeSlug === assignCollege),
    [courses, assignCollege],
  );
  const filteredYears = years;
  const filteredClasses = useMemo(
    () =>
      classes.filter((cls) => {
        if (cls.collegeSlug !== assignCollege) return false;
        if (assignCourseId && cls.courseId !== assignCourseId) return false;
        if (assignYearId && cls.academicYearId !== assignYearId) return false;
        return true;
      }),
    [classes, assignCollege, assignCourseId, assignYearId],
  );
  const filteredSections = useMemo(
    () => sections.filter((s) => s.classId === assignClassId),
    [sections, assignClassId],
  );

  const handleSaveProfile = async () => {
    const client = getApiClient();
    if (!client || !student) return;
    setBusy(true);
    setModalError(null);
    try {
      const res = await client.adminUpdateStudentProfile(student.id, {
        fullName: editFullName.trim(),
        dateOfBirth: editDob.trim() || null,
        gender: editGender.trim() || null,
        guardianName: editGuardian.trim() || null,
        email: editEmail.trim() || null,
      });
      setStudent(res.data);
      setEditOpen(false);
      showToast("Student profile updated.", "success");
    } catch (err) {
      setModalError(err instanceof ApiClientError ? err.message : "Failed to update profile.");
    } finally {
      setBusy(false);
    }
  };

  const handleAssignEnrollment = async () => {
    const client = getApiClient();
    if (!client || !student) return;
    if (!assignCourseId || !assignYearId || !assignClassId || !assignSectionId) {
      setModalError("Select college, course, academic year, class, and section.");
      return;
    }
    setBusy(true);
    setModalError(null);
    try {
      const res = await client.adminAssignStudentEnrollment(student.id, {
        collegeSlug: assignCollege,
        courseId: assignCourseId,
        academicYearId: assignYearId,
        classId: assignClassId,
        sectionId: assignSectionId,
        rollNumber: assignRoll.trim() || null,
        status: "enrolled",
      });
      setStudent(res.data);
      setAssignOpen(false);
      showToast("Academic assignment updated.", "success");
    } catch (err) {
      setModalError(err instanceof ApiClientError ? err.message : "Failed to update enrollment.");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmStatusUpdate = async () => {
    const client = getApiClient();
    if (!client || !student) return;
    setBusy(true);
    setModalError(null);
    try {
      const res = await client.adminUpdateStudentStatus(student.id, {
        status: nextStatus,
        reason: statusReason.trim(),
      });
      setStudent(res.data);
      setStatusConfirmOpen(false);
      setStatusOpen(false);
      showToast(`Student status changed to ${nextStatus}.`, "success");
    } catch (err) {
      setStatusConfirmOpen(false);
      setModalError(err instanceof ApiClientError ? err.message : "Failed to update status.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateMobileChange = async () => {
    const client = getApiClient();
    if (!client || !student) return;
    if (mobileReason.trim().length < 5) {
      setModalError("Provide a reason (minimum 5 characters) for the audit trail.");
      return;
    }
    setBusy(true);
    setModalError(null);
    try {
      await client.adminCreateStudentMobileChangeRequest(student.id, {
        newPhone: newPhone.trim(),
        reason: mobileReason.trim(),
      });
      setMobileOpen(false);
      showToast("Mobile-number change request logged.", "success");
      await loadStudent();
    } catch (err) {
      setModalError(err instanceof ApiClientError ? err.message : "Failed to submit mobile change request.");
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteMobileChange = async () => {
    const client = getApiClient();
    if (!client || !student || !completeMobileReqId) return;
    setBusy(true);
    try {
      const res = await client.adminCompleteStudentMobileChangeRequest(student.id, completeMobileReqId);
      setCompleteMobileReqId(null);
      showToast(
        `Mobile number updated. ${res.data.revokedSessions} active session(s) revoked.`,
        "success",
      );
      await loadStudent();
    } catch (err) {
      setCompleteMobileReqId(null);
      showToast(
        err instanceof ApiClientError ? err.message : "Failed to complete mobile change.",
        "error",
      );
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingState label="Loading student profile..." />;
  if (error || !student) {
    return (
      <div className="space-y-4">
        <PageHeader
          breadcrumbs={[
            { label: "Dashboard", href: "/" },
            { label: "Students", href: "/students" },
            { label: "Profile" },
          ]}
          title="Student Profile"
          description="View and manage an individual student record."
        />
        <ErrorState description={error ?? "Student record was not found."} onRetry={() => void loadStudent()} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Students", href: "/students" },
          { label: student.fullName },
        ]}
        eyebrow={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={student.accountStatus ?? student.status} />
            <span className="rounded-full bg-surface-container-high px-2.5 py-1 font-mono-tabular text-xs font-semibold text-on-surface">
              {student.admissionNumber}
            </span>
          </div>
        }
        title={student.fullName}
        description={`${student.collegeName}${student.currentEnrollment ? ` · ${student.currentEnrollment.courseTitle}` : ""}`}
        actions={
          <>
            <Link
              href="/students"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs font-semibold text-on-surface hover:bg-surface-container-low"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Directory
            </Link>
            <button
              type="button"
              onClick={openEditModal}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs font-semibold text-on-surface hover:bg-surface-container-low"
            >
              <Edit3 className="h-4 w-4" aria-hidden="true" />
              Edit Profile
            </button>
            <button
              type="button"
              onClick={openAssignModal}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs font-semibold text-on-surface hover:bg-surface-container-low"
            >
              <CalendarRange className="h-4 w-4" aria-hidden="true" />
              Change Assignment
            </button>
            <button
              type="button"
              onClick={openStatusModal}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 text-xs font-semibold text-on-primary hover:opacity-90"
            >
              <UserCheck className="h-4 w-4" aria-hidden="true" />
              Update Status
            </button>
          </>
        }
      />

      {/* Profile Tabs */}
      <div role="tablist" aria-label="Student profile sections" className="flex flex-wrap gap-2">
        {TABS.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[44px] rounded-xl px-4 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
                selected
                  ? "bg-primary text-on-primary"
                  : "border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Overview */}
      {activeTab === "overview" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="soft-card rounded-2xl p-5">
            <h2 className="mb-3 text-sm font-bold text-on-surface">Identification &amp; Login</h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-on-surface-variant">Admission Number</dt>
                <dd className="font-mono-tabular font-semibold text-on-surface">{student.admissionNumber}</dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-variant">Current Roll Number</dt>
                <dd className="font-mono-tabular font-semibold text-on-surface">
                  {student.currentEnrollment?.rollNumber ?? "Not assigned"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-variant">Registered Mobile (OTP)</dt>
                <dd className="font-mono-tabular font-semibold text-on-surface">
                  {student.primaryMobile ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-variant">Account Status</dt>
                <dd className="mt-1"><StatusBadge status={student.accountStatus ?? student.status} /></dd>
              </div>
            </dl>
            <button
              type="button"
              onClick={openMobileModal}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-low px-4 text-xs font-semibold text-on-surface hover:bg-surface-container"
            >
              <Phone className="h-4 w-4 text-primary" aria-hidden="true" />
              Admin Mobile Number Change
            </button>
          </section>

          <section className="soft-card rounded-2xl p-5">
            <h2 className="mb-3 text-sm font-bold text-on-surface">Current Academic Placement</h2>
            {student.currentEnrollment ? (
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-on-surface-variant">College</dt>
                  <dd className="font-semibold text-on-surface">{student.collegeName}</dd>
                </div>
                <div>
                  <dt className="text-xs text-on-surface-variant">Course</dt>
                  <dd className="font-semibold text-on-surface">{student.currentEnrollment.courseTitle}</dd>
                </div>
                <div>
                  <dt className="text-xs text-on-surface-variant">Class &amp; Section</dt>
                  <dd className="font-semibold text-on-surface">
                    {student.currentEnrollment.className} — Section {student.currentEnrollment.sectionLabel}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-on-surface-variant">Academic Year</dt>
                  <dd className="font-semibold text-on-surface">{student.currentEnrollment.academicYearLabel}</dd>
                </div>
              </dl>
            ) : (
              <EmptyState title="No active enrollment" description="Assign this student to a class and section." />
            )}
          </section>
        </div>
      ) : null}

      {/* Personal */}
      {activeTab === "personal" ? (
        <section className="soft-card rounded-2xl p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-on-surface">Personal Information</h2>
            <button
              type="button"
              onClick={openEditModal}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-low px-3 text-xs font-semibold text-on-surface hover:bg-surface-container"
            >
              <Edit3 className="h-4 w-4" aria-hidden="true" />
              Edit
            </button>
          </div>
          <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt className="text-xs text-on-surface-variant">Full Name</dt>
              <dd className="font-semibold text-on-surface">{student.fullName}</dd>
            </div>
            <div>
              <dt className="text-xs text-on-surface-variant">Date of Birth</dt>
              <dd className="font-medium text-on-surface">{student.dateOfBirth ?? "Not provided"}</dd>
            </div>
            <div>
              <dt className="text-xs text-on-surface-variant">Gender</dt>
              <dd className="font-medium capitalize text-on-surface">{student.gender ?? "Not provided"}</dd>
            </div>
            <div>
              <dt className="text-xs text-on-surface-variant">Parent / Guardian</dt>
              <dd className="font-medium text-on-surface">{student.guardianName ?? "Not provided"}</dd>
            </div>
            <div>
              <dt className="text-xs text-on-surface-variant">Email</dt>
              <dd className="font-medium text-on-surface">{student.email ?? "Not provided"}</dd>
            </div>
            <div>
              <dt className="text-xs text-on-surface-variant">Registered Mobile</dt>
              <dd className="font-mono-tabular font-semibold text-on-surface">{student.primaryMobile ?? "—"}</dd>
            </div>
          </dl>
        </section>
      ) : null}

      {/* Academic */}
      {activeTab === "academic" ? (
        <section className="soft-card space-y-5 rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-on-surface">Admission &amp; Academic Details</h2>
            <button
              type="button"
              onClick={openAssignModal}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-low px-3 text-xs font-semibold text-on-surface hover:bg-surface-container"
            >
              Change Assignment
            </button>
          </div>
          {student.admission ? (
            <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <dt className="text-xs text-on-surface-variant">Admitted Course</dt>
                <dd className="font-semibold text-on-surface">{student.admission.courseTitle}</dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-variant">Admission Academic Year</dt>
                <dd className="font-medium text-on-surface">{student.admission.academicYearLabel}</dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-variant">Admission Date</dt>
                <dd className="font-medium text-on-surface">{student.admission.admittedOn}</dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-variant">Quota / Category</dt>
                <dd className="font-medium text-on-surface">{student.admission.quotaCategory ?? "Not specified"}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-on-surface-variant">Notes</dt>
                <dd className="font-medium text-on-surface">{student.admission.notes ?? "—"}</dd>
              </div>
            </dl>
          ) : (
            <EmptyState title="No admission record linked" description="Admission details will appear here once recorded." />
          )}
        </section>
      ) : null}

      {/* Enrollment History */}
      {activeTab === "enrollments" ? (
        <section className="soft-card space-y-4 rounded-2xl p-5">
          <h2 className="text-base font-bold text-on-surface">Enrollment History</h2>
          {student.enrollmentHistory.length === 0 ? (
            <EmptyState title="No enrollment records" description="Academic enrollment changes will appear chronologically here." />
          ) : (
            <ul className="space-y-3">
              {student.enrollmentHistory.map((enr) => (
                <li key={enr.id} className="soft-inset flex flex-col gap-2 rounded-xl p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-on-surface">
                      {enr.courseTitle} — {enr.className} (Section {enr.sectionLabel})
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      {enr.academicYearLabel} · Roll: {enr.rollNumber ?? "—"} · Added {formatDateIst(enr.createdAtIso)}
                    </p>
                  </div>
                  <StatusBadge status={enr.status} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {/* Activity History */}
      {activeTab === "activity" ? (
        <div className="space-y-4">
          <section className="soft-card space-y-3 rounded-2xl p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-on-surface">
              <Phone className="h-4 w-4 text-primary" aria-hidden="true" />
              Mobile Number Change Requests
            </h2>
            {student.mobileChangeRequests.length === 0 ? (
              <EmptyState title="No mobile change requests" description="No admin-initiated mobile-number changes have been recorded." />
            ) : (
              <ul className="space-y-3">
                {student.mobileChangeRequests.map((req) => (
                  <li key={req.id} className="soft-inset flex flex-col gap-3 rounded-xl p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-mono-tabular text-sm font-semibold text-on-surface">
                        {req.oldMobileE164} → {req.newMobileE164}
                      </p>
                      <p className="text-xs text-on-surface-variant">
                        {req.reason} · Created {formatDateIst(req.createdAtIso)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={req.status} />
                      {req.status === "requested" || req.status === "approved" ? (
                        <button
                          type="button"
                          onClick={() => setCompleteMobileReqId(req.id)}
                          className="min-h-[44px] rounded-xl bg-primary px-3 text-xs font-semibold text-on-primary hover:opacity-90"
                        >
                          Complete Change
                        </button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="soft-card space-y-3 rounded-2xl p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-on-surface">
              <ShieldAlert className="h-4 w-4 text-primary" aria-hidden="true" />
              Status History
            </h2>
            {student.statusHistory.length === 0 ? (
              <EmptyState title="No status changes" description="Status transitions will appear here with actor and reason." />
            ) : (
              <ul className="space-y-2">
                {student.statusHistory.map((h) => (
                  <li key={h.id} className="soft-inset flex flex-col gap-1 rounded-xl p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs font-semibold text-on-surface">
                        {h.previousStatus ?? "initial"} → {h.newStatus}
                      </p>
                      <p className="text-xs text-on-surface-variant">{h.reason}</p>
                    </div>
                    <span className="text-xs text-on-surface-variant">{formatDateIst(h.changedAtIso)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="soft-card space-y-3 rounded-2xl p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-on-surface">
              <History className="h-4 w-4 text-primary" aria-hidden="true" />
              Audit History
            </h2>
            {student.auditHistory.length === 0 ? (
              <EmptyState title="No audit events" description="Administrative audit entries for this student will appear here." />
            ) : (
              <ul className="space-y-2">
                {student.auditHistory.map((a) => (
                  <li key={a.id} className="soft-inset flex items-center justify-between gap-2 rounded-xl p-3 text-xs">
                    <code className="font-semibold text-on-surface">{a.action}</code>
                    <span className="text-on-surface-variant">{formatDateIst(a.createdAtIso)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}

      {/* Edit Profile Modal */}
      <Modal
        open={editOpen}
        title="Edit Student Profile"
        description="Update personal metadata. Registered mobile number requires the dedicated admin mobile-change workflow."
        onClose={() => setEditOpen(false)}
        footer={
          <>
            <button type="button" onClick={() => setEditOpen(false)} className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-semibold text-on-surface">
              Cancel
            </button>
            <button type="button" disabled={busy} onClick={() => void handleSaveProfile()} className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60">
              {busy ? "Saving..." : "Save Changes"}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {modalError ? <p role="alert" className="rounded-xl bg-error-container p-3 text-xs text-on-error-container">{modalError}</p> : null}
          <FormField id="edit-full-name" label="Full Name" required>
            <input id="edit-full-name" className={INPUT_CLASS} value={editFullName} onChange={(e) => setEditFullName(e.target.value)} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="edit-dob" label="Date of Birth">
              <input id="edit-dob" type="date" className={INPUT_CLASS} value={editDob} onChange={(e) => setEditDob(e.target.value)} />
            </FormField>
            <FormField id="edit-gender" label="Gender">
              <select id="edit-gender" className={SELECT_CLASS} value={editGender} onChange={(e) => setEditGender(e.target.value)}>
                <option value="">Not specified</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
                <option value="prefer_not_to_say">Prefer not to say</option>
              </select>
            </FormField>
          </div>
          <FormField id="edit-guardian" label="Parent / Guardian Name">
            <input id="edit-guardian" className={INPUT_CLASS} value={editGuardian} onChange={(e) => setEditGuardian(e.target.value)} />
          </FormField>
          <FormField id="edit-email" label="Email Address">
            <input id="edit-email" type="email" className={INPUT_CLASS} value={editEmail} onChange={(e) => setEditEmail(e.target.value)} />
          </FormField>
        </div>
      </Modal>

      {/* Change Academic Assignment Modal */}
      <Modal
        open={assignOpen}
        title="Change Academic Assignment"
        description="Assign this student to a verified college, course, academic year, class, and section. Cross-college mismatches are rejected by the backend."
        onClose={() => setAssignOpen(false)}
        footer={
          <>
            <button type="button" onClick={() => setAssignOpen(false)} className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-semibold text-on-surface">
              Cancel
            </button>
            <button type="button" disabled={busy} onClick={() => void handleAssignEnrollment()} className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60">
              {busy ? "Updating..." : "Save Assignment"}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {modalError ? <p role="alert" className="rounded-xl bg-error-container p-3 text-xs text-on-error-container">{modalError}</p> : null}
          <FormField id="assign-college" label="College" required>
            <select
              id="assign-college"
              className={SELECT_CLASS}
              value={assignCollege}
              onChange={(e) => {
                setAssignCollege(e.target.value as CollegeSlug);
                setAssignCourseId("");
                setAssignYearId("");
                setAssignClassId("");
                setAssignSectionId("");
              }}
            >
              {colleges.map((c) => (
                <option key={c.slug} value={c.slug}>{c.name}</option>
              ))}
            </select>
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="assign-course" label="Course" required>
              <select
                id="assign-course"
                className={SELECT_CLASS}
                value={assignCourseId}
                onChange={(e) => {
                  setAssignCourseId(e.target.value);
                  setAssignClassId("");
                  setAssignSectionId("");
                }}
              >
                <option value="">Select course</option>
                {filteredCourses.map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
            </FormField>
            <FormField id="assign-year" label="Academic Year" required>
              <select
                id="assign-year"
                className={SELECT_CLASS}
                value={assignYearId}
                onChange={(e) => {
                  setAssignYearId(e.target.value);
                  setAssignClassId("");
                  setAssignSectionId("");
                }}
              >
                <option value="">Select year</option>
                {filteredYears.map((y) => (
                  <option key={y.id} value={y.id}>{y.label}</option>
                ))}
              </select>
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="assign-class" label="Class" required>
              <select
                id="assign-class"
                className={SELECT_CLASS}
                value={assignClassId}
                onChange={(e) => {
                  setAssignClassId(e.target.value);
                  setAssignSectionId("");
                }}
              >
                <option value="">Select class</option>
                {filteredClasses.map((cls) => (
                  <option key={cls.id} value={cls.id}>{cls.name}</option>
                ))}
              </select>
            </FormField>
            <FormField id="assign-section" label="Section" required>
              <select id="assign-section" className={SELECT_CLASS} value={assignSectionId} onChange={(e) => setAssignSectionId(e.target.value)}>
                <option value="">Select section</option>
                {filteredSections.map((s) => (
                  <option key={s.id} value={s.id}>Section {s.label}</option>
                ))}
              </select>
            </FormField>
          </div>
          <FormField id="assign-roll" label="Roll Number">
            <input id="assign-roll" className={INPUT_CLASS} value={assignRoll} onChange={(e) => setAssignRoll(e.target.value)} placeholder="Optional" />
          </FormField>
        </div>
      </Modal>

      {/* Update Status Modal */}
      <Modal
        open={statusOpen}
        title="Update Student Account Status"
        description="Status changes synchronize with authentication access. Suspending or deactivating revokes all active login sessions immediately."
        onClose={() => setStatusOpen(false)}
        footer={
          <>
            <button type="button" onClick={() => setStatusOpen(false)} className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-semibold text-on-surface">
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (statusReason.trim().length < 3) {
                  setModalError("Provide a brief reason for the status transition.");
                  return;
                }
                setModalError(null);
                setStatusConfirmOpen(true);
              }}
              className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary"
            >
              Review &amp; Confirm
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {modalError ? <p role="alert" className="rounded-xl bg-error-container p-3 text-xs text-on-error-container">{modalError}</p> : null}
          <FormField id="status-select" label="New Status" required>
            <select id="status-select" className={SELECT_CLASS} value={nextStatus} onChange={(e) => setNextStatus(e.target.value as AccountStatus)}>
              <option value="active">Active</option>
              <option value="pending">Pending</option>
              <option value="suspended">Suspended</option>
              <option value="deactivated">Deactivated</option>
            </select>
          </FormField>
          <FormField id="status-reason" label="Administrative Reason" required>
            <textarea
              id="status-reason"
              className={TEXTAREA_CLASS}
              value={statusReason}
              onChange={(e) => setStatusReason(e.target.value)}
              placeholder="Reason recorded in status & audit history"
            />
          </FormField>
        </div>
      </Modal>

      <ConfirmDialog
        open={statusConfirmOpen}
        title="Confirm Status Transition"
        message={
          nextStatus === "suspended" || nextStatus === "deactivated"
            ? `Change ${student.fullName} to "${nextStatus}"? All active login sessions will be revoked immediately.`
            : `Change ${student.fullName} to "${nextStatus}"? This action will be recorded in the audit log.`
        }
        confirmLabel="Confirm Status Change"
        destructive={nextStatus === "suspended" || nextStatus === "deactivated"}
        onConfirm={() => void handleConfirmStatusUpdate()}
        onCancel={() => setStatusConfirmOpen(false)}
      />

      {/* Admin Mobile Change Modal */}
      <Modal
        open={mobileOpen}
        title="Admin Mobile-Number Change"
        description="Students cannot change their own registered OTP number. Log a verified change request here and complete it to rotate the number and revoke existing sessions."
        onClose={() => setMobileOpen(false)}
        footer={
          <>
            <button type="button" onClick={() => setMobileOpen(false)} className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-semibold text-on-surface">
              Cancel
            </button>
            <button type="button" disabled={busy} onClick={() => void handleCreateMobileChange()} className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60">
              {busy ? "Submitting..." : "Create Request"}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {modalError ? <p role="alert" className="rounded-xl bg-error-container p-3 text-xs text-on-error-container">{modalError}</p> : null}
          <FormField id="mobile-new-phone" label="New Registered Mobile Number" required>
            <input id="mobile-new-phone" type="tel" className={INPUT_CLASS} value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="+919876543210" />
          </FormField>
          <FormField id="mobile-reason" label="Verification Reason" required>
            <textarea id="mobile-reason" className={TEXTAREA_CLASS} value={mobileReason} onChange={(e) => setMobileReason(e.target.value)} placeholder="Describe identity verification completed before changing mobile" />
          </FormField>
        </div>
      </Modal>

      <ConfirmDialog
        open={completeMobileReqId !== null}
        title="Complete Mobile Number Change"
        message="This updates the student's registered OTP login number and immediately revokes all active sessions so the student must re-authenticate."
        confirmLabel="Complete & Revoke Sessions"
        destructive
        onConfirm={() => void handleCompleteMobileChange()}
        onCancel={() => setCompleteMobileReqId(null)}
      />
    </div>
  );
}
