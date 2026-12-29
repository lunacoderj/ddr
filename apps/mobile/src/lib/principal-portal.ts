import type {
  AttendanceSessionDetail,
  AttendanceSessionSlot,
  AttendanceSessionStatus,
  AuthSessionUser,
  CollegeAttendanceRule,
  CollegeFeeOverview,
  CollegeSlug,
  PrincipalAttendanceSummary,
} from "@ddr/contracts";
import {
  formatInrString,
  formatPaiseInr,
  parseInrToPaise,
  type StudentTone,
} from "./student-portal.ts";

/**
 * Pure TypeScript Principal Portal helpers (zero React Native runtime imports
 * so unit tests execute cleanly under `node --experimental-strip-types --test`).
 *
 * Financial invariant: ALL INR math uses exact integer paise (`bigint`).
 * Attendance invariant: `attendance_not_given` and `draft` / `not_submitted`
 * sessions are NEVER treated as absent, and Morning/Afternoon remain separate.
 * Authorization invariant: `canAccessPrincipalPortal` is UX only; backend enforces RBAC.
 */

export type PrincipalCollegeFilter = "all" | CollegeSlug;

export const PRINCIPAL_COLLEGES: ReadonlyArray<{
  slug: CollegeSlug;
  shortLabel: string;
  fullName: string;
  accentHex: string;
  tone: StudentTone;
}> = [
  {
    slug: "nursing",
    shortLabel: "Nursing",
    fullName: "DDR School of Nursing",
    accentHex: "#0F766E",
    tone: "teal",
  },
  {
    slug: "paramedical",
    shortLabel: "Paramedical",
    fullName: "DDR Para Medical College",
    accentHex: "#6D28D9",
    tone: "purple",
  },
  {
    slug: "physiotherapy",
    shortLabel: "Physiotherapy",
    fullName: "DDR Institute of Physiotherapy",
    accentHex: "#1D4ED8",
    tone: "blue",
  },
];

export function canAccessPrincipalPortal(user: AuthSessionUser | null | undefined): boolean {
  if (!user) return false;
  return user.accountStatus === "active" && user.roles.includes("principal");
}

export function getPrincipalCollegeMeta(slug: CollegeSlug) {
  return PRINCIPAL_COLLEGES.find((c) => c.slug === slug) ?? PRINCIPAL_COLLEGES[0]!;
}

// ============================================================================
// Attendance Aggregation Helpers (Morning / Afternoon independent; Not Given != Absent)
// ============================================================================

export interface PrincipalAttendanceSlotStats {
  sessionCount: number;
  submittedOrLockedCount: number;
  notGivenCount: number;
  draftCount: number;
  pendingCorrectionCount: number;
  reopenedCount: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
  totalRecorded: number;
  attendancePct: number | null;
}

export interface PrincipalAttendanceRollup {
  totalSessions: number;
  submittedCount: number;
  lockedCount: number;
  draftCount: number;
  notGivenCount: number;
  pendingCorrectionCount: number;
  reopenedCount: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
  totalRecorded: number;
  overallAttendancePct: number | null;
  morning: PrincipalAttendanceSlotStats;
  afternoon: PrincipalAttendanceSlotStats;
}

function emptySlotStats(): PrincipalAttendanceSlotStats {
  return {
    sessionCount: 0,
    submittedOrLockedCount: 0,
    notGivenCount: 0,
    draftCount: 0,
    pendingCorrectionCount: 0,
    reopenedCount: 0,
    presentCount: 0,
    absentCount: 0,
    lateCount: 0,
    excusedCount: 0,
    totalRecorded: 0,
    attendancePct: null,
  };
}

function pctFromCounts(presentEq: number, total: number): number | null {
  if (total <= 0) return null;
  return Math.round((presentEq / total) * 10000) / 100;
}

