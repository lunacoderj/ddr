import { Hono } from "hono";
import {
  ProvisionAccountantV2Schema,
  ProvisionAttendantV2Schema,
  ProvisionPrincipalV2Schema,
  ProvisionStudentV2Schema,
  ResetAccountantPasswordSchema,
} from "@ddr/contracts";
import type { FirebaseAuthProvider } from "../adapters/firebase-auth.ts";
import { loadServerEnv, type WorkerBindings } from "../config/env.ts";
import { createRequireAuth, requireRoles, type AuthVariables } from "../middleware/auth.ts";
import { errorResponse, okResponse } from "../middleware/error-handler.ts";
import { sha256Hex } from "../services/auth-crypto.ts";
import { withRepos, type DatabaseService } from "../services/database.ts";
import {
  generateActivationCredential,
  hashPasswordPbkdf2,
} from "../services/password-crypto.ts";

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
 * Super Admin Credential & Role-Specific Provisioning router mounted at `/api/v1/admin/credentials`.
 * Strictly restricted to `super_admin` ONLY.
 */
export function createAdminCredentialsRouter(
  databaseService: DatabaseService,
  resolveFirebaseAuth: (env: Record<string, unknown>) => FirebaseAuthProvider,
) {
  const router = new Hono<{ Bindings: WorkerBindings; Variables: AuthVariables }>();
  router.use("*", createRequireAuth(databaseService));
  router.use("*", requireRoles("super_admin"));

  // Explicit immutable username guard endpoint
  router.post("/users/:userId/username", (c) =>
    errorResponse(c, 403, "FORBIDDEN", "Usernames are immutable once provisioned and cannot be changed."),
  );

  // POST /api/v1/admin/credentials/provision/student
  router.post("/provision/student", async (c) => {
    let rawBody: unknown;
    try { rawBody = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = ProvisionStudentV2Schema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid student provisioning input.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const plainActivation = generateActivationCredential();
    const credentialHash = await sha256Hex(plainActivation);
    const expiresAt = new Date(Date.now() + parsed.data.activationExpiryHours * 3600 * 1000);

    const res = await withRepos(databaseService, env, c.env ?? {}, ({ authV2Repo }) =>
      authV2Repo.provisionStudentV2(parsed.data, credentialHash, expiresAt, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, { ...res, oneTimeActivationCredential: plainActivation }, 201);
  });

  // POST /api/v1/admin/credentials/provision/faculty — DISABLED (Faculty is non-login academic profile)
  router.post("/provision/faculty", (c) =>
    errorResponse(
      c,
      403,
      "FORBIDDEN",
      "Faculty is a non-login academic profile ONLY and cannot be issued login credentials.",
    ),
  );

  // GET /api/v1/admin/credentials/attendants — 1 active Attendant slot per college
  router.get("/attendants", async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const slots = await withRepos(databaseService, env, c.env ?? {}, ({ authV2Repo }) =>
      authV2Repo.listAttendantCollegeSlots(),
    );
    return okResponse(c, slots, 200);
  });

  // POST /api/v1/admin/credentials/provision/attendant — 1 active Attendant per college
  router.post("/provision/attendant", async (c) => {
    let rawBody: unknown;
    try { rawBody = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = ProvisionAttendantV2Schema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid attendant provisioning input.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const fb = resolveFirebaseAuth(c.env ?? {});
    const { firebaseUid } = await fb.createEmailUser({
      email: parsed.data.email,
      password: parsed.data.initialPassword,
      displayName: parsed.data.fullName,
      emailVerified: true,
    });
    const res = await withRepos(databaseService, env, c.env ?? {}, async ({ authRepo, authV2Repo }) => {
      try {
        return await authV2Repo.provisionAttendantV2(parsed.data, firebaseUid, c.get("authUser"), metaOf(c));
      } catch (err) {
        const deleted = await fb.deleteUser({ firebaseUid }).catch(() => false);
        await authRepo.writeAuditLog({
          requestId: c.get("requestId"),
          actorUserId: c.get("authUser").userId,
          actorRole: c.get("authUser").primaryRole,
          action: "auth.firebase_orphan_cleanup",
          entityType: "attendant_assignments",
          entityId: null,
          newState: {
            flow: "provision_attendant",
            firebaseUid,
            deleted,
            error: err instanceof Error ? err.message.slice(0, 200) : "db_error",
          },
          ipAddress: getClientIp(c.req.raw.headers),
        });
        throw err;
      }
    });
    return okResponse(c, res, 201);
  });

  // POST /api/v1/admin/credentials/provision/principal
  router.post("/provision/principal", async (c) => {
    let rawBody: unknown;
    try { rawBody = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = ProvisionPrincipalV2Schema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid principal provisioning input.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const fb = resolveFirebaseAuth(c.env ?? {});
    const { firebaseUid } = await fb.createEmailUser({
      email: parsed.data.email,
      password: parsed.data.initialPassword,
      displayName: parsed.data.fullName,
      emailVerified: true,
    });
    const res = await withRepos(databaseService, env, c.env ?? {}, async ({ authRepo, authV2Repo }) => {
      try {
        return await authV2Repo.provisionPrincipalV2(parsed.data, firebaseUid, c.get("authUser"), metaOf(c));
      } catch (err) {
        // Compensating Firebase cleanup to prevent orphaned Principal identities (F1-2)
        const deleted = await fb.deleteUser({ firebaseUid }).catch(() => false);
        await authRepo.writeAuditLog({
          requestId: c.get("requestId"),
          actorUserId: c.get("authUser").userId,
          actorRole: c.get("authUser").primaryRole,
          action: "auth.firebase_orphan_cleanup",
          entityType: "user_profiles",
          entityId: null,
          newState: {
            flow: "provision_principal",
            firebaseUid,
            deleted,
            error: err instanceof Error ? err.message.slice(0, 200) : "db_error",
          },
          ipAddress: getClientIp(c.req.raw.headers),
        });
        throw err;
      }
    });
    return okResponse(c, res, 201);
  });

  // POST /api/v1/admin/credentials/provision/accountant (NO email, NO fake email!)
  router.post("/provision/accountant", async (c) => {
    let rawBody: unknown;
    try { rawBody = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = ProvisionAccountantV2Schema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid accountant provisioning input.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const hashed = await hashPasswordPbkdf2(parsed.data.initialPassword);
    const res = await withRepos(databaseService, env, c.env ?? {}, ({ authV2Repo }) =>
      authV2Repo.provisionAccountantV2(
        parsed.data,
        hashed.hashHex,
        hashed.saltHex,
        hashed.iterations,
        c.get("authUser"),
        metaOf(c),
      ),
    );
    return okResponse(c, res, 201);
  });

  // Re-issue one-time activation credential for Student or Faculty
  router.post("/students/:studentId/activation-credential", async (c) => {
    const id = c.req.param("studentId");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid studentId.");
    const env = loadServerEnv(c.env ?? {});
    const plain = generateActivationCredential();
    const hash = await sha256Hex(plain);
    const expiresAt = new Date(Date.now() + 72 * 3600 * 1000);
    const res = await withRepos(databaseService, env, c.env ?? {}, ({ authV2Repo }) =>
      authV2Repo.reissueActivationCredentialForProfile("student", id, hash, expiresAt, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, { ...res, oneTimeActivationCredential: plain }, 200);
  });

  router.post("/faculty/:facultyId/activation-credential", (c) =>
    errorResponse(
      c,
      403,
      "FORBIDDEN",
      "Faculty is a non-login academic profile ONLY and cannot receive activation credentials.",
    ),
  );

  // Reset accountant password (PBKDF2-SHA256; revokes sessions; NEVER bypasses workstation lock!)
  router.post("/accountants/:userId/reset-password", async (c) => {
    const userId = c.req.param("userId");
    if (!UUID_RE.test(userId)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid userId.");
    let rawBody: unknown;
    try { rawBody = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = ResetAccountantPasswordSchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid password reset payload.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const hashed = await hashPasswordPbkdf2(parsed.data.newPassword);
    const res = await withRepos(databaseService, env, c.env ?? {}, ({ authV2Repo }) =>
      authV2Repo.updateAccountantPassword(
        userId,
        hashed.hashHex,
        hashed.saltHex,
        hashed.iterations,
        parsed.data.isTemporaryPassword,
        c.get("authUser").userId,
        parsed.data.reason,
        metaOf(c),
      ),
    );
    return okResponse(c, { reset: true, revokedSessions: res.revokedSessions }, 200);
  });

  return router;
}
