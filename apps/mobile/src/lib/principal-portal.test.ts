import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type {
  AttendanceSessionDetail,
  AuthSessionUser,
  CollegeAttendanceRule,
  CollegeFeeOverview,
} from "@ddr/contracts";
import {
  canAccessPrincipalPortal,
  combineFinanceTotals,
  computeCollegeFinanceTotals,
  computePrincipalAttendanceRollup,
  computeWeightedSummaryAttendancePct,
  describeAttendanceRule,
  filterPrincipalSessions,
  formatFinePolicyRule,
  formatRuleChangeSummary,
  getFeeStructureStatusMeta,
  getPrincipalCollegeMeta,
  isValidHHMM,
  mergeItemsById,
  PRINCIPAL_COLLEGES,
} from "./principal-portal.ts";

function makePrincipalUser(overrides: Partial<AuthSessionUser> = {}): AuthSessionUser {
  return {
    userId: "prin-u-1",
    fullName: "Principal User",
    accountStatus: "active",
    primaryRole: "principal",
    roles: ["principal"],
    collegeSlugs: ["nursing", "paramedical", "physiotherapy"],
    portalPath: "/portal/principal",
    workstationVerified: false,
    student: null,
    attendant: null,
    faculty: null,
    accountant: null,
    ...overrides,
  };
}

function makeSession(overrides: Partial<AttendanceSessionDetail> = {}): AttendanceSessionDetail {
  return {
    id: "sess-1",
    collegeId: "col-1",
    collegeSlug: "nursing",
    courseId: "course-1",
    courseTitle: "B.Sc. Nursing",
    classId: "class-1",
    className: "Year 1",
    sectionId: "sec-1",
    sectionLabel: "A",
    sessionDate: "2026-12-29",
    sessionSlot: "morning",
    sessionStatus: "locked",
    ruleModeSnapshot: "flexible",
    timezone: "Asia/Kolkata",
    deadlineAtIso: null,
    submittedAtIso: "2026-12-29T05:00:00Z",
    confirmedAtIso: "2026-12-29T05:00:00Z",
    lockedAtIso: "2026-12-29T05:00:00Z",
    relockedAtIso: null,
    autoLocked: false,
    attendantUserId: "att-1",
    activeCorrectionRequestId: null,
    presentCount: 18,
    absentCount: 2,
    lateCount: 0,
    excusedCount: 0,
    totalRecords: 20,
    ...overrides,
  };
}

describe("Principal Portal role guard & college metadata", () => {
  it("allows only active users holding the principal role", () => {
    assert.equal(canAccessPrincipalPortal(null), false);
    assert.equal(canAccessPrincipalPortal(makePrincipalUser()), true);
    assert.equal(canAccessPrincipalPortal(makePrincipalUser({ accountStatus: "suspended" })), false);
    assert.equal(canAccessPrincipalPortal(makePrincipalUser({ primaryRole: "student", roles: ["student"] })), false);
    assert.equal(canAccessPrincipalPortal(makePrincipalUser({ primaryRole: "attendant", roles: ["attendant"] })), false);
    assert.equal(canAccessPrincipalPortal(makePrincipalUser({ primaryRole: "accountant", roles: ["accountant"] })), false);
    assert.equal(canAccessPrincipalPortal(makePrincipalUser({ primaryRole: "super_admin", roles: ["super_admin"] })), false);
    assert.equal(
      canAccessPrincipalPortal(
        makePrincipalUser({
          primaryRole: "faculty" as AuthSessionUser["primaryRole"],
          roles: ["faculty" as AuthSessionUser["primaryRole"]],
        }),
      ),
      false,
    );
  });

  it("exposes strictly the three colleges with approved accent hex colors", () => {
    assert.equal(PRINCIPAL_COLLEGES.length, 3);
    assert.equal(getPrincipalCollegeMeta("nursing").accentHex, "#0F766E");
    assert.equal(getPrincipalCollegeMeta("paramedical").accentHex, "#6D28D9");
    assert.equal(getPrincipalCollegeMeta("physiotherapy").accentHex, "#1D4ED8");
  });
});

