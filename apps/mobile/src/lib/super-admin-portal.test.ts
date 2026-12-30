import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type {
  AdministrationOverview,
  AttendantCollegeSlot,
  AuthSessionUser,
  CollegeFeeOverview,
  NotificationItem,
  V1HealthData,
} from "@ddr/contracts";
import {
  buildHealthPostureRows,
  buildStudentCountCards,
  canAccessSuperAdminPortal,
  computeAttendantSlotCounts,
  evaluateSuperAdminAccess,
  filterApprovedColleges,
  formatCollectionPct,
  formatCount,
  getAuditOutcomeMeta,
  getSuperAdminCollegeMeta,
  markNotificationItemRead,
  mergeUniqueById,
  parseSuperAdminCollegeFeeOverview,
  redactSensitiveValue,
  resolvePublicDisplayImageUrl,
  SUPER_ADMIN_COLLEGES,
  SUPER_ADMIN_PHASE2_DEFERRED_ITEMS,
} from "./super-admin-portal.ts";

function makeSuperAdmin(overrides: Partial<AuthSessionUser> = {}): AuthSessionUser {
  return {
    userId: "sa-u-1",
    fullName: "DDR Super Admin",
    accountStatus: "active",
    primaryRole: "super_admin",
    roles: ["super_admin"],
    collegeSlugs: ["nursing", "paramedical", "physiotherapy"],
    portalPath: "/portal/super-admin",
    workstationVerified: false, // Super Admin never requires accountant workstation verification!
    student: null,
    attendant: null,
    faculty: null,
    accountant: null,
    ...overrides,
  };
}

function makeSlot(
  slug: "nursing" | "paramedical" | "physiotherapy",
  active: boolean,
  historyLen = 0,
): AttendantCollegeSlot {
  return {
    collegeId: `col-${slug}`,
    collegeSlug: slug,
    collegeName: `DDR ${slug}`,
    current: active
      ? {
          userId: `att-${slug}`,
          username: `att_${slug}`,
          fullName: `Attendant ${slug}`,
          email: null,
          accountStatus: "active",
          assignedAtIso: "2026-12-01T00:00:00Z",
        }
      : null,
    history: Array.from({ length: historyLen }, (_, idx) => ({
      userId: `h-${idx}`,
      username: null,
      fullName: `Old ${idx}`,
      email: null,
      accountStatus: "deactivated",
      assignedAtIso: "2026-01-01T00:00:00Z",
      revokedAtIso: "2026-06-01T00:00:00Z",
    })),
  };
}

function makeNotif(overrides: Partial<NotificationItem> = {}): NotificationItem {
  return {
    id: "n-1",
    collegeSlug: null,
    notificationType: "system",
    title: "Alert",
    body: "Body",
    metadata: {},
    isRead: false,
    readAtIso: null,
    createdAtIso: "2026-12-29T00:00:00Z",
    ...overrides,
  };
}

describe("Super Admin Portal role guard & security boundaries", () => {
  it("allows only live-verified active super_admin without requiring accountant workstation verification", () => {
    const sa = makeSuperAdmin({ workstationVerified: false });
    assert.equal(canAccessSuperAdminPortal(sa, true), true);
    assert.equal(evaluateSuperAdminAccess(sa, true).state, "authorized");

    // Never trust cached state when live backend verification has not succeeded
    assert.equal(canAccessSuperAdminPortal(sa, false), false);
    assert.equal(evaluateSuperAdminAccess(sa, false).state, "unverified_session");

    assert.equal(evaluateSuperAdminAccess(null, true).state, "unauthenticated");
    assert.equal(
      evaluateSuperAdminAccess(makeSuperAdmin({ accountStatus: "suspended" }), true).state,
      "inactive_account",
    );
    assert.equal(
      evaluateSuperAdminAccess(makeSuperAdmin({ accountStatus: "deactivated" }), true).state,
      "inactive_account",
    );
    assert.equal(
      evaluateSuperAdminAccess(makeSuperAdmin({ accountStatus: "pending" }), true).state,
      "inactive_account",
    );

    for (const role of ["principal", "accountant", "attendant", "student"] as const) {
      assert.equal(
        evaluateSuperAdminAccess(makeSuperAdmin({ primaryRole: role, roles: [role] }), true).state,
        "forbidden_role",
      );
    }
    assert.equal(
      evaluateSuperAdminAccess(
        makeSuperAdmin({
          primaryRole: "faculty" as AuthSessionUser["primaryRole"],
          roles: ["faculty" as AuthSessionUser["primaryRole"]],
        }),
        true,
      ).state,
      "forbidden_role",
    );
  });
});

