import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type {
  AuthSessionUser,
  CollegeFeeOverview,
  NotificationItem,
} from "@ddr/contracts";
import {
  ACCOUNTANT_COLLEGES,
  ACCOUNTANT_FEE_RULES_RESTRICTION,
  ACCOUNTANT_UNSUPPORTED_MODULES,
  applyNotificationMarkAllRead,
  applyNotificationMarkRead,
  canAccessAccountantPortal,
  evaluateAccountantAccess,
  getAccountantAssignedCollege,
  getAccountantCollegeMeta,
  mergeUniqueNotifications,
  parseAccountantCollegeOverview,
  runAccountantPasswordChange,
  validateAccountantPasswordChange,
} from "./accountant-portal.ts";

function makeAccountantUser(overrides: Partial<AuthSessionUser> = {}): AuthSessionUser {
  return {
    userId: "acc-u-1",
    fullName: "Nursing Accountant",
    accountStatus: "active",
    primaryRole: "accountant",
    roles: ["accountant"],
    collegeSlugs: ["nursing"],
    portalPath: "/portal/accountant",
    workstationVerified: true,
    mustChangePassword: false,
    student: null,
    attendant: null,
    faculty: null,
    accountant: {
      assignedCollegeSlugs: ["nursing"],
      workstationVerified: true,
      workstationId: "ws-1234",
    },
    ...overrides,
  };
}

function makeNotification(overrides: Partial<NotificationItem> = {}): NotificationItem {
  return {
    id: "n-1",
    collegeSlug: "nursing",
    notificationType: "system",
    title: "Notice",
    body: "Body text",
    metadata: {},
    isRead: false,
    readAtIso: null,
    createdAtIso: "2026-12-29T06:00:00Z",
    ...overrides,
  };
}

describe("Accountant Portal role guard & workstation verification", () => {
  it("allows only live-verified active accountant with assigned college and workstationVerified", () => {
    const valid = makeAccountantUser();
    assert.equal(canAccessAccountantPortal(valid, true), true);
    assert.equal(evaluateAccountantAccess(valid, true).state, "authorized");
    assert.equal(evaluateAccountantAccess(valid, true).collegeSlug, "nursing");

    // NEVER accept cached/unverified session state as proof of workstation verification!
    assert.equal(canAccessAccountantPortal(valid, false), false);
    assert.equal(evaluateAccountantAccess(valid, false).state, "unverified_session");

    assert.equal(evaluateAccountantAccess(null, true).state, "unauthenticated");
    assert.equal(
      evaluateAccountantAccess(makeAccountantUser({ accountStatus: "suspended" }), true).state,
      "inactive_account",
    );
    assert.equal(
      evaluateAccountantAccess(makeAccountantUser({ accountStatus: "deactivated" }), true).state,
      "inactive_account",
    );
    assert.equal(
      evaluateAccountantAccess(makeAccountantUser({ primaryRole: "student", roles: ["student"] }), true).state,
      "forbidden_role",
    );
    assert.equal(
      evaluateAccountantAccess(makeAccountantUser({ primaryRole: "attendant", roles: ["attendant"] }), true).state,
      "forbidden_role",
    );
    assert.equal(
      evaluateAccountantAccess(makeAccountantUser({ primaryRole: "principal", roles: ["principal"] }), true).state,
      "forbidden_role",
    );
    assert.equal(
      evaluateAccountantAccess(makeAccountantUser({ primaryRole: "super_admin", roles: ["super_admin"] }), true).state,
      "forbidden_role",
    );
    assert.equal(
      evaluateAccountantAccess(
        makeAccountantUser({
          primaryRole: "faculty" as AuthSessionUser["primaryRole"],
          roles: ["faculty" as AuthSessionUser["primaryRole"]],
        }),
        true,
      ).state,
      "forbidden_role",
    );
  });

  it("enforces assigned college, mustChangePassword, and both workstationVerified flags", () => {
    assert.equal(
      evaluateAccountantAccess(
        makeAccountantUser({
          collegeSlugs: [],
          accountant: { assignedCollegeSlugs: [], workstationVerified: true, workstationId: "ws-1" },
        }),
        true,
      ).state,
      "no_college",
    );
    assert.equal(
      evaluateAccountantAccess(makeAccountantUser({ mustChangePassword: true }), true).state,
      "must_change_password",
    );
    assert.equal(
      evaluateAccountantAccess(makeAccountantUser({ workstationVerified: false }), true).state,
      "workstation_unverified",
    );
    assert.equal(
      evaluateAccountantAccess(
        makeAccountantUser({
          workstationVerified: true,
          accountant: { assignedCollegeSlugs: ["nursing"], workstationVerified: false, workstationId: null },
        }),
        true,
      ).state,
      "workstation_unverified",
    );
    assert.equal(
      getAccountantAssignedCollege(
        makeAccountantUser({
          collegeSlugs: ["paramedical"],
          accountant: { assignedCollegeSlugs: ["physiotherapy"], workstationVerified: true, workstationId: "ws-2" },
        }),
      ),
      "physiotherapy",
    );
    assert.equal(ACCOUNTANT_COLLEGES.length, 3);
    assert.equal(getAccountantCollegeMeta("nursing").accentHex, "#0F766E");
    assert.equal(getAccountantCollegeMeta("paramedical").accentHex, "#6D28D9");
    assert.equal(getAccountantCollegeMeta("physiotherapy").accentHex, "#1D4ED8");
  });
});

