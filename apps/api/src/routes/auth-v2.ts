import { Hono } from "hono";
import {
  AccountantChangePasswordSchema,
  ActivationCompleteSchema,
  ActivationStartSchema,
  ActivationVerifyEmailSchema,
  PasswordLoginSchema,
  PasswordResetConfirmSchema,
  PasswordResetRequestSchema,
  RegisterAccountantDeviceKeySchema,
} from "@ddr/contracts";
import { isHostedEnvironment } from "../adapters/index.ts";
import type { EmailProvider, RateLimitProvider } from "../adapters/types.ts";
import type { FirebaseAuthProvider } from "../adapters/firebase-auth.ts";
import { loadServerEnv, type WorkerBindings } from "../config/env.ts";
import { createRequireAuth, requireRoles, type AuthVariables } from "../middleware/auth.ts";
import { ApiError, errorResponse, okResponse } from "../middleware/error-handler.ts";
import { createRateLimitMiddleware } from "../middleware/rate-limit.ts";
import {
  OTP_DEFAULT_TTL_SECONDS,
  OTP_RESEND_COOLDOWN_SECONDS,
  REFRESH_TTL_SECONDS,
  SESSION_TTL_SECONDS,
  constantTimeEquals,
  generateNumericOtp,
  randomOpaqueToken,
  sha256Hex,
} from "../services/auth-crypto.ts";
import { withRepos, type DatabaseService } from "../services/database.ts";
import {
  hashPasswordPbkdf2,
  verifyEcdsaP256Signature,
  verifyPasswordPbkdf2,
} from "../services/password-crypto.ts";

export interface AuthV2RouterOptions {
  databaseService: DatabaseService;
  resolveRateLimiter: (env: Record<string, unknown>) => RateLimitProvider;
  resolveFirebaseAuth: (env: Record<string, unknown>) => FirebaseAuthProvider;
  resolveEmailProvider: (env: Record<string, unknown>) => EmailProvider;
}

// Precomputed dummy salt/hash for timing equalization on unknown login identifiers (F1-3)
const DUMMY_SALT_HEX = "0123456789abcdef0123456789abcdef";
const DUMMY_HASH_HEX = "0".repeat(64);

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
 * Updated Authentication V2 Router mounted at `/api/v1/auth/v2`.
 *
 * Security hardening (Migration 0008 / Independent Audit Remediations):
 *   - ZERO isolate-local in-memory Maps for activation sessions or workstation challenges (F4-1).
 *   - Independent per-challenge rows eliminate unauthenticated challenge overwrite DoS (F3-2).
 *   - Revoked workstations NEVER fall back to password-only login (F3-1).
 *   - Timing equalization on unknown login identifiers & generic errors (F1-3).
 *   - Strict challenge.email === session.email binding & activation invalidation (F2-1).
 *   - Per-email resend cooldown on password-reset/request (F2-3).
 *   - Compensating Firebase deletion + audit log on activation DB failure (F1-2).
 *   - Checked Firebase updatePassword() return value before mutating DB/sessions (F1-2).
 */