describe("Super Admin dashboard metrics, attendants, colleges & safe media", () => {
  it("distinguishes real zero values from missing metrics", () => {
    assert.equal(formatCount(0), "0");
    assert.equal(formatCount(1250), "1,250");
    assert.equal(formatCount(null), "—");
    assert.equal(formatCount(undefined), "—");
    assert.equal(formatCount(Number.NaN), "—");
  });

  it("computes attendant slot counts honestly and rejects invalid payloads", () => {
    assert.equal(computeAttendantSlotCounts(null), null);
    assert.equal(computeAttendantSlotCounts(undefined), null);
    const counts = computeAttendantSlotCounts([
      makeSlot("nursing", true, 1),
      makeSlot("paramedical", false, 0),
      makeSlot("physiotherapy", true, 2),
      // Any unexpected 4th slug is ignored
      { ...makeSlot("nursing", true), collegeSlug: "hospital" as "nursing" },
    ]);
    assert.deepEqual(counts, {
      totalSlots: 3,
      activeAssigned: 2,
      vacantSlots: 1,
      historicalRecords: 3,
    });
  });

  it("enforces strictly the three approved colleges and attaches DDR Hospital note to Physiotherapy", () => {
    assert.equal(SUPER_ADMIN_COLLEGES.length, 3);
    assert.equal(getSuperAdminCollegeMeta("nursing").accentHex, "#0F766E");
    assert.equal(getSuperAdminCollegeMeta("paramedical").accentHex, "#6D28D9");
    assert.equal(getSuperAdminCollegeMeta("physiotherapy").accentHex, "#1D4ED8");
    assert.match(getSuperAdminCollegeMeta("physiotherapy").note ?? "", /DDR Hospital/);

    const filtered = filterApprovedColleges([
      { slug: "nursing", name: "Nursing" },
      { slug: "ddr-hospital", name: "Hospital" },
      { slug: "nursing", name: "Duplicate" },
      { slug: "physiotherapy", name: "Physio" },
    ]);
    assert.deepEqual(
      filtered.map((c) => c.slug),
      ["nursing", "physiotherapy"],
    );
  });

  it("resolves only public safe HTTPS image URLs and blocks HTTP, private admin/R2 paths, traversal, and malformed URLs", () => {
    const apiBase = "https://api.example.com";
    assert.equal(
      resolvePublicDisplayImageUrl("https://cdn.example.com/campus.jpg", apiBase),
      "https://cdn.example.com/campus.jpg",
    );
    assert.equal(
      resolvePublicDisplayImageUrl("/api/v1/public/academic/media/academic/col.png", apiBase),
      "https://api.example.com/api/v1/public/academic/media/academic/col.png",
    );
    // Relative public path requires configured HTTPS API base URL
    assert.equal(
      resolvePublicDisplayImageUrl("/api/v1/public/academic/media/academic/col.png", null),
      null,
    );
    assert.equal(
      resolvePublicDisplayImageUrl(
        "/api/v1/public/academic/media/academic/col.png",
        "http://api.example.com",
      ),
      null,
    );
    assert.equal(
      resolvePublicDisplayImageUrl("/api/v1/public/academic/media/academic/col.png", "not-a-url"),
      null,
    );
    // HTTP absolute URLs MUST be rejected
    assert.equal(resolvePublicDisplayImageUrl("http://cdn.example.com/campus.jpg", apiBase), null);
    assert.equal(
      resolvePublicDisplayImageUrl("http://api.example.com/api/v1/public/academic/media/a.png", apiBase),
      null,
    );
    // Relative and absolute administrative API URLs (including encoded/traversal variants) MUST be rejected
    assert.equal(
      resolvePublicDisplayImageUrl("/api/v1/admin/academic-content/media/academic/secret.png", apiBase),
      null,
    );
    assert.equal(
      resolvePublicDisplayImageUrl(
        "https://api.example.com/api/v1/admin/academic-content/media/academic/secret.png",
        apiBase,
      ),
      null,
    );
    assert.equal(
      resolvePublicDisplayImageUrl(
        "https://api.example.com/api/v1/%61dmin/academic-content/media/academic/secret.png",
        apiBase,
      ),
      null,
    );
    assert.equal(
      resolvePublicDisplayImageUrl(
        "https://api.example.com/api/v1/public/academic/media/../../../admin/secret.png",
        apiBase,
      ),
      null,
    );
    assert.equal(
      resolvePublicDisplayImageUrl("/api/v1/public/academic/media/../../../admin/secret.png", apiBase),
      null,
    );
    // Credentials, protocol-relative, malformed, raw R2 keys, and unsafe schemes MUST be rejected
    assert.equal(resolvePublicDisplayImageUrl("https://user:pass@cdn.example.com/a.jpg", apiBase), null);
    assert.equal(resolvePublicDisplayImageUrl("//cdn.example.com/campus.jpg", apiBase), null);
    assert.equal(resolvePublicDisplayImageUrl("https://[invalid-url", apiBase), null);
    assert.equal(resolvePublicDisplayImageUrl("academic/private/key.png", apiBase), null);
    assert.equal(resolvePublicDisplayImageUrl("data:image/png;base64,AAAA", apiBase), null);
    assert.equal(resolvePublicDisplayImageUrl("javascript:alert(1)", apiBase), null);
    assert.equal(resolvePublicDisplayImageUrl("file:///etc/passwd", apiBase), null);
    assert.equal(resolvePublicDisplayImageUrl("", apiBase), null);
  });

  it("separates active student accounts from all student profiles and handles missing data", () => {
    const both = buildStudentCountCards(10, { total: 14, active: 10, inactive: 4 });
    assert.equal(both[0].label, "Active Student Accounts");
    assert.equal(both[0].value, "10");
    assert.equal(both[0].sublabel, "Active profile & login status");
    assert.equal(both[1].label, "Student Profiles (All)");
    assert.equal(both[1].value, "14");
    assert.equal(both[1].sublabel, "10 active · 4 inactive profiles");

    // Partial failure: dashboard active accounts missing, profile summary present
    const dashMissing = buildStudentCountCards(null, { total: 14, active: 11, inactive: 3 });
    assert.equal(dashMissing[0].value, "—");
    assert.equal(dashMissing[0].sublabel, "Dashboard summary unavailable");
    assert.equal(dashMissing[1].value, "14");

    // Partial failure: profile summary missing, dashboard active accounts present
    const summaryMissing = buildStudentCountCards(0, null);
    assert.equal(summaryMissing[0].value, "0");
    assert.equal(summaryMissing[1].value, "—");
    assert.equal(summaryMissing[1].sublabel, "Profile summary unavailable");
  });

  it("parses college fee aggregates in exact paise, keeps two-decimal floored percentages, and handles anomalies", () => {
    assert.equal(parseSuperAdminCollegeFeeOverview(null, "nursing"), null);
    const valid: CollegeFeeOverview = {
      collegeSlug: "nursing",
      totalAssignedNet: "250000.50",
      totalCapturedPayments: "150000.25",
      assignmentCount: 25,
      paymentCount: 15,
      receiptCount: 15,
    };
    const parsed = parseSuperAdminCollegeFeeOverview(valid, "nursing");
    assert.ok(parsed);
    assert.equal(parsed.assignedFormatted, "₹2,50,000.50");
    assert.equal(parsed.capturedFormatted, "₹1,50,000.25");
    assert.equal(parsed.uncollectedFormatted, "₹1,00,000.25");
    assert.equal(parsed.collectionPct, 59.99);
    assert.equal(formatCollectionPct(parsed.collectionPct), "59.99%");

    const exact60 = parseSuperAdminCollegeFeeOverview(
      { ...valid, totalAssignedNet: "250000.00", totalCapturedPayments: "150000.00" },
      "nursing",
    );
    assert.equal(exact60?.collectionPct, 60);
    assert.equal(formatCollectionPct(exact60?.collectionPct), "60.00%");

    const zeroDenom = parseSuperAdminCollegeFeeOverview(
      { ...valid, totalAssignedNet: "0.00", totalCapturedPayments: "0.00" },
      "nursing",
    );
    assert.equal(zeroDenom?.collectionPct, null);
    assert.equal(formatCollectionPct(zeroDenom?.collectionPct), "Unavailable");
    assert.equal(formatCollectionPct(undefined), "Unavailable");
    assert.equal(formatCollectionPct(Number.NaN), "Unavailable");
    assert.equal(parseSuperAdminCollegeFeeOverview(valid, "paramedical"), null);

    const zeroCaptured = parseSuperAdminCollegeFeeOverview(
      { ...valid, totalAssignedNet: "1000.00", totalCapturedPayments: "0.00" },
      "nursing",
    );
    assert.equal(formatCollectionPct(zeroCaptured?.collectionPct), "0.00%");

    const overpaid = parseSuperAdminCollegeFeeOverview(
      { ...valid, totalAssignedNet: "100.00", totalCapturedPayments: "150.00" },
      "nursing",
    );
    assert.ok(overpaid?.hasDataAnomaly);
    assert.equal(overpaid?.overpaidFormatted, "₹50.00");
    assert.equal(formatCollectionPct(overpaid?.collectionPct), "150.00%");

    const negative = parseSuperAdminCollegeFeeOverview(
      { ...valid, totalAssignedNet: "-10.00" },
      "nursing",
    );
    assert.ok(negative?.hasNegativeValue);
    assert.equal(negative?.collectionPct, null);
    assert.equal(formatCollectionPct(negative?.collectionPct), "Unavailable");
  });
});