describe("Accountant Portal college fee overview parsing & exact paise INR math", () => {
  it("parses exactly the six backend fields without floating-point drift", () => {
    const overview: CollegeFeeOverview = {
      collegeSlug: "nursing",
      totalAssignedNet: "125000.10",
      totalCapturedPayments: "75000.20",
      assignmentCount: 12,
      paymentCount: 9,
      receiptCount: 9,
    };
    const summary = parseAccountantCollegeOverview(overview, "nursing");
    assert.ok(summary);
    assert.equal(summary.assignedPaise, 12500010n);
    assert.equal(summary.capturedPaise, 7500020n);
    assert.equal(summary.uncollectedPaise, 4999990n);
    assert.equal(summary.totalAssignedFormatted, "₹1,25,000.10");
    assert.equal(summary.totalCapturedFormatted, "₹75,000.20");
    assert.equal(summary.uncollectedFormatted, "₹49,999.90");
    assert.equal(summary.collectionPct, 60);
    assert.equal(summary.assignmentCount, 12);
    assert.equal(summary.paymentCount, 9);
    assert.equal(summary.receiptCount, 9);
    assert.equal(summary.hasDataAnomaly, false);
  });

  it("rejects missing, malformed, or wrong-college overviews instead of returning ₹0.00", () => {
    assert.equal(parseAccountantCollegeOverview(null, "nursing"), null);
    assert.equal(parseAccountantCollegeOverview(undefined, "nursing"), null);
    assert.equal(
      parseAccountantCollegeOverview(
        {
          collegeSlug: "paramedical",
          totalAssignedNet: "100.00",
          totalCapturedPayments: "100.00",
          assignmentCount: 1,
          paymentCount: 1,
          receiptCount: 1,
        },
        "nursing",
      ),
      null,
    );
    assert.equal(
      parseAccountantCollegeOverview(
        {
          collegeSlug: "nursing",
          totalAssignedNet: "not-a-number",
          totalCapturedPayments: "0.00",
          assignmentCount: 0,
          paymentCount: 0,
          receiptCount: 0,
        },
        "nursing",
      ),
      null,
    );
  });

  it("handles zero denominators, overpayments, and negative values explicitly", () => {
    const zero = parseAccountantCollegeOverview(
      {
        collegeSlug: "nursing",
        totalAssignedNet: "0.00",
        totalCapturedPayments: "0.00",
        assignmentCount: 0,
        paymentCount: 0,
        receiptCount: 0,
      },
      "nursing",
    );
    assert.ok(zero);
    assert.equal(zero.collectionPct, null);
    assert.equal(zero.hasDataAnomaly, false);

    const overpaid = parseAccountantCollegeOverview(
      {
        collegeSlug: "nursing",
        totalAssignedNet: "10000.00",
        totalCapturedPayments: "12500.50",
        assignmentCount: 1,
        paymentCount: 2,
        receiptCount: 2,
      },
      "nursing",
    );
    assert.ok(overpaid);
    assert.equal(overpaid.overpaidPaise, 250050n);
    assert.equal(overpaid.overpaidFormatted, "₹2,500.50");
    assert.equal(overpaid.uncollectedPaise, 0n);
    assert.equal(overpaid.hasDataAnomaly, true);

    const negative = parseAccountantCollegeOverview(
      {
        collegeSlug: "nursing",
        totalAssignedNet: "-500.00",
        totalCapturedPayments: "100.00",
        assignmentCount: 1,
        paymentCount: 1,
        receiptCount: 1,
      },
      "nursing",
    );
    assert.ok(negative);
    assert.equal(negative.hasNegativeValue, true);
    assert.equal(negative.hasDataAnomaly, true);
    assert.equal(negative.collectionPct, null);
  });
});

