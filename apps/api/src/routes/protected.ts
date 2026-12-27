import { Hono } from "hono";
import {
  AdminDashboardSummarySchema,
  CollegeSlugSchema,
  MobileChangeRequestSchema,
  ProvisionFacultySchema,
  ProvisionStudentSchema,
  RegisterWorkstationSchema,
  RevokeSessionsSchema,
  UpdateAccountStatusSchema,
  normalizeIndianPhoneE164,
} from "@ddr/contracts";
import { loadServerEnv, type WorkerBindings } from "../config/env.ts";
import {
  canAccessCollege,
  createRequireAuth,
  requireRoles,
  type AuthVariables,
} from "../middleware/auth.ts";
import { errorResponse, okResponse } from "../middleware/error-handler.ts";
import { randomOpaqueToken, sha256Hex } from "../services/auth-crypto.ts";
import { withRepos, type DatabaseService } from "../services/database.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getClientIp(headers: Headers): string | null {
  return (
    headers.get("cf-connecting-ip")?.trim() ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    null
  );
}

function fieldErrors(error: {
  issues: ReadonlyArray<{ path: ReadonlyArray<string | number>; message: string }>;
}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const k = issue.path.join(".") || "body";
    if (!out[k]) out[k] = issue.message;
  }
  return out;
}

