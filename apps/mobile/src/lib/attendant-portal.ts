import type {
  AttendanceCorrectionRequestItem,
  AttendanceCorrectionStatus,
  AttendanceMode,
  AttendanceSessionDetail,
  AttendanceSessionSlot,
  AttendanceSessionStatus,
  AttendanceStatus,
  AuthSessionUser,
  CollegeAttendanceRule,
  CollegeSlug,
} from "@ddr/contracts";
import type { StudentTone } from "./student-portal.ts";

/**
 * Pure TypeScript Attendant Portal helpers (zero React Native runtime imports
 * so unit tests execute cleanly under `node --experimental-strip-types --test`).
 *
 * Rules mirrored strictly from `packages/db/src/repositories/attendance-workflow-repository.ts`:
 * - Only active users with `attendant` role AND an assigned college may enter.
 * - Morning and Afternoon are completely independent daily sessions.
 * - Unmarked students remain `null` until explicitly marked — NEVER auto-marked `absent`.
 * - `attendance_not_given` is NOT `absent`.
 * - `flexible`: submit transitions straight to `locked`.
 * - `fixed_deadlines` / `custom_deadlines`: submit transitions to `submitted` until deadline passes.
 * - Approved correction unlocks are strictly single-use and relock as `locked_after_correction`.
 */

export interface AttendantDashboardSection {
  sectionId: string;
  sectionLabel: string;
  classId: string;
  className: string;
  courseId: string;
  courseTitle: string;
  studentCount: number;
  morningSession: AttendanceSessionDetail | null;
  afternoonSession: AttendanceSessionDetail | null;
}

export interface AttendantDashboardData {
  college: { id: string; slug: CollegeSlug; name: string };
  rule: CollegeAttendanceRule;
  date: string;
  sections: AttendantDashboardSection[];
  myCorrectionRequests: AttendanceCorrectionRequestItem[];
  unreadNotifications: number;
}

export interface AttendantRosterStudent {
  studentId: string;
  admissionNumber: string;
  rollNumber: string | null;
  fullName: string;
  status: AttendanceStatus | null;
  remarks: string | null;
}

export interface AttendantRosterData {
  section: {
    sectionId: string;
    sectionLabel: string;
    classId: string;
    className: string;
    courseId: string;
    courseTitle: string;
    collegeSlug: CollegeSlug;
  };
  existingSession: AttendanceSessionDetail | null;
  students: AttendantRosterStudent[];
}

export const ATTENDANCE_STATUS_OPTIONS: ReadonlyArray<{
  value: AttendanceStatus;
  label: string;
  shortLabel: string;
  tone: StudentTone;
}> = [
  { value: "present", label: "Present", shortLabel: "P", tone: "success" },
  { value: "absent", label: "Absent", shortLabel: "A", tone: "error" },
  { value: "late", label: "Late", shortLabel: "L", tone: "gold" },
  { value: "excused", label: "Excused", shortLabel: "E", tone: "blue" },
];

export function canAccessAttendantPortal(user: AuthSessionUser | null | undefined): boolean {
  if (!user) return false;
  return (
    user.accountStatus === "active" &&
    user.roles.includes("attendant") &&
    user.attendant !== null
  );
}

// ============================================================================
// IST Date Utilities (`Asia/Kolkata`, zero locale drift)
// ============================================================================