describe("Accountant Portal notifications pagination & read-state", () => {
  it("deduplicates paginated notifications while preserving order", () => {
    const merged = mergeUniqueNotifications(
      [makeNotification({ id: "a", title: "First" }), makeNotification({ id: "b", title: "Second" })],
      [makeNotification({ id: "b", title: "Duplicate" }), makeNotification({ id: "c", title: "Third" })],
    );
    assert.deepEqual(
      merged.map((n) => [n.id, n.title]),
      [
        ["a", "First"],
        ["b", "Second"],
        ["c", "Third"],
      ],
    );
  });

  it("marks individual and all notifications read without negative unread counts", () => {
    const items = [
      makeNotification({ id: "n1", isRead: false }),
      makeNotification({ id: "n2", isRead: true, readAtIso: "2026-12-29T05:00:00Z" }),
    ];
    const once = applyNotificationMarkRead(items, 1, "n1", "2026-12-29T07:00:00Z");
    assert.equal(once.didChange, true);
    assert.equal(once.unreadCount, 0);
    assert.equal(once.items[0]?.isRead, true);

    const repeat = applyNotificationMarkRead(once.items, 0, "n1", "2026-12-29T08:00:00Z");
    assert.equal(repeat.didChange, false);
    assert.equal(repeat.unreadCount, 0);

    const all = applyNotificationMarkAllRead(items, "2026-12-29T07:00:00Z");
    assert.equal(all.unreadCount, 0);
    assert.equal(all.items.every((n) => n.isRead), true);
    assert.equal(all.items[1]?.readAtIso, "2026-12-29T05:00:00Z");
  });
});

describe("Accountant Portal password change & scope documentation", () => {
  it("validates password change rules and runs logout after confirmed server change", async () => {
    assert.equal(
      validateAccountantPasswordChange({
        currentPassword: "OldPassword1",
        newPassword: "short",
        confirmPassword: "short",
      }).ok,
      false,
    );
    assert.equal(
      validateAccountantPasswordChange({
        currentPassword: "OldPassword1",
        newPassword: "NewPassword12",
        confirmPassword: "DifferentPassword12",
      }).ok,
      false,
    );
    assert.equal(
      validateAccountantPasswordChange({
        currentPassword: "SamePassword12",
        newPassword: "SamePassword12",
        confirmPassword: "SamePassword12",
      }).ok,
      false,
    );

    let loggedOut = false;
    const okRes = await runAccountantPasswordChange({
      input: {
        currentPassword: "OldPassword12",
        newPassword: "NewPassword34",
        confirmPassword: "NewPassword34",
      },
      submit: async () => ({ changed: true, revokedSessions: 2 }),
      logout: async () => {
        loggedOut = true;
      },
    });
    assert.deepEqual(okRes, { ok: true, revokedSessions: 2 });
    assert.equal(loggedOut, true);

    let loggedOutOnError = false;
    const failRes = await runAccountantPasswordChange({
      input: {
        currentPassword: "WrongPassword12",
        newPassword: "NewPassword34",
        confirmPassword: "NewPassword34",
      },
      submit: async () => {
        throw new Error("Invalid current password.");
      },
      logout: async () => {
        loggedOutOnError = true;
      },
    });
    assert.deepEqual(failRes, { ok: false, error: "Invalid current password." });
    assert.equal(loggedOutOnError, false);
  });

  it("explicitly documents restricted fee rules and out-of-scope modules", () => {
    assert.match(ACCOUNTANT_FEE_RULES_RESTRICTION, /\/api\/v1\/admin\/fees\/\*/);
    const keys = ACCOUNTANT_UNSUPPORTED_MODULES.map((m) => m.key);
    for (const required of [
      "students",
      "assignments",
      "collections",
      "reconciliation",
      "receipts",
      "reports",
      "fee_rules",
      "ecdsa_enrollment",
    ]) {
      assert.ok(keys.includes(required), `Missing out-of-scope module entry: ${required}`);
    }
  });
});
