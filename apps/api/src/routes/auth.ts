import { Hono } from "hono";
import {
  AccountRecoveryRequestSchema,
  RefreshSessionSchema,
  RequestOtpSchema,
  VerifyOtpSchema,
  normalizeIndianPhoneE164,
  type RequestOtpResponse,
} from "@ddr/contracts";
import { isHostedEnvironment } from "../adapters/index.ts";
import type { RateLimitProvider } from "../adapters/types.ts";
import { loadServerEnv, type WorkerBindings } from "../config/env.ts";
import { createRequireAuth, type AuthVariables } from "../middleware/auth.ts";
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

export interface AuthRouterOptions {
  databaseService: DatabaseService;
  resolveRateLimiter: (env: Record<string, unknown>) => RateLimitProvider;
}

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

export function createAuthRouter(options: AuthRouterOptions) {
  const router = new Hono<{ Bindings: WorkerBindings; Variables: AuthVariables }>();
  const requireAuth = createRequireAuth(options.databaseService);

  const otpRequestLimit = createRateLimitMiddleware({
    keyPrefix: "otp_req",
    limit: 10,
    windowSeconds: 600,
    resolveProvider: options.resolveRateLimiter,
  });

  const otpVerifyLimit = createRateLimitMiddleware({
    keyPrefix: "otp_ver",
    limit: 15,
    windowSeconds: 600,
    resolveProvider: options.resolveRateLimiter,
  });

  const refreshLimit = createRateLimitMiddleware({
    keyPrefix: "auth_refresh",
    limit: 30,
    windowSeconds: 600,
    resolveProvider: options.resolveRateLimiter,
  });

  // POST /api/v1/auth/otp/request
  router.post("/otp/request", otpRequestLimit, async (c) => {
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    }

    const parsed = RequestOtpSchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(
        c,
        400,
        "VALIDATION_ERROR",
        "Please check the login fields.",
        fieldErrors(parsed.error),
      );
    }

    const env = loadServerEnv(c.env ?? {});
    const isHosted = isHostedEnvironment(env);

    // Disable legacy SMS OTP completely in staging & production (M-1)
    if (isHosted || env.OTP_PROVIDER === "dlt_sms") {
      throw new ApiError(
        503,
        "SERVICE_UNAVAILABLE",
        "Legacy SMS OTP login is disabled in hosted environments. Use username/email password authentication.",
      );
    }

    const phoneE164 = normalizeIndianPhoneE164(parsed.data.phone);
    if (!phoneE164) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid Indian mobile number.", {
        phone: "Enter a valid 10-digit Indian mobile number.",
      });
    }

    const meta = {
      requestId: c.get("requestId"),
      ipAddress: getClientIp(c.req.raw.headers),
      userAgent: c.req.header("user-agent") ?? null,
    };

    const result = await withRepos(options.databaseService, env, c.env ?? {}, async ({ authRepo }) => {
      // Enforce per-phone OTP resend cooldown
      const latestResendAt = await authRepo.findLatestOtpResendAt(phoneE164);
      if (latestResendAt && latestResendAt.getTime() > Date.now()) {
        const retrySec = Math.max(1, Math.ceil((latestResendAt.getTime() - Date.now()) / 1000));
        c.header("Retry-After", String(retrySec));
        throw new ApiError(
          429,
          "RATE_LIMITED",
          `Please wait ${retrySec} seconds before requesting another verification code.`,
        );
      }

      let matchedUser: { userId: string; accountStatus: string } | null = null;
      let identifierHint: string | null = null;

      if (parsed.data.loginType === "student") {
        identifierHint = parsed.data.identifier.trim();
        matchedUser = await authRepo.findStudentByIdentifierAndPhone(identifierHint, phoneE164);
      } else {
        matchedUser = await authRepo.findStaffByPhone(phoneE164);
      }

      if (!matchedUser) {
        await authRepo.writeAuditLog({
          requestId: meta.requestId,
          actorUserId: null,
          actorRole: null,
          action: "auth.otp.request_rejected",
          entityType: "otp_challenges",
          newState: { loginType: parsed.data.loginType, reason: "identity_mismatch_or_missing" },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });
        throw new ApiError(
          401,
          "UNAUTHORIZED",
          parsed.data.loginType === "student"
            ? "Admission/roll number and registered mobile number do not match an active student record."
            : "No active staff account matches this registered mobile number.",
        );
      }

      if (matchedUser.accountStatus !== "active") {
        await authRepo.writeAuditLog({
          requestId: meta.requestId,
          actorUserId: matchedUser.userId,
          actorRole: null,
          action: "auth.otp.request_blocked_inactive",
          entityType: "user_profiles",
          entityId: matchedUser.userId,
          newState: { accountStatus: matchedUser.accountStatus },
          ipAddress: meta.ipAddress,
        });
        throw new ApiError(
          403,
          "FORBIDDEN",
          "This account is not active. Please contact your institution administrator.",
        );
      }

      const code = generateNumericOtp();
      const ttlSeconds = env.DEV_OTP_TTL_SECONDS ?? OTP_DEFAULT_TTL_SECONDS;
      const now = Date.now();
      const expiresAt = new Date(now + ttlSeconds * 1000);
      const resendAvailableAt = new Date(now + OTP_RESEND_COOLDOWN_SECONDS * 1000);
      const codeHash = await sha256Hex(`${phoneE164}:${code}`);

      const challenge = await authRepo.createOtpChallenge({
        userId: matchedUser.userId,
        phoneE164,
        identifierHint,
        purpose: "login",
        provider: "dev_simulator",
        codeHash,
        maxAttempts: 5,
        resendAvailableAt,
        expiresAt,
        meta,
      });

      await authRepo.writeAuditLog({
        requestId: meta.requestId,
        actorUserId: matchedUser.userId,
        actorRole: null,
        action: "auth.otp.requested",
        entityType: "otp_challenges",
        entityId: challenge.id,
        newState: { loginType: parsed.data.loginType, provider: "dev_simulator" },
        ipAddress: meta.ipAddress,
      });

      const responsePayload: RequestOtpResponse = {
        challengeId: challenge.id,
        expiresAtIso: challenge.expiresAt.toISOString(),
        resendAvailableAtIso: challenge.resendAvailableAt.toISOString(),
        provider: "dev_simulator",
        message:
          "Development-only OTP generated (no real SMS sent). Enter the 6-digit code to verify.",
        ...(isHosted ? {} : { devPreviewCode: code }),
      };

      return responsePayload;
    });

    return okResponse(c, result, 200);
  });

  // POST /api/v1/auth/otp/verify
  router.post("/otp/verify", otpVerifyLimit, async (c) => {
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    }

    const parsed = VerifyOtpSchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(
        c,
        400,
        "VALIDATION_ERROR",
        "Please check the verification code.",
        fieldErrors(parsed.error),
      );
    }

    const env = loadServerEnv(c.env ?? {});
    const isHosted = isHostedEnvironment(env);

    // Disable legacy SMS OTP verification completely in staging & production (M-1)
    if (isHosted || env.OTP_PROVIDER === "dlt_sms") {
      throw new ApiError(
        503,
        "SERVICE_UNAVAILABLE",
        "Legacy SMS OTP login is disabled in hosted environments. Use username/email password authentication.",
      );
    }
    const meta = {
      requestId: c.get("requestId"),
      ipAddress: getClientIp(c.req.raw.headers),
      userAgent: c.req.header("user-agent") ?? null,
    };

    const result = await withRepos(options.databaseService, env, c.env ?? {}, async ({ authRepo }) => {
      const challenge = await authRepo.getOtpChallengeById(parsed.data.challengeId);
      if (!challenge || challenge.consumedAt || challenge.invalidatedAt || !challenge.userId) {
        throw new ApiError(401, "UNAUTHORIZED", "Verification challenge is invalid or already used.");
      }

      if (challenge.expiresAt.getTime() <= Date.now()) {
        await authRepo.incrementOtpAttempts(challenge.id, true);
        throw new ApiError(401, "UNAUTHORIZED", "Verification code has expired. Please request a new code.");
      }

      if (challenge.attempts >= challenge.maxAttempts) {
        await authRepo.incrementOtpAttempts(challenge.id, true);
        throw new ApiError(429, "RATE_LIMITED", "Too many invalid attempts. Please request a new code.");
      }

      const providedHash = await sha256Hex(`${challenge.phoneE164}:${parsed.data.code}`);
      if (!constantTimeEquals(challenge.codeHash, providedHash)) {
        const nextInvalidate = challenge.attempts + 1 >= challenge.maxAttempts;
        await authRepo.incrementOtpAttempts(challenge.id, nextInvalidate);
        await authRepo.writeAuditLog({
          requestId: meta.requestId,
          actorUserId: challenge.userId,
          actorRole: null,
          action: "auth.otp.verify_failed",
          entityType: "otp_challenges",
          entityId: challenge.id,
          newState: { attempt: challenge.attempts + 1, invalidated: nextInvalidate },
          ipAddress: meta.ipAddress,
        });
        throw new ApiError(401, "UNAUTHORIZED", "Invalid verification code.");
      }

      const consumed = await authRepo.consumeOtpChallenge(challenge.id);
      if (!consumed) {
        throw new ApiError(401, "UNAUTHORIZED", "Verification code has already been used.");
      }

      let workstationVerified = false;
      let workstationId: string | null = null;
      if (parsed.data.workstationToken) {
        const tokenHash = await sha256Hex(parsed.data.workstationToken);
        const ws = await authRepo.verifyWorkstationTokenHash(challenge.userId, tokenHash);
        if (!ws) {
          throw new ApiError(
            403,
            "FORBIDDEN",
            "Registered workstation credential is invalid or revoked.",
          );
        }
        workstationVerified = true;
        workstationId = ws.workstationId;
      }

      const user = await authRepo.resolveUserIdentity(challenge.userId, {
        workstationVerified,
        workstationId,
      });
      if (!user) {
        throw new ApiError(403, "FORBIDDEN", "No valid institutional role assigned to this account.");
      }
      if (user.accountStatus !== "active") {
        throw new ApiError(403, "FORBIDDEN", "This account is not active.");
      }
      // Never allow non-simulator SMS OTP to bypass accountant workstation verification (M-1).
      // (Hosted environments are already unconditionally blocked with 503 above; local dev_simulator
      // retains unverified-session RBAC testing while sensitive fee endpoints enforce workstationVerified=true.)
      if (env.OTP_PROVIDER !== "dev_simulator" && user.roles.includes("accountant") && !workstationVerified) {
        throw new ApiError(
          403,
          "FORBIDDEN",
          "Accountant authentication requires a verified institutional workstation.",
        );
      }

      let deviceRegistrationId: string | null = null;
      if (parsed.data.deviceFingerprint) {
        const fpHash = await sha256Hex(parsed.data.deviceFingerprint);
        const deviceReg = await authRepo.upsertDeviceRegistration({
          userId: user.userId,
          fingerprintHash: fpHash,
          deviceLabel: parsed.data.deviceLabel ?? null,
          platform: parsed.data.platform ?? null,
          roles: user.roles,
        });
        deviceRegistrationId = deviceReg.deviceRegistrationId;
      }

      const accessToken = randomOpaqueToken(32);
      const refreshToken = randomOpaqueToken(32);
      const now = Date.now();
      const expiresAt = new Date(now + SESSION_TTL_SECONDS * 1000);
      const refreshExpiresAt = new Date(now + REFRESH_TTL_SECONDS * 1000);

      const { sessionId } = await authRepo.createSession({
        userId: user.userId,
        roleSnapshot: user.primaryRole,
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
        actorUserId: user.userId,
        actorRole: user.primaryRole,
        action: "auth.login.succeeded",
        entityType: "auth_sessions",
        entityId: sessionId,
        newState: {
          primaryRole: user.primaryRole,
          workstationVerified,
          platform: parsed.data.platform ?? "api",
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return {
        accessToken,
        refreshToken,
        expiresAtIso: expiresAt.toISOString(),
        refreshExpiresAtIso: refreshExpiresAt.toISOString(),
        user,
      };
    });

    return okResponse(c, result, 200);
  });

  // POST /api/v1/auth/refresh — rate limited (M-2)
  router.post("/refresh", refreshLimit, async (c) => {
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    }

    const parsed = RefreshSessionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid refresh token.", fieldErrors(parsed.error));
    }

    const env = loadServerEnv(c.env ?? {});
    const result = await withRepos(options.databaseService, env, c.env ?? {}, async ({ authRepo }) => {
      const currentRefreshHash = await sha256Hex(parsed.data.refreshToken);
      const newAccessToken = randomOpaqueToken(32);
      const newRefreshToken = randomOpaqueToken(32);
      const now = Date.now();
      const newExpiresAt = new Date(now + SESSION_TTL_SECONDS * 1000);
      const newRefreshExpiresAt = new Date(now + REFRESH_TTL_SECONDS * 1000);

      const rotated = await authRepo.rotateSessionByRefreshHash({
        currentRefreshHash,
        newAccessTokenHash: await sha256Hex(newAccessToken),
        newRefreshTokenHash: await sha256Hex(newRefreshToken),
        newExpiresAt,
        newRefreshExpiresAt,
      });
      if (!rotated) {
        throw new ApiError(401, "UNAUTHORIZED", "Refresh token is invalid, expired, or revoked.");
      }

      const user = await authRepo.resolveUserIdentity(rotated.userId, {
        workstationVerified: rotated.workstationVerified,
        workstationId: rotated.workstationId,
      });
      if (!user || user.accountStatus !== "active") {
        await authRepo.revokeSessionById(
          rotated.sessionId,
          null,
          "Account no longer active during token refresh",
          { requestId: c.get("requestId"), ipAddress: getClientIp(c.req.raw.headers) },
        );
        throw new ApiError(403, "FORBIDDEN", "Account is no longer active.");
      }

      return {
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
        expiresAtIso: newExpiresAt.toISOString(),
        refreshExpiresAtIso: newRefreshExpiresAt.toISOString(),
        user,
      };
    });

    return okResponse(c, result, 200);
  });

  // POST /api/v1/auth/logout
  router.post("/logout", requireAuth, async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const user = c.get("authUser");
    const sessionId = c.get("authSessionId");

    await withRepos(options.databaseService, env, c.env ?? {}, async ({ authRepo }) => {
      await authRepo.revokeSessionById(sessionId, user.userId, "User logged out", {
        requestId: c.get("requestId"),
        ipAddress: getClientIp(c.req.raw.headers),
        userAgent: c.req.header("user-agent") ?? null,
      });
    });

    return okResponse(c, { loggedOut: true as const }, 200);
  });

  // GET /api/v1/auth/me
  router.get("/me", requireAuth, async (c) => {
    return okResponse(c, c.get("authUser"), 200);
  });

  // POST /api/v1/auth/recovery/request
  router.post("/recovery/request", otpRequestLimit, async (c) => {
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    }

    const parsed = AccountRecoveryRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(
        c,
        400,
        "VALIDATION_ERROR",
        "Please check the account recovery details.",
        fieldErrors(parsed.error),
      );
    }

    const env = loadServerEnv(c.env ?? {});
    if (isHostedEnvironment(env) || env.OTP_PROVIDER === "dlt_sms") {
      throw new ApiError(
        503,
        "SERVICE_UNAVAILABLE",
        "Legacy SMS recovery is disabled in hosted environments. Use verified email password recovery.",
      );
    }

    const phoneE164 = normalizeIndianPhoneE164(parsed.data.phone)!;
    const payload = await withRepos(options.databaseService, env, c.env ?? {}, async ({ authRepo }) => {
      const code = generateNumericOtp();
      const expiresAt = new Date(Date.now() + OTP_DEFAULT_TTL_SECONDS * 1000);
      const resendAvailableAt = new Date(Date.now() + OTP_RESEND_COOLDOWN_SECONDS * 1000);

      const userMatch = parsed.data.identifier
        ? await authRepo.findStudentByIdentifierAndPhone(parsed.data.identifier, phoneE164)
        : await authRepo.findStaffByPhone(phoneE164);

      const challenge = await authRepo.createOtpChallenge({
        userId: userMatch?.userId ?? null,
        phoneE164,
        identifierHint: parsed.data.identifier ?? null,
        purpose: "account_recovery",
        provider: "dev_simulator",
        codeHash: await sha256Hex(`${phoneE164}:${code}`),
        maxAttempts: 5,
        resendAvailableAt,
        expiresAt,
        meta: { requestId: c.get("requestId"), ipAddress: getClientIp(c.req.raw.headers) },
      });

      await authRepo.writeAuditLog({
        requestId: c.get("requestId"),
        actorUserId: userMatch?.userId ?? null,
        actorRole: null,
        action: "auth.recovery.requested",
        entityType: "otp_challenges",
        entityId: challenge.id,
        newState: { matched: Boolean(userMatch) },
        ipAddress: getClientIp(c.req.raw.headers),
      });

      const res: RequestOtpResponse = {
        challengeId: challenge.id,
        expiresAtIso: expiresAt.toISOString(),
        resendAvailableAtIso: resendAvailableAt.toISOString(),
        provider: "dev_simulator",
        message: "If an active account matches, recovery verification instructions have been prepared (dev-only).",
        ...(userMatch ? { devPreviewCode: code } : {}),
      };
      return res;
    });

    return okResponse(c, payload, 200);
  });

  return router;
}