export function createProtectedRouters(databaseService: DatabaseService) {
  const requireAuth = createRequireAuth(databaseService);

  // ==========================================================================
  // 1. Attendance Router — STRICT DDR visibility matrix
  // ==========================================================================
  const attendance = new Hono<{ Bindings: WorkerBindings; Variables: AuthVariables }>();
  attendance.use("*", requireAuth);

  // Student: own subject/course/overall + secure aggregate class averages ONLY (zero peer data)
  attendance.get("/student/me", requireRoles("student"), async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const user = c.get("authUser");
    const summary = await withRepos(databaseService, env, c.env ?? {}, ({ rbacRepo }) =>
      rbacRepo.getStudentOwnAttendance(user),
    );
    if (!summary) {
      return errorResponse(c, 404, "NOT_FOUND", "Student attendance profile not found.");
    }
    return okResponse(c, summary, 200);
  });

  // Explicit block on students attempting to query another student's attendance
  attendance.get("/student/:studentId", async (c) => {
    const user = c.get("authUser");
    const targetId = c.req.param("studentId");
    if (user.roles.includes("student") && user.student?.id !== targetId) {
      return errorResponse(c, 403, "FORBIDDEN", "Students may only view their own attendance.");
    }
    if (user.roles.includes("student") && user.student?.id === targetId) {
      const env = loadServerEnv(c.env ?? {});
      const summary = await withRepos(databaseService, env, c.env ?? {}, ({ rbacRepo }) =>
        rbacRepo.getStudentOwnAttendance(user),
      );
      return okResponse(c, summary, 200);
    }
    return errorResponse(
      c,
      403,
      "FORBIDDEN",
      "Use the role-scoped faculty or principal attendance endpoints.",
    );
  });

  // Faculty: assigned course-teacher + class-teacher responsibilities
  attendance.get("/faculty/my-classes", requireRoles("faculty"), async (c) => {
    const user = c.get("authUser");
    return okResponse(
      c,
      {
        facultyId: user.faculty?.id ?? null,
        collegeSlug: user.faculty?.collegeSlug ?? null,
        courseTeacherAssignments: user.faculty?.courseTeacherAssignments ?? [],
        classTeacherAssignments: user.faculty?.classTeacherAssignments ?? [],
      },
      200,
    );
  });

  // Faculty: scoped attendance records (Course Teacher = assigned course/class; Class Teacher = full section)
  attendance.get("/faculty/records", requireRoles("faculty"), async (c) => {
    const sectionId = c.req.query("sectionId")?.trim() ?? "";
    const courseId = c.req.query("courseId")?.trim() || undefined;
    if (!UUID_RE.test(sectionId)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Valid sectionId UUID is required.");
    }
    if (courseId && !UUID_RE.test(courseId)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "courseId must be a valid UUID.");
    }

    const env = loadServerEnv(c.env ?? {});
    const user = c.get("authUser");
    const outcome = await withRepos(databaseService, env, c.env ?? {}, ({ rbacRepo }) =>
      rbacRepo.getFacultyAttendance(user, { sectionId, courseId }),
    );
    if (!outcome.ok) {
      return errorResponse(
        c,
        403,
        "FORBIDDEN",
        "You are not assigned to this section or course.",
      );
    }
    return okResponse(c, outcome.data, 200);
  });

  // Principal & Super Admin: 3-college hierarchical attendance drill-down
  attendance.get("/principal/summary", requireRoles("principal", "super_admin"), async (c) => {
    const collegeRaw = c.req.query("collegeSlug")?.trim();
    const collegeParsed = collegeRaw ? CollegeSlugSchema.safeParse(collegeRaw) : null;
    if (collegeParsed && !collegeParsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid collegeSlug.");
    }
    const courseId = c.req.query("courseId")?.trim() || undefined;
    const academicYearId = c.req.query("academicYearId")?.trim() || undefined;
    const sectionId = c.req.query("sectionId")?.trim() || undefined;
    const subjectId = c.req.query("subjectId")?.trim() || undefined;

    for (const [key, val] of Object.entries({ courseId, academicYearId, sectionId, subjectId })) {
      if (val && !UUID_RE.test(val)) {
        return errorResponse(c, 400, "VALIDATION_ERROR", `${key} must be a valid UUID.`);
      }
    }

    const env = loadServerEnv(c.env ?? {});
    const summary = await withRepos(databaseService, env, c.env ?? {}, ({ rbacRepo }) =>
      rbacRepo.getPrincipalAttendanceSummary({
        collegeSlug: collegeParsed?.success ? collegeParsed.data : undefined,
        courseId,
        academicYearId,
        sectionId,
        subjectId,
      }),
    );
    return okResponse(c, summary, 200);
  });

  // ==========================================================================
  // 2. Fees Router — STRICT DDR financial visibility matrix
  // ==========================================================================
  const fees = new Hono<{ Bindings: WorkerBindings; Variables: AuthVariables }>();
  fees.use("*", requireAuth);

  // Student: own fees, payments, receipts, and ledger ONLY
  fees.get("/student/me", requireRoles("student"), async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const user = c.get("authUser");
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ rbacRepo }) =>
      rbacRepo.getStudentOwnFees(user),
    );
    if (!data) {
      return errorResponse(c, 404, "NOT_FOUND", "Student financial record not found.");
    }
    return okResponse(c, data, 200);
  });

  // Accountant (assigned college only), Principal (all 3), Super Admin (all).
  // Faculty and Students are explicitly denied (403).
  fees.get(
    "/college/:collegeSlug/overview",
    requireRoles("accountant", "principal", "super_admin"),
    async (c) => {
      const slugParsed = CollegeSlugSchema.safeParse(c.req.param("collegeSlug"));
      if (!slugParsed.success) {
        return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid collegeSlug.");
      }
      const user = c.get("authUser");
      if (!canAccessCollege(user, slugParsed.data)) {
        return errorResponse(
          c,
          403,
          "FORBIDDEN",
          "Accountant access is restricted to assigned colleges.",
        );
      }
      // Accountant workstation enforcement for sensitive college-wide financial records:
      // Principal & Super Admin are never blocked by accountant workstation verification.
      const isOversightRole =
        user.roles.includes("super_admin") || user.roles.includes("principal");
      if (!isOversightRole && user.roles.includes("accountant") && !user.workstationVerified) {
        return errorResponse(
          c,
          403,
          "FORBIDDEN",
          "Accountant access to college financial records requires a verified institutional workstation.",
        );
      }
      const env = loadServerEnv(c.env ?? {});
      const data = await withRepos(databaseService, env, c.env ?? {}, ({ rbacRepo }) =>
        rbacRepo.getCollegeFeeOverview(slugParsed.data),
      );
      if (!data) {
        return errorResponse(c, 404, "NOT_FOUND", "College not found.");
      }
      return okResponse(c, data, 200);
    },
  );

  // ==========================================================================
  // 3. Admin & Account Provisioning Router (Super Admin + limited Principal)
  // ==========================================================================
  const admin = new Hono<{ Bindings: WorkerBindings; Variables: AuthVariables }>();
  admin.use("*", requireAuth);

  // Dashboard Summary (Super Admin ONLY — live SQL aggregate counts, zero mock values)
  admin.get("/dashboard/summary", requireRoles("super_admin"), async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const summary = await withRepos(databaseService, env, c.env ?? {}, ({ adminRepo }) => {
      if (!adminRepo) {
        throw new Error("Admin repository is not configured.");
      }
      return adminRepo.getDashboardSummary();
    });
    const validated = AdminDashboardSummarySchema.parse(summary);
    return okResponse(c, validated, 200);
  });

  // Provision Student (Super Admin only)
  admin.post("/provisioning/students", requireRoles("super_admin"), async (c) => {
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    }
    const parsed = ProvisionStudentSchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid student provisioning data.", fieldErrors(parsed.error));
    }
    const phoneE164 = normalizeIndianPhoneE164(parsed.data.phone)!;
    const env = loadServerEnv(c.env ?? {});
    const user = c.get("authUser");
    const created = await withRepos(databaseService, env, c.env ?? {}, ({ authRepo }) =>
      authRepo.provisionStudent(
        { ...parsed.data, phone: phoneE164 },
        user,
        { requestId: c.get("requestId"), ipAddress: getClientIp(c.req.raw.headers) },
      ),
    );
    return okResponse(c, created, 201);
  });

  // Provision Faculty (Super Admin only)
  admin.post("/provisioning/faculty", requireRoles("super_admin"), async (c) => {
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    }
    const parsed = ProvisionFacultySchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid faculty provisioning data.", fieldErrors(parsed.error));
    }
    const phoneE164 = normalizeIndianPhoneE164(parsed.data.phone)!;
    const env = loadServerEnv(c.env ?? {});
    const user = c.get("authUser");
    const created = await withRepos(databaseService, env, c.env ?? {}, ({ authRepo }) =>
      authRepo.provisionFaculty(
        { ...parsed.data, phone: phoneE164 },
        user,
        { requestId: c.get("requestId"), ipAddress: getClientIp(c.req.raw.headers) },
      ),
    );
    return okResponse(c, created, 201);
  });

  // Activate / deactivate / suspend account (Principal blocked from touching Super Admin)
  admin.post("/users/:userId/status", requireRoles("super_admin", "principal"), async (c) => {
    const targetUserId = c.req.param("userId");
    if (!UUID_RE.test(targetUserId)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid userId UUID.");
    }
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    }
    const parsed = UpdateAccountStatusSchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid status update.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const actor = c.get("authUser");
    const outcome = await withRepos(databaseService, env, c.env ?? {}, ({ authRepo }) =>
      authRepo.updateAccountStatus(targetUserId, parsed.data, actor, {
        requestId: c.get("requestId"),
        ipAddress: getClientIp(c.req.raw.headers),
      }),
    );
    if (!outcome.ok) {
      return errorResponse(
        c,
        outcome.reason === "NOT_FOUND" ? 404 : 403,
        outcome.reason === "NOT_FOUND" ? "NOT_FOUND" : "FORBIDDEN",
        outcome.reason === "NOT_FOUND"
          ? "User account not found."
          : "Protected Super Admin account cannot be modified or deactivated.",
      );
    }
    return okResponse(c, { userId: targetUserId, accountStatus: outcome.status }, 200);
  });

  // Revoke all sessions for a user (Principal blocked from touching Super Admin)
  admin.post("/users/:userId/sessions/revoke", requireRoles("super_admin", "principal"), async (c) => {
    const targetUserId = c.req.param("userId");
    if (!UUID_RE.test(targetUserId)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid userId UUID.");
    }
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    }
    const parsed = RevokeSessionsSchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Provide a revocation reason.", fieldErrors(parsed.error));
    }

    const env = loadServerEnv(c.env ?? {});
    const actor = c.get("authUser");
    const outcome = await withRepos(databaseService, env, c.env ?? {}, async ({ authRepo }) => {
      const target = await authRepo.resolveUserIdentity(targetUserId);
      if (!target) return { ok: false as const, reason: "NOT_FOUND" as const };
      if (target.roles.includes("super_admin") && !actor.roles.includes("super_admin")) {
        return { ok: false as const, reason: "FORBIDDEN" as const };
      }
      const revokedCount = await authRepo.revokeAllUserSessions(
        targetUserId,
        actor.userId,
        parsed.data.reason,
        { requestId: c.get("requestId"), ipAddress: getClientIp(c.req.raw.headers) },
      );
      return { ok: true as const, revokedCount };
    });

    if (!outcome.ok) {
      return errorResponse(
        c,
        outcome.reason === "NOT_FOUND" ? 404 : 403,
        outcome.reason === "NOT_FOUND" ? "NOT_FOUND" : "FORBIDDEN",
        outcome.reason === "NOT_FOUND"
          ? "User account not found."
          : "Cannot revoke Super Admin sessions from Principal scope.",
      );
    }
    return okResponse(c, { userId: targetUserId, revokedSessions: outcome.revokedCount }, 200);
  });

  // Initiate auditable mobile number change (students CANNOT call this!)
  admin.post(
    "/users/:userId/mobile-change-requests",
    requireRoles("super_admin", "principal"),
    async (c) => {
      const targetUserId = c.req.param("userId");
      if (!UUID_RE.test(targetUserId)) {
        return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid userId UUID.");
      }
      let rawBody: unknown;
      try {
        rawBody = await c.req.json();
      } catch {
        return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
      }
      const parsed = MobileChangeRequestSchema.safeParse(rawBody);
      if (!parsed.success) {
        return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid mobile change request.", fieldErrors(parsed.error));
      }
      const newPhoneE164 = normalizeIndianPhoneE164(parsed.data.newPhone)!;
      const env = loadServerEnv(c.env ?? {});
      const actor = c.get("authUser");
      const outcome = await withRepos(databaseService, env, c.env ?? {}, ({ authRepo }) =>
        authRepo.createMobileChangeRequest(targetUserId, parsed.data, newPhoneE164, actor, {
          requestId: c.get("requestId"),
          ipAddress: getClientIp(c.req.raw.headers),
        }),
      );
      if (!outcome.ok) {
        return errorResponse(
          c,
          outcome.reason === "NOT_FOUND" ? 404 : 403,
          outcome.reason === "NOT_FOUND" ? "NOT_FOUND" : "FORBIDDEN",
          outcome.reason === "NOT_FOUND"
            ? "User not found."
            : "Protected Super Admin mobile number cannot be changed from Principal scope.",
        );
      }
      return okResponse(c, { requestId: outcome.requestId, status: "requested" }, 201);
    },
  );

  // Complete mobile change (Super Admin only; revokes old sessions)
  admin.post(
    "/mobile-change-requests/:requestId/complete",
    requireRoles("super_admin"),
    async (c) => {
      const changeRequestId = c.req.param("requestId");
      if (!UUID_RE.test(changeRequestId)) {
        return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid requestId UUID.");
      }
      const env = loadServerEnv(c.env ?? {});
      const actor = c.get("authUser");
      const outcome = await withRepos(databaseService, env, c.env ?? {}, ({ authRepo }) =>
        authRepo.completeMobileChangeRequest(changeRequestId, actor, {
          requestId: c.get("requestId"),
          ipAddress: getClientIp(c.req.raw.headers),
        }),
      );
      if (!outcome.ok) {
        return errorResponse(
          c,
          outcome.reason === "NOT_FOUND" ? 404 : 409,
          outcome.reason === "NOT_FOUND" ? "NOT_FOUND" : "CONFLICT",
          outcome.reason === "NOT_FOUND"
            ? "Mobile change request not found."
            : "Mobile change request is already closed.",
        );
      }
      return okResponse(c, { userId: outcome.userId, revokedSessions: outcome.revokedSessions }, 200);
    },
  );

  // Register accountant workstation (server-issued opaque token returned once; hashed in DB; NO MAC address!)
  admin.post(
    "/accountants/:userId/workstations",
    requireRoles("super_admin", "principal"),
    async (c) => {
      const accountantUserId = c.req.param("userId");
      if (!UUID_RE.test(accountantUserId)) {
        return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid userId UUID.");
      }
      let rawBody: unknown;
      try {
        rawBody = await c.req.json();
      } catch {
        return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
      }
      const parsed = RegisterWorkstationSchema.safeParse(rawBody);
      if (!parsed.success) {
        return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid workstation details.", fieldErrors(parsed.error));
      }

      const rawWorkstationToken = randomOpaqueToken(24);
      const tokenHash = await sha256Hex(rawWorkstationToken);
      const fpHash = await sha256Hex(parsed.data.fingerprint);

      const env = loadServerEnv(c.env ?? {});
      const actor = c.get("authUser");
      const outcome = await withRepos(databaseService, env, c.env ?? {}, ({ authRepo }) =>
        authRepo.registerAccountantWorkstation(
          accountantUserId,
          parsed.data,
          fpHash,
          tokenHash,
          actor,
          { requestId: c.get("requestId"), ipAddress: getClientIp(c.req.raw.headers) },
        ),
      );
      if (!outcome.ok) {
        if (outcome.reason === "FORBIDDEN") {
          return errorResponse(c, 403, "FORBIDDEN", "Not authorized to register accountant workstations.");
        }
        if (outcome.reason === "USER_INACTIVE") {
          return errorResponse(c, 409, "CONFLICT", "Target accountant account is not active.");
        }
        if (outcome.reason === "NOT_AN_ACCOUNTANT") {
          return errorResponse(
            c,
            403,
            "FORBIDDEN",
            "Workstation tokens may only be issued to active users holding the accountant role.",
          );
        }
        if (outcome.reason === "COLLEGE_NOT_ASSIGNED") {
          return errorResponse(
            c,
            403,
            "FORBIDDEN",
            "Target accountant is not assigned to the specified college.",
          );
        }
        return errorResponse(c, 404, "NOT_FOUND", "Accountant user or college not found.");
      }
      return okResponse(
        c,
        {
          workstationId: outcome.workstationId,
          /** Store securely on the authorized accountant workstation; shown once. */
          workstationToken: rawWorkstationToken,
        },
        201,
      );
    },
  );

  // Revoke accountant workstation & active sessions (Principal or Super Admin)
  admin.post(
    "/accountants/:userId/workstations/:workstationId/revoke",
    requireRoles("super_admin", "principal"),
    async (c) => {
      const accountantUserId = c.req.param("userId");
      const workstationId = c.req.param("workstationId");
      if (!UUID_RE.test(accountantUserId) || !UUID_RE.test(workstationId)) {
        return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid UUID parameter.");
      }
      let rawBody: unknown;
      try {
        rawBody = await c.req.json();
      } catch {
        return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
      }
      const parsed = RevokeSessionsSchema.safeParse(rawBody);
      if (!parsed.success) {
        return errorResponse(c, 400, "VALIDATION_ERROR", "Provide a revocation reason.", fieldErrors(parsed.error));
      }
      const env = loadServerEnv(c.env ?? {});
      const actor = c.get("authUser");
      const outcome = await withRepos(databaseService, env, c.env ?? {}, ({ authRepo }) =>
        authRepo.revokeAccountantWorkstation(
          accountantUserId,
          workstationId,
          parsed.data.reason,
          actor,
          { requestId: c.get("requestId"), ipAddress: getClientIp(c.req.raw.headers) },
        ),
      );
      if (!outcome.ok) {
        return errorResponse(c, 404, "NOT_FOUND", "Workstation not found or already revoked.");
      }
      return okResponse(c, { workstationId, revokedSessions: outcome.revokedSessions }, 200);
    },
  );

  return { attendance, fees, admin };
}
