import { ApiClientError, createApiClient } from "@ddr/api-client";
import type { AuthSessionUser, CollegeSlug } from "@ddr/contracts";
import { createContext, useCallback, useContext } from "react";
import { useAuth } from "@/hooks/use-auth";
import {
  evaluateAccountantAccess,
  type AccountantAccessDecision,
} from "@/lib/accountant-portal";
import { mobileConfig } from "@/lib/config";

export type AccountantApiClient = ReturnType<typeof createApiClient>;

export interface AccountantLiveVerificationValue {
  liveUser: AuthSessionUser | null;
  isLiveVerified: boolean;
  verifiedAtIso: string | null;
  verifying: boolean;
  verificationError: string | null;
  decision: AccountantAccessDecision;
  assignedCollege: CollegeSlug | null;
  reverifyNow: () => Promise<void>;
}

export const AccountantLiveVerificationContext =
  createContext<AccountantLiveVerificationValue | null>(null);

export function useAccountantLiveVerification(): AccountantLiveVerificationValue {
  const ctx = useContext(AccountantLiveVerificationContext);
  if (!ctx) {
    throw new Error("useAccountantLiveVerification must be used inside AccountantPortalGuard.");
  }
  return ctx;
}

export function extractAccountantError(
  err: unknown,
  fallback: string,
): {
  message: string;
  status?: number;
  isAuthError: boolean;
  isForbidden: boolean;
  isOffline: boolean;
  requestId?: string;
} {
  if (err instanceof ApiClientError) {
    return {
      message: err.message || fallback,
      status: err.status,
      isAuthError: err.status === 401,
      isForbidden: err.status === 403,
      isOffline: err.status >= 502 && err.status <= 504,
      requestId: err.requestId,
    };
  }
  if (err instanceof Error && err.name === "AbortError") {
    return {
      message: "Request timed out. Verify your connection and retry.",
      isAuthError: false,
      isForbidden: false,
      isOffline: true,
    };
  }
  return {
    message: "Unable to reach the campus API right now. Please check your connection and retry.",
    isAuthError: false,
    isForbidden: false,
    isOffline: true,
  };
}

/**
 * Authenticated API runner for Accountant Portal screens.
 * - Requires LIVE backend-confirmed `GET /api/v1/auth/me` verification (`isLiveVerified === true`).
 * - NEVER trusts cached local `workstationVerified` flags as proof.
 * - Uses existing `executeWithAuthRetry` (single-flight refresh + logout race safety).
 */
export function useAccountantApi() {
  const auth = useAuth();
  const verification = useAccountantLiveVerification();

  const runAccountantRequest = useCallback(
    async <T,>(
      fn: (client: AccountantApiClient) => Promise<T>,
      options?: { allowUnverifiedWorkstation?: boolean; allowMustChangePassword?: boolean },
    ): Promise<T> => {
      const baseUrl = mobileConfig.apiBaseUrl;
      if (!baseUrl) {
        throw new ApiClientError(
          "Backend API is not configured (set EXPO_PUBLIC_API_BASE_URL).",
          503,
          null,
          { code: "SERVICE_UNAVAILABLE" },
        );
      }

      const decision = evaluateAccountantAccess(
        verification.liveUser,
        verification.isLiveVerified,
      );
      const allowed =
        decision.state === "authorized" ||
        (options?.allowMustChangePassword && decision.state === "must_change_password") ||
        (options?.allowUnverifiedWorkstation && decision.state === "workstation_unverified");

      if (!allowed) {
        throw new ApiClientError(decision.reason, 403, null, { code: "FORBIDDEN" });
      }

      return auth.executeWithAuthRetry(async (accessToken) => {
        const client = createApiClient({
          baseUrl,
          timeoutMs: mobileConfig.apiTimeoutMs,
          getAuthToken: () => accessToken,
        });
        return fn(client);
      });
    },
    [auth, verification.isLiveVerified, verification.liveUser],
  );

  return {
    ...auth,
    ...verification,
    runAccountantRequest,
  };
}
