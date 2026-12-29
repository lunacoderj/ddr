import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type {
  AttendanceCorrectionRequestItem,
  AttendanceSessionDetail,
  AuthSessionUser,
} from "@ddr/contracts";
import {
  buildInitialMarks,
  canAccessAttendantPortal,
  computeDashboardCounts,
  computeRosterMarksCounts,
  filterRosterStudents,
  getCorrectionStatusMeta,
  getEffectiveSlotDeadlineTime,
  getSessionActionPermissions,
  getSessionStatusMeta,
  hasUnsavedMarkChanges,
  isValidIsoDate,
  makeScopedSessionKey,
  markUnmarkedAsPresent,
  shiftIsoDate,
  type AttendantDashboardSection,
  type AttendantRosterStudent,
} from "./attendant-portal.ts";

function makeAttendantUser(overrides: Partial<AuthSessionUser> = {}): AuthSessionUser {
  return {
    userId: "att-u-1",
    fullName: "Test Attendant",
    accountStatus: "active",
    primaryRole: "attendant",
    roles: ["attendant"],
    collegeSlugs: ["nursing"],
    portalPath: "/portal/attendant",
    workstationVerified: false,
    student: null,
    attendant: {
      assignmentId: "asgn-1",
      collegeId: "col-1",
      collegeSlug: "nursing",
      collegeName: "DDR Nursing College",
    },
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
    attendantUserId: "att-u-1",
    activeCorrectionRequestId: null,
    presentCount: 2,
    absentCount: 1,
    lateCount: 0,
    excusedCount: 0,
    totalRecords: 3,
    ...overrides,
  };
}

const SAMPLE_STUDENTS: AttendantRosterStudent[] = [
  { studentId: "s1", admissionNumber: "DDR-001", rollNumber: "01", fullName: "Asha Rao", status: "present", remarks: null },
  { studentId: "s2", admissionNumber: "DDR-002", rollNumber: "02", fullName: "Vikram Nair", status: "absent", remarks: null },
  { studentId: "s3", admissionNumber: "DDR-003", rollNumber: "03", fullName: "Meera Shah", status: null, remarks: null },
];

describe("Attendant Portal role & college guard", () => {
  it("allows only active attendants with an assigned college", () => {
    assert.equal(canAccessAttendantPortal(null), false);
    assert.equal(canAccessAttendantPortal(makeAttendantUser()), true);
    assert.equal(canAccessAttendantPortal(makeAttendantUser({ attendant: null })), false);
    assert.equal(canAccessAttendantPortal(makeAttendantUser({ accountStatus: "suspended" })), false);
    assert.equal(
      canAccessAttendantPortal(makeAttendantUser({ primaryRole: "student", roles: ["student"] })),
      false,
    );
    assert.equal(
      canAccessAttendantPortal(makeAttendantUser({ primaryRole: "principal", roles: ["principal"] })),
      false,
    );
    assert.equal(
      canAccessAttendantPortal(makeAttendantUser({ primaryRole: "accountant", roles: ["accountant"] })),
      false,
    );
    assert.equal(
      canAccessAttendantPortal(makeAttendantUser({ primaryRole: "super_admin", roles: ["super_admin"] })),
      false,
    );
    assert.equal(
      canAccessAttendantPortal(
        makeAttendantUser({
          primaryRole: "faculty" as AuthSessionUser["primaryRole"],
          roles: ["faculty" as AuthSessionUser["primaryRole"]],
        }),
      ),
      false,
    );
  });
});

describe("Attendant Portal date helpers", () => {
  it("validates strict YYYY-MM-DD dates and shifts across month/year boundaries", () => {
    assert.equal(isValidIsoDate("2026-12-29"), true);
    assert.equal(isValidIsoDate("2026-02-30"), false);
    assert.equal(isValidIsoDate("29-12-2026"), false);
    assert.equal(isValidIsoDate(null), false);
    assert.equal(shiftIsoDate("2026-12-31", 1), "2027-01-01");
    assert.equal(shiftIsoDate("2026-01-01", -1), "2025-12-31");
  });
});