describe("Principal Portal attendance rollups & filtering", () => {
  it("keeps Morning and Afternoon independent and never counts Attendance Not Given as absent", () => {
    const sessions: AttendanceSessionDetail[] = [
      makeSession({ id: "s1", sessionSlot: "morning", sessionStatus: "locked", presentCount: 18, absentCount: 2, totalRecords: 20 }),
      makeSession({ id: "s2", sessionSlot: "afternoon", sessionStatus: "attendance_not_given", presentCount: 0, absentCount: 10, totalRecords: 10 }),
      makeSession({ id: "s3", collegeSlug: "paramedical", sessionSlot: "afternoon", sessionStatus: "submitted", presentCount: 15, absentCount: 5, lateCount: 0, excusedCount: 0, totalRecords: 20 }),
      makeSession({ id: "s4", collegeSlug: "physiotherapy", sessionSlot: "morning", sessionStatus: "correction_requested", presentCount: 9, absentCount: 1, totalRecords: 10 }),
      makeSession({ id: "s5", collegeSlug: "physiotherapy", sessionSlot: "afternoon", sessionStatus: "not_submitted", presentCount: 0, absentCount: 8, totalRecords: 8 }),
    ];

    const rollup = computePrincipalAttendanceRollup(sessions);
    assert.equal(rollup.totalSessions, 5);
    assert.equal(rollup.lockedCount, 1);
    assert.equal(rollup.submittedCount, 1);
    assert.equal(rollup.notGivenCount, 1);
    assert.equal(rollup.pendingCorrectionCount, 1);
    // Excluded attendance_not_given (10) & not_submitted (8)!
    assert.equal(rollup.absentCount, 8);
    assert.equal(rollup.morning.presentCount, 27);
    assert.equal(rollup.morning.absentCount, 3);
    assert.equal(rollup.morning.attendancePct, 90);
    assert.equal(rollup.afternoon.presentCount, 15);
    assert.equal(rollup.afternoon.absentCount, 5);
    assert.equal(rollup.afternoon.notGivenCount, 1);
    assert.equal(rollup.afternoon.attendancePct, 75);
    assert.equal(rollup.overallAttendancePct, 84);

    assert.equal(filterPrincipalSessions(sessions, { college: "nursing" }).length, 2);
    assert.equal(filterPrincipalSessions(sessions, { slot: "afternoon", status: "attendance_not_given" }).length, 1);
    assert.equal(filterPrincipalSessions(sessions, { search: "physiotherapy" }).length, 2);
  });

  it("computes weighted summary percentages safely with empty datasets", () => {
    assert.deepEqual(computeWeightedSummaryAttendancePct(null), { totalRecords: 0, avgAttendancePct: null });
    const weighted = computeWeightedSummaryAttendancePct({
      colleges: [
        { collegeSlug: "nursing", collegeName: "Nursing", totalRecords: 100, avgAttendancePct: 80 },
        { collegeSlug: "paramedical", collegeName: "Paramedical", totalRecords: 300, avgAttendancePct: 90 },
      ],
      sections: [],
      students: [],
    });
    assert.equal(weighted.totalRecords, 400);
    assert.equal(weighted.avgAttendancePct, 87.5);
  });
});

