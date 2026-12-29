import { ApiClientError, createApiClient } from "@ddr/api-client";
import type {
  ActivationCompleteInput,
  ActivationStartInput,
  ActivationStartResponse,
  ActivationVerifyEmailInput,
  AuthSessionUser,
  AuthTokenResponse,
  PasswordLoginInput,
  PasswordResetConfirmInput,
  PasswordResetRequestInput,
} from "@ddr/contracts";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  createSessionManager,
  type AuthSessionApi,
  type SessionSnapshot,
  type SessionStatus,
  type StoredAuthSession,
} from "@/lib/auth-session";
import { mobileConfig } from "@/lib/config";
import { createPlatformSecureStorage } from "@/lib/secure-storage";

export type AuthActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; status?: number; isNetworkError?: boolean };

interface MobileAuthContextValue {
  user: AuthSessionUser | null;
  accessToken: string | null;
  sessionStatus: SessionStatus;
  sessionError: string | null;
  isRestoring: boolean;
  isRefreshing: boolean;
  apiClient: ReturnType<typeof createApiClient> | null;
  isBackendConfigured: boolean;
  restoreSession: () => Promise<SessionSnapshot>;
  refreshSession: () => Promise<StoredAuthSession | null>;
  executeWithAuthRetry: <T>(operation: (accessToken: string) => Promise<T>) => Promise<T>;
  clearSessionError: () => void;
  loginWithPassword: (input: PasswordLoginInput) => Promise<AuthActionResult<AuthTokenResponse>>;
  activationStart: (
    input: ActivationStartInput,
  ) => Promise<AuthActionResult<ActivationStartResponse>>;
  activationVerifyEmail: (
    input: ActivationVerifyEmailInput,
  ) => Promise<AuthActionResult<{ emailVerified: true }>>;
  activationComplete: (
    input: ActivationCompleteInput,
  ) => Promise<AuthActionResult<{ activated: true; message: string }>>;
  passwordResetRequest: (
    input: PasswordResetRequestInput,
  ) => Promise<
    AuthActionResult<{
      message: string;
      emailChallengeId: string;
      expiresAtIso: string;
      devPreviewCode?: string;
    }>
  >;
  passwordResetConfirm: (
    input: PasswordResetConfirmInput,
  ) => Promise<AuthActionResult<{ reset: true; revokedSessions: number }>>;
  logout: () => Promise<void>;
}

const MobileAuthContext = createContext<MobileAuthContextValue | null>(null);

const NOT_CONFIGURED_ERROR =
  "Backend authentication is not configured yet (set EXPO_PUBLIC_API_BASE_URL). No mock login is permitted.";

function isLikelyNetworkError(err: unknown): boolean {
  if (err instanceof ApiClientError) {
    return err.status >= 502 && err.status <= 504;
  }
  if (err instanceof Error) {
    return (
      err.name === "AbortError" ||
      err.name === "TypeError" ||
      /network|fetch|timeout|timed out|offline/i.test(err.message)
    );
  }
  return false;
}

/**
 * Formats user-facing errors without ever printing tokens, passwords, or OTP payloads.
 */
function wrapErr(err: unknown, fallback: string): AuthActionResult<never> {
  if (err instanceof ApiClientError) {
    return {
      ok: false,
      error: err.message || fallback,
      status: err.status,
      isNetworkError: err.status >= 502 && err.status <= 504,
    };
  }
  if (err instanceof Error && err.name === "AbortError") {
    return {
      ok: false,
      error: "Request timed out. Please check your connection and try again.",
      isNetworkError: true,
    };
  }
  if (isLikelyNetworkError(err)) {
    return {
      ok: false,
      error: "Unable to reach the campus API. Check your internet connection and retry.",
      isNetworkError: true,
    };
  }
  return { ok: false, error: fallback };
}