describe("Attendant Portal session transition & locking rules", () => {
  it("matches backend permissions across flexible, fixed_deadlines, locked, and correction states", () => {
    const newFlex = getSessionActionPermissions(null, "flexible");
    assert.equal(newFlex.canEditRoster, true);
    assert.equal(newFlex.canSaveDraft, true);
    assert.equal(newFlex.submitWillLockImmediately, true);

    const newFixed = getSessionActionPermissions(null, "fixed_deadlines");
    assert.equal(newFixed.submitWillLockImmediately, false);
    assert.equal(newFixed.submitLabel, "Submit Attendance");

    const newCustom = getSessionActionPermissions(null, "custom_deadlines");
    assert.equal(newCustom.canEditRoster, true);
    assert.equal(newCustom.canSaveDraft, true);
    assert.equal(newCustom.canSubmit, true);
    assert.equal(newCustom.submitWillLockImmediately, false);
    assert.equal(newCustom.submitLabel, "Submit Attendance");

    const unknownRuleNew = getSessionActionPermissions(null, null);
    assert.equal(unknownRuleNew.submitWillLockImmediately, false);
    assert.equal(unknownRuleNew.canSubmit, false);
    assert.doesNotMatch(unknownRuleNew.submitLabel, /lock/i);

    const draft = getSessionActionPermissions(makeSession({ sessionStatus: "draft" }), "flexible");
    assert.equal(draft.mode, "edit_draft");
    assert.equal(draft.canSaveDraft, true);
    assert.equal(draft.canSubmit, true);
    assert.equal(draft.submitWillLockImmediately, true);
    assert.equal(draft.submitLabel, "Confirm & Lock Session");

    const draftCustom = getSessionActionPermissions(
      makeSession({ sessionStatus: "draft" }),
      "custom_deadlines",
    );
    assert.equal(draftCustom.submitWillLockImmediately, false);
    assert.equal(draftCustom.submitLabel, "Submit Attendance");

    const flexSubmitted = getSessionActionPermissions(
      makeSession({ sessionStatus: "submitted" }),
      "flexible",
    );
    assert.equal(flexSubmitted.canEditRoster, false);
    assert.equal(flexSubmitted.canRequestCorrection, true);

    const fixedSubmitted = getSessionActionPermissions(
      makeSession({ sessionStatus: "submitted" }),
      "fixed_deadlines",
    );
    assert.equal(fixedSubmitted.canEditRoster, true);
    assert.equal(fixedSubmitted.canSubmit, true);
    assert.equal(fixedSubmitted.submitWillLockImmediately, false);

    const customSubmitted = getSessionActionPermissions(
      makeSession({ sessionStatus: "submitted" }),
      "custom_deadlines",
    );
    assert.equal(customSubmitted.mode, "edit_submitted");
    assert.equal(customSubmitted.canEditRoster, true);
    assert.equal(customSubmitted.canSubmit, true);
    assert.equal(customSubmitted.submitWillLockImmediately, false);
    assert.equal(customSubmitted.submitLabel, "Update Submitted Attendance");

    const unknownSubmitted = getSessionActionPermissions(
      makeSession({ sessionStatus: "submitted" }),
      undefined,
    );
    assert.equal(unknownSubmitted.canEditRoster, false);
    assert.equal(unknownSubmitted.canSubmit, false);
    assert.equal(unknownSubmitted.canRequestCorrection, false);

    assert.equal(
      getEffectiveSlotDeadlineTime(
        { mode: "flexible", morningDeadlineTime: "10:00", afternoonDeadlineTime: "14:00" },
        "morning",
      ),
      null,
    );
    assert.equal(
      getEffectiveSlotDeadlineTime(
        { mode: "fixed_deadlines", morningDeadlineTime: "10:00", afternoonDeadlineTime: "14:00" },
        "morning",
      ),
      "12:00",
    );
    assert.equal(
      getEffectiveSlotDeadlineTime(
        { mode: "fixed_deadlines", morningDeadlineTime: "10:00", afternoonDeadlineTime: "14:00" },
        "afternoon",
      ),
      "16:00",
    );
    assert.equal(
      getEffectiveSlotDeadlineTime(
        { mode: "custom_deadlines", morningDeadlineTime: "10:30", afternoonDeadlineTime: "15:15" },
        "morning",
      ),
      "10:30",
    );
    assert.equal(
      getEffectiveSlotDeadlineTime(
        { mode: "custom_deadlines", morningDeadlineTime: "10:30", afternoonDeadlineTime: "15:15" },
        "afternoon",
      ),
      "15:15",
    );

    const locked = getSessionActionPermissions(makeSession({ sessionStatus: "locked" }), "flexible");
    assert.equal(locked.canEditRoster, false);
    assert.equal(locked.canSaveDraft, false);
    assert.equal(locked.canSubmit, false);
    assert.equal(locked.canRequestCorrection, true);

    const pendingCorr = getSessionActionPermissions(
      makeSession({ sessionStatus: "correction_requested" }),
      "flexible",
    );
    assert.equal(pendingCorr.canEditRoster, false);
    assert.equal(pendingCorr.canRequestCorrection, false);

    const notGiven = getSessionActionPermissions(
      makeSession({ sessionStatus: "attendance_not_given" }),
      "fixed_deadlines",
    );
    assert.equal(notGiven.canEditRoster, false);
    assert.equal(notGiven.canRequestCorrection, true);
    assert.match(notGiven.statusNote, /NOT marked Absent/i);

    const reopened = getSessionActionPermissions(
      makeSession({
        sessionStatus: "reopened_for_correction",
        activeCorrectionRequestId: "req-99",
      }),
      "flexible",
    );
    assert.equal(reopened.mode, "apply_correction");
    assert.equal(reopened.canApplyCorrection, true);
    assert.equal(reopened.canSaveDraft, false);
    assert.equal(reopened.canSubmit, false);

    const reopenedMissingId = getSessionActionPermissions(
      makeSession({
        sessionStatus: "reopened_for_correction",
        activeCorrectionRequestId: null,
      }),
      "flexible",
    );
    assert.equal(reopenedMissingId.canApplyCorrection, false);
  });
});

