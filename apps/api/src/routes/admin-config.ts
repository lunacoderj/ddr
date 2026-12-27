import { Hono } from "hono";
import {
  AttendancePolicyListQuerySchema,
  ConfigHistoryQuerySchema,
  CreateAttendanceConfigPolicySchema,
  CreateFeeConfigPolicySchema,
  CreateFeeConfigStructureSchema,
  FeeConfigComponentInputSchema,
  FeeConfigComponentUpdateSchema,
  FeeStructureListQuerySchema,
  FinePolicyListQuerySchema,
  ReplaceFeeInstallmentsSchema,
  UpdateAttendanceConfigPolicySchema,
  UpdateAttendancePolicyStatusSchema,
  UpdateFeeConfigPolicySchema,
  UpdateFeeConfigStructureSchema,
  UpdateFeeStructureStatusSchema,
  UpdateFinePolicyStatusSchema,
  type AuthSessionUser,
  type CollegeSlug,
} from "@ddr/contracts";
import { loadServerEnv, type WorkerBindings } from "../config/env.ts";
import { createRequireAuth, requireRoles, type AuthVariables } from "../middleware/auth.ts";
import { errorResponse, okResponse } from "../middleware/error-handler.ts";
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
    const key = issue.path.join(".") || "body";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

async function readJson(c: { req: { json: () => Promise<unknown> } }) {
  try {
    return { ok: true as const, value: await c.req.json() };
  } catch {
    return { ok: false as const };
  }
}

function metaOf(c: {
  get: (k: "requestId") => string;
  req: { raw: { headers: Headers }; header: (n: string) => string | undefined };
}) {
  return {
    requestId: c.get("requestId"),
    ipAddress: getClientIp(c.req.raw.headers),
    userAgent: c.req.header("user-agent") ?? null,
  };
}

/**
 * Returns undefined for unrestricted oversight roles (`super_admin`, `principal`),
 * or the assigned college slug list for `accountant`-only read access.
 */
function feeReadCollegeScope(user: AuthSessionUser): readonly CollegeSlug[] | undefined {
  if (user.roles.includes("super_admin") || user.roles.includes("principal")) {
    return undefined;
  }
  if (user.accountant?.assignedCollegeSlugs?.length) {
    return user.accountant.assignedCollegeSlugs;
  }
  return user.collegeSlugs;
}

/**
 * Fee Configuration router mounted at `/api/v1/admin/fees`.
 *
 * RBAC Matrix (server-enforced):
 *   - Read endpoints: `super_admin`, `principal` (all 3 colleges), `accountant` (assigned college ONLY).
 *   - Write endpoints: `super_admin` ONLY.
 *   - `faculty`, `student`, unauthenticated: DENIED (403/401).
 */
