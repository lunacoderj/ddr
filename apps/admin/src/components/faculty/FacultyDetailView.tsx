"use client";

import { ApiClientError } from "@ddr/api-client";
import type {
  AcademicCollegeRecord,
  AcademicYearRecord,
  AccountStatus,
  ClassRecord,
  ClassTeacherAssignmentDetail,
  CollegeSlug,
  CourseRecord,
  DepartmentRecord,
  FacultyDetail,
  SectionRecord,
  SubjectRecord,
} from "@ddr/contracts";
import { formatDateIst } from "@ddr/utils";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpenCheck,
  Building2,
  Edit3,
  History,
  Phone,
  Plus,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ConfirmDialog, Modal } from "@/components/Dialogs";
import { FormField } from "@/components/FormControls";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StatusStates";
import { useToast } from "@/components/Toast";
import { INPUT_CLASS, SELECT_CLASS, StatusBadge, TEXTAREA_CLASS } from "@/components/students/student-ui";
import { useAdminAuth } from "@/lib/admin-auth-context";

type FacultyTab =
  | "overview"
  | "personal"
  | "employment"
  | "affiliation"
  | "course_assignments"
  | "class_teacher"
  | "history"
  | "activity";

const TABS: readonly { id: FacultyTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "personal", label: "Personal Information" },
  { id: "employment", label: "Employment Information" },
  { id: "affiliation", label: "College & Department" },
  { id: "course_assignments", label: "Teaching Assignments" },
  { id: "class_teacher", label: "Class Teacher" },
  { id: "history", label: "Assignment History" },
  { id: "activity", label: "Activity History" },
];

