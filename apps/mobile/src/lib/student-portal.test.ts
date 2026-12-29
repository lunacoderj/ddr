import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AuthSessionUser, StudentFeesResponse } from "@ddr/contracts";
import {
  buildMonthGrid,
  canAccessStudentPortal,
  classifyDailySession,
  computeMonthlyAttendanceSummary,
  computeStudentFeeTotals,
  formatAttendancePct,
  formatDisplayDate,
  formatInrString,
  formatPaiseInr,
  formatReceiptShareText,
  getAssignmentStatusMeta,
  getFeedbackStatusMeta,
  getLedgerEntryMeta,
  getMonthBounds,
  getNotificationCategoryMeta,
  getPaymentModeLabel,
  getPaymentStatusMeta,
  groupDailySessionsByDate,
  parseInrToPaise,
  shiftMonth,
  type StudentDailySession,
} from "./student-portal.ts";

function makeSession(overrides: Partial<StudentDailySession> = {}): StudentDailySession {
  return {
    sessionId: "sess-1",
    sessionDate: "2026-12-10",
    sessionSlot: "morning",
    periodLabel: "Morning",
    sessionStatus: "locked",
    courseTitle: "B.Sc. Nursing",
    studentStatus: "present",
    remarks: null,
    notice: null,
    ...overrides,
  };
}

function makeUser(overrides: Partial<AuthSessionUser> = {}): AuthSessionUser {
  return {
    userId: "u-1",
    fullName: "Test Student",
    accountStatus: "active",
    primaryRole: "student",
    roles: ["student"],
    collegeSlugs: ["nursing"],
    portalPath: "/portal/student",
    workstationVerified: false,
    student: {
      id: "stu-1",
      collegeSlug: "nursing",
      admissionNumber: "DDR-2026-001",
      activeEnrollment: null,
    },
    attendant: null,
    faculty: null,
    accountant: null,
    ...overrides,
  };
}

describe("Student Portal access guard", () => {
  it("allows only active users holding the student role", () => {
    assert.equal(canAccessStudentPortal(null), false);
    assert.equal(canAccessStudentPortal(makeUser()), true);
    assert.equal(canAccessStudentPortal(makeUser({ accountStatus: "suspended" })), false);
    assert.equal(canAccessStudentPortal(makeUser({ accountStatus: "deactivated" })), false);
    assert.equal(
      canAccessStudentPortal(makeUser({ primaryRole: "principal", roles: ["principal"] })),
      false,
    );
    assert.equal(
      canAccessStudentPortal(makeUser({ primaryRole: "attendant", roles: ["attendant"] })),
      false,
    );
    assert.equal(
      canAccessStudentPortal(makeUser({ primaryRole: "accountant", roles: ["accountant"] })),
      false,
    );
    assert.equal(
      canAccessStudentPortal(makeUser({ primaryRole: "super_admin", roles: ["super_admin"] })),
      false,
    );
    assert.equal(
      canAccessStudentPortal(
        makeUser({
          primaryRole: "faculty" as AuthSessionUser["primaryRole"],
          roles: ["faculty" as AuthSessionUser["primaryRole"]],
        }),
      ),
      false,
    );
  });
});