export function createAdminFeesConfigRouter(databaseService: DatabaseService) {
  const router = new Hono<{ Bindings: WorkerBindings; Variables: AuthVariables }>();
  router.use("*", createRequireAuth(databaseService));

  // Overview
  router.get("/configuration", requireRoles("super_admin", "principal", "accountant"), async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const scope = feeReadCollegeScope(c.get("authUser"));
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ configRepo }) =>
      configRepo.getFeeOverview(scope),
    );
    return okResponse(c, data, 200);
  });

  // Fee Structures — list & detail (read: super_admin, principal, college-scoped accountant)
  router.get("/structures", requireRoles("super_admin", "principal", "accountant"), async (c) => {
    const parsed = FeeStructureListQuerySchema.safeParse({
      search: c.req.query("search") || undefined,
      collegeSlug: c.req.query("collegeSlug") || undefined,
      courseId: c.req.query("courseId") || undefined,
      academicYearId: c.req.query("academicYearId") || undefined,
      semesterId: c.req.query("semesterId") || undefined,
      status: c.req.query("status") || undefined,
      page: c.req.query("page") || undefined,
      limit: c.req.query("limit") || undefined,
    });
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid query parameters.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const scope = feeReadCollegeScope(c.get("authUser"));
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ configRepo }) =>
      configRepo.listFeeStructures(parsed.data, scope),
    );
    return okResponse(c, data, 200);
  });

  router.get("/structures/:id", requireRoles("super_admin", "principal", "accountant"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid fee structure ID.");
    const env = loadServerEnv(c.env ?? {});
    const scope = feeReadCollegeScope(c.get("authUser"));
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ configRepo }) =>
      configRepo.getFeeStructureDetail(id, scope),
    );
    return okResponse(c, data, 200);
  });

  // Fee Structures — write (super_admin ONLY)
  router.post("/structures", requireRoles("super_admin"), async (c) => {
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = CreateFeeConfigStructureSchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid fee structure data.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ configRepo }) =>
      configRepo.createFeeStructure(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 201);
  });

  router.patch("/structures/:id", requireRoles("super_admin"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid fee structure ID.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = UpdateFeeConfigStructureSchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid fee structure update.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ configRepo }) =>
      configRepo.updateFeeStructure(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  router.post("/structures/:id/status", requireRoles("super_admin"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid fee structure ID.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = UpdateFeeStructureStatusSchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid status transition.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ configRepo }) =>
      configRepo.updateFeeStructureStatus(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  // Fee Components
  router.get("/structures/:id/components", requireRoles("super_admin", "principal", "accountant"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid fee structure ID.");
    const env = loadServerEnv(c.env ?? {});
    const scope = feeReadCollegeScope(c.get("authUser"));
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ configRepo }) =>
      configRepo.listFeeComponents(id, scope),
    );
    return okResponse(c, data, 200);
  });

  router.post("/structures/:id/components", requireRoles("super_admin"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid fee structure ID.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = FeeConfigComponentInputSchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid fee component data.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ configRepo }) =>
      configRepo.addFeeComponent(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 201);
  });

  router.patch("/components/:componentId", requireRoles("super_admin"), async (c) => {
    const componentId = c.req.param("componentId");
    if (!UUID_RE.test(componentId)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid component ID.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = FeeConfigComponentUpdateSchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid fee component update.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ configRepo }) =>
      configRepo.updateFeeComponent(componentId, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  router.delete("/components/:componentId", requireRoles("super_admin"), async (c) => {
    const componentId = c.req.param("componentId");
    if (!UUID_RE.test(componentId)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid component ID.");
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ configRepo }) =>
      configRepo.deleteFeeComponent(componentId, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  // Fee Installment Schedule Templates
  router.get("/structures/:id/installments", requireRoles("super_admin", "principal", "accountant"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid fee structure ID.");
    const env = loadServerEnv(c.env ?? {});
    const scope = feeReadCollegeScope(c.get("authUser"));
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ configRepo }) =>
      configRepo.listFeeInstallments(id, scope),
    );
    return okResponse(c, data, 200);
  });

  router.put("/installments", requireRoles("super_admin"), async (c) => {
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = ReplaceFeeInstallmentsSchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid installment schedule.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ configRepo }) =>
      configRepo.replaceFeeInstallments(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  // Fine / Late-Fee Penalty Policies
  router.get("/policies", requireRoles("super_admin", "principal", "accountant"), async (c) => {
    const parsed = FinePolicyListQuerySchema.safeParse({
      search: c.req.query("search") || undefined,
      collegeSlug: c.req.query("collegeSlug") || undefined,
      academicYearId: c.req.query("academicYearId") || undefined,
      isActive: c.req.query("isActive") || undefined,
      page: c.req.query("page") || undefined,
      limit: c.req.query("limit") || undefined,
    });
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid query parameters.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const scope = feeReadCollegeScope(c.get("authUser"));
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ configRepo }) =>
      configRepo.listFinePolicies(parsed.data, scope),
    );
    return okResponse(c, data, 200);
  });

  router.post("/policies", requireRoles("super_admin"), async (c) => {
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = CreateFeeConfigPolicySchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid fine policy data.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ configRepo }) =>
      configRepo.createFinePolicy(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 201);
  });

  router.patch("/policies/:id", requireRoles("super_admin"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid policy ID.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = UpdateFeeConfigPolicySchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid fine policy update.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ configRepo }) =>
      configRepo.updateFinePolicy(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  router.post("/policies/:id/status", requireRoles("super_admin"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid policy ID.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = UpdateFinePolicyStatusSchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid policy status payload.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ configRepo }) =>
      configRepo.updateFinePolicyStatus(id, parsed.data.isActive, c.get("authUser"), metaOf(c), parsed.data.reason),
    );
    return okResponse(c, data, 200);
  });

  // Configuration Audit History
  router.get("/history", requireRoles("super_admin", "principal", "accountant"), async (c) => {
    const parsed = ConfigHistoryQuerySchema.safeParse({
      entityType: c.req.query("entityType") || undefined,
      entityId: c.req.query("entityId") || undefined,
      collegeSlug: c.req.query("collegeSlug") || undefined,
      action: c.req.query("action") || undefined,
      page: c.req.query("page") || undefined,
      limit: c.req.query("limit") || undefined,
    });
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid history query.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const scope = feeReadCollegeScope(c.get("authUser"));
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ configRepo }) =>
      configRepo.listConfigAuditHistory("fees", parsed.data, scope),
    );
    return okResponse(c, data, 200);
  });

  return router;
}

