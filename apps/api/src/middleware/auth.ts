import type { MiddlewareHandler } from "hono";
import type { AuthSessionUser, CollegeSlug, UserRole } from "@ddr/contracts";
import { loadServerEnv, type WorkerBindings } from "../config/env.ts";
import { extractBearerToken, sha256Hex } from "../services/auth-crypto.ts";
import { withRepos, type DatabaseService } from "../services/database.ts";
import { errorResponse } from "./error-handler.ts";
import type { RequestVariables } from "./request-id.ts";

export interface AuthVariables extends RequestVariables {
  authUser: AuthSessionUser;
  authSessionId: string;
}

/**
 * Centralized authentication middleware.
 * - Verifies Bearer session token against hashed `auth_sessions` rows.
 * - Re-resolves live role, account status, college & teaching assignments from DB.
 * - NEVER trusts client-supplied role headers, body fields, or Supabase user_metadata.
 */
export function createRequireAuth(
  databaseService: DatabaseService,
): MiddlewareHandler<{ Bindings: WorkerBindings; Variables: AuthVariables }> {
  return async (c, next) => {
    const rawToken = extractBearerToken(c.req.header("authorization"));
    if (!rawToken) {
      return errorResponse(c, 401, "UNAUTHORIZED", "Authentication required.");
    }

    const tokenHash = await sha256Hex(rawToken);
    const env = loadServerEnv(c.env ?? {});

    const resolved = await withRepos(databaseService, env, c.env ?? {}, async ({ authRepo }) => {
      const session = await authRepo.findActiveSessionByAccessHash(tokenHash);
      if (!session) return null;

      const user = await authRepo.resolveUserIdentity(session.userId, {
        workstationVerified: session.workstationVerified,
        workstationId: session.workstationId,
      });
      if (!user) return null;

      return { sessionId: session.sessionId, user };
    });

    if (!resolved) {
      return errorResponse(c, 401, "UNAUTHORIZED", "Invalid, expired, or revoked session.");
    }

    if (resolved.user.accountStatus !== "active") {
      return errorResponse(
        c,
        403,
        "FORBIDDEN",
        "Account is not active. Please contact the institution administrator.",
      );
    }

    // Server-side enforcement of temporary password change (M-3) — never trusts client flag!
    if (
      resolved.user.mustChangePassword === true &&
      !MUST_CHANGE_PASSWORD_ALLOWED_PATHS.has(c.req.path)
    ) {
      return errorResponse(
        c,
        403,
        "FORBIDDEN",
        "Password change required before accessing institutional resources.",
      );
    }

    c.set("authUser", resolved.user);
    c.set("authSessionId", resolved.sessionId);
    await next();
  };
}

const MUST_CHANGE_PASSWORD_ALLOWED_PATHS = new Set([
  "/api/v1/auth/me",
  "/api/v1/auth/logout",
  "/api/v1/auth/v2/accountant/change-password",
  "/api/v1/auth/v2/accountant/workstation/register",
]);

/**
 * Role authorization guard (deny-by-default).
 * Must run AFTER `createRequireAuth`.
 */
export function requireRoles(
  ...allowedRoles: UserRole[]
): MiddlewareHandler<{ Bindings: WorkerBindings; Variables: AuthVariables }> {
  return async (c, next) => {
    const user = c.get("authUser");
    if (!user) {
      return errorResponse(c, 401, "UNAUTHORIZED", "Authentication required.");
    }
    const allowed = user.roles.some((r) => allowedRoles.includes(r));
    if (!allowed) {
      return errorResponse(
        c,
        403,
        "FORBIDDEN",
        "You do not have permission to access this resource.",
      );
    }
    await next();
  };
}

export function canAccessCollege(user: AuthSessionUser, collegeSlug: CollegeSlug): boolean {
  if (user.roles.includes("super_admin") || user.roles.includes("principal")) {
    return true;
  }
  return user.collegeSlugs.includes(collegeSlug);
}
