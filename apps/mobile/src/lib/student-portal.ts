import type {
  AttendanceSessionSlot,
  AttendanceSessionStatus,
  AttendanceStatus,
  AuthSessionUser,
  FeedbackPriority,
  FeedbackStatus,
  StudentFeesResponse,
} from "@ddr/contracts";

/**
 * Pure TypeScript Student Portal helpers (zero React Native runtime imports
 * so unit tests execute cleanly under `node --experimental-strip-types --test`).
 *
 * Financial invariant: ALL INR arithmetic uses integer paise — NEVER floating point.
 * Attendance invariant: `attendance_not_given` and missing records are NEVER mapped to `absent`.
 */

export interface StudentDailySession {
  sessionId: string;
  sessionDate: string; // YYYY-MM-DD
  sessionSlot: AttendanceSessionSlot | null;
  periodLabel: string;
  sessionStatus: AttendanceSessionStatus;
  courseTitle: string;
  studentStatus: AttendanceStatus | null;
  remarks: string | null;
  notice: string | null;
}

export type DisplayAttendanceKind =
  | "present"
  | "absent"
  | "late"
  | "excused"
  | "not_given"
  | "pending"
  | "none";

export type StudentTone =
  | "success"
  | "error"
  | "warning"
  | "info"
  | "neutral"
  | "violet"
  | "blue"
  | "teal"
  | "gold"
  | "purple"
  | "coral";

export function canAccessStudentPortal(user: AuthSessionUser | null | undefined): boolean {
  if (!user) return false;
  return user.accountStatus === "active" && user.roles.includes("student");
}

// ============================================================================
// Attendance Helpers (STRICT: Attendance Not Given != Absent)
// ============================================================================

export function classifyDailySession(session: StudentDailySession | null | undefined): {
  kind: DisplayAttendanceKind;
  label: string;
  shortLabel: string;
  isMarkedAbsent: boolean;
  isCountedPresentEquivalent: boolean;
  isCorrectionRelated: boolean;
  detailText: string;
} {
  if (!session) {
    return {
      kind: "none",
      label: "No Record",
      shortLabel: "—",
      isMarkedAbsent: false,
      isCountedPresentEquivalent: false,
      isCorrectionRelated: false,
      detailText: "No attendance session recorded for this slot.",
    };
  }

  const isCorrectionRelated =
    session.sessionStatus === "correction_requested" ||
    session.sessionStatus === "correction_approved" ||
    session.sessionStatus === "correction_rejected" ||
    session.sessionStatus === "reopened_for_correction" ||
    session.sessionStatus === "locked_after_correction";

  if (
    session.sessionStatus === "attendance_not_given" ||
    session.sessionStatus === "not_submitted"
  ) {
    return {
      kind: "not_given",
      label: "Attendance Not Given",
      shortLabel: "N/G",
      isMarkedAbsent: false,
      isCountedPresentEquivalent: false,
      isCorrectionRelated,
      detailText:
        session.notice ??
        "Attendance has not been submitted for this session. You are NOT marked absent.",
    };
  }

  switch (session.studentStatus) {
    case "present":
      return {
        kind: "present",
        label: "Present",
        shortLabel: "P",
        isMarkedAbsent: false,
        isCountedPresentEquivalent: true,
        isCorrectionRelated,
        detailText: session.remarks ?? "Marked present.",
      };
    case "absent":
      return {
        kind: "absent",
        label: "Absent",
        shortLabel: "A",
        isMarkedAbsent: true,
        isCountedPresentEquivalent: false,
        isCorrectionRelated,
        detailText: session.remarks ?? "Marked absent.",
      };
    case "late":
      return {
        kind: "late",
        label: "Late",
        shortLabel: "L",
        isMarkedAbsent: false,
        isCountedPresentEquivalent: true,
        isCorrectionRelated,
        detailText: session.remarks ?? "Marked late (counted in present-equivalent per campus policy).",
      };
    case "excused":
      return {
        kind: "excused",
        label: "Excused",
        shortLabel: "E",
        isMarkedAbsent: false,
        isCountedPresentEquivalent: true,
        isCorrectionRelated,
        detailText: session.remarks ?? "Marked excused (counted in present-equivalent per campus policy).",
      };
    default:
      return {
        kind: "pending",
        label: "Pending",
        shortLabel: "?",
        isMarkedAbsent: false,
        isCountedPresentEquivalent: false,
        isCorrectionRelated,
        detailText:
          session.notice ??
          "Session record is awaiting final status. You are NOT marked absent.",
      };
  }
}