function accumulateSlot(target: PrincipalAttendanceSlotStats, s: AttendanceSessionDetail) {
  target.sessionCount += 1;
  if (
    s.sessionStatus === "submitted" ||
    s.sessionStatus === "locked" ||
    s.sessionStatus === "locked_after_correction"
  ) {
    target.submittedOrLockedCount += 1;
  } else if (s.sessionStatus === "attendance_not_given") {
    target.notGivenCount += 1;
  } else if (s.sessionStatus === "draft") {
    target.draftCount += 1;
  } else if (s.sessionStatus === "correction_requested") {
    target.pendingCorrectionCount += 1;
  } else if (s.sessionStatus === "reopened_for_correction") {
    target.reopenedCount += 1;
  }

  // Only count student marks from sessions that actually have recorded rows.
  // `attendance_not_given` and empty `not_submitted` sessions NEVER inflate absentCount.
  if (s.sessionStatus !== "attendance_not_given" && s.sessionStatus !== "not_submitted") {
    target.presentCount += s.presentCount;
    target.absentCount += s.absentCount;
    target.lateCount += s.lateCount;
    target.excusedCount += s.excusedCount;
    target.totalRecorded += s.totalRecords;
  }
}

export function computePrincipalAttendanceRollup(
  sessions: readonly AttendanceSessionDetail[],
): PrincipalAttendanceRollup {
  const morning = emptySlotStats();
  const afternoon = emptySlotStats();
  const out: PrincipalAttendanceRollup = {
    totalSessions: sessions.length,
    submittedCount: 0,
    lockedCount: 0,
    draftCount: 0,
    notGivenCount: 0,
    pendingCorrectionCount: 0,
    reopenedCount: 0,
    presentCount: 0,
    absentCount: 0,
    lateCount: 0,
    excusedCount: 0,
    totalRecorded: 0,
    overallAttendancePct: null,
    morning,
    afternoon,
  };

  for (const s of sessions) {
    if (s.sessionStatus === "submitted") out.submittedCount += 1;
    else if (s.sessionStatus === "locked" || s.sessionStatus === "locked_after_correction") out.lockedCount += 1;
    else if (s.sessionStatus === "draft") out.draftCount += 1;
    else if (s.sessionStatus === "attendance_not_given") out.notGivenCount += 1;
    else if (s.sessionStatus === "correction_requested") out.pendingCorrectionCount += 1;
    else if (s.sessionStatus === "reopened_for_correction") out.reopenedCount += 1;

    if (s.sessionStatus !== "attendance_not_given" && s.sessionStatus !== "not_submitted") {
      out.presentCount += s.presentCount;
      out.absentCount += s.absentCount;
      out.lateCount += s.lateCount;
      out.excusedCount += s.excusedCount;
      out.totalRecorded += s.totalRecords;
    }

    if (s.sessionSlot === "morning") accumulateSlot(morning, s);
    else if (s.sessionSlot === "afternoon") accumulateSlot(afternoon, s);
  }

  morning.attendancePct = pctFromCounts(
    morning.presentCount + morning.lateCount + morning.excusedCount,
    morning.presentCount + morning.absentCount + morning.lateCount + morning.excusedCount,
  );
  afternoon.attendancePct = pctFromCounts(
    afternoon.presentCount + afternoon.lateCount + afternoon.excusedCount,
    afternoon.presentCount + afternoon.absentCount + afternoon.lateCount + afternoon.excusedCount,
  );
  out.overallAttendancePct = pctFromCounts(
    out.presentCount + out.lateCount + out.excusedCount,
    out.presentCount + out.absentCount + out.lateCount + out.excusedCount,
  );

  return out;
}