/**
 * Attendance Policy Configuration router mounted at `/api/v1/admin/attendance`.
 *
 * RBAC Matrix (server-enforced):
 *   - Read endpoints: `super_admin`, `principal` (read-only oversight across 3 colleges).
 *   - Write endpoints: `super_admin` ONLY.
 *   - `accountant`, `faculty`, `student`, unauthenticated: DENIED (403/401).
 */
export function createAdminAttendanceConfigRouter(databaseService: DatabaseService) {
  const router = new Hono<{ Bindings: WorkerBindings; Variables: AuthVariables }>();
  router.use("*", createRequireAuth(databaseService));

  router.get("/overview", requireRoles("super_admin", "principal"), async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ configRepo }) =>
      configRepo.getAttendancePolicyOverview(),
    );
    return okResponse(c, data, 200);
  });

  router.get("/policies", requireRoles("super_admin", "principal"), async (c) => {
    const parsed = AttendancePolicyListQuerySchema.safeParse({
      collegeSlug: c.req.query("collegeSlug") || undefined,
      courseId: c.req.query("courseId") || undefined,
      academicYearId: c.req.query("academicYearId") || undefined,
      isActive: c.req.query("isActive") || undefined,
      page: c.req.query("page") || undefined,
      limit: c.req.query("limit") || undefined,
    });
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid query parameters.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ configRepo }) =>
      configRepo.listAttendancePolicies(parsed.data),
    );
    return okResponse(c, data, 200);
  });

  router.get("/policies/:id", requireRoles("super_admin", "principal"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid attendance policy ID.");
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ configRepo }) =>
      configRepo.getAttendancePolicyDetail(id),
    );
    return okResponse(c, data, 200);
  });

  router.post("/policies", requireRoles("super_admin"), async (c) => {
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = CreateAttendanceConfigPolicySchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid attendance policy data.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ configRepo }) =>
      configRepo.createAttendancePolicy(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 201);
  });

  router.patch("/policies/:id", requireRoles("super_admin"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid attendance policy ID.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = UpdateAttendanceConfigPolicySchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid attendance policy update.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ configRepo }) =>
      configRepo.updateAttendancePolicy(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  router.post("/policies/:id/status", requireRoles("super_admin"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid attendance policy ID.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = UpdateAttendancePolicyStatusSchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid status payload.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ configRepo }) =>
      configRepo.updateAttendancePolicyStatus(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  router.get("/history", requireRoles("super_admin", "principal"), async (c) => {
    const parsed = ConfigHistoryQuerySchema.safeParse({
      entityType: c.req.query("entityType") || undefined,
      entityId: c.req.query("entityId") || undefined,
      collegeSlug: c.req.query("collegeSlug") || undefined,
      action: c.req.query("action") || undefined,
      page: c.req.query("page") || undefined,
      limit: c.req.query("limit") || undefined,
    });
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid history query.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ configRepo }) =>
      configRepo.listConfigAuditHistory("attendance", parsed.data),
    );
    return okResponse(c, data, 200);
  });

  return router;
}