export function getAttendanceTone(kind: DisplayAttendanceKind): StudentTone {
  switch (kind) {
    case "present":
      return "success";
    case "absent":
      return "error";
    case "late":
      return "gold";
    case "excused":
      return "blue";
    case "not_given":
    case "pending":
      return "warning";
    default:
      return "neutral";
  }
}

export function formatAttendancePct(pct: number): string {
  if (!Number.isFinite(pct) || pct < 0) return "0.0%";
  const clamped = Math.min(100, pct);
  return `${clamped.toFixed(1)}%`;
}

export interface DayAttendanceSlots {
  date: string;
  morning: StudentDailySession | null;
  afternoon: StudentDailySession | null;
  other: StudentDailySession[];
}

export function groupDailySessionsByDate(
  sessions: readonly StudentDailySession[],
): Map<string, DayAttendanceSlots> {
  const map = new Map<string, DayAttendanceSlots>();

  for (const session of sessions) {
    const date = session.sessionDate;
    let entry = map.get(date);
    if (!entry) {
      entry = { date, morning: null, afternoon: null, other: [] };
      map.set(date, entry);
    }

    if (session.sessionSlot === "morning") {
      entry.morning = session;
    } else if (session.sessionSlot === "afternoon") {
      entry.afternoon = session;
    } else {
      entry.other.push(session);
    }
  }

  return map;
}

export interface MonthDayCell {
  date: string; // YYYY-MM-DD
  dayOfMonth: number;
  inCurrentMonth: boolean;
  isWeekend: boolean; // Sunday = 0 (never auto-marked absent)
  slots: DayAttendanceSlots | null;
}

export interface MonthBounds {
  year: number;
  month: number; // 1..12
  fromDate: string; // YYYY-MM-DD
  toDate: string; // YYYY-MM-DD
}

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function getMonthBounds(year: number, month: number): MonthBounds {
  const safeYear = Math.max(2000, Math.min(2100, Math.floor(year)));
  const safeMonth = Math.max(1, Math.min(12, Math.floor(month)));
  const lastDay = new Date(Date.UTC(safeYear, safeMonth, 0)).getUTCDate();
  return {
    year: safeYear,
    month: safeMonth,
    fromDate: `${safeYear}-${pad2(safeMonth)}-01`,
    toDate: `${safeYear}-${pad2(safeMonth)}-${pad2(lastDay)}`,
  };
}