describe("Student Portal attendance rules (Attendance Not Given != Absent)", () => {
  it("never classifies attendance_not_given, not_submitted, missing, or null status as absent", () => {
    const ng = classifyDailySession(
      makeSession({
        sessionStatus: "attendance_not_given",
        studentStatus: null,
        notice: "Attendance Not Given for this session. You are NOT marked absent.",
      }),
    );
    assert.equal(ng.kind, "not_given");
    assert.equal(ng.isMarkedAbsent, false);
    assert.equal(ng.isCountedPresentEquivalent, false);
    assert.match(ng.label, /Not Given/);

    // Even if a buggy payload included studentStatus: 'absent' on an attendance_not_given session,
    // sessionStatus wins and MUST NOT display absent.
    const defensive = classifyDailySession(
      makeSession({ sessionStatus: "attendance_not_given", studentStatus: "absent" }),
    );
    assert.equal(defensive.kind, "not_given");
    assert.equal(defensive.isMarkedAbsent, false);

    const notSub = classifyDailySession(
      makeSession({ sessionStatus: "not_submitted", studentStatus: null }),
    );
    assert.equal(notSub.kind, "not_given");
    assert.equal(notSub.isMarkedAbsent, false);

    const missing = classifyDailySession(null);
    assert.equal(missing.kind, "none");
    assert.equal(missing.isMarkedAbsent, false);

    const pending = classifyDailySession(
      makeSession({ sessionStatus: "submitted", studentStatus: null }),
    );
    assert.equal(pending.kind, "pending");
    assert.equal(pending.isMarkedAbsent, false);
  });

  it("classifies present, late, excused, absent, and correction-related states accurately", () => {
    assert.equal(classifyDailySession(makeSession({ studentStatus: "present" })).isCountedPresentEquivalent, true);
    assert.equal(classifyDailySession(makeSession({ studentStatus: "late" })).isCountedPresentEquivalent, true);
    assert.equal(classifyDailySession(makeSession({ studentStatus: "excused" })).isCountedPresentEquivalent, true);

    const absent = classifyDailySession(makeSession({ studentStatus: "absent" }));
    assert.equal(absent.isMarkedAbsent, true);
    assert.equal(absent.isCountedPresentEquivalent, false);

    const corrected = classifyDailySession(
      makeSession({ sessionStatus: "locked_after_correction", studentStatus: "present" }),
    );
    assert.equal(corrected.isCorrectionRelated, true);
    assert.equal(corrected.kind, "present");

    assert.equal(formatAttendancePct(87.56), "87.6%");
    assert.equal(formatAttendancePct(-5), "0.0%");
    assert.equal(formatAttendancePct(120), "100.0%");
  });

  it("separates Morning and Afternoon slots and never marks weekends or empty days absent", () => {
    const sessions: StudentDailySession[] = [
      makeSession({ sessionId: "m1", sessionDate: "2026-12-10", sessionSlot: "morning", studentStatus: "present" }),
      makeSession({ sessionId: "a1", sessionDate: "2026-12-10", sessionSlot: "afternoon", studentStatus: "absent" }),
      makeSession({
        sessionId: "m2",
        sessionDate: "2026-12-11",
        sessionSlot: "morning",
        sessionStatus: "attendance_not_given",
        studentStatus: null,
      }),
      makeSession({ sessionId: "m3", sessionDate: "2026-11-30", sessionSlot: "morning", studentStatus: "absent" }),
    ];

    const byDate = groupDailySessionsByDate(sessions);
    assert.equal(byDate.get("2026-12-10")?.morning?.studentStatus, "present");
    assert.equal(byDate.get("2026-12-10")?.afternoon?.studentStatus, "absent");
    assert.equal(byDate.get("2026-12-11")?.afternoon, null);

    const weeks = buildMonthGrid(2026, 12, byDate);
    assert.ok(weeks.every((w) => w.length === 7));
    const sunday = weeks.flat().find((c) => c.inCurrentMonth && c.isWeekend);
    assert.ok(sunday);
    assert.equal(classifyDailySession(sunday.slots?.morning).isMarkedAbsent, false);

    const summary = computeMonthlyAttendanceSummary(sessions, 2026, 12);
    assert.equal(summary.totalSessions, 3);
    assert.equal(summary.presentCount, 1);
    assert.equal(summary.absentCount, 1);
    assert.equal(summary.notGivenCount, 1);
    assert.equal(summary.recordedSessions, 2); // excludes not_given

    assert.deepEqual(getMonthBounds(2026, 2), {
      year: 2026,
      month: 2,
      fromDate: "2026-02-01",
      toDate: "2026-02-28",
    });
    assert.deepEqual(shiftMonth(2026, 12, 1), { year: 2027, month: 1 });
    assert.deepEqual(shiftMonth(2026, 1, -1), { year: 2025, month: 12 });
  });
});