describe("Principal Portal integer-paise INR finance math & rules formatting", () => {
  it("computes assigned, collected, outstanding, and collection % in exact integer paise", () => {
    const nursing: CollegeFeeOverview = {
      collegeSlug: "nursing",
      totalAssignedNet: "100000.10",
      totalCapturedPayments: "60000.20",
      assignmentCount: 10,
      paymentCount: 8,
      receiptCount: 8,
    };
    const paramedical: CollegeFeeOverview = {
      collegeSlug: "paramedical",
      totalAssignedNet: "50000.00",
      totalCapturedPayments: "50000.00",
      assignmentCount: 5,
      paymentCount: 5,
      receiptCount: 5,
    };
    const nTotals = computeCollegeFinanceTotals(nursing);
    assert.equal(nTotals.assignedPaise, 10000010n);
    assert.equal(nTotals.collectedPaise, 6000020n);
    assert.equal(nTotals.outstandingPaise, 3999990n);
    assert.equal(nTotals.collectionPct, 60);

    const combined = combineFinanceTotals([nursing, paramedical], "all");
    assert.equal(combined.assignedPaise, 15000010n);
    assert.equal(combined.collectedPaise, 11000020n);
    assert.equal(combined.outstandingPaise, 3999990n);
    assert.equal(combined.assignmentCount, 15);
    assert.equal(combined.receiptCount, 13);

    const zero = computeCollegeFinanceTotals({
      collegeSlug: "physiotherapy",
      totalAssignedNet: "0.00",
      totalCapturedPayments: "0.00",
      assignmentCount: 0,
      paymentCount: 0,
      receiptCount: 0,
    });
    assert.equal(zero.collectionPct, null);
  });

  it("flags overpaid and negative financial values without silently hiding anomalies", () => {
    const overpaid = computeCollegeFinanceTotals({
      collegeSlug: "nursing",
      totalAssignedNet: "10000.00",
      totalCapturedPayments: "12500.50",
      assignmentCount: 1,
      paymentCount: 2,
      receiptCount: 2,
    });
    assert.equal(overpaid.outstandingPaise, 0n);
    assert.equal(overpaid.overpaidPaise, 250050n);
    assert.equal(overpaid.overpaidFormatted, "₹2,500.50");
    assert.equal(overpaid.hasDataAnomaly, true);
    assert.equal(overpaid.hasNegativeValue, false);

    const negative = computeCollegeFinanceTotals({
      collegeSlug: "nursing",
      totalAssignedNet: "-500.00",
      totalCapturedPayments: "100.00",
      assignmentCount: 1,
      paymentCount: 1,
      receiptCount: 1,
    });
    assert.equal(negative.hasNegativeValue, true);
    assert.equal(negative.hasDataAnomaly, true);
    assert.equal(negative.collectionPct, null);
  });

  it("formats attendance rule modes, validates HH:mm, and formats fine policies with Indian grouping", () => {
    assert.equal(isValidHHMM("12:00"), true);
    assert.equal(isValidHHMM("23:59"), true);
    assert.equal(isValidHHMM("24:00"), false);
    assert.equal(isValidHHMM("9:00"), false);

    const baseRule: CollegeAttendanceRule = {
      collegeId: "c1",
      collegeSlug: "nursing",
      collegeName: "DDR School of Nursing",
      mode: "fixed_deadlines",
      timezone: "Asia/Kolkata",
      morningDeadlineTime: "10:00",
      afternoonDeadlineTime: "14:00",
      effectiveFromIso: "2026-12-29T00:00:00Z",
      updatedByUserId: null,
      updatedByName: null,
      notes: null,
      hasActiveRule: true,
    };
    assert.match(describeAttendanceRule(baseRule), /12:00.*16:00/);
    assert.match(describeAttendanceRule({ ...baseRule, mode: "flexible" }), /immediately locks/i);
    assert.match(describeAttendanceRule({ ...baseRule, mode: "custom_deadlines" }), /10:00.*14:00/);

    assert.match(
      formatRuleChangeSummary({
        collegeSlugs: ["nursing", "paramedical"],
        mode: "fixed_deadlines",
        morningDeadlineTime: "10:00",
        afternoonDeadlineTime: "14:00",
        timezone: "Asia/Kolkata",
      }),
      /12:00.*16:00/,
    );
    assert.equal(getFeeStructureStatusMeta("active").tone, "success");
    assert.match(
      formatFinePolicyRule({
        fineType: "fixed",
        flatAmount: "1000.00",
        dailyRateAmount: "0.00",
        percentageRate: "0.00",
        applicationFrequency: "one_time",
        graceDays: 7,
        maxPenaltyAmount: "5000.00",
      }),
      /₹1,000\.00.*7 grace days.*₹5,000\.00/,
    );
  });

  it("deduplicates overlapping paginated items by id while preserving order", () => {
    const merged = mergeItemsById(
      [{ id: "a", v: 1 }, { id: "b", v: 2 }],
      [{ id: "b", v: 99 }, { id: "c", v: 3 }],
    );
    assert.deepEqual(merged, [
      { id: "a", v: 1 },
      { id: "b", v: 2 },
      { id: "c", v: 3 },
    ]);
  });
});