export function createAuthV2Router(options: AuthV2RouterOptions) {
  const router = new Hono<{ Bindings: WorkerBindings; Variables: AuthVariables }>();
  const requireAuth = createRequireAuth(options.databaseService);

  const loginLimit = createRateLimitMiddleware({
    keyPrefix: "auth_v2_login",
    limit: 20,
    windowSeconds: 600,
    resolveProvider: options.resolveRateLimiter,
  });

  const emailOtpLimit = createRateLimitMiddleware({
    keyPrefix: "auth_v2_eotp",
    limit: 10,
    windowSeconds: 600,
    resolveProvider: options.resolveRateLimiter,
  });

  const activateCompleteLimit = createRateLimitMiddleware({
    keyPrefix: "auth_v2_act_complete",
    limit: 10,
    windowSeconds: 600,
    resolveProvider: options.resolveRateLimiter,
  });

  // GET /api/v1/auth/v2/bootstrap/status (non-secret status only)
  router.get("/bootstrap/status", async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const fb = options.resolveFirebaseAuth(c.env ?? {});
    const status = await withRepos(options.databaseService, env, c.env ?? {}, ({ authV2Repo }) =>
      authV2Repo.getBootstrapStatus(fb.mode),
    );
    return okResponse(c, status, 200);
  });

  // POST /api/v1/auth/v2/login — Username OR verified email + password
  router.post("/login", loginLimit, async (c) => {
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    }
    const parsed = PasswordLoginSchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid login credentials.", fieldErrors(parsed.error));
    }

    const env = loadServerEnv(c.env ?? {});
    const fb = options.resolveFirebaseAuth(c.env ?? {});
    const meta = metaOf(c);
    const genericErr = "Invalid username/email or password.";

    const result = await withRepos(options.databaseService, env, c.env ?? {}, async ({ authRepo, authV2Repo }) => {
      const userRec = await authV2Repo.findUserByIdentifier(parsed.data.identifier);
      if (!userRec || userRec.accountStatus !== "active") {
        // Equalize timing to resist username/email enumeration (F1-3)
        await verifyPasswordPbkdf2(parsed.data.password, DUMMY_HASH_HEX, DUMMY_SALT_HEX, 100_000).catch(() => {});
        await authRepo.writeAuditLog({
          requestId: meta.requestId,
          actorUserId: userRec?.userId ?? null,
          actorRole: null,
          action: "auth.v2_login.failed",
          entityType: "user_profiles",
          entityId: userRec?.userId ?? null,
          newState: { reason: userRec ? "inactive_account" : "unknown_identifier" },
          ipAddress: meta.ipAddress,
        });
        throw new ApiError(401, "UNAUTHORIZED", genericErr);
      }

      const isAccountantOnly =
        userRec.roles.includes("accountant") && userRec.authProvider === "accountant_local";

      let workstationVerified = false;
      let workstationId: string | null = null;

      if (isAccountantOnly) {
        // Accountant: independent salted PBKDF2-SHA256 verification (NO email!)
        const cred = await authV2Repo.findAccountantCredential(userRec.userId);
        if (!cred) {
          await verifyPasswordPbkdf2(parsed.data.password, DUMMY_HASH_HEX, DUMMY_SALT_HEX, 100_000).catch(() => {});
          throw new ApiError(401, "UNAUTHORIZED", genericErr);
        }
        const okPw = await verifyPasswordPbkdf2(
          parsed.data.password,
          cred.passwordHash,
          cred.passwordSalt,
          cred.iterations,
        );
        if (!okPw) {
          await authRepo.writeAuditLog({
            requestId: meta.requestId,
            actorUserId: userRec.userId,
            actorRole: "accountant",
            action: "auth.v2_login.failed",
            entityType: "accountant_credentials",
            entityId: userRec.userId,
            newState: { reason: "invalid_password" },
            ipAddress: meta.ipAddress,
          });
          throw new ApiError(401, "UNAUTHORIZED", genericErr);
        }

        // Strict workstation enforcement (F3-1):
        //   - If ANY active workstation exists -> require cryptographic signature or enrolled token.
        //   - If ZERO active workstations exist BUT historical rows exist (revoked/pending) -> DENY (403)!
        //   - ONLY a brand-new accountant with zero historical workstations may perform initial enrollment.
        const wsState = await authV2Repo.getAccountantWorkstationState(userRec.userId);
        if (wsState.active.length === 0 && wsState.totalHistoricalCount > 0) {
          await authRepo.writeAuditLog({
            requestId: meta.requestId,
            actorUserId: userRec.userId,
            actorRole: "accountant",
            action: "workstation.revoked_login_blocked",
            entityType: "accountant_workstations",
            entityId: userRec.userId,
            newState: { revokedCount: wsState.revokedCount, pendingCount: wsState.pendingCount },
            ipAddress: meta.ipAddress,
          });
          throw new ApiError(
            403,
            "FORBIDDEN",
            "Your institutional workstation access has been revoked or awaits Super Admin approval.",
          );
        }

        if (wsState.active.length > 0) {
          if (
            parsed.data.workstationCredentialId &&
            parsed.data.workstationChallenge &&
            parsed.data.workstationSignature
          ) {
            const ws = wsState.active.find(
              (w) => w.credentialId === parsed.data.workstationCredentialId && w.publicKeySpki,
            );
            const chHash = await sha256Hex(parsed.data.workstationChallenge);
            // Atomic single-use DB challenge consumption (F3-2 / F4-1) — prevents replay & cross-isolate issues!
            const consumed = await authV2Repo.consumeWorkstationChallenge(userRec.userId, chHash);
            if (!ws || !consumed) {
              throw new ApiError(403, "FORBIDDEN", "Authorized workstation verification failed.");
            }
            const sigOk = await verifyEcdsaP256Signature(
              ws.publicKeySpki!,
              parsed.data.workstationChallenge,
              parsed.data.workstationSignature,
            );
            if (!sigOk) {
              await authRepo.writeAuditLog({
                requestId: meta.requestId,
                actorUserId: userRec.userId,
                actorRole: "accountant",
                action: "workstation.verification_failed",
                entityType: "accountant_workstations",
                entityId: ws.id,
                ipAddress: meta.ipAddress,
              });
              throw new ApiError(403, "FORBIDDEN", "Workstation cryptographic signature rejected.");
            }
            workstationVerified = true;
            workstationId = ws.id;
            await authV2Repo.touchWorkstationVerified(ws.id);
          } else if (parsed.data.workstationToken) {
            const tokenHash = await sha256Hex(parsed.data.workstationToken);
            const ws = wsState.active.find((w) => w.workstationTokenHash === tokenHash);
            if (!ws) {
              throw new ApiError(403, "FORBIDDEN", "Unrecognized or revoked accountant workstation credential.");
            }
            workstationVerified = true;
            workstationId = ws.id;
            await authV2Repo.touchWorkstationVerified(ws.id);
          } else {
            throw new ApiError(
              403,
              "FORBIDDEN",
              "Accountant login requires verification from the registered institutional workstation.",
            );
          }
        }
      } else {
        // Student, Faculty, Principal, Super Admin -> Firebase email/password adapter
        if (!userRec.email || !userRec.emailVerified) {
          await verifyPasswordPbkdf2(parsed.data.password, DUMMY_HASH_HEX, DUMMY_SALT_HEX, 100_000).catch(() => {});
          throw new ApiError(401, "UNAUTHORIZED", genericErr);
        }
        const verified = await fb.verifyEmailPassword({
          email: userRec.email,
          password: parsed.data.password,
        });
        if (!verified.ok || (userRec.firebaseUid && verified.firebaseUid !== userRec.firebaseUid)) {
          await authRepo.writeAuditLog({
            requestId: meta.requestId,
            actorUserId: userRec.userId,
            actorRole: null,
            action: "auth.v2_login.failed",
            entityType: "user_profiles",
            entityId: userRec.userId,
            newState: { reason: "invalid_password_or_uid_mismatch" },
            ipAddress: meta.ipAddress,
          });
          throw new ApiError(401, "UNAUTHORIZED", genericErr);
        }
      }

      const identity = await authRepo.resolveUserIdentity(userRec.userId, {
        workstationVerified,
        workstationId,
      });
      if (!identity) {
        // Return generic 401 to avoid enumerating roleless active accounts (F1-3)
        throw new ApiError(401, "UNAUTHORIZED", genericErr);
      }

      let deviceRegistrationId: string | null = null;
      if (parsed.data.deviceFingerprint) {
        const fpHash = await sha256Hex(parsed.data.deviceFingerprint);
        const reg = await authRepo.upsertDeviceRegistration({
          userId: identity.userId,
          fingerprintHash: fpHash,
          deviceLabel: parsed.data.deviceLabel ?? null,
          platform: parsed.data.platform ?? "web",
          roles: identity.roles,
        });
        deviceRegistrationId = reg.deviceRegistrationId;
      }

      const accessToken = randomOpaqueToken(32);
      const refreshToken = randomOpaqueToken(32);
      const now = Date.now();
      const expiresAt = new Date(now + SESSION_TTL_SECONDS * 1000);
      const refreshExpiresAt = new Date(now + REFRESH_TTL_SECONDS * 1000);

      const { sessionId } = await authRepo.createSession({
        userId: identity.userId,
        roleSnapshot: identity.primaryRole,
        deviceRegistrationId,
        workstationVerified,
        workstationId,
        accessTokenHash: await sha256Hex(accessToken),
        refreshTokenHash: await sha256Hex(refreshToken),
        expiresAt,
        refreshExpiresAt,
        meta,
      });

      await authRepo.writeAuditLog({
        requestId: meta.requestId,
        actorUserId: identity.userId,
        actorRole: identity.primaryRole,
        action: "auth.login.succeeded",
        entityType: "auth_sessions",
        entityId: sessionId,
        newState: {
          primaryRole: identity.primaryRole,
          authProvider: userRec.authProvider,
          workstationVerified,
          mustChangePassword: userRec.mustChangePassword,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return {
        accessToken,
        refreshToken,
        expiresAtIso: expiresAt.toISOString(),
        refreshExpiresAtIso: refreshExpiresAt.toISOString(),
        user: identity,
        mustChangePassword: userRec.mustChangePassword,
        workstationRequired: isAccountantOnly && !workstationVerified,
      };
    });

    return okResponse(c, result, 200);
  });

  // POST /api/v1/auth/v2/accountant/workstation/challenge — Issues independent durable ECDSA nonce (F3-2 / F4-1)
  router.post("/accountant/workstation/challenge", loginLimit, async (c) => {
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    }
    const identifier =
      rawBody && typeof rawBody === "object" && "identifier" in rawBody
        ? String((rawBody as { identifier?: unknown }).identifier ?? "").trim()
        : "";
    if (identifier.length < 3) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Provide accountant username.");
    }
    const env = loadServerEnv(c.env ?? {});
    const challenge = randomOpaqueToken(24);
    const challengeHash = await sha256Hex(challenge);
    const expiresAt = new Date(Date.now() + 120_000);
    await withRepos(options.databaseService, env, c.env ?? {}, async ({ authV2Repo }) => {
      const userRec = await authV2Repo.findUserByIdentifier(identifier);
      // Only persist durable challenge row for real accountant accounts (prevents userId=null DB bloat — L-3).
      // Identical response shape & timing envelope prevents username enumeration.
      if (userRec && userRec.roles.includes("accountant")) {
        await authV2Repo.createWorkstationChallenge({
          userId: userRec.userId,
          challengeHash,
          expiresAt,
        });
      }
    });
    return okResponse(c, { challenge, expiresAtIso: expiresAt.toISOString() }, 200);
  });

  // POST /api/v1/auth/v2/accountant/workstation/register — First-login initial binding ONLY (F3-1)
  router.post(
    "/accountant/workstation/register",
    requireAuth,
    requireRoles("accountant"),
    async (c) => {
      let rawBody: unknown;
      try {
        rawBody = await c.req.json();
      } catch {
        return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
      }
      const parsed = RegisterAccountantDeviceKeySchema.safeParse(rawBody);
      if (!parsed.success) {
        return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid device-key details.", fieldErrors(parsed.error));
      }
      const env = loadServerEnv(c.env ?? {});
      const user = c.get("authUser");
      const fpHash = await sha256Hex(`${user.userId}:${parsed.data.credentialId}`);
      const res = await withRepos(options.databaseService, env, c.env ?? {}, ({ authV2Repo }) =>
        authV2Repo.registerAccountantDeviceKey(user.userId, parsed.data, fpHash, metaOf(c)),
      );
      return okResponse(c, res, 201);
    },
  );

  // POST /api/v1/auth/v2/accountant/change-password — Required when temporary password is active
  router.post(
    "/accountant/change-password",
    requireAuth,
    requireRoles("accountant"),
    async (c) => {
      let rawBody: unknown;
      try {
        rawBody = await c.req.json();
      } catch {
        return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
      }
      const parsed = AccountantChangePasswordSchema.safeParse(rawBody);
      if (!parsed.success) {
        return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid password update.", fieldErrors(parsed.error));
      }
      const env = loadServerEnv(c.env ?? {});
      const user = c.get("authUser");
      const res = await withRepos(options.databaseService, env, c.env ?? {}, async ({ authV2Repo }) => {
        const cred = await authV2Repo.findAccountantCredential(user.userId);
        if (!cred) {
          throw new ApiError(401, "UNAUTHORIZED", "Invalid current password.");
        }
        const ok = await verifyPasswordPbkdf2(
          parsed.data.currentPassword,
          cred.passwordHash,
          cred.passwordSalt,
          cred.iterations,
        );
        if (!ok) {
          throw new ApiError(401, "UNAUTHORIZED", "Invalid current password.");
        }
        const hashed = await hashPasswordPbkdf2(parsed.data.newPassword);
        return authV2Repo.updateAccountantPassword(
          user.userId,
          hashed.hashHex,
          hashed.saltHex,
          hashed.iterations,
          false,
          user.userId,
          "Accountant changed temporary password.",
          metaOf(c),
        );
      });
      return okResponse(c, { changed: true, revokedSessions: res.revokedSessions }, 200);
    },
  );

  // POST /api/v1/auth/v2/activate/start — Username + one-time credential -> Email OTP (durable session!)
  router.post("/activate/start", emailOtpLimit, async (c) => {
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    }
    const parsed = ActivationStartSchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid activation details.", fieldErrors(parsed.error));
    }

    const env = loadServerEnv(c.env ?? {});
    const isHosted = isHostedEnvironment(env);
    const emailProvider = options.resolveEmailProvider(c.env ?? {});
    const meta = metaOf(c);

    const payload = await withRepos(options.databaseService, env, c.env ?? {}, async ({ authV2Repo }) => {
      const credHash = await sha256Hex(parsed.data.activationCredential.trim());
      const candidate = await authV2Repo.verifyAndGetActivationCandidate(parsed.data.username, credHash);
      if (!candidate) {
        throw new ApiError(401, "UNAUTHORIZED", "Invalid username or activation credential.");
      }

      const existingEmailOwner = await authV2Repo.findUserByVerifiedEmail(parsed.data.email);
      if (existingEmailOwner && existingEmailOwner.userId !== candidate.userId) {
        // Uniform message avoids disclosing whether another user holds this email (F1-3)
        throw new ApiError(400, "VALIDATION_ERROR", "Unable to use this email address for activation.");
      }

      const latestResend = await authV2Repo.findLatestEmailOtpResendAt(parsed.data.email);
      if (latestResend && latestResend.getTime() > Date.now()) {
        const waitSec = Math.max(1, Math.ceil((latestResend.getTime() - Date.now()) / 1000));
        c.header("Retry-After", String(waitSec));
        throw new ApiError(429, "RATE_LIMITED", `Please wait ${waitSec} seconds before requesting another email OTP.`);
      }

      // Invalidate any prior unconsumed activation OTPs for this user (F2-1)
      await authV2Repo.invalidatePendingEmailOtpChallenges(candidate.userId, "activation");

      const code = generateNumericOtp();
      const expiresAt = new Date(Date.now() + OTP_DEFAULT_TTL_SECONDS * 1000);
      const resendAvailableAt = new Date(Date.now() + OTP_RESEND_COOLDOWN_SECONDS * 1000);
      const codeHash = await sha256Hex(`${parsed.data.email}:${code}`);

      const { id: emailChallengeId } = await authV2Repo.createEmailOtpChallenge({
        userId: candidate.userId,
        email: parsed.data.email,
        purpose: "activation",
        provider: emailProvider.mode,
        codeHash,
        resendAvailableAt,
        expiresAt,
        meta,
      });

      await emailProvider.send({
        to: parsed.data.email,
        subject: "DDR Campus Account Activation Code",
        text: `Your DDR Campus email verification code is ${code}. It expires in 5 minutes.`,
      });

      const activationSessionToken = randomOpaqueToken(24);
      const tokenHash = await sha256Hex(activationSessionToken);
      await authV2Repo.createActivationSession({
        tokenHash,
        userId: candidate.userId,
        credentialId: candidate.credentialId,
        email: parsed.data.email,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      });

      return {
        emailChallengeId,
        activationSessionToken,
        expiresAtIso: expiresAt.toISOString(),
        resendAvailableAtIso: resendAvailableAt.toISOString(),
        emailProvider: emailProvider.mode,
        message: "Verification code sent to your email address.",
        // NEVER return live OTP codes in staging or production (H-1)
        ...(isHosted ? {} : { devPreviewCode: code }),
      };
    });

    return okResponse(c, payload, 200);
  });

  // POST /api/v1/auth/v2/activate/verify-email
  router.post("/activate/verify-email", emailOtpLimit, async (c) => {
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    }
    const parsed = ActivationVerifyEmailSchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid verification input.", fieldErrors(parsed.error));
    }

    const env = loadServerEnv(c.env ?? {});
    const meta = metaOf(c);
    const tokenHash = await sha256Hex(parsed.data.activationSessionToken);

    await withRepos(options.databaseService, env, c.env ?? {}, async ({ authV2Repo }) => {
      const state = await authV2Repo.getActivationSessionByTokenHash(tokenHash);
      if (!state || state.consumedAt || state.expiresAt.getTime() <= Date.now()) {
        throw new ApiError(401, "UNAUTHORIZED", "Activation session expired. Start again.");
      }

      const challenge = await authV2Repo.getEmailOtpChallenge(parsed.data.emailChallengeId);
      if (
        !challenge ||
        challenge.consumedAt ||
        challenge.invalidatedAt ||
        challenge.purpose !== "activation" ||
        challenge.userId !== state.userId ||
        challenge.email.trim().toLowerCase() !== state.email.trim().toLowerCase() // F2-1
      ) {
        throw new ApiError(401, "UNAUTHORIZED", "Email verification challenge is invalid or already used.");
      }
      if (challenge.expiresAt.getTime() <= Date.now()) {
        await authV2Repo.incrementEmailOtpAttempts(challenge.id, true);
        throw new ApiError(401, "UNAUTHORIZED", "Email OTP expired. Request a new code.");
      }
      if (challenge.attempts >= challenge.maxAttempts) {
        await authV2Repo.incrementEmailOtpAttempts(challenge.id, true);
        throw new ApiError(429, "RATE_LIMITED", "Too many invalid OTP attempts.");
      }
      const expected = await sha256Hex(`${challenge.email}:${parsed.data.code}`);
      if (!constantTimeEquals(challenge.codeHash, expected)) {
        await authV2Repo.incrementEmailOtpAttempts(challenge.id, challenge.attempts + 1 >= challenge.maxAttempts);
        throw new ApiError(401, "UNAUTHORIZED", "Invalid email verification code.");
      }
      const consumed = await authV2Repo.consumeEmailOtpChallenge(challenge.id);
      if (!consumed) {
        throw new ApiError(401, "UNAUTHORIZED", "Email OTP has already been used.");
      }
      await authV2Repo.markEmailVerified(state.userId, state.email, meta);
      await authV2Repo.markActivationSessionEmailVerified(state.id);
    });

    return okResponse(c, { emailVerified: true }, 200);
  });

  // POST /api/v1/auth/v2/activate/complete — Atomic session consumption + rate limit (M-2) + Firebase orphan cleanup (F1-2 / F4-1)
  router.post("/activate/complete", activateCompleteLimit, async (c) => {
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    }
    const parsed = ActivationCompleteSchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid password details.", fieldErrors(parsed.error));
    }

    const env = loadServerEnv(c.env ?? {});
    const fb = options.resolveFirebaseAuth(c.env ?? {});
    const meta = metaOf(c);
    const tokenHash = await sha256Hex(parsed.data.activationSessionToken);

    await withRepos(options.databaseService, env, c.env ?? {}, async ({ authRepo, authV2Repo }) => {
      const state = await authV2Repo.getActivationSessionByTokenHash(tokenHash);
      if (!state || state.consumedAt || state.expiresAt.getTime() <= Date.now() || !state.emailVerified) {
        throw new ApiError(401, "UNAUTHORIZED", "Email verification must be completed first.");
      }

      const userRec = await authV2Repo.findUserById(state.userId);
      if (!userRec) throw new ApiError(404, "NOT_FOUND", "Account not found.");
      if (userRec.accountStatus === "suspended" || userRec.accountStatus === "deactivated") {
        throw new ApiError(403, "FORBIDDEN", "Account cannot be activated while suspended or deactivated.");
      }

      // Consume durable activation session FIRST so concurrent complete calls race safely
      const sessionConsumed = await authV2Repo.consumeActivationSession(state.id);
      if (!sessionConsumed) {
        throw new ApiError(401, "UNAUTHORIZED", "Activation session has already been used.");
      }

      const { firebaseUid } = await fb.createEmailUser({
        email: state.email,
        password: parsed.data.password,
        displayName: userRec.fullName,
        emailVerified: true,
      });

      try {
        await authV2Repo.completeUserActivation({
          userId: state.userId,
          credentialId: state.credentialId,
          email: state.email,
          firebaseUid,
          authProvider: "firebase_email",
          meta,
        });
      } catch (err) {
        // Compensating Firebase cleanup to prevent orphaned identities (F1-2)
        const deleted = await fb.deleteUser({ firebaseUid }).catch(() => false);
        await authRepo.writeAuditLog({
          requestId: meta.requestId,
          actorUserId: state.userId,
          actorRole: null,
          action: "auth.firebase_orphan_cleanup",
          entityType: "user_profiles",
          entityId: state.userId,
          newState: {
            flow: "activate_complete",
            firebaseUid,
            deleted,
            error: err instanceof Error ? err.message.slice(0, 200) : "db_error",
          },
          ipAddress: meta.ipAddress,
        });
        throw err;
      }
    });

    return okResponse(c, { activated: true, message: "Account activated. You may now sign in." }, 200);
  });

  // POST /api/v1/auth/v2/password-reset/request — Generic response + per-email cooldown (F2-3)
  router.post("/password-reset/request", emailOtpLimit, async (c) => {
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    }
    const parsed = PasswordResetRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Enter a valid email address.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const isHosted = isHostedEnvironment(env);
    const emailProvider = options.resolveEmailProvider(c.env ?? {});
    const meta = metaOf(c);

    const payload = await withRepos(options.databaseService, env, c.env ?? {}, async ({ authV2Repo }) => {
      // Uniform per-email cooldown (applies identically to known & unknown emails -> zero enumeration!) (F2-3)
      const latestResend = await authV2Repo.findLatestEmailOtpResendAt(parsed.data.email);
      if (latestResend && latestResend.getTime() > Date.now()) {
        const waitSec = Math.max(1, Math.ceil((latestResend.getTime() - Date.now()) / 1000));
        c.header("Retry-After", String(waitSec));
        throw new ApiError(429, "RATE_LIMITED", `Please wait ${waitSec} seconds before requesting another reset code.`);
      }

      const userRec = await authV2Repo.findUserByVerifiedEmail(parsed.data.email);
      const code = generateNumericOtp();
      const expiresAt = new Date(Date.now() + OTP_DEFAULT_TTL_SECONDS * 1000);
      const resendAvailableAt = new Date(Date.now() + OTP_RESEND_COOLDOWN_SECONDS * 1000);

      const { id: emailChallengeId } = await authV2Repo.createEmailOtpChallenge({
        userId: userRec && userRec.authProvider !== "accountant_local" ? userRec.userId : null,
        email: parsed.data.email,
        purpose: "password_reset",
        provider: emailProvider.mode,
        codeHash: await sha256Hex(`${parsed.data.email}:${code}`),
        resendAvailableAt,
        expiresAt,
        meta,
      });

      if (userRec && userRec.accountStatus === "active" && userRec.authProvider !== "accountant_local") {
        await emailProvider.send({
          to: parsed.data.email,
          subject: "DDR Campus Password Reset Code",
          text: `Your DDR Campus password reset code is ${code}. It expires in 5 minutes.`,
        });
      }

      return {
        emailChallengeId,
        expiresAtIso: expiresAt.toISOString(),
        message: "If a verified account matches this email, a reset code has been sent.",
        // NEVER return live OTP codes in staging or production (H-1)
        ...(isHosted || !userRec ? {} : { devPreviewCode: code }),
      };
    });

    return okResponse(c, payload, 200);
  });

  // POST /api/v1/auth/v2/password-reset/confirm — Attempt-cap pre-check (F2-5) + checked Firebase update (F1-2)
  router.post("/password-reset/confirm", emailOtpLimit, async (c) => {
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    }
    const parsed = PasswordResetConfirmSchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid password reset details.", fieldErrors(parsed.error));
    }

    const env = loadServerEnv(c.env ?? {});
    const fb = options.resolveFirebaseAuth(c.env ?? {});
    const meta = metaOf(c);

    const revokedSessions = await withRepos(options.databaseService, env, c.env ?? {}, async ({ authRepo, authV2Repo }) => {
      const challenge = await authV2Repo.getEmailOtpChallenge(parsed.data.emailChallengeId);
      if (
        !challenge ||
        challenge.consumedAt ||
        challenge.invalidatedAt ||
        challenge.purpose !== "password_reset" ||
        !challenge.userId
      ) {
        throw new ApiError(401, "UNAUTHORIZED", "Invalid or already used password reset code.");
      }
      if (challenge.expiresAt.getTime() <= Date.now()) {
        await authV2Repo.incrementEmailOtpAttempts(challenge.id, true);
        throw new ApiError(401, "UNAUTHORIZED", "Reset code expired. Request a new code.");
      }
      // Explicit pre-check for attempt cap (F2-5)
      if (challenge.attempts >= challenge.maxAttempts) {
        await authV2Repo.incrementEmailOtpAttempts(challenge.id, true);
        throw new ApiError(429, "RATE_LIMITED", "Too many invalid reset attempts. Request a new code.");
      }
      const expected = await sha256Hex(`${challenge.email}:${parsed.data.code}`);
      if (!constantTimeEquals(challenge.codeHash, expected)) {
        await authV2Repo.incrementEmailOtpAttempts(challenge.id, challenge.attempts + 1 >= challenge.maxAttempts);
        throw new ApiError(401, "UNAUTHORIZED", "Invalid reset code.");
      }
      const consumed = await authV2Repo.consumeEmailOtpChallenge(challenge.id);
      if (!consumed) {
        throw new ApiError(401, "UNAUTHORIZED", "Reset code has already been used.");
      }
      const userRec = await authV2Repo.findUserById(challenge.userId);
      if (!userRec || !userRec.firebaseUid) {
        throw new ApiError(400, "VALIDATION_ERROR", "Password reset is not available for this account.");
      }
      // Check Firebase updatePassword() return value strictly — never silently mark DB changed (F1-2)!
      const updated = await fb.updatePassword({
        firebaseUid: userRec.firebaseUid,
        newPassword: parsed.data.newPassword,
      });
      if (!updated) {
        await authRepo.writeAuditLog({
          requestId: meta.requestId,
          actorUserId: userRec.userId,
          actorRole: null,
          action: "auth.password_reset.provider_failed",
          entityType: "user_profiles",
          entityId: userRec.userId,
          newState: { firebaseUid: userRec.firebaseUid },
          ipAddress: meta.ipAddress,
        });
        throw new ApiError(502, "INTERNAL_ERROR", "Identity provider failed to update password. Please try again.");
      }
      return authV2Repo.markPasswordChanged(userRec.userId, true, "Password reset completed via email OTP.", meta);
    });

    return okResponse(c, { reset: true, revokedSessions }, 200);
  });

  return router;
}