export function FacultyDetailView({ facultyId }: { facultyId: string }) {
  const { getApiClient } = useAdminAuth();
  const { showToast } = useToast();

  const [faculty, setFaculty] = useState<FacultyDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<FacultyTab>("overview");

  // Reference academic datasets
  const [colleges, setColleges] = useState<AcademicCollegeRecord[]>([]);
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [courses, setCourses] = useState<CourseRecord[]>([]);
  const [years, setYears] = useState<AcademicYearRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [sections, setSections] = useState<SectionRecord[]>([]);

  // Modals & busy states
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [affilOpen, setAffilOpen] = useState(false);
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [ctModalOpen, setCtModalOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [statusConfirmOpen, setStatusConfirmOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [completeMobileReqId, setCompleteMobileReqId] = useState<string | null>(null);
  const [deactivateCourseId, setDeactivateCourseId] = useState<string | null>(null);
  const [deactivateCtId, setDeactivateCtId] = useState<string | null>(null);

  // Edit profile form
  const [editFullName, setEditFullName] = useState("");
  const [editDesignation, setEditDesignation] = useState("");
  const [editQualification, setEditQualification] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPublic, setEditPublic] = useState(false);

  // Affiliation form
  const [affilCollege, setAffilCollege] = useState<CollegeSlug>("paramedical");
  const [affilDeptId, setAffilDeptId] = useState("");

  // Course Teacher modal form
  const [ctAssignCourseId, setCtAssignCourseId] = useState("");
  const [ctAssignYearId, setCtAssignYearId] = useState("");
  const [ctAssignSubjectId, setCtAssignSubjectId] = useState("");
  const [ctAssignSectionId, setCtAssignSectionId] = useState("");

  // Class Teacher modal form
  const [clsYearId, setClsYearId] = useState("");
  const [clsClassId, setClsClassId] = useState("");
  const [clsSectionId, setClsSectionId] = useState("");
  const [clsReason, setClsReason] = useState("");
  const [existingSectionCt, setExistingSectionCt] = useState<ClassTeacherAssignmentDetail | null>(null);
  const [replaceConfirmed, setReplaceConfirmed] = useState(false);

  // Status form
  const [nextStatus, setNextStatus] = useState<AccountStatus>("active");
  const [statusReason, setStatusReason] = useState("");

  // Mobile change form
  const [newPhone, setNewPhone] = useState("");
  const [mobileReason, setMobileReason] = useState("");

  const loadFaculty = useCallback(async () => {
    const client = getApiClient();
    if (!client) {
      setError("Backend API client is not configured.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await client.adminGetFaculty(facultyId);
      setFaculty(res.data);
    } catch (err) {
      setFaculty(null);
      setError(err instanceof ApiClientError ? err.message : "Unable to load faculty profile.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient, facultyId]);

  const loadRefs = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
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
    } catch {
      // ignore background ref error
    }
  }, [getApiClient]);

  useEffect(() => {
    void loadFaculty();
    void loadRefs();
  }, [loadFaculty, loadRefs]);

  // Live lookup of current active Class Teacher when picking section in Class Teacher modal
  useEffect(() => {
    const client = getApiClient();
    if (!client || !ctModalOpen || !clsSectionId) {
      setExistingSectionCt(null);
      setReplaceConfirmed(false);
      return;
    }
    let active = true;
    (async () => {
      try {
        const res = await client.adminLookupActiveClassTeacher(clsSectionId);
        if (!active) return;
        setExistingSectionCt(res.data);
        setReplaceConfirmed(false);
      } catch {
        if (active) setExistingSectionCt(null);
      }
    })();
    return () => {
      active = false;
    };
  }, [getApiClient, ctModalOpen, clsSectionId]);

  const activeCourses = faculty?.courseAssignments.filter((c) => c.isActive) ?? [];
  const activeClassTeacher = faculty?.classTeacherAssignments.filter((c) => c.isActive) ?? [];

  const facultyCourses = useMemo(
    () => (faculty ? courses.filter((c) => c.collegeSlug === faculty.collegeSlug) : []),
    [courses, faculty],
  );
  const assignSubjects = useMemo(
    () => (ctAssignCourseId ? subjects.filter((s) => s.courseId === ctAssignCourseId) : []),
    [subjects, ctAssignCourseId],
  );
  const assignSections = useMemo(
    () =>
      sections.filter((sec) => {
        const cls = classes.find((c) => c.id === sec.classId);
        if (!cls || !faculty) return false;
        if (cls.collegeSlug !== faculty.collegeSlug) return false;
        if (ctAssignCourseId && cls.courseId !== ctAssignCourseId) return false;
        if (ctAssignYearId && cls.academicYearId !== ctAssignYearId) return false;
        return true;
      }),
    [sections, classes, faculty, ctAssignCourseId, ctAssignYearId],
  );
  const modalClasses = useMemo(
    () =>
      classes.filter((cls) => {
        if (!faculty || cls.collegeSlug !== faculty.collegeSlug) return false;
        if (clsYearId && cls.academicYearId !== clsYearId) return false;
        return true;
      }),
    [classes, faculty, clsYearId],
  );
  const modalSections = useMemo(
    () => (clsClassId ? sections.filter((s) => s.classId === clsClassId) : []),
    [sections, clsClassId],
  );
  const affilDepts = useMemo(
    () => departments.filter((d) => d.collegeSlug === affilCollege),
    [departments, affilCollege],
  );

  const handleSaveProfile = async () => {
    const client = getApiClient();
    if (!client || !faculty) return;
    setBusy(true);
    setModalError(null);
    try {
      const res = await client.adminUpdateFacultyProfile(faculty.id, {
        fullName: editFullName.trim(),
        designation: editDesignation.trim(),
        qualification: editQualification.trim() || null,
        email: editEmail.trim() || null,
        isPublicListed: editPublic,
      });
      setFaculty(res.data);
      setEditOpen(false);
      showToast("Faculty profile updated.", "success");
    } catch (err) {
      setModalError(err instanceof ApiClientError ? err.message : "Failed to update profile.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAffiliation = async () => {
    const client = getApiClient();
    if (!client || !faculty) return;
    setBusy(true);
    setModalError(null);
    try {
      const res = await client.adminUpdateFacultyAffiliation(faculty.id, {
        collegeSlug: affilCollege,
        departmentId: affilDeptId || null,
      });
      setFaculty(res.data);
      setAffilOpen(false);
      showToast("College & department affiliation updated.", "success");
    } catch (err) {
      setModalError(err instanceof ApiClientError ? err.message : "Failed to update affiliation.");
    } finally {
      setBusy(false);
    }
  };

  const handleAssignCourse = async () => {
    const client = getApiClient();
    if (!client || !faculty) return;
    if (!ctAssignCourseId || !ctAssignYearId) {
      setModalError("Select both Course and Academic Year.");
      return;
    }
    setBusy(true);
    setModalError(null);
    try {
      const res = await client.adminAssignCourseTeacher(faculty.id, {
        collegeSlug: faculty.collegeSlug,
        courseId: ctAssignCourseId,
        academicYearId: ctAssignYearId,
        subjectId: ctAssignSubjectId || null,
        sectionId: ctAssignSectionId || null,
      });
      setFaculty(res.data);
      setCourseModalOpen(false);
      showToast("Course Teacher assignment added.", "success");
    } catch (err) {
      setModalError(err instanceof ApiClientError ? err.message : "Failed to assign Course Teacher.");
    } finally {
      setBusy(false);
    }
  };

  const handleAssignClassTeacher = async () => {
    const client = getApiClient();
    if (!client || !faculty) return;
    if (!clsYearId || !clsClassId || !clsSectionId) {
      setModalError("Select Academic Year, Class, and Section.");
      return;
    }
    const occupiedByOther = existingSectionCt && existingSectionCt.facultyId !== faculty.id;
    if (occupiedByOther && !replaceConfirmed) {
      setModalError("Confirm explicit replacement of the active Class Teacher to continue.");
      return;
    }
    setBusy(true);
    setModalError(null);
    try {
      const res = await client.adminAssignClassTeacher(faculty.id, {
        collegeSlug: faculty.collegeSlug,
        academicYearId: clsYearId,
        classId: clsClassId,
        sectionId: clsSectionId,
        replaceExisting: Boolean(occupiedByOther && replaceConfirmed),
        reason: clsReason.trim() || undefined,
      });
      setFaculty(res.data);
      setCtModalOpen(false);
      showToast(
        occupiedByOther ? "Class Teacher replaced atomically." : "Class Teacher responsibility assigned.",
        "success",
      );
    } catch (err) {
      setModalError(err instanceof ApiClientError ? err.message : "Failed to assign Class Teacher.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeactivateCourse = async () => {
    const client = getApiClient();
    if (!client || !faculty || !deactivateCourseId) return;
    setBusy(true);
    try {
      const res = await client.adminDeactivateCourseAssignment(faculty.id, deactivateCourseId);
      setFaculty(res.data);
      setDeactivateCourseId(null);
      showToast("Course Teacher assignment deactivated.", "success");
    } catch (err) {
      setDeactivateCourseId(null);
      showToast(err instanceof ApiClientError ? err.message : "Failed to deactivate assignment.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleDeactivateCt = async () => {
    const client = getApiClient();
    if (!client || !faculty || !deactivateCtId) return;
    setBusy(true);
    try {
      const res = await client.adminDeactivateClassTeacherAssignment(faculty.id, deactivateCtId);
      setFaculty(res.data);
      setDeactivateCtId(null);
      showToast("Class Teacher responsibility deactivated.", "success");
    } catch (err) {
      setDeactivateCtId(null);
      showToast(err instanceof ApiClientError ? err.message : "Failed to deactivate Class Teacher.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmStatusUpdate = async () => {
    const client = getApiClient();
    if (!client || !faculty) return;
    setBusy(true);
    try {
      const res = await client.adminUpdateFacultyStatus(faculty.id, {
        status: nextStatus,
        reason: statusReason.trim(),
      });
      setFaculty(res.data);
      setStatusConfirmOpen(false);
      setStatusOpen(false);
      showToast(`Faculty status changed to ${nextStatus}.`, "success");
    } catch (err) {
      setStatusConfirmOpen(false);
      setModalError(err instanceof ApiClientError ? err.message : "Failed to update status.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateMobileChange = async () => {
    const client = getApiClient();
    if (!client || !faculty) return;
    if (mobileReason.trim().length < 5) {
      setModalError("Provide a reason (minimum 5 characters) for the audit trail.");
      return;
    }
    setBusy(true);
    setModalError(null);
    try {
      await client.adminCreateFacultyMobileChangeRequest(faculty.id, {
        newPhone: newPhone.trim(),
        reason: mobileReason.trim(),
      });
      setMobileOpen(false);
      showToast("Mobile change request created.", "success");
      await loadFaculty();
    } catch (err) {
      setModalError(err instanceof ApiClientError ? err.message : "Failed to create mobile change request.");
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteMobileChange = async () => {
    const client = getApiClient();
    if (!client || !faculty || !completeMobileReqId) return;
    setBusy(true);
    try {
      const res = await client.adminCompleteFacultyMobileChangeRequest(faculty.id, completeMobileReqId);
      setCompleteMobileReqId(null);
      showToast(`Mobile updated. ${res.data.revokedSessions} session(s) revoked.`, "success");
      await loadFaculty();
    } catch (err) {
      setCompleteMobileReqId(null);
      showToast(err instanceof ApiClientError ? err.message : "Failed to complete mobile change.", "error");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingState label="Loading faculty profile..." />;
  if (error || !faculty) {
    return (
      <div className="space-y-4">
        <PageHeader
          breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Faculty", href: "/faculty" }, { label: "Profile" }]}
          title="Faculty Profile"
          description="View and manage faculty profile and teaching responsibilities."
        />
        <ErrorState description={error ?? "Faculty record not found."} onRetry={() => void loadFaculty()} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Faculty", href: "/faculty" },
          { label: faculty.fullName },
        ]}
        eyebrow={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={faculty.accountStatus ?? (faculty.isActive ? "active" : "deactivated")} />
            <span className="rounded-full bg-surface-container-high px-2.5 py-1 font-mono-tabular text-xs font-semibold text-on-surface">
              {faculty.employeeCode}
            </span>
          </div>
        }
        title={faculty.fullName}
        description={`${faculty.designation} · ${faculty.collegeName}${faculty.departmentName ? ` · ${faculty.departmentName}` : ""}`}
        actions={
          <>
            <Link
              href="/faculty"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs font-semibold text-on-surface hover:bg-surface-container-low"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Directory
            </Link>
            <button
              type="button"
              onClick={() => {
                setEditFullName(faculty.fullName);
                setEditDesignation(faculty.designation);
                setEditQualification(faculty.qualification ?? "");
                setEditEmail(faculty.email ?? "");
                setEditPublic(faculty.isPublicListed);
                setModalError(null);
                setEditOpen(true);
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs font-semibold text-on-surface hover:bg-surface-container-low"
            >
              <Edit3 className="h-4 w-4" aria-hidden="true" />
              Edit Profile
            </button>
            <button
              type="button"
              onClick={() => {
                setCtAssignCourseId("");
                setCtAssignYearId("");
                setCtAssignSubjectId("");
                setCtAssignSectionId("");
                setModalError(null);
                setCourseModalOpen(true);
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs font-semibold text-on-surface hover:bg-surface-container-low"
            >
              <BookOpenCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              Assign Course
            </button>
            <button
              type="button"
              onClick={() => {
                setClsYearId("");
                setClsClassId("");
                setClsSectionId("");
                setClsReason("");
                setExistingSectionCt(null);
                setReplaceConfirmed(false);
                setModalError(null);
                setCtModalOpen(true);
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs font-semibold text-on-surface hover:bg-surface-container-low"
            >
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              Assign Class Teacher
            </button>
            <button
              type="button"
              onClick={() => {
                setNextStatus((faculty.accountStatus ?? "active") as AccountStatus);
                setStatusReason("");
                setModalError(null);
                setStatusOpen(true);
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 text-xs font-semibold text-on-primary hover:opacity-90"
            >
              <UserCheck className="h-4 w-4" aria-hidden="true" />
              Update Status
            </button>
          </>
        }
      />

      {/* Tabs */}
      <div role="tablist" aria-label="Faculty profile sections" className="flex flex-wrap gap-2">
        {TABS.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[44px] rounded-xl px-3.5 text-xs font-semibold transition-colors ${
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
            <h2 className="mb-3 text-sm font-bold text-on-surface">Identity &amp; Access</h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-on-surface-variant">Employee Code</dt>
                <dd className="font-mono-tabular font-semibold text-on-surface">{faculty.employeeCode}</dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-variant">Registered Mobile (OTP)</dt>
                <dd className="font-mono-tabular font-semibold text-on-surface">{faculty.primaryMobile ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-variant">Access Status</dt>
                <dd className="mt-1"><StatusBadge status={faculty.accountStatus ?? "active"} /></dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-variant">Public Listing</dt>
                <dd className="font-semibold text-on-surface">{faculty.isPublicListed ? "Approved" : "Hidden"}</dd>
              </div>
            </dl>
            <button
              type="button"
              onClick={() => { setNewPhone(""); setMobileReason(""); setModalError(null); setMobileOpen(true); }}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-low px-4 text-xs font-semibold text-on-surface hover:bg-surface-container"
            >
              <Phone className="h-4 w-4 text-primary" aria-hidden="true" />
              Admin Mobile Number Change
            </button>
          </section>

          <section className="soft-card rounded-2xl p-5">
            <h2 className="mb-3 text-sm font-bold text-on-surface">Academic Responsibilities</h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-on-surface-variant">Active Course Teacher Duties</dt>
                <dd className="font-mono-tabular text-2xl font-bold text-primary">{activeCourses.length}</dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-variant">Active Class Teacher Sections</dt>
                <dd className="font-mono-tabular text-2xl font-bold text-primary">{activeClassTeacher.length}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-on-surface-variant">Affiliation</dt>
                <dd className="font-semibold text-on-surface">
                  {faculty.collegeName} {faculty.departmentName ? `· ${faculty.departmentName}` : ""}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      ) : null}

      {activeTab === "personal" ? (
        <section className="soft-card rounded-2xl p-5">
          <h2 className="mb-4 text-base font-bold text-on-surface">Personal Information</h2>
          <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div><dt className="text-xs text-on-surface-variant">Full Name</dt><dd className="font-semibold text-on-surface">{faculty.fullName}</dd></div>
            <div><dt className="text-xs text-on-surface-variant">Qualification</dt><dd className="font-medium text-on-surface">{faculty.qualification ?? "Not provided"}</dd></div>
            <div><dt className="text-xs text-on-surface-variant">Email</dt><dd className="font-medium text-on-surface">{faculty.email ?? "Not provided"}</dd></div>
            <div><dt className="text-xs text-on-surface-variant">Registered Mobile</dt><dd className="font-mono-tabular font-semibold text-on-surface">{faculty.primaryMobile ?? "—"}</dd></div>
            <div><dt className="text-xs text-on-surface-variant">Public Website Listing</dt><dd className="font-medium text-on-surface">{faculty.isPublicListed ? "Approved" : "Not listed"}</dd></div>
          </dl>
        </section>
      ) : null}

      {activeTab === "employment" ? (
        <section className="soft-card rounded-2xl p-5">
          <h2 className="mb-4 text-base font-bold text-on-surface">Employment Information</h2>
          <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div><dt className="text-xs text-on-surface-variant">Employee Code</dt><dd className="font-mono-tabular font-semibold text-on-surface">{faculty.employeeCode}</dd></div>
            <div><dt className="text-xs text-on-surface-variant">Designation</dt><dd className="font-semibold text-on-surface">{faculty.designation}</dd></div>
            <div><dt className="text-xs text-on-surface-variant">Active Status</dt><dd className="mt-1"><StatusBadge status={faculty.accountStatus ?? (faculty.isActive ? "active" : "deactivated")} /></dd></div>
            <div><dt className="text-xs text-on-surface-variant">Record Created</dt><dd className="font-medium text-on-surface">{formatDateIst(faculty.createdAtIso)}</dd></div>
          </dl>
        </section>
      ) : null}

      {activeTab === "affiliation" ? (
        <section className="soft-card space-y-4 rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold text-on-surface">
              <Building2 className="h-4 w-4 text-primary" aria-hidden="true" />
              College &amp; Department
            </h2>
            <button
              type="button"
              onClick={() => {
                setAffilCollege(faculty.collegeSlug);
                setAffilDeptId(faculty.departmentId ?? "");
                setModalError(null);
                setAffilOpen(true);
              }}
              className="inline-flex min-h-[44px] items-center rounded-xl border border-outline-variant bg-surface-container-low px-3 text-xs font-semibold text-on-surface hover:bg-surface-container"
            >
              Update Affiliation
            </button>
          </div>
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div><dt className="text-xs text-on-surface-variant">Primary College</dt><dd className="font-semibold text-on-surface">{faculty.collegeName}</dd></div>
            <div><dt className="text-xs text-on-surface-variant">Department</dt><dd className="font-semibold text-on-surface">{faculty.departmentName ?? "No department assigned"}</dd></div>
          </dl>
        </section>
      ) : null}

      {activeTab === "course_assignments" ? (
        <section className="soft-card space-y-4 rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-on-surface">Course Teacher Assignments</h2>
            <button
              type="button"
              onClick={() => { setCtAssignCourseId(""); setCtAssignYearId(""); setCtAssignSubjectId(""); setCtAssignSectionId(""); setModalError(null); setCourseModalOpen(true); }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-3.5 text-xs font-semibold text-on-primary hover:opacity-90"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Assign Course
            </button>
          </div>
          {activeCourses.length === 0 ? (
            <EmptyState title="No active Course Teacher assignments" description="Assign one or more courses, subjects, or sections in this faculty member's college." />
          ) : (
            <ul className="space-y-3">
              {activeCourses.map((ca) => (
                <li key={ca.id} className="soft-inset flex flex-col gap-3 rounded-xl p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-on-surface">
                      {ca.courseTitle} {ca.subjectTitle ? `— ${ca.subjectCode}: ${ca.subjectTitle}` : ""}
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      {ca.academicYearLabel} {ca.sectionLabel ? `· ${ca.className} (Section ${ca.sectionLabel})` : "· All sections"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeactivateCourseId(ca.id)}
                    className="min-h-[44px] rounded-xl border border-error/40 bg-error-container/40 px-3 text-xs font-semibold text-on-error-container hover:bg-error-container/70"
                  >
                    Deactivate
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {activeTab === "class_teacher" ? (
        <section className="soft-card space-y-4 rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-on-surface">Class Teacher Responsibilities</h2>
            <button
              type="button"
              onClick={() => { setClsYearId(""); setClsClassId(""); setClsSectionId(""); setClsReason(""); setExistingSectionCt(null); setReplaceConfirmed(false); setModalError(null); setCtModalOpen(true); }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-3.5 text-xs font-semibold text-on-primary hover:opacity-90"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Assign / Replace
            </button>
          </div>
          {activeClassTeacher.length === 0 ? (
            <EmptyState title="No active Class Teacher responsibility" description="Assign a class/section. If another faculty member is already active, explicit replacement confirmation is required." />
          ) : (
            <ul className="space-y-3">
              {activeClassTeacher.map((ct) => (
                <li key={ct.id} className="soft-inset flex flex-col gap-3 rounded-xl p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-on-surface">
                      {ct.className} — Section {ct.sectionLabel}
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      {ct.courseTitle} · {ct.academicYearLabel} · Since {ct.assignedFrom}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeactivateCtId(ct.id)}
                    className="min-h-[44px] rounded-xl border border-error/40 bg-error-container/40 px-3 text-xs font-semibold text-on-error-container hover:bg-error-container/70"
                  >
                    Relieve
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {activeTab === "history" ? (
        <div className="space-y-4">
          <section className="soft-card space-y-3 rounded-2xl p-5">
            <h2 className="text-base font-bold text-on-surface">Course Teacher History</h2>
            {faculty.courseAssignments.length === 0 ? (
              <EmptyState title="No course assignment history" description="All assigned and deactivated course duties appear here." />
            ) : (
              <ul className="space-y-2">
                {faculty.courseAssignments.map((ca) => (
                  <li key={ca.id} className="soft-inset flex items-center justify-between gap-2 rounded-xl p-3 text-xs">
                    <span>{ca.courseTitle} {ca.subjectCode ? `(${ca.subjectCode})` : ""} · {ca.academicYearLabel}</span>
                    <StatusBadge status={ca.isActive ? "active" : "deactivated"} />
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="soft-card space-y-3 rounded-2xl p-5">
            <h2 className="text-base font-bold text-on-surface">Class Teacher History</h2>
            {faculty.classTeacherAssignments.length === 0 ? (
              <EmptyState title="No Class Teacher history" description="Past and current Class Teacher appointments appear here." />
            ) : (
              <ul className="space-y-2">
                {faculty.classTeacherAssignments.map((ct) => (
                  <li key={ct.id} className="soft-inset flex flex-col gap-1 rounded-xl p-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                    <span>{ct.className} — Section {ct.sectionLabel} ({ct.assignedFrom} → {ct.assignedTo ?? "present"})</span>
                    <StatusBadge status={ct.isActive ? "active" : "deactivated"} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}

      {activeTab === "activity" ? (
        <div className="space-y-4">
          <section className="soft-card space-y-3 rounded-2xl p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-on-surface">
              <Phone className="h-4 w-4 text-primary" aria-hidden="true" />
              Mobile Number Change Requests
            </h2>
            {faculty.mobileChangeRequests.length === 0 ? (
              <EmptyState title="No mobile change requests" description="No admin-managed mobile changes recorded." />
            ) : (
              <ul className="space-y-2">
                {faculty.mobileChangeRequests.map((req) => (
                  <li key={req.id} className="soft-inset flex flex-col gap-2 rounded-xl p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-mono-tabular text-xs font-semibold text-on-surface">{req.oldMobileE164} → {req.newMobileE164}</p>
                      <p className="text-xs text-on-surface-variant">{req.reason}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={req.status} />
                      {req.status === "requested" || req.status === "approved" ? (
                        <button type="button" onClick={() => setCompleteMobileReqId(req.id)} className="min-h-[44px] rounded-xl bg-primary px-3 text-xs font-semibold text-on-primary">
                          Complete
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
            {faculty.statusHistory.length === 0 ? (
              <EmptyState title="No status transitions" description="Account status changes appear here." />
            ) : (
              <ul className="space-y-2">
                {faculty.statusHistory.map((h) => (
                  <li key={h.id} className="soft-inset flex items-center justify-between gap-2 rounded-xl p-3 text-xs">
                    <span><strong>{h.previousStatus ?? "initial"} → {h.newStatus}</strong> · {h.reason}</span>
                    <span className="text-on-surface-variant">{formatDateIst(h.changedAtIso)}</span>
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
            {faculty.auditHistory.length === 0 ? (
              <EmptyState title="No audit events" description="Audit entries appear here." />
            ) : (
              <ul className="space-y-2">
                {faculty.auditHistory.map((a) => (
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
      <Modal open={editOpen} title="Edit Faculty Profile" onClose={() => setEditOpen(false)} footer={
        <>
          <button type="button" onClick={() => setEditOpen(false)} className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-semibold text-on-surface">Cancel</button>
          <button type="button" disabled={busy} onClick={() => void handleSaveProfile()} className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60">{busy ? "Saving..." : "Save Changes"}</button>
        </>
      }>
        <div className="space-y-4">
          {modalError ? <p role="alert" className="rounded-xl bg-error-container p-3 text-xs text-on-error-container">{modalError}</p> : null}
          <FormField id="ef-name" label="Full Name" required><input id="ef-name" className={INPUT_CLASS} value={editFullName} onChange={(e) => setEditFullName(e.target.value)} /></FormField>
          <FormField id="ef-desig" label="Designation" required><input id="ef-desig" className={INPUT_CLASS} value={editDesignation} onChange={(e) => setEditDesignation(e.target.value)} /></FormField>
          <FormField id="ef-qual" label="Qualification"><input id="ef-qual" className={INPUT_CLASS} value={editQualification} onChange={(e) => setEditQualification(e.target.value)} /></FormField>
          <FormField id="ef-email" label="Email"><input id="ef-email" type="email" className={INPUT_CLASS} value={editEmail} onChange={(e) => setEditEmail(e.target.value)} /></FormField>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-on-surface">
            <input type="checkbox" checked={editPublic} onChange={(e) => setEditPublic(e.target.checked)} className="h-5 w-5 accent-primary" />
            Approve for public website listing
          </label>
        </div>
      </Modal>

      {/* Affiliation Modal */}
      <Modal open={affilOpen} title="Update College & Department" description="Cross-college relocation requires deactivating active teaching assignments first." onClose={() => setAffilOpen(false)} footer={
        <>
          <button type="button" onClick={() => setAffilOpen(false)} className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-semibold text-on-surface">Cancel</button>
          <button type="button" disabled={busy} onClick={() => void handleSaveAffiliation()} className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60">{busy ? "Saving..." : "Save Affiliation"}</button>
        </>
      }>
        <div className="space-y-4">
          {modalError ? <p role="alert" className="rounded-xl bg-error-container p-3 text-xs text-on-error-container">{modalError}</p> : null}
          <FormField id="af-col" label="College" required>
            <select id="af-col" className={SELECT_CLASS} value={affilCollege} onChange={(e) => { setAffilCollege(e.target.value as CollegeSlug); setAffilDeptId(""); }}>
              {colleges.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </select>
          </FormField>
          <FormField id="af-dept" label="Department">
            <select id="af-dept" className={SELECT_CLASS} value={affilDeptId} onChange={(e) => setAffilDeptId(e.target.value)}>
              <option value="">No department</option>
              {affilDepts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </FormField>
        </div>
      </Modal>

      {/* Assign Course Teacher Modal */}
      <Modal open={courseModalOpen} title="Assign Course Teacher" description={`Assign courses, subjects, and optional sections within ${faculty.collegeName}.`} onClose={() => setCourseModalOpen(false)} footer={
        <>
          <button type="button" onClick={() => setCourseModalOpen(false)} className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-semibold text-on-surface">Cancel</button>
          <button type="button" disabled={busy} onClick={() => void handleAssignCourse()} className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60">{busy ? "Assigning..." : "Confirm Assignment"}</button>
        </>
      }>
        <div className="space-y-4">
          {modalError ? <p role="alert" className="rounded-xl bg-error-container p-3 text-xs text-on-error-container">{modalError}</p> : null}
          <FormField id="ac-course" label="Course" required>
            <select id="ac-course" className={SELECT_CLASS} value={ctAssignCourseId} onChange={(e) => { setCtAssignCourseId(e.target.value); setCtAssignSubjectId(""); setCtAssignSectionId(""); }}>
              <option value="">Select course</option>
              {facultyCourses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </FormField>
          <FormField id="ac-year" label="Academic Year" required>
            <select id="ac-year" className={SELECT_CLASS} value={ctAssignYearId} onChange={(e) => { setCtAssignYearId(e.target.value); setCtAssignSectionId(""); }}>
              <option value="">Select academic year</option>
              {years.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}
            </select>
          </FormField>
          <FormField id="ac-subject" label="Subject (Optional)">
            <select id="ac-subject" className={SELECT_CLASS} value={ctAssignSubjectId} onChange={(e) => setCtAssignSubjectId(e.target.value)}>
              <option value="">All / general</option>
              {assignSubjects.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.title}</option>)}
            </select>
          </FormField>
          <FormField id="ac-section" label="Section (Optional)">
            <select id="ac-section" className={SELECT_CLASS} value={ctAssignSectionId} onChange={(e) => setCtAssignSectionId(e.target.value)}>
              <option value="">Any section</option>
              {assignSections.map((s) => <option key={s.id} value={s.id}>{s.className} — Section {s.label}</option>)}
            </select>
          </FormField>
        </div>
      </Modal>

      {/* Assign / Replace Class Teacher Modal */}
      <Modal open={ctModalOpen} title="Assign Class Teacher" description="Strictly one active Class Teacher may exist per class/section. Occupied sections require explicit replacement confirmation." onClose={() => setCtModalOpen(false)} footer={
        <>
          <button type="button" onClick={() => setCtModalOpen(false)} className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-semibold text-on-surface">Cancel</button>
          <button type="button" disabled={busy} onClick={() => void handleAssignClassTeacher()} className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60">
            {busy ? "Saving..." : existingSectionCt && existingSectionCt.facultyId !== faculty.id ? "Replace Class Teacher" : "Confirm Assignment"}
          </button>
        </>
      }>
        <div className="space-y-4">
          {modalError ? <p role="alert" className="rounded-xl bg-error-container p-3 text-xs text-on-error-container">{modalError}</p> : null}
          <FormField id="ct-year" label="Academic Year" required>
            <select id="ct-year" className={SELECT_CLASS} value={clsYearId} onChange={(e) => { setClsYearId(e.target.value); setClsClassId(""); setClsSectionId(""); }}>
              <option value="">Select academic year</option>
              {years.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}
            </select>
          </FormField>
          <FormField id="ct-class" label="Class" required>
            <select id="ct-class" className={SELECT_CLASS} value={clsClassId} onChange={(e) => { setClsClassId(e.target.value); setClsSectionId(""); }}>
              <option value="">Select class</option>
              {modalClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </FormField>
          <FormField id="ct-section" label="Section" required>
            <select id="ct-section" className={SELECT_CLASS} value={clsSectionId} onChange={(e) => setClsSectionId(e.target.value)}>
              <option value="">Select section</option>
              {modalSections.map((s) => <option key={s.id} value={s.id}>Section {s.label}</option>)}
            </select>
          </FormField>
          {existingSectionCt ? (
            existingSectionCt.facultyId === faculty.id ? (
              <p className="rounded-xl bg-info-container p-3 text-xs font-medium text-on-info-container">
                {faculty.fullName} is already the active Class Teacher for this section.
              </p>
            ) : (
              <div role="alert" className="space-y-2 rounded-xl border border-warning/50 bg-warning-container/60 p-3 text-xs text-on-warning-container">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <p>
                    Currently assigned to <strong>{existingSectionCt.facultyName}</strong> ({existingSectionCt.employeeCode}) since {existingSectionCt.assignedFrom}.
                  </p>
                </div>
                <label className="flex min-h-[44px] cursor-pointer items-center gap-2 font-semibold">
                  <input type="checkbox" checked={replaceConfirmed} onChange={(e) => setReplaceConfirmed(e.target.checked)} className="h-5 w-5 accent-primary" />
                  Explicitly replace and archive previous appointment
                </label>
                <FormField id="ct-reason" label="Replacement Reason (Optional)">
                  <input id="ct-reason" className={INPUT_CLASS} value={clsReason} onChange={(e) => setClsReason(e.target.value)} placeholder="Recorded in audit history" />
                </FormField>
              </div>
            )
          ) : null}
        </div>
      </Modal>

      {/* Status Modal */}
      <Modal open={statusOpen} title="Update Faculty Account Status" description="Suspending or deactivating sets faculty inactive and revokes all active login sessions immediately." onClose={() => setStatusOpen(false)} footer={
        <>
          <button type="button" onClick={() => setStatusOpen(false)} className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-semibold text-on-surface">Cancel</button>
          <button type="button" onClick={() => { if (statusReason.trim().length < 3) { setModalError("Provide a brief reason."); return; } setModalError(null); setStatusConfirmOpen(true); }} className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary">Review &amp; Confirm</button>
        </>
      }>
        <div className="space-y-4">
          {modalError ? <p role="alert" className="rounded-xl bg-error-container p-3 text-xs text-on-error-container">{modalError}</p> : null}
          <FormField id="fs-status" label="New Status" required>
            <select id="fs-status" className={SELECT_CLASS} value={nextStatus} onChange={(e) => setNextStatus(e.target.value as AccountStatus)}>
              <option value="active">Active</option>
              <option value="pending">Pending</option>
              <option value="suspended">Suspended</option>
              <option value="deactivated">Deactivated</option>
            </select>
          </FormField>
          <FormField id="fs-reason" label="Reason" required>
            <textarea id="fs-reason" className={TEXTAREA_CLASS} value={statusReason} onChange={(e) => setStatusReason(e.target.value)} placeholder="Reason recorded in status & audit history" />
          </FormField>
        </div>
      </Modal>

      {/* Mobile Change Modal */}
      <Modal open={mobileOpen} title="Admin Mobile-Number Change" onClose={() => setMobileOpen(false)} footer={
        <>
          <button type="button" onClick={() => setMobileOpen(false)} className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-semibold text-on-surface">Cancel</button>
          <button type="button" disabled={busy} onClick={() => void handleCreateMobileChange()} className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60">{busy ? "Submitting..." : "Create Request"}</button>
        </>
      }>
        <div className="space-y-4">
          {modalError ? <p role="alert" className="rounded-xl bg-error-container p-3 text-xs text-on-error-container">{modalError}</p> : null}
          <FormField id="fm-phone" label="New Mobile Number" required><input id="fm-phone" type="tel" className={INPUT_CLASS} value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="+919876543210" /></FormField>
          <FormField id="fm-reason" label="Verification Reason" required><textarea id="fm-reason" className={TEXTAREA_CLASS} value={mobileReason} onChange={(e) => setMobileReason(e.target.value)} /></FormField>
        </div>
      </Modal>

      <ConfirmDialog open={statusConfirmOpen} title="Confirm Status Change" message={`Change ${faculty.fullName} to "${nextStatus}"? Active sessions will be revoked if suspended or deactivated.`} confirmLabel="Confirm" destructive={nextStatus === "suspended" || nextStatus === "deactivated"} onConfirm={() => void handleConfirmStatusUpdate()} onCancel={() => setStatusConfirmOpen(false)} />
      <ConfirmDialog open={deactivateCourseId !== null} title="Deactivate Course Assignment" message="Remove this active Course Teacher responsibility while preserving historical records?" confirmLabel="Deactivate" destructive onConfirm={() => void handleDeactivateCourse()} onCancel={() => setDeactivateCourseId(null)} />
      <ConfirmDialog open={deactivateCtId !== null} title="Relieve Class Teacher" message="End this active Class Teacher appointment and mark the section open for a new assignment?" confirmLabel="Relieve" destructive onConfirm={() => void handleDeactivateCt()} onCancel={() => setDeactivateCtId(null)} />
      <ConfirmDialog open={completeMobileReqId !== null} title="Complete Mobile Change" message="Rotate the registered OTP mobile number and immediately revoke all active login sessions?" confirmLabel="Complete & Revoke" destructive onConfirm={() => void handleCompleteMobileChange()} onCancel={() => setCompleteMobileReqId(null)} />
    </div>
  );
}
