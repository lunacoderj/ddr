import { ApiClientError, createApiClient } from "@ddr/api-client";
import { useCallback } from "react";
import { useAuth } from "@/hooks/use-auth";
import { mobileConfig } from "@/lib/config";
import { canAccessPrincipalPortal } from "@/lib/principal-portal";

export type PrincipalApiClient = ReturnType<typeof createApiClient>;

export function extractPrincipalError(err: unknown, fallback: string): {
  message: string;
  status?: number;
  isAuthError: boolean;
  isForbidden: boolean;
  isConflict: boolean;
  isOffline: boolean;
  requestId?: string;
} {
  if (err instanceof ApiClientError) {
    return {
      message: err.message || fallback,
      status: err.status,
      isAuthError: err.status === 401,
      isForbidden: err.status === 403,
      isConflict: err.status === 409,
      isOffline: err.status >= 502 && err.status <= 504,
      requestId: err.requestId,
    };
  }
  if (err instanceof Error && err.name === "AbortError") {
    return {
      message:
        "Request timed out. The server has NOT confirmed this action — refresh before retrying.",
      isAuthError: false,
      isForbidden: false,
      isConflict: false,
      isOffline: true,
    };
  }
  return {
    message: "Unable to reach the campus API right now. Please check your connection and retry.",
    isAuthError: false,
    isForbidden: false,
    isConflict: false,
    isOffline: true,
  };
}

/**
 * Shared authenticated API runner for all Principal Portal screens.
 * - Uses existing `executeWithAuthRetry` (single-flight refresh + cross-account guard).
 * - Never grants or implies `super_admin` permissions.
 */
export function usePrincipalApi() {
  const auth = useAuth();
  const isPrincipal = canAccessPrincipalPortal(auth.user);

  const runPrincipalRequest = useCallback(
    async <T,>(fn: (client: PrincipalApiClient) => Promise<T>): Promise<T> => {
      const baseUrl = mobileConfig.apiBaseUrl;
      if (!baseUrl) {
        throw new ApiClientError(
          "Backend API is not configured (set EXPO_PUBLIC_API_BASE_URL).",
          503,
          null,
          { code: "SERVICE_UNAVAILABLE" },
        );
      }
      if (!auth.user || !canAccessPrincipalPortal(auth.user)) {
        throw new ApiClientError(
          "Active Principal session is required to access institutional oversight.",
          403,
          null,
          { code: "FORBIDDEN" },
        );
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
    [auth],
  );

  return {
    ...auth,
    isPrincipal,
    runPrincipalRequest,
  };
}