/**
 * Mobile Auth V2 session provider backed by `expo-secure-store` on Android/iOS
 * (in-memory only on web preview — zero localStorage/AsyncStorage secret persistence).
 *
 * Uses verified backend refresh-token rotation (`POST /api/v1/auth/refresh`) with
 * single-flight deduplication and logout race protection via `createSessionManager`.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const baseClient = useMemo(() => {
    if (!mobileConfig.apiBaseUrl) return null;
    return createApiClient({
      baseUrl: mobileConfig.apiBaseUrl,
      timeoutMs: mobileConfig.apiTimeoutMs,
    });
  }, []);

  const manager = useMemo(() => {
    const storage = createPlatformSecureStorage();
    const baseUrl = mobileConfig.apiBaseUrl;
    const timeoutMs = mobileConfig.apiTimeoutMs;

    const sessionApi: AuthSessionApi | null =
      baseClient && baseUrl
        ? {
            refresh: async (refreshToken) => {
              const res = await baseClient.authRefresh({ refreshToken });
              return res.data;
            },
            fetchMe: async (accessToken) => {
              const scoped = createApiClient({
                baseUrl,
                timeoutMs,
                getAuthToken: () => accessToken,
              });
              const res = await scoped.authMe();
              return res.data;
            },
            logout: async (accessToken) => {
              const scoped = createApiClient({
                baseUrl,
                timeoutMs,
                getAuthToken: () => accessToken,
              });
              await scoped.authLogout();
            },
          }
        : null;

    return createSessionManager({
      storage,
      api: sessionApi,
    });
  }, [baseClient]);

  const [snapshot, setSnapshot] = useState<SessionSnapshot>(() => manager.getSnapshot());

  useEffect(() => {
    const unsubscribe = manager.subscribe(setSnapshot);
    setSnapshot(manager.getSnapshot());
    void manager.restoreSession();
    return unsubscribe;
  }, [manager]);

  const authenticatedClient = useMemo(() => {
    if (!mobileConfig.apiBaseUrl) return null;
    return createApiClient({
      baseUrl: mobileConfig.apiBaseUrl,
      timeoutMs: mobileConfig.apiTimeoutMs,
      getAuthToken: () => manager.getValidAccessToken(),
    });
  }, [manager]);

  const loginWithPassword = useCallback(
    async (input: PasswordLoginInput): Promise<AuthActionResult<AuthTokenResponse>> => {
      if (!baseClient) return { ok: false, error: NOT_CONFIGURED_ERROR };
      try {
        const res = await baseClient.authV2Login({ ...input, platform: "android" });
        await manager.saveSession(res.data);
        return { ok: true, data: res.data };
      } catch (err) {
        return wrapErr(err, "Unable to sign in right now.");
      }
    },
    [baseClient, manager],
  );

  const activationStart = useCallback(
    async (input: ActivationStartInput): Promise<AuthActionResult<ActivationStartResponse>> => {
      if (!baseClient) return { ok: false, error: NOT_CONFIGURED_ERROR };
      try {
        const res = await baseClient.authV2ActivateStart(input);
        return { ok: true, data: res.data };
      } catch (err) {
        return wrapErr(err, "Unable to start account activation.");
      }
    },
    [baseClient],
  );

  const activationVerifyEmail = useCallback(
    async (
      input: ActivationVerifyEmailInput,
    ): Promise<AuthActionResult<{ emailVerified: true }>> => {
      if (!baseClient) return { ok: false, error: NOT_CONFIGURED_ERROR };
      try {
        const res = await baseClient.authV2ActivateVerifyEmail(input);
        return { ok: true, data: res.data };
      } catch (err) {
        return wrapErr(err, "Unable to verify email code.");
      }
    },
    [baseClient],
  );

  const activationComplete = useCallback(
    async (
      input: ActivationCompleteInput,
    ): Promise<AuthActionResult<{ activated: true; message: string }>> => {
      if (!baseClient) return { ok: false, error: NOT_CONFIGURED_ERROR };
      try {
        const res = await baseClient.authV2ActivateComplete(input);
        return { ok: true, data: res.data };
      } catch (err) {
        return wrapErr(err, "Unable to complete account activation.");
      }
    },
    [baseClient],
  );

  const passwordResetRequest = useCallback(
    async (input: PasswordResetRequestInput) => {
      if (!baseClient) return { ok: false as const, error: NOT_CONFIGURED_ERROR };
      try {
        const res = await baseClient.authV2PasswordResetRequest(input);
        return { ok: true as const, data: res.data };
      } catch (err) {
        return wrapErr(err, "Unable to request password reset.");
      }
    },
    [baseClient],
  );

  const passwordResetConfirm = useCallback(
    async (input: PasswordResetConfirmInput) => {
      if (!baseClient) return { ok: false as const, error: NOT_CONFIGURED_ERROR };
      try {
        const res = await baseClient.authV2PasswordResetConfirm(input);
        // Server revokes all active sessions on password reset; clear local secure storage too.
        await manager.logout();
        return { ok: true as const, data: res.data };
      } catch (err) {
        return wrapErr(err, "Unable to reset password.");
      }
    },
    [baseClient, manager],
  );

  const restoreSession = useCallback(() => manager.restoreSession(), [manager]);
  const refreshSession = useCallback(() => manager.refreshSession(), [manager]);
  const executeWithAuthRetry = useCallback(
    <T,>(operation: (accessToken: string) => Promise<T>) =>
      manager.executeWithAuthRetry(operation),
    [manager],
  );
  const clearSessionError = useCallback(() => manager.clearError(), [manager]);
  const logout = useCallback(() => manager.logout(), [manager]);

  const isRestoring = snapshot.status === "idle" || snapshot.status === "restoring";

  return (
    <MobileAuthContext.Provider
      value={{
        user: snapshot.session?.user ?? null,
        accessToken: snapshot.session?.accessToken ?? null,
        sessionStatus: snapshot.status,
        sessionError: snapshot.errorMessage,
        isRestoring,
        isRefreshing: snapshot.isRefreshing,
        apiClient: authenticatedClient,
        isBackendConfigured: mobileConfig.isBackendConfigured,
        restoreSession,
        refreshSession,
        executeWithAuthRetry,
        clearSessionError,
        loginWithPassword,
        activationStart,
        activationVerifyEmail,
        activationComplete,
        passwordResetRequest,
        passwordResetConfirm,
        logout,
      }}
    >
      {children}
    </MobileAuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(MobileAuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider.");
  return ctx;
}