export function filterPrincipalSessions(
  sessions: readonly AttendanceSessionDetail[],
  filters: {
    college?: PrincipalCollegeFilter;
    slot?: "all" | AttendanceSessionSlot;
    status?: "all" | AttendanceSessionStatus;
    search?: string;
  },
): AttendanceSessionDetail[] {
  const q = (filters.search ?? "").trim().toLowerCase();
  return sessions.filter((s) => {
    if (filters.college && filters.college !== "all" && s.collegeSlug !== filters.college) return false;
    if (filters.slot && filters.slot !== "all" && s.sessionSlot !== filters.slot) return false;
    if (filters.status && filters.status !== "all" && s.sessionStatus !== filters.status) return false;
    if (q) {
      const hay = `${s.courseTitle} ${s.className} ${s.sectionLabel} ${s.collegeSlug}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function computeWeightedSummaryAttendancePct(
  summary: PrincipalAttendanceSummary | null | undefined,
  collegeFilter: PrincipalCollegeFilter = "all",
): { totalRecords: number; avgAttendancePct: number | null } {
  if (!summary) return { totalRecords: 0, avgAttendancePct: null };
  const rows =
    collegeFilter === "all"
      ? summary.colleges
      : summary.colleges.filter((c) => c.collegeSlug === collegeFilter);
  let totalRecords = 0;
  let weightedSum = 0;
  for (const r of rows) {
    if (r.totalRecords > 0) {
      totalRecords += r.totalRecords;
      weightedSum += r.avgAttendancePct * r.totalRecords;
    }
  }
  if (totalRecords === 0) return { totalRecords: 0, avgAttendancePct: null };
  return {
    totalRecords,
    avgAttendancePct: Math.round((weightedSum / totalRecords) * 100) / 100,
  };
}

// ============================================================================
// Finance Helpers (STRICT integer-paise INR arithmetic via bigint)
// ============================================================================

export interface PrincipalFinanceTotals {
  assignedPaise: bigint;
  collectedPaise: bigint;
  outstandingPaise: bigint;
  overpaidPaise: bigint;
  assignedFormatted: string;
  collectedFormatted: string;
  outstandingFormatted: string;
  overpaidFormatted: string;
  collectionPct: number | null;
  hasNegativeValue: boolean;
  hasDataAnomaly: boolean;
  assignmentCount: number;
  paymentCount: number;
  receiptCount: number;
}

function buildFinanceTotals(
  assignedPaise: bigint,
  collectedPaise: bigint,
  assignmentCount: number,
  paymentCount: number,
  receiptCount: number,
): PrincipalFinanceTotals {
  const hasNegativeValue = assignedPaise < 0n || collectedPaise < 0n;
  const overpaidPaise =
    !hasNegativeValue && collectedPaise > assignedPaise ? collectedPaise - assignedPaise : 0n;
  const outstandingPaise =
    hasNegativeValue
      ? 0n
      : assignedPaise > collectedPaise
        ? assignedPaise - collectedPaise
        : 0n;
  const collectionPct =
    !hasNegativeValue && assignedPaise > 0n
      ? Math.round(Number((collectedPaise * 10000n) / assignedPaise)) / 100
      : null;

  return {
    assignedPaise,
    collectedPaise,
    outstandingPaise,
    overpaidPaise,
    assignedFormatted: formatPaiseInr(assignedPaise),
    collectedFormatted: formatPaiseInr(collectedPaise),
    outstandingFormatted: formatPaiseInr(outstandingPaise),
    overpaidFormatted: formatPaiseInr(overpaidPaise),
    collectionPct,
    hasNegativeValue,
    hasDataAnomaly: hasNegativeValue || overpaidPaise > 0n,
    assignmentCount,
    paymentCount,
    receiptCount,
  };
}

export function computeCollegeFinanceTotals(
  overview: CollegeFeeOverview | null | undefined,
): PrincipalFinanceTotals {
  if (!overview) {
    return buildFinanceTotals(0n, 0n, 0, 0, 0);
  }
  return buildFinanceTotals(
    parseInrToPaise(overview.totalAssignedNet),
    parseInrToPaise(overview.totalCapturedPayments),
    overview.assignmentCount,
    overview.paymentCount,
    overview.receiptCount,
  );
}

export function combineFinanceTotals(
  overviews: readonly CollegeFeeOverview[],
  collegeFilter: PrincipalCollegeFilter = "all",
): PrincipalFinanceTotals {
  const rows =
    collegeFilter === "all"
      ? overviews
      : overviews.filter((o) => o.collegeSlug === collegeFilter);
  let assignedPaise = 0n;
  let collectedPaise = 0n;
  let assignmentCount = 0;
  let paymentCount = 0;
  let receiptCount = 0;

  for (const row of rows) {
    assignedPaise += parseInrToPaise(row.totalAssignedNet);
    collectedPaise += parseInrToPaise(row.totalCapturedPayments);
    assignmentCount += row.assignmentCount;
    paymentCount += row.paymentCount;
    receiptCount += row.receiptCount;
  }

  return buildFinanceTotals(
    assignedPaise,
    collectedPaise,
    assignmentCount,
    paymentCount,
    receiptCount,
  );
}

/**
 * Deduplicates paginated items by `id` while preserving first-seen order.
 * Prevents duplicate rows / React key collisions when new rows arrive between offset pages.
 */
export function mergeItemsById<T extends { id: string }>(
  existing: readonly T[],
  incoming: readonly T[],
): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of [...existing, ...incoming]) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

export function describeAttendanceRule(rule: CollegeAttendanceRule): string {
  if (rule.mode === "flexible") {
    return "Flexible mode — submitting confirms and immediately locks the session. Future edits require Principal approval.";
  }
  if (rule.mode === "fixed_deadlines") {
    return `Fixed deadlines — Morning 12:00 · Afternoon 16:00 (${rule.timezone}). Backend enforces auto-lock and marks missed slots Attendance Not Given.`;
  }
  return `Custom deadlines — Morning ${rule.morningDeadlineTime} · Afternoon ${rule.afternoonDeadlineTime} (${rule.timezone}). Backend enforces auto-lock and marks missed slots Attendance Not Given.`;
}

export function isValidHHMM(raw: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.trim());
}

export function formatRuleChangeSummary(input: {
  collegeSlugs: readonly CollegeSlug[];
  mode: CollegeAttendanceRule["mode"];
  morningDeadlineTime: string;
  afternoonDeadlineTime: string;
  timezone: string;
}): string {
  const collegesLabel = input.collegeSlugs
    .map((slug) => getPrincipalCollegeMeta(slug).shortLabel)
    .join(", ");
  if (input.mode === "flexible") {
    return `Colleges: ${collegesLabel}\nMode: Flexible (immediate lock on submission)\nTimezone: ${input.timezone}\n\nUnselected colleges and past locked sessions remain untouched.`;
  }
  const m = input.mode === "fixed_deadlines" ? "12:00" : input.morningDeadlineTime;
  const a = input.mode === "fixed_deadlines" ? "16:00" : input.afternoonDeadlineTime;
  const modeLabel = input.mode === "fixed_deadlines" ? "Fixed Deadlines" : "Principal-Defined Custom Deadlines";
  return `Colleges: ${collegesLabel}\nMode: ${modeLabel}\nMorning: ${m} · Afternoon: ${a} (${input.timezone})\n\nUnselected colleges and past locked sessions remain untouched.`;
}

export function getFeeStructureStatusMeta(status: string): { label: string; tone: StudentTone } {
  switch (status) {
    case "active":
      return { label: "Active", tone: "success" };
    case "draft":
      return { label: "Draft", tone: "neutral" };
    case "inactive":
      return { label: "Inactive", tone: "warning" };
    case "archived":
      return { label: "Archived", tone: "neutral" };
    default:
      return { label: status, tone: "info" };
  }
}

export function formatFinePolicyRule(policy: {
  fineType: string;
  flatAmount: string;
  dailyRateAmount: string;
  percentageRate: string;
  applicationFrequency: string;
  graceDays: number;
  maxPenaltyAmount: string | null;
}): string {
  const valueLabel =
    policy.fineType === "percentage"
      ? `${policy.percentageRate}%`
      : policy.applicationFrequency === "daily" && parseInrToPaise(policy.dailyRateAmount) > 0n
        ? `${formatInrString(policy.dailyRateAmount)}/day`
        : formatInrString(policy.flatAmount);
  const freq = policy.applicationFrequency.replace(/_/g, " ");
  const cap = policy.maxPenaltyAmount ? ` · cap ${formatInrString(policy.maxPenaltyAmount)}` : "";
  return `${valueLabel} (${freq}) after ${policy.graceDays} grace day${policy.graceDays === 1 ? "" : "s"}${cap}`;
}
