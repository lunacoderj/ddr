import { ApiClientError, createApiClient } from "@ddr/api-client";
import type { AuthSessionUser } from "@ddr/contracts";
import { createContext, useCallback, useContext } from "react";
import { useAuth } from "@/hooks/use-auth";
import {
  evaluateSuperAdminAccess,
  type SuperAdminAccessDecision,
} from "@/lib/super-admin-portal";
import { mobileConfig } from "@/lib/config";

export type SuperAdminApiClient = ReturnType<typeof createApiClient>;

export interface SuperAdminLiveVerificationValue {
  liveUser: AuthSessionUser | null;
  isLiveVerified: boolean;
  verifiedAtIso: string | null;
  verifying: boolean;
  verificationError: string | null;
  decision: SuperAdminAccessDecision;
  reverifyNow: () => Promise<void>;
}

export const SuperAdminLiveVerificationContext =
  createContext<SuperAdminLiveVerificationValue | null>(null);

export function useSuperAdminLiveVerification(): SuperAdminLiveVerificationValue {
  const ctx = useContext(SuperAdminLiveVerificationContext);
  if (!ctx) {
    throw new Error("useSuperAdminLiveVerification must be used inside SuperAdminPortalGuard.");
  }
  return ctx;
}

export function extractSuperAdminError(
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
 * Authenticated API runner for Super Admin Phase 2 Oversight screens.
 * - Requires LIVE backend-confirmed `GET /api/v1/auth/me` verification.
 * - Uses existing `executeWithAuthRetry` (single-flight refresh + logout race safety).
 * - Super Admin is NOT gated by Accountant workstation verification.
 */
export function useSuperAdminApi() {
  const auth = useAuth();
  const verification = useSuperAdminLiveVerification();

  const runSuperAdminRequest = useCallback(
    async <T,>(fn: (client: SuperAdminApiClient) => Promise<T>): Promise<T> => {
      const baseUrl = mobileConfig.apiBaseUrl;
      if (!baseUrl) {
        throw new ApiClientError(
          "Backend API is not configured (set EXPO_PUBLIC_API_BASE_URL).",
          503,
          null,
          { code: "SERVICE_UNAVAILABLE" },
        );
      }

      const decision = evaluateSuperAdminAccess(
        verification.liveUser,
        verification.isLiveVerified,
      );
      if (decision.state !== "authorized") {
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

  const runPublicHealthRequest = useCallback(async () => {
    const baseUrl = mobileConfig.apiBaseUrl;
    if (!baseUrl) {
      throw new ApiClientError(
        "Backend API is not configured (set EXPO_PUBLIC_API_BASE_URL).",
        503,
        null,
        { code: "SERVICE_UNAVAILABLE" },
      );
    }
    const client = createApiClient({
      baseUrl,
      timeoutMs: mobileConfig.apiTimeoutMs,
    });
    return client.v1Health();
  }, []);

  return {
    ...auth,
    ...verification,
    runSuperAdminRequest,
    runPublicHealthRequest,
  };
}
