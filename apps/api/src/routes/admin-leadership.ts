import { Hono } from "hono";
import {
  LeadershipProvisionAccountantSchema,
  LeadershipProvisionPrincipalSchema,
  MobileChangeRequestSchema,
  RegisterAccountantDeviceKeySchema,
  RegisterPendingWorkstationSchema,
  RevokeSessionsSchema,
  RevokeWorkstationReasonSchema,
  UpdateLeadershipProfileSchema,
  UpdateLeadershipStatusSchema,
} from "@ddr/contracts";
import { loadServerEnv, type WorkerBindings } from "../config/env.ts";
import { createRequireAuth, requireRoles, type AuthVariables } from "../middleware/auth.ts";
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

/**
 * Super Admin Principal & Accountant Management router mounted at `/api/v1/admin/leadership`.
 * Strictly enforces authenticated `super_admin` access on every route.
 * Preserves all existing Phase 5 endpoints untouched.
 */
export function createAdminLeadershipRouter(databaseService: DatabaseService) {
  const router = new Hono<{ Bindings: WorkerBindings; Variables: AuthVariables }>();
  router.use("*", createRequireAuth(databaseService), requireRoles("super_admin"));

  const metaOf = (c: {
    get: (k: "requestId") => string;
    req: { raw: { headers: Headers }; header: (n: string) => string | undefined };
  }) => ({
    requestId: c.get("requestId"),
    ipAddress: getClientIp(c.req.raw.headers),
    userAgent: c.req.header("user-agent") ?? null,
  });

  // ======================= PRINCIPAL (1 active group-wide) =======================
  router.get("/principal", async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ leadershipRepo }) =>
      leadershipRepo.getPrincipalOverview(),
    );
    return okResponse(c, data, 200);
  });

  router.post("/principal/provision", async (c) => {
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = LeadershipProvisionPrincipalSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid Principal details.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ leadershipRepo }) =>
      leadershipRepo.provisionPrincipal(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 201);
  });

  router.patch("/principal/:userId", async (c) => {
    const userId = c.req.param("userId");
    if (!UUID_RE.test(userId)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid userId.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = UpdateLeadershipProfileSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid profile fields.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ leadershipRepo }) =>
      leadershipRepo.updatePrincipalProfile(userId, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  router.post("/principal/:userId/status", async (c) => {
    const userId = c.req.param("userId");
    if (!UUID_RE.test(userId)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid userId.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = UpdateLeadershipStatusSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid status payload.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ leadershipRepo }) =>
      leadershipRepo.updatePrincipalStatus(userId, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  router.post("/principal/:userId/sessions/revoke", async (c) => {
    const userId = c.req.param("userId");
    if (!UUID_RE.test(userId)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid userId.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = RevokeSessionsSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Provide a revocation reason.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ leadershipRepo }) =>
      leadershipRepo.revokePrincipalSessions(userId, parsed.data.reason, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  router.post("/principal/:userId/mobile-change-requests", async (c) => {
    const userId = c.req.param("userId");
    if (!UUID_RE.test(userId)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid userId.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = MobileChangeRequestSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid mobile change request.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ leadershipRepo }) =>
      leadershipRepo.createLeadershipMobileChangeRequest("principal", userId, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 201);
  });

  router.post("/principal/:userId/mobile-change-requests/:requestId/complete", async (c) => {
    const userId = c.req.param("userId");
    const requestId = c.req.param("requestId");
    if (!UUID_RE.test(userId) || !UUID_RE.test(requestId)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid identifier.");
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ leadershipRepo }) =>
      leadershipRepo.completeLeadershipMobileChangeRequest("principal", userId, requestId, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  // ======================= ACCOUNTANTS (1 active per college) =======================
  router.get("/accountants", async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ leadershipRepo }) =>
      leadershipRepo.getAccountantsOverview(),
    );
    return okResponse(c, data, 200);
  });

  router.post("/accountants/provision", async (c) => {
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = LeadershipProvisionAccountantSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid Accountant details.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ leadershipRepo }) =>
      leadershipRepo.provisionAccountant(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 201);
  });

  router.patch("/accountants/:userId", async (c) => {
    const userId = c.req.param("userId");
    if (!UUID_RE.test(userId)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid userId.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = UpdateLeadershipProfileSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid profile fields.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ leadershipRepo }) =>
      leadershipRepo.updateAccountantProfile(userId, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  router.post("/accountants/:userId/status", async (c) => {
    const userId = c.req.param("userId");
    if (!UUID_RE.test(userId)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid userId.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = UpdateLeadershipStatusSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid status payload.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ leadershipRepo }) =>
      leadershipRepo.updateAccountantStatus(userId, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  router.post("/accountants/:userId/sessions/revoke", async (c) => {
    const userId = c.req.param("userId");
    if (!UUID_RE.test(userId)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid userId.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = RevokeSessionsSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Provide a revocation reason.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ leadershipRepo }) =>
      leadershipRepo.revokeAccountantSessions(userId, parsed.data.reason, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  router.post("/accountants/:userId/mobile-change-requests", async (c) => {
    const userId = c.req.param("userId");
    if (!UUID_RE.test(userId)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid userId.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = MobileChangeRequestSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid mobile change request.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ leadershipRepo }) =>
      leadershipRepo.createLeadershipMobileChangeRequest("accountant", userId, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 201);
  });

  router.post("/accountants/:userId/mobile-change-requests/:requestId/complete", async (c) => {
    const userId = c.req.param("userId");
    const requestId = c.req.param("requestId");
    if (!UUID_RE.test(userId) || !UUID_RE.test(requestId)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid identifier.");
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ leadershipRepo }) =>
      leadershipRepo.completeLeadershipMobileChangeRequest("accountant", userId, requestId, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  // ======================= WORKSTATIONS (pending -> active -> revoked) =======================
  router.post("/accountants/:userId/workstations", async (c) => {
    const userId = c.req.param("userId");
    if (!UUID_RE.test(userId)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid userId.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = RegisterPendingWorkstationSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid workstation details.", fieldErrors(parsed.error));
    const fingerprintHash = await sha256Hex(parsed.data.fingerprint);
    const env = loadServerEnv(c.env ?? {});
    const created = await withRepos(databaseService, env, c.env ?? {}, ({ leadershipRepo }) =>
      leadershipRepo.registerPendingWorkstation(userId, parsed.data, fingerprintHash, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, created, 201);
  });

  router.post("/accountants/:userId/workstations/:workstationId/approve", async (c) => {
    const userId = c.req.param("userId");
    const workstationId = c.req.param("workstationId");
    if (!UUID_RE.test(userId) || !UUID_RE.test(workstationId)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid identifier.");
    const rawToken = randomOpaqueToken(24);
    const tokenHash = await sha256Hex(rawToken);
    const env = loadServerEnv(c.env ?? {});
    const approved = await withRepos(databaseService, env, c.env ?? {}, ({ leadershipRepo }) =>
      leadershipRepo.approveWorkstation(userId, workstationId, tokenHash, c.get("authUser"), metaOf(c)),
    );
    // Raw credential returned strictly ONCE on explicit approval; only SHA-256 hash stored in DB.
    return okResponse(c, { ...approved, workstationToken: rawToken }, 200);
  });

  // Super Admin-only: authorize a replacement ECDSA P-256 workstation (atomically revokes prior workstations & sessions)
  router.post("/accountants/:userId/workstations/replace-ecdsa", async (c) => {
    const userId = c.req.param("userId");
    if (!UUID_RE.test(userId)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid userId.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const raw = json.value as Record<string, unknown> | null;
    const keyParsed = RegisterAccountantDeviceKeySchema.safeParse(raw);
    const reason =
      raw && typeof raw.reason === "string" ? raw.reason.trim() : "";
    if (!keyParsed.success || reason.length < 3 || reason.length > 400) {
      return errorResponse(
        c,
        400,
        "VALIDATION_ERROR",
        "Provide valid ECDSA P-256 workstation details and a reason (3-400 chars).",
        keyParsed.success ? { reason: "Provide a reason (3-400 chars)." } : fieldErrors(keyParsed.error),
      );
    }
    const fingerprintHash = await sha256Hex(`${userId}:${keyParsed.data.credentialId}`);
    const env = loadServerEnv(c.env ?? {});
    const result = await withRepos(databaseService, env, c.env ?? {}, ({ authV2Repo }) =>
      authV2Repo.replaceAccountantWorkstationWithEcdsaKey(
        userId,
        { ...keyParsed.data, reason },
        fingerprintHash,
        c.get("authUser"),
        metaOf(c),
      ),
    );
    return okResponse(c, result, 201);
  });

  router.post("/accountants/:userId/workstations/:workstationId/revoke", async (c) => {
    const userId = c.req.param("userId");
    const workstationId = c.req.param("workstationId");
    if (!UUID_RE.test(userId) || !UUID_RE.test(workstationId)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid identifier.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = RevokeWorkstationReasonSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Provide a revocation reason.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const result = await withRepos(databaseService, env, c.env ?? {}, ({ leadershipRepo }) =>
      leadershipRepo.revokeWorkstation(userId, workstationId, parsed.data.reason, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, result, 200);
  });

  return router;
}