describe("Attendant Portal dashboard, roster counts, bulk safety & search", () => {
  it("counts Morning and Afternoon slots independently without treating not_given as absent or locked", () => {
    const sections: AttendantDashboardSection[] = [
      {
        sectionId: "sec-1",
        sectionLabel: "A",
        classId: "cls-1",
        className: "Year 1",
        courseId: "c-1",
        courseTitle: "B.Sc. Nursing",
        studentCount: 3,
        morningSession: makeSession({ sessionSlot: "morning", sessionStatus: "locked" }),
        afternoonSession: makeSession({
          id: "sess-2",
          sessionSlot: "afternoon",
          sessionStatus: "attendance_not_given",
        }),
      },
      {
        sectionId: "sec-2",
        sectionLabel: "B",
        classId: "cls-1",
        className: "Year 1",
        courseId: "c-1",
        courseTitle: "B.Sc. Nursing",
        studentCount: 2,
        morningSession: makeSession({ id: "sess-3", sessionSlot: "morning", sessionStatus: "draft" }),
        afternoonSession: null,
      },
    ];
    const corrections: AttendanceCorrectionRequestItem[] = [
      {
        id: "r1",
        collegeId: "col-1",
        collegeSlug: "nursing",
        collegeName: "DDR Nursing College",
        sessionId: "sess-1",
        sectionLabel: "A",
        className: "Year 1",
        courseTitle: "B.Sc. Nursing",
        sessionDate: "2026-12-28",
        sessionSlot: "morning",
        requestedByUserId: "att-u-1",
        requestedByName: "Test Attendant",
        reason: "Correction test",
        status: "pending",
        decidedByUserId: null,
        decidedByName: null,
        decidedAtIso: null,
        decisionReason: null,
        unlockedAtIso: null,
        relockedAtIso: null,
        createdAtIso: "2026-12-28T06:00:00Z",
      },
    ];

    const counts = computeDashboardCounts(sections, corrections);
    assert.equal(counts.totalSections, 2);
    assert.equal(counts.totalSlots, 4);
    assert.equal(counts.lockedSlots, 1);
    assert.equal(counts.notGivenSlots, 1);
    assert.equal(counts.draftSlots, 1);
    assert.equal(counts.unmarkedSlots, 1);
    assert.equal(counts.pendingCorrectionRequests, 1);
  });

  it("keeps unmarked students null, never auto-marks absent, and fills only unmarked as present on explicit action", () => {
    const init = buildInitialMarks(SAMPLE_STUDENTS);
    assert.equal(init.s1, "present");
    assert.equal(init.s2, "absent");
    assert.equal(init.s3, null);

    const before = computeRosterMarksCounts(SAMPLE_STUDENTS, init);
    assert.equal(before.total, 3);
    assert.equal(before.marked, 2);
    assert.equal(before.unmarked, 1);
    assert.equal(before.present, 1);
    assert.equal(before.absent, 1);

    assert.equal(hasUnsavedMarkChanges(SAMPLE_STUDENTS, init, init), false);

    const updated = markUnmarkedAsPresent(SAMPLE_STUDENTS, init);
    assert.equal(updated.s1, "present");
    assert.equal(updated.s2, "absent"); // existing absent preserved!
    assert.equal(updated.s3, "present"); // unmarked filled present, NEVER absent!
    assert.equal(hasUnsavedMarkChanges(SAMPLE_STUDENTS, init, updated), true);

    const after = computeRosterMarksCounts(SAMPLE_STUDENTS, updated);
    assert.equal(after.unmarked, 0);
    assert.equal(after.present, 2);
    assert.equal(after.absent, 1);
  });

  it("filters roster cleanly and formats status labels and scoped session keys", () => {
    assert.equal(filterRosterStudents(SAMPLE_STUDENTS, "vikram").length, 1);
    assert.equal(filterRosterStudents(SAMPLE_STUDENTS, "DDR-003")[0]?.studentId, "s3");
    assert.equal(filterRosterStudents(SAMPLE_STUDENTS, "01")[0]?.studentId, "s1");
    assert.equal(filterRosterStudents(SAMPLE_STUDENTS, "").length, 3);

    assert.equal(getSessionStatusMeta("attendance_not_given").label, "Attendance Not Given");
    assert.equal(getSessionStatusMeta("locked_after_correction").tone, "purple");
    assert.equal(getCorrectionStatusMeta("approved").tone, "teal");

    const key = makeScopedSessionKey({
      userId: "u1",
      collegeSlug: "nursing",
      sectionId: "sec-1",
      date: "2026-12-29",
      slot: "morning",
    });
    assert.equal(key, "u1:nursing:sec-1:2026-12-29:morning");
  });
});
