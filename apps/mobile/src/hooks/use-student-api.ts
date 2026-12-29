import { ApiClientError, createApiClient } from "@ddr/api-client";
import { useCallback } from "react";
import { useAuth } from "@/hooks/use-auth";
import { mobileConfig } from "@/lib/config";
import { canAccessStudentPortal } from "@/lib/student-portal";

export type StudentApiClient = ReturnType<typeof createApiClient>;

export function extractStudentError(err: unknown, fallback: string): {
  message: string;
  isAuthError: boolean;
  isForbidden: boolean;
  isOffline: boolean;
  requestId?: string;
} {
  if (err instanceof ApiClientError) {
    return {
      message: err.message || fallback,
      isAuthError: err.status === 401,
      isForbidden: err.status === 403,
      isOffline: err.status >= 502 && err.status <= 504,
      requestId: err.requestId,
    };
  }
  if (err instanceof Error && err.name === "AbortError") {
    return {
      message: "Request timed out. Please check your connection and retry.",
      isAuthError: false,
      isForbidden: false,
      isOffline: true,
    };
  }
  return {
    message: "Unable to reach the campus API right now. Check your connection and retry.",
    isAuthError: false,
    isForbidden: false,
    isOffline: true,
  };
}

/**
 * Shared authenticated API runner for all Student Portal screens.
 * - Uses existing `executeWithAuthRetry` (single-flight token refresh + cross-account guard).
 * - Creates a scoped `@ddr/api-client` per token to eliminate recursive `getAuthToken` calls.
 * - Never sends client-selected student IDs or role overrides.
 */
export function useStudentApi() {
  const auth = useAuth();
  const isStudent = canAccessStudentPortal(auth.user);

  const runStudentRequest = useCallback(
    async <T,>(fn: (client: StudentApiClient) => Promise<T>): Promise<T> => {
      const baseUrl = mobileConfig.apiBaseUrl;
      if (!baseUrl) {
        throw new ApiClientError(
          "Backend API is not configured (set EXPO_PUBLIC_API_BASE_URL).",
          503,
          null,
          { code: "SERVICE_UNAVAILABLE" },
        );
      }
      if (!auth.user || !canAccessStudentPortal(auth.user)) {
        throw new ApiClientError(
          "Active student session required to access this data.",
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
    isStudent,
    runStudentRequest,
  };
}