describe("Student Portal exact integer-paise INR fee math", () => {
  it("avoids floating-point drift and formats Indian digit grouping accurately", () => {
    const sum = parseInrToPaise("0.10") + parseInrToPaise("0.20");
    assert.equal(sum, 30n);
    assert.equal(formatPaiseInr(sum), "₹0.30");
    assert.equal(formatPaiseInr(123456789n), "₹12,34,567.89");
    assert.equal(formatPaiseInr(-50025n), "-₹500.25");
    assert.equal(parseInrToPaise("invalid"), 0n);
    assert.equal(parseInrToPaise(null), 0n);
    assert.equal(formatInrString("50000.00"), "₹50,000.00");
  });

  it("computes fee totals strictly counting captured payments and separating pending/failed/refunded/voided", () => {
    const fees: StudentFeesResponse = {
      studentId: "stu-1",
      assignments: [
        { id: "a1", grossAmount: "50000.00", concessionAmount: "5000.00", netAmount: "45000.00", status: "partially_paid" },
      ],
      payments: [
        { id: "p1", paymentReference: "PAY-1", amount: "20000.00", status: "captured", mode: "online", paidAt: "2026-12-01T10:00:00Z" },
        { id: "p2", paymentReference: "PAY-2", amount: "5000.00", status: "pending", mode: "upi", paidAt: null },
        { id: "p3", paymentReference: "PAY-3", amount: "10000.00", status: "failed", mode: "online", paidAt: null },
        { id: "p4", paymentReference: "PAY-4", amount: "1000.00", status: "refunded", mode: "online", paidAt: "2026-12-02T10:00:00Z" },
      ],
      receipts: [
        { id: "r1", receiptNumber: "RCPT-001", amount: "20000.00", issuedAt: "2026-12-01T10:01:00Z", isVoided: false },
        { id: "r2", receiptNumber: "RCPT-002", amount: "1000.00", issuedAt: "2026-12-02T10:01:00Z", isVoided: true },
      ],
      ledger: [
        { id: "l1", entryType: "fine", amount: "500.00", description: "Late fee", occurredAt: "2026-12-03T10:00:00Z" },
        { id: "l2", entryType: "waiver", amount: "200.00", description: "Approved waiver", occurredAt: "2026-12-04T10:00:00Z" },
      ],
    };

    const totals = computeStudentFeeTotals(fees);
    assert.equal(totals.totalNetPaise, 4500000n);
    assert.equal(totals.totalPaidPaise, 2000000n); // pending & failed NOT counted as paid
    assert.equal(totals.totalPendingPaise, 500000n);
    assert.equal(totals.totalRefundedPaise, 100000n);
    assert.equal(totals.totalFinesPaise, 50000n);
    // 45000 + 500 fine - 200 waiver - 20000 paid = 25300.00
    assert.equal(totals.outstandingPaise, 2530000n);
    assert.equal(totals.capturedPaymentsCount, 1);
    assert.equal(totals.pendingPaymentsCount, 1);
    assert.equal(totals.failedPaymentsCount, 1);
    assert.equal(totals.validReceiptsCount, 1);
    assert.equal(totals.voidedReceiptsCount, 1);
  });
});

describe("Student Portal status mappers, receipt share text & dates", () => {
  it("maps payment, assignment, ledger, notification, and feedback statuses safely", () => {
    assert.equal(getPaymentStatusMeta("captured").label, "Paid");
    assert.equal(getPaymentStatusMeta("failed").tone, "error");
    assert.equal(getPaymentStatusMeta("pending").tone, "warning");
    assert.equal(getPaymentStatusMeta("refunded").label, "Refunded");

    assert.equal(getAssignmentStatusMeta("overdue").tone, "error");
    assert.equal(getAssignmentStatusMeta("waived").label, "Waived");
    assert.equal(getPaymentModeLabel("upi"), "UPI");

    assert.equal(getLedgerEntryMeta("credit").isCredit, true);
    assert.equal(getLedgerEntryMeta("fine").isCredit, false);

    assert.equal(getNotificationCategoryMeta("attendance_locked").label, "Attendance");
    assert.equal(getNotificationCategoryMeta("fee_payment_captured").label, "Fees & Payments");
    assert.equal(getNotificationCategoryMeta("support_reply").label, "Support");

    assert.equal(getFeedbackStatusMeta("waiting_for_user").label, "Awaiting Reply");
  });

  it("formats receipt summary text honestly and preserves date-only calendar dates", () => {
    const text = formatReceiptShareText({
      receiptNumber: "RCPT-2026-009",
      amount: "12500.00",
      issuedAt: "2026-12-10T06:00:00.000Z",
      isVoided: true,
      studentName: "Asha Rao",
      admissionNumber: "DDR-101",
      collegeLabel: "DDR Nursing College",
    });
    assert.match(text, /RCPT-2026-009/);
    assert.match(text, /VOIDED/);
    assert.match(text, /₹12,500\.00/);
    assert.match(text, /Not an official PDF copy/i);

    assert.match(formatDisplayDate("2026-12-01"), /1 Dec 2026/);
  });
});
