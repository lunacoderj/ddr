import { Hono } from "hono";
import {
  AdminCollegeConfigUpdateSchema,
  AdminDeviceDecisionSchema,
  AdminDevicesQuerySchema,
  AdminMobileChangesQuerySchema,
  AdminRevokeReasonSchema,
  AdminSessionsQuerySchema,
  AdminUserStatusUpdateSchema,
  AdminUsersQuerySchema,
  CollegeSlugSchema,
  ProcessMobileChangeSchema,
} from "@ddr/contracts";
import { createAdapters } from "../adapters/index.ts";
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
 * Super Admin Administration router mounted at `/api/v1/admin/administration`.
 *
 * STRICT RBAC:
 *   - ALL endpoints restricted strictly to `super_admin`.
 *   - `principal`, `accountant`, `faculty`, `student`: DENIED (403).
 *   - Unauthenticated: DENIED (401).
 *   - Protected Super Admin accounts & peer Super Admins cannot be modified/revoked.
 */
export function createAdminAdministrationRouter(databaseService: DatabaseService) {
  const router = new Hono<{ Bindings: WorkerBindings; Variables: AuthVariables }>();
  router.use("*", createRequireAuth(databaseService));
  router.use("*", requireRoles("super_admin"));

  // Overview + non-secret runtime posture + documented deferred config gaps
  router.get("/overview", async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const adapters = createAdapters(env, c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ administrationRepo }) =>
      administrationRepo.getOverview({
        environment: env.APP_ENV,
        appVersion: env.APP_VERSION,
        otpProvider: env.OTP_PROVIDER,
        storageProvider: adapters.storage.mode,
        cacheProvider: adapters.cache.mode,
        rateLimitProvider: adapters.rateLimit.mode,
        smsProvider: adapters.sms.mode,
        emailProvider: adapters.email.mode,
        paymentProvider: adapters.payment.mode,
      }),
    );
    return okResponse(c, data, 200);
  });

  // Users & Access
  router.get("/users", async (c) => {
    const parsed = AdminUsersQuerySchema.safeParse({
      search: c.req.query("search") || undefined,
      role: c.req.query("role") || undefined,
      accountStatus: c.req.query("accountStatus") || undefined,
      collegeSlug: c.req.query("collegeSlug") || undefined,
      page: c.req.query("page") || undefined,
      limit: c.req.query("limit") || undefined,
    });
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid user query parameters.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ administrationRepo }) =>
      administrationRepo.listUsers(parsed.data),
    );
    return okResponse(c, data, 200);
  });

  router.get("/users/:userId", async (c) => {
    const userId = c.req.param("userId");
    if (!UUID_RE.test(userId)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid userId UUID.");
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ administrationRepo }) =>
      administrationRepo.getUserDetail(userId),
    );
    return okResponse(c, data, 200);
  });

  router.post("/users/:userId/status", async (c) => {
    const userId = c.req.param("userId");
    if (!UUID_RE.test(userId)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid userId UUID.");
    }
    const json = await readJson(c);
    if (!json.ok) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    }
    const parsed = AdminUserStatusUpdateSchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid account status update.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ administrationRepo }) =>
      administrationRepo.updateUserStatus(userId, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  // Sessions
  router.get("/sessions", async (c) => {
    const parsed = AdminSessionsQuerySchema.safeParse({
      search: c.req.query("search") || undefined,
      role: c.req.query("role") || undefined,
      status: c.req.query("status") || undefined,
      userId: c.req.query("userId") || undefined,
      page: c.req.query("page") || undefined,
      limit: c.req.query("limit") || undefined,
    });
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid session query parameters.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ administrationRepo }) =>
      administrationRepo.listSessions(parsed.data),
    );
    return okResponse(c, data, 200);
  });

  router.post("/sessions/:sessionId/revoke", async (c) => {
    const sessionId = c.req.param("sessionId");
    if (!UUID_RE.test(sessionId)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid sessionId UUID.");
    }
    const json = await readJson(c);
    if (!json.ok) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    }
    const parsed = AdminRevokeReasonSchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid revocation reason.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ administrationRepo }) =>
      administrationRepo.revokeSession(sessionId, parsed.data.reason, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  router.post("/users/:userId/sessions/revoke", async (c) => {
    const userId = c.req.param("userId");
    if (!UUID_RE.test(userId)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid userId UUID.");
    }
    const json = await readJson(c);
    if (!json.ok) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    }
    const parsed = AdminRevokeReasonSchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid revocation reason.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ administrationRepo }) =>
      administrationRepo.revokeAllUserSessions(userId, parsed.data.reason, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  // Device Registrations
  router.get("/devices", async (c) => {
    const parsed = AdminDevicesQuerySchema.safeParse({
      search: c.req.query("search") || undefined,
      status: c.req.query("status") || undefined,
      role: c.req.query("role") || undefined,
      page: c.req.query("page") || undefined,
      limit: c.req.query("limit") || undefined,
    });
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid device query parameters.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ administrationRepo }) =>
      administrationRepo.listDevices(parsed.data),
    );
    return okResponse(c, data, 200);
  });

  router.post("/devices/:deviceId/status", async (c) => {
    const deviceId = c.req.param("deviceId");
    if (!UUID_RE.test(deviceId)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid deviceId UUID.");
    }
    const json = await readJson(c);
    if (!json.ok) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    }
    const parsed = AdminDeviceDecisionSchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid device decision.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ administrationRepo }) =>
      administrationRepo.updateDeviceStatus(deviceId, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  // Mobile Number Change Requests
  router.get("/mobile-change-requests", async (c) => {
    const parsed = AdminMobileChangesQuerySchema.safeParse({
      search: c.req.query("search") || undefined,
      status: c.req.query("status") || undefined,
      userId: c.req.query("userId") || undefined,
      page: c.req.query("page") || undefined,
      limit: c.req.query("limit") || undefined,
    });
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid mobile-change query parameters.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ administrationRepo }) =>
      administrationRepo.listMobileChangeRequests(parsed.data),
    );
    return okResponse(c, data, 200);
  });

  router.post("/mobile-change-requests/:requestId/process", async (c) => {
    const requestId = c.req.param("requestId");
    if (!UUID_RE.test(requestId)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid requestId UUID.");
    }
    const json = await readJson(c);
    if (!json.ok) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    }
    const parsed = ProcessMobileChangeSchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid mobile-change decision.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ administrationRepo }) =>
      administrationRepo.processMobileChangeRequest(requestId, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  // College Configuration (reuses public.colleges)
  router.get("/colleges", async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ administrationRepo }) =>
      administrationRepo.listCollegeConfigs(),
    );
    return okResponse(c, data, 200);
  });

  router.patch("/colleges/:collegeSlug", async (c) => {
    const slugParsed = CollegeSlugSchema.safeParse(c.req.param("collegeSlug"));
    if (!slugParsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid collegeSlug.");
    }
    const json = await readJson(c);
    if (!json.ok) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    }
    const parsed = AdminCollegeConfigUpdateSchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid college configuration update.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ administrationRepo }) =>
      administrationRepo.updateCollegeConfig(slugParsed.data, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  return router;
}