describe("Super Admin audit, notifications & system posture helpers", () => {
  it("redacts sensitive audit keys recursively and maps outcomes", () => {
    const redacted = redactSensitiveValue({
      action: "auth.login.succeeded",
      passwordHash: "secret",
      nested: {
        accessToken: "abc",
        apiKey: "xyz",
        safeField: "ok",
      },
    }) as Record<string, unknown>;
    assert.equal(redacted.action, "auth.login.succeeded");
    assert.equal(redacted.passwordHash, "[REDACTED]");
    assert.equal((redacted.nested as Record<string, unknown>).accessToken, "[REDACTED]");
    assert.equal((redacted.nested as Record<string, unknown>).apiKey, "[REDACTED]");
    assert.equal((redacted.nested as Record<string, unknown>).safeField, "ok");

    assert.equal(getAuditOutcomeMeta("success").tone, "success");
    assert.equal(getAuditOutcomeMeta("failure").tone, "error");
    assert.equal(getAuditOutcomeMeta("info").tone, "info");
  });

  it("deduplicates paginated items and updates notification read state cleanly", () => {
    const merged = mergeUniqueById(
      [makeNotif({ id: "a", title: "1" }), makeNotif({ id: "b", title: "2" })],
      [makeNotif({ id: "b", title: "dup" }), makeNotif({ id: "c", title: "3" })],
    );
    assert.deepEqual(
      merged.map((m) => m.id),
      ["a", "b", "c"],
    );

    const once = markNotificationItemRead(merged, "a", "2026-12-29T01:00:00Z");
    assert.equal(once.didChange, true);
    assert.equal(once.items[0]?.isRead, true);
    const twice = markNotificationItemRead(once.items, "a", "2026-12-29T02:00:00Z");
    assert.equal(twice.didChange, false);
  });

  it("reports honest unavailable posture rows when health or overview fails", () => {
    const emptyRows = buildHealthPostureRows(null, null);
    assert.equal(emptyRows.find((r) => r.label === "API Health")?.value, "Unavailable");
    assert.equal(emptyRows.find((r) => r.label === "Database Status")?.value, "Unavailable");

    const health: V1HealthData = {
      status: "ok",
      service: "ddr-api",
      version: "0.1.0",
      environment: "development",
      database: "connected",
      timestamp: "2026-12-29T00:00:00Z",
    };
    const overview: AdministrationOverview = {
      users: { total: 5, active: 4, pending: 1, suspended: 0, deactivated: 0, protectedSuperAdmins: 1 },
      roles: { super_admin: 1, principal: 1, accountant: 1, attendant: 1, student: 1 },
      security: { activeSessions: 2, pendingDevices: 0, activeDevices: 2, revokedDevices: 0, pendingMobileChanges: 0, pendingWorkstations: 0, activeWorkstations: 1 },
      colleges: { total: 3, published: 3 },
      audit: { totalEvents: 10, eventsLast24h: 2, adminActionsTotal: 3, statusHistoryTotal: 1 },
      runtime: {
        environment: "development",
        appVersion: "0.1.0",
        otpProvider: "dev_simulator",
        storageProvider: "local",
        cacheProvider: "memory",
        rateLimitProvider: "memory",
        smsProvider: "dev_simulator",
        emailProvider: "console",
        paymentProvider: "unconfigured",
        databaseMode: "centralized_postgresql",
        roleModelCount: 5,
        appendOnlyAuditEnabled: true,
      },
      deferredConfigGaps: [],
      generatedAtIso: "2026-12-29T00:00:00Z",
    };
    const rows = buildHealthPostureRows(health, overview);
    assert.equal(rows.find((r) => r.label === "API Health")?.value, "Healthy (ok)");
    assert.equal(rows.find((r) => r.label === "Database Status")?.value, "connected");
    assert.equal(rows.find((r) => r.label === "Payment Adapter")?.value, "unconfigured");
    assert.ok(SUPER_ADMIN_PHASE2_DEFERRED_ITEMS.some((i) => i.key === "session_revoke"));
  });
});
