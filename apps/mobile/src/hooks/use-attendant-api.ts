import { ApiClientError, createApiClient } from "@ddr/api-client";
import { useCallback } from "react";
import { useAuth } from "@/hooks/use-auth";
import { canAccessAttendantPortal } from "@/lib/attendant-portal";
import { mobileConfig } from "@/lib/config";

export type AttendantApiClient = ReturnType<typeof createApiClient>;

export function extractAttendantError(err: unknown, fallback: string): {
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
      message: "Request timed out. Your changes have NOT been confirmed by the server — please check your connection and retry.",
      isAuthError: false,
      isForbidden: false,
      isConflict: false,
      isOffline: true,
    };
  }
  return {
    message: "Unable to reach the campus API right now. Your changes have NOT been confirmed saved.",
    isAuthError: false,
    isForbidden: false,
    isConflict: false,
    isOffline: true,
  };
}

/**
 * Shared authenticated API runner for all Attendant Portal screens.
 * - Uses existing `executeWithAuthRetry` (single-flight refresh + cross-account guard).
 * - Never sends client-selected college IDs as authorization.
 */
export function useAttendantApi() {
  const auth = useAuth();
  const isAttendant = canAccessAttendantPortal(auth.user);

  const runAttendantRequest = useCallback(
    async <T,>(fn: (client: AttendantApiClient) => Promise<T>): Promise<T> => {
      const baseUrl = mobileConfig.apiBaseUrl;
      if (!baseUrl) {
        throw new ApiClientError(
          "Backend API is not configured (set EXPO_PUBLIC_API_BASE_URL).",
          503,
          null,
          { code: "SERVICE_UNAVAILABLE" },
        );
      }
      if (!auth.user || !canAccessAttendantPortal(auth.user)) {
        throw new ApiClientError(
          "Active attendant session with an assigned college is required.",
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
    isAttendant,
    runAttendantRequest,
  };
}