export function isValidIsoDate(raw: string | null | undefined): raw is string {
  if (!raw || typeof raw !== "string") return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function getCurrentIstDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function shiftIsoDate(dateStr: string, deltaDays: number): string {
  if (!isValidIsoDate(dateStr)) return getCurrentIstDate();
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function getSessionStatusMeta(status: AttendanceSessionStatus | null): {
  label: string;
  tone: StudentTone;
} {
  if (!status || status === "not_submitted") {
    return { label: "Not Submitted", tone: "neutral" };
  }
  switch (status) {
    case "draft":
      return { label: "Draft", tone: "info" };
    case "submitted":
      return { label: "Submitted", tone: "blue" };
    case "locked":
      return { label: "Locked", tone: "success" };
    case "correction_requested":
      return { label: "Correction Pending", tone: "warning" };
    case "correction_approved":
      return { label: "Correction Approved", tone: "teal" };
    case "correction_rejected":
      return { label: "Correction Rejected", tone: "error" };
    case "reopened_for_correction":
      return { label: "Unlocked (Correction)", tone: "gold" };
    case "locked_after_correction":
      return { label: "Locked (Corrected)", tone: "purple" };
    case "attendance_not_given":
      return { label: "Attendance Not Given", tone: "warning" };
  }
}

export function getCorrectionStatusMeta(status: AttendanceCorrectionStatus): {
  label: string;
  tone: StudentTone;
} {
  switch (status) {
    case "pending":
      return { label: "Pending Approval", tone: "warning" };
    case "approved":
      return { label: "Approved — Ready to Edit", tone: "teal" };
    case "rejected":
      return { label: "Rejected", tone: "error" };
    case "completed":
      return { label: "Completed & Relocked", tone: "success" };
  }
}

// ============================================================================
// Exact Backend Session Transition & Action Permissions
// ============================================================================

export type SessionActionMode =
  | "mark_new"
  | "edit_draft"
  | "edit_submitted"
  | "apply_correction"
  | "read_only";

export interface SessionActionPermissions {
  mode: SessionActionMode;
  canEditRoster: boolean;
  canSaveDraft: boolean;
  canSubmit: boolean;
  canApplyCorrection: boolean;
  canRequestCorrection: boolean;
  submitWillLockImmediately: boolean;
  submitLabel: string;
  statusNote: string;
}

/**
 * Mirrors `effectiveDeadlinesForMode` in `packages/db/src/repositories/attendance-workflow-repository.ts`.
 * Returns `null` for `flexible` mode (no cutoff deadline).
 */
export function getEffectiveSlotDeadlineTime(
  rule: Pick<CollegeAttendanceRule, "mode" | "morningDeadlineTime" | "afternoonDeadlineTime"> | null | undefined,
  slot: AttendanceSessionSlot,
): string | null {
  if (!rule || rule.mode === "flexible") return null;
  if (rule.mode === "fixed_deadlines") {
    return slot === "morning" ? "12:00" : "16:00";
  }
  return slot === "morning" ? rule.morningDeadlineTime : rule.afternoonDeadlineTime;
}

/**
 * Mirrors server transition rules in `attendance-workflow-repository.ts`.
 * UI uses this strictly for honest UX — backend always enforces authoritatively.
 */
export function getSessionActionPermissions(
  session: AttendanceSessionDetail | null,
  ruleMode: AttendanceMode | null | undefined,
): SessionActionPermissions {
  const isFlexible = ruleMode === "flexible";
  const isDeadlineMode = ruleMode === "fixed_deadlines" || ruleMode === "custom_deadlines";

  if (!session || session.sessionStatus === "not_submitted") {
    return {
      mode: "mark_new",
      canEditRoster: isFlexible || isDeadlineMode,
      canSaveDraft: isFlexible || isDeadlineMode,
      canSubmit: isFlexible || isDeadlineMode,
      canApplyCorrection: false,
      canRequestCorrection: false,
      submitWillLockImmediately: isFlexible,
      submitLabel: isFlexible ? "Confirm & Lock Session" : "Submit Attendance",
      statusNote: isFlexible
        ? "Submitting immediately locks this session. Edits after locking require Principal approval."
        : isDeadlineMode
          ? "Submitting records attendance without locking immediately. You can update it until the deadline passes."
          : "Attendance policy rule is unavailable. Refresh before submitting.",
    };
  }

  switch (session.sessionStatus) {
    case "draft":
      return {
        mode: "edit_draft",
        canEditRoster: isFlexible || isDeadlineMode,
        canSaveDraft: isFlexible || isDeadlineMode,
        canSubmit: isFlexible || isDeadlineMode,
        canApplyCorrection: false,
        canRequestCorrection: false,
        submitWillLockImmediately: isFlexible,
        submitLabel: isFlexible ? "Confirm & Lock Session" : "Submit Attendance",
        statusNote: isFlexible
          ? "Draft saved on server. No absence notifications have been sent yet. Submitting locks this session immediately."
          : isDeadlineMode
            ? "Draft saved on server. No absence notifications have been sent yet. Submitting allows edits until the deadline passes."
            : "Draft saved on server. Refresh to verify the attendance policy rule before submitting.",
      };

    case "submitted":
      if (isDeadlineMode) {
        return {
          mode: "edit_submitted",
          canEditRoster: true,
          canSaveDraft: true,
          canSubmit: true,
          canApplyCorrection: false,
          canRequestCorrection: false,
          submitWillLockImmediately: false,
          submitLabel: "Update Submitted Attendance",
          statusNote: "Submitted. Edits remain allowed only until the server deadline passes.",
        };
      }
      return {
        mode: "read_only",
        canEditRoster: false,
        canSaveDraft: false,
        canSubmit: false,
        canApplyCorrection: false,
        canRequestCorrection: isFlexible,
        submitWillLockImmediately: false,
        submitLabel: isFlexible ? "Locked" : "Policy Unavailable",
        statusNote: isFlexible
          ? "Flexible submitted sessions are locked. Request Principal approval to edit."
          : "Attendance policy rule is unavailable. Refresh to check whether edits are permitted.",
      };

    case "reopened_for_correction":
      return {
        mode: "apply_correction",
        canEditRoster: true,
        canSaveDraft: false,
        canSubmit: false,
        canApplyCorrection: Boolean(session.activeCorrectionRequestId),
        canRequestCorrection: false,
        submitWillLockImmediately: true,
        submitLabel: "Save Correction & Relock",
        statusNote:
          "Principal approved this correction. Single-use unlock: saving immediately relocks the session.",
      };

    case "correction_requested":
      return {
        mode: "read_only",
        canEditRoster: false,
        canSaveDraft: false,
        canSubmit: false,
        canApplyCorrection: false,
        canRequestCorrection: false,
        submitWillLockImmediately: false,
        submitLabel: "Awaiting Principal",
        statusNote: "Correction request is pending Principal review. Editing is paused.",
      };

    case "attendance_not_given":
      return {
        mode: "read_only",
        canEditRoster: false,
        canSaveDraft: false,
        canSubmit: false,
        canApplyCorrection: false,
        canRequestCorrection: true,
        submitWillLockImmediately: false,
        submitLabel: "Attendance Not Given",
        statusNote:
          "Attendance Not Given (NOT marked Absent). Request Principal approval to record late attendance.",
      };

    case "locked":
    case "locked_after_correction":
    case "correction_rejected":
    case "correction_approved":
    default:
      return {
        mode: "read_only",
        canEditRoster: false,
        canSaveDraft: false,
        canSubmit: false,
        canApplyCorrection: false,
        canRequestCorrection: true,
        submitWillLockImmediately: false,
        submitLabel: "Locked",
        statusNote:
          session.sessionStatus === "correction_rejected"
            ? "Previous correction request was rejected. You may submit a new request with updated reasoning."
            : "Session is locked. Request Principal approval (no OTP) to make corrections.",
      };
  }
}

// ============================================================================
// Dashboard & Roster Count Helpers (NEVER auto-mark unmarked as Absent)
// ============================================================================

export interface AttendantDashboardCounts {
  totalSections: number;
  totalSlots: number;
  unmarkedSlots: number;
  draftSlots: number;
  submittedSlots: number;
  lockedSlots: number;
  notGivenSlots: number;
  pendingCorrectionSlots: number;
  reopenedSlots: number;
  pendingCorrectionRequests: number;
}

export function computeDashboardCounts(
  sections: readonly AttendantDashboardSection[],
  corrections: readonly AttendanceCorrectionRequestItem[],
): AttendantDashboardCounts {
  const counts: AttendantDashboardCounts = {
    totalSections: sections.length,
    totalSlots: sections.length * 2,
    unmarkedSlots: 0,
    draftSlots: 0,
    submittedSlots: 0,
    lockedSlots: 0,
    notGivenSlots: 0,
    pendingCorrectionSlots: 0,
    reopenedSlots: 0,
    pendingCorrectionRequests: corrections.filter((c) => c.status === "pending").length,
  };

  for (const sec of sections) {
    for (const sess of [sec.morningSession, sec.afternoonSession]) {
      if (!sess || sess.sessionStatus === "not_submitted") {
        counts.unmarkedSlots += 1;
      } else if (sess.sessionStatus === "draft") {
        counts.draftSlots += 1;
      } else if (sess.sessionStatus === "submitted") {
        counts.submittedSlots += 1;
      } else if (sess.sessionStatus === "attendance_not_given") {
        counts.notGivenSlots += 1;
      } else if (sess.sessionStatus === "correction_requested") {
        counts.pendingCorrectionSlots += 1;
      } else if (sess.sessionStatus === "reopened_for_correction") {
        counts.reopenedSlots += 1;
      } else {
        counts.lockedSlots += 1;
      }
    }
  }

  return counts;
}

export interface RosterMarksCounts {
  total: number;
  marked: number;
  unmarked: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
}

export function computeRosterMarksCounts(
  students: readonly AttendantRosterStudent[],
  marks: Record<string, AttendanceStatus | null | undefined>,
): RosterMarksCounts {
  const out: RosterMarksCounts = {
    total: students.length,
    marked: 0,
    unmarked: 0,
    present: 0,
    absent: 0,
    late: 0,
    excused: 0,
  };

  for (const st of students) {
    const val = marks[st.studentId] ?? null;
    if (!val) {
      out.unmarked += 1;
      continue;
    }
    out.marked += 1;
    out[val] += 1;
  }

  return out;
}

/**
 * Explicit opt-in convenience helper: fills ONLY unmarked (`null`) students as `present`.
 * NEVER modifies existing marks and NEVER marks anyone `absent`.
 */
export function markUnmarkedAsPresent(
  students: readonly AttendantRosterStudent[],
  marks: Record<string, AttendanceStatus | null | undefined>,
): Record<string, AttendanceStatus | null> {
  const next: Record<string, AttendanceStatus | null> = {};
  for (const st of students) {
    const current = marks[st.studentId] ?? null;
    next[st.studentId] = current ?? "present";
  }
  return next;
}

export function buildInitialMarks(
  students: readonly AttendantRosterStudent[],
): Record<string, AttendanceStatus | null> {
  const out: Record<string, AttendanceStatus | null> = {};
  for (const st of students) {
    out[st.studentId] = st.status ?? null;
  }
  return out;
}

export function hasUnsavedMarkChanges(
  students: readonly AttendantRosterStudent[],
  initialMarks: Record<string, AttendanceStatus | null | undefined>,
  currentMarks: Record<string, AttendanceStatus | null | undefined>,
): boolean {
  for (const st of students) {
    const before = initialMarks[st.studentId] ?? null;
    const after = currentMarks[st.studentId] ?? null;
    if (before !== after) return true;
  }
  return false;
}

export function filterRosterStudents(
  students: readonly AttendantRosterStudent[],
  query: string,
): AttendantRosterStudent[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...students];
  return students.filter(
    (st) =>
      st.fullName.toLowerCase().includes(q) ||
      st.admissionNumber.toLowerCase().includes(q) ||
      (st.rollNumber?.toLowerCase().includes(q) ?? false),
  );
}

/**
 * Builds deterministic key for scoping any temporary unsaved indicator metadata
 * strictly to the authenticated user, college, section, date, and slot.
 */
export function makeScopedSessionKey(params: {
  userId: string;
  collegeSlug: CollegeSlug;
  sectionId: string;
  date: string;
  slot: AttendanceSessionSlot;
}): string {
  return `${params.userId}:${params.collegeSlug}:${params.sectionId}:${params.date}:${params.slot}`;
}