export function shiftMonth(
  year: number,
  month: number,
  deltaMonths: number,
): { year: number; month: number } {
  const d = new Date(Date.UTC(year, month - 1 + deltaMonths, 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
}

export function getCurrentIstYearMonth(now: Date = new Date()): { year: number; month: number } {
  const formatted = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = Number(formatted.find((p) => p.type === "year")?.value ?? now.getUTCFullYear());
  const month = Number(formatted.find((p) => p.type === "month")?.value ?? now.getUTCMonth() + 1);
  return { year, month };
}

export function formatMonthLabel(year: number, month: number): string {
  const d = new Date(Date.UTC(year, month - 1, 1));
  return new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}

/**
 * Builds a Sun–Sat month calendar matrix (always 7 columns).
 * Never synthesizes `absent` entries for weekends or empty days.
 */
export function buildMonthGrid(
  year: number,
  month: number,
  byDate: Map<string, DayAttendanceSlots>,
): MonthDayCell[][] {
  const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay(); // 0=Sun..6=Sat
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: MonthDayCell[] = [];

  for (let i = 0; i < firstDow; i++) {
    const prevDate = new Date(Date.UTC(year, month - 1, 1 - (firstDow - i)));
    const dateStr = `${prevDate.getUTCFullYear()}-${pad2(prevDate.getUTCMonth() + 1)}-${pad2(prevDate.getUTCDate())}`;
    cells.push({
      date: dateStr,
      dayOfMonth: prevDate.getUTCDate(),
      inCurrentMonth: false,
      isWeekend: prevDate.getUTCDay() === 0,
      slots: null,
    });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const dt = new Date(Date.UTC(year, month - 1, day));
    const dateStr = `${year}-${pad2(month)}-${pad2(day)}`;
    cells.push({
      date: dateStr,
      dayOfMonth: day,
      inCurrentMonth: true,
      isWeekend: dt.getUTCDay() === 0,
      slots: byDate.get(dateStr) ?? null,
    });
  }

  while (cells.length % 7 !== 0) {
    const overflow = cells.length - (firstDow + daysInMonth) + 1;
    const nextDate = new Date(Date.UTC(year, month, overflow));
    const dateStr = `${nextDate.getUTCFullYear()}-${pad2(nextDate.getUTCMonth() + 1)}-${pad2(nextDate.getUTCDate())}`;
    cells.push({
      date: dateStr,
      dayOfMonth: nextDate.getUTCDate(),
      inCurrentMonth: false,
      isWeekend: nextDate.getUTCDay() === 0,
      slots: null,
    });
  }

  const weeks: MonthDayCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }
  return weeks;
}

export interface MonthlyAttendanceSummary {
  totalSessions: number;
  recordedSessions: number; // excludes not_given & pending
  presentCount: number;
  lateCount: number;
  excusedCount: number;
  absentCount: number;
  notGivenCount: number;
  pendingCount: number;
  correctedCount: number;
}

/**
 * Counts statuses strictly from returned backend sessions for the selected month.
 * Note: `notGivenCount` and `pendingCount` are explicitly kept separate from `absentCount`.
 */
export function computeMonthlyAttendanceSummary(
  sessions: readonly StudentDailySession[],
  year: number,
  month: number,
): MonthlyAttendanceSummary {
  const prefix = `${year}-${pad2(month)}-`;
  const summary: MonthlyAttendanceSummary = {
    totalSessions: 0,
    recordedSessions: 0,
    presentCount: 0,
    lateCount: 0,
    excusedCount: 0,
    absentCount: 0,
    notGivenCount: 0,
    pendingCount: 0,
    correctedCount: 0,
  };

  for (const s of sessions) {
    if (!s.sessionDate.startsWith(prefix)) continue;
    summary.totalSessions += 1;
    const classified = classifyDailySession(s);
    if (classified.isCorrectionRelated) {
      summary.correctedCount += 1;
    }
    switch (classified.kind) {
      case "present":
        summary.presentCount += 1;
        summary.recordedSessions += 1;
        break;
      case "late":
        summary.lateCount += 1;
        summary.recordedSessions += 1;
        break;
      case "excused":
        summary.excusedCount += 1;
        summary.recordedSessions += 1;
        break;
      case "absent":
        summary.absentCount += 1;
        summary.recordedSessions += 1;
        break;
      case "not_given":
        summary.notGivenCount += 1;
        break;
      default:
        summary.pendingCount += 1;
        break;
    }
  }

  return summary;
}

// ============================================================================
// Fee Helpers (EXACT integer-paise math — ZERO floating point)
// ============================================================================

/**
 * Parses a decimal INR string (e.g. `"12500.50"`, `"-100.00"`) into exact integer paise.
 * Returns `0` for malformed inputs rather than `NaN`.
 */
export function parseInrToPaise(raw: string | null | undefined): bigint {
  if (!raw || typeof raw !== "string") return 0n;
  const trimmed = raw.trim();
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(trimmed);
  if (!match) return 0n;
  const negative = match[1] === "-";
  const rupees = BigInt(match[2] ?? "0");
  const fracRaw = (match[3] ?? "").slice(0, 2).padEnd(2, "0");
  const paise = BigInt(fracRaw);
  const total = rupees * 100n + paise;
  return negative ? -total : total;
}

/**
 * Formats integer paise into Indian-grouped INR string (e.g. `1250050n` -> `"₹12,500.50"`).
 */
export function formatPaiseInr(paise: bigint): string {
  const isNeg = paise < 0n;
  const abs = isNeg ? -paise : paise;
  const rupeesStr = (abs / 100n).toString();
  const fracStr = (abs % 100n).toString().padStart(2, "0");

  // Indian digit grouping: last 3 digits, then pairs of 2.
  let grouped = rupeesStr;
  if (rupeesStr.length > 3) {
    const lastThree = rupeesStr.slice(-3);
    const rest = rupeesStr.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
    grouped = `${rest},${lastThree}`;
  }

  return `${isNeg ? "-" : ""}₹${grouped}.${fracStr}`;
}

export function formatInrString(raw: string | null | undefined): string {
  return formatPaiseInr(parseInrToPaise(raw));
}

export interface StudentFeeTotals {
  totalGrossPaise: bigint;
  totalConcessionPaise: bigint;
  totalNetPaise: bigint;
  totalPaidPaise: bigint;
  totalPendingPaise: bigint;
  totalRefundedPaise: bigint;
  totalFinesPaise: bigint;
  outstandingPaise: bigint;
  capturedPaymentsCount: number;
  pendingPaymentsCount: number;
  failedPaymentsCount: number;
  validReceiptsCount: number;
  voidedReceiptsCount: number;
}

/**
 * Derives display totals strictly from backend-returned assignments, payments, receipts, and ledger
 * using exact integer-paise arithmetic. Does NOT alter authoritative ledger state.
 */
export function computeStudentFeeTotals(fees: StudentFeesResponse): StudentFeeTotals {
  let totalGrossPaise = 0n;
  let totalConcessionPaise = 0n;
  let totalNetPaise = 0n;
  for (const a of fees.assignments) {
    totalGrossPaise += parseInrToPaise(a.grossAmount);
    totalConcessionPaise += parseInrToPaise(a.concessionAmount);
    totalNetPaise += parseInrToPaise(a.netAmount);
  }

  let totalPaidPaise = 0n;
  let totalPendingPaise = 0n;
  let totalRefundedPaise = 0n;
  let capturedPaymentsCount = 0;
  let pendingPaymentsCount = 0;
  let failedPaymentsCount = 0;

  for (const p of fees.payments) {
    const amt = parseInrToPaise(p.amount);
    if (p.status === "captured") {
      totalPaidPaise += amt;
      capturedPaymentsCount += 1;
    } else if (p.status === "initiated" || p.status === "pending" || p.status === "reconciling") {
      totalPendingPaise += amt;
      pendingPaymentsCount += 1;
    } else if (p.status === "refunded") {
      totalRefundedPaise += amt;
    } else if (p.status === "failed") {
      failedPaymentsCount += 1;
    }
  }

  let totalFinesPaise = 0n;
  let totalWaiversPaise = 0n;
  for (const l of fees.ledger) {
    const amt = parseInrToPaise(l.amount);
    if (l.entryType === "fine") totalFinesPaise += amt;
    else if (l.entryType === "waiver") totalWaiversPaise += amt;
  }

  let validReceiptsCount = 0;
  let voidedReceiptsCount = 0;
  for (const r of fees.receipts) {
    if (r.isVoided) voidedReceiptsCount += 1;
    else validReceiptsCount += 1;
  }

  const rawOutstanding = totalNetPaise + totalFinesPaise - totalWaiversPaise - totalPaidPaise;
  const outstandingPaise = rawOutstanding > 0n ? rawOutstanding : 0n;

  return {
    totalGrossPaise,
    totalConcessionPaise,
    totalNetPaise,
    totalPaidPaise,
    totalPendingPaise,
    totalRefundedPaise,
    totalFinesPaise,
    outstandingPaise,
    capturedPaymentsCount,
    pendingPaymentsCount,
    failedPaymentsCount,
    validReceiptsCount,
    voidedReceiptsCount,
  };
}

export function getPaymentStatusMeta(status: string): { label: string; tone: StudentTone } {
  switch (status) {
    case "captured":
      return { label: "Paid", tone: "success" };
    case "pending":
      return { label: "Pending", tone: "warning" };
    case "initiated":
      return { label: "Initiated", tone: "info" };
    case "reconciling":
      return { label: "Verifying", tone: "blue" };
    case "failed":
      return { label: "Failed", tone: "error" };
    case "refunded":
      return { label: "Refunded", tone: "purple" };
    default:
      return { label: status.replace(/_/g, " "), tone: "neutral" };
  }
}

export function getAssignmentStatusMeta(status: string): { label: string; tone: StudentTone } {
  switch (status) {
    case "paid":
      return { label: "Paid", tone: "success" };
    case "partially_paid":
      return { label: "Partially Paid", tone: "gold" };
    case "overdue":
      return { label: "Overdue", tone: "error" };
    case "waived":
      return { label: "Waived", tone: "teal" };
    case "pending":
      return { label: "Pending", tone: "warning" };
    case "assigned":
    default:
      return { label: status === "assigned" ? "Assigned" : status.replace(/_/g, " "), tone: "info" };
  }
}

export function getPaymentModeLabel(mode: string): string {
  switch (mode) {
    case "online":
      return "Online";
    case "upi":
      return "UPI";
    case "bank_transfer":
      return "Bank Transfer";
    case "cash":
      return "Cash";
    case "cheque":
      return "Cheque";
    case "dd":
      return "Demand Draft";
    default:
      return mode.replace(/_/g, " ");
  }
}

export function getLedgerEntryMeta(entryType: string): {
  label: string;
  isCredit: boolean;
  tone: StudentTone;
} {
  switch (entryType) {
    case "credit":
      return { label: "Payment Credit", isCredit: true, tone: "success" };
    case "waiver":
      return { label: "Waiver", isCredit: true, tone: "teal" };
    case "refund":
      return { label: "Refund", isCredit: false, tone: "purple" };
    case "fine":
      return { label: "Fine / Penalty", isCredit: false, tone: "error" };
    case "adjustment":
      return { label: "Adjustment", isCredit: false, tone: "gold" };
    case "debit":
    default:
      return { label: "Fee Charge", isCredit: false, tone: "blue" };
  }
}

// ============================================================================
// Notifications, Feedback & Date Display Helpers
// ============================================================================

export function getNotificationCategoryMeta(type: string): {
  label: string;
  tone: StudentTone;
  icon: "fact-check" | "payments" | "campaign" | "support-agent" | "notifications";
} {
  const lower = type.toLowerCase();
  if (lower.includes("attendance")) {
    return { label: "Attendance", tone: "blue", icon: "fact-check" };
  }
  if (lower.includes("fee") || lower.includes("payment") || lower.includes("receipt")) {
    return { label: "Fees & Payments", tone: "teal", icon: "payments" };
  }
  if (lower.includes("feedback") || lower.includes("ticket") || lower.includes("support")) {
    return { label: "Support", tone: "violet", icon: "support-agent" };
  }
  if (lower.includes("notice") || lower.includes("circular") || lower.includes("announce")) {
    return { label: "Announcement", tone: "gold", icon: "campaign" };
  }
  return { label: "Campus Update", tone: "purple", icon: "notifications" };
}

export function getFeedbackStatusMeta(status: FeedbackStatus): { label: string; tone: StudentTone } {
  switch (status) {
    case "open":
      return { label: "Open", tone: "info" };
    case "in_progress":
      return { label: "In Progress", tone: "blue" };
    case "waiting_for_user":
      return { label: "Awaiting Reply", tone: "warning" };
    case "resolved":
      return { label: "Resolved", tone: "success" };
    case "closed":
      return { label: "Closed", tone: "neutral" };
  }
}

export function getFeedbackPriorityLabel(priority: FeedbackPriority): string {
  switch (priority) {
    case "low":
      return "Low";
    case "normal":
      return "Normal";
    case "high":
      return "High";
    case "urgent":
      return "Urgent";
  }
}

export function formatDisplayDate(raw: string | null | undefined): string {
  if (!raw) return "—";
  // Handle YYYY-MM-DD directly in UTC to prevent timezone shifting back a day.
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  const date = dateOnly
    ? new Date(Date.UTC(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3])))
    : new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: dateOnly ? "UTC" : "Asia/Kolkata",
  }).format(date);
}

export function formatDisplayDateTime(raw: string | null | undefined): string {
  if (!raw) return "—";
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

export function formatReceiptShareText(input: {
  receiptNumber: string;
  amount: string;
  issuedAt: string;
  isVoided: boolean;
  studentName?: string;
  admissionNumber?: string;
  collegeLabel?: string;
}): string {
  const lines = [
    "DDR Group of Institutions — Verified Receipt Summary",
    `Receipt Number: ${input.receiptNumber}`,
    `Status: ${input.isVoided ? "VOIDED" : "ISSUED (Verified Record)"}`,
    `Amount: ${formatInrString(input.amount)}`,
    `Issued At: ${formatDisplayDateTime(input.issuedAt)}`,
  ];
  if (input.studentName) lines.push(`Student: ${input.studentName}`);
  if (input.admissionNumber) lines.push(`Admission No.: ${input.admissionNumber}`);
  if (input.collegeLabel) lines.push(`College: ${input.collegeLabel}`);
  lines.push("");
  lines.push("Note: Summary generated from authenticated student record. Not an official PDF copy.");
  return lines.join("\n");
}
