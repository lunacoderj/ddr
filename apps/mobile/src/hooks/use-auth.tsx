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
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { mobileConfig } from "@/lib/config";

interface SessionState {
  accessToken: string;
  refreshToken: string;
  expiresAtIso: string;
  refreshExpiresAtIso: string;
  user: AuthSessionUser;
}

type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string };

interface MobileAuthContextValue {
  user: AuthSessionUser | null;
  accessToken: string | null;
  apiClient: ReturnType<typeof createApiClient> | null;
  isBackendConfigured: boolean;
  loginWithPassword: (input: PasswordLoginInput) => Promise<ActionResult<AuthTokenResponse>>;
  activationStart: (input: ActivationStartInput) => Promise<ActionResult<ActivationStartResponse>>;
  activationVerifyEmail: (
    input: ActivationVerifyEmailInput,
  ) => Promise<ActionResult<{ emailVerified: true }>>;
  activationComplete: (
    input: ActivationCompleteInput,
  ) => Promise<ActionResult<{ activated: true; message: string }>>;
  passwordResetRequest: (
    input: PasswordResetRequestInput,
  ) => Promise<
    ActionResult<{
      message: string;
      emailChallengeId: string;
      expiresAtIso: string;
      devPreviewCode?: string;
    }>
  >;
  passwordResetConfirm: (
    input: PasswordResetConfirmInput,
  ) => Promise<ActionResult<{ reset: true; revokedSessions: number }>>;
  logout: () => Promise<void>;
}

const MobileAuthContext = createContext<MobileAuthContextValue | null>(null);

function wrapErr(err: unknown, fallback: string) {
  if (err instanceof ApiClientError) {
    return { ok: false as const, error: err.message };
  }
  return { ok: false as const, error: fallback };
}

/**
 * Mobile auth session provider (Expo Go compatible — zero extra native deps).
 * Strictly in-memory session storage (zero AsyncStorage secret persistence).
 * Migrate token storage to `expo-secure-store` (Android Keystore) before production APK builds.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionState | null>(null);

  const client = useMemo(() => {
    if (!mobileConfig.apiBaseUrl) return null;
    return createApiClient({
      baseUrl: mobileConfig.apiBaseUrl,
      timeoutMs: mobileConfig.apiTimeoutMs,
      getAuthToken: () => session?.accessToken ?? null,
    });
  }, [session?.accessToken]);

  const notConfigured =
    "Backend authentication is not configured yet (set EXPO_PUBLIC_API_BASE_URL). No mock login is permitted.";

  const loginWithPassword = useCallback(
    async (input: PasswordLoginInput) => {
      if (!client) return { ok: false as const, error: notConfigured };
      try {
        const res = await client.authV2Login({ ...input, platform: "android" });
        setSession({
          accessToken: res.data.accessToken,
          refreshToken: res.data.refreshToken,
          expiresAtIso: res.data.expiresAtIso,
          refreshExpiresAtIso: res.data.refreshExpiresAtIso,
          user: res.data.user,
        });
        return { ok: true as const, data: res.data };
      } catch (err) {
        return wrapErr(err, "Unable to sign in right now.");
      }
    },
    [client],
  );

  const activationStart = useCallback(
    async (input: ActivationStartInput) => {
      if (!client) return { ok: false as const, error: notConfigured };
      try {
        const res = await client.authV2ActivateStart(input);
        return { ok: true as const, data: res.data };
      } catch (err) {
        return wrapErr(err, "Unable to start account activation.");
      }
    },
    [client],
  );

  const activationVerifyEmail = useCallback(
    async (input: ActivationVerifyEmailInput) => {
      if (!client) return { ok: false as const, error: notConfigured };
      try {
        const res = await client.authV2ActivateVerifyEmail(input);
        return { ok: true as const, data: res.data };
      } catch (err) {
        return wrapErr(err, "Unable to verify email code.");
      }
    },
    [client],
  );

  const activationComplete = useCallback(
    async (input: ActivationCompleteInput) => {
      if (!client) return { ok: false as const, error: notConfigured };
      try {
        const res = await client.authV2ActivateComplete(input);
        return { ok: true as const, data: res.data };
      } catch (err) {
        return wrapErr(err, "Unable to complete account activation.");
      }
    },
    [client],
  );

  const passwordResetRequest = useCallback(
    async (input: PasswordResetRequestInput) => {
      if (!client) return { ok: false as const, error: notConfigured };
      try {
        const res = await client.authV2PasswordResetRequest(input);
        return { ok: true as const, data: res.data };
      } catch (err) {
        return wrapErr(err, "Unable to request password reset.");
      }
    },
    [client],
  );

  const passwordResetConfirm = useCallback(
    async (input: PasswordResetConfirmInput) => {
      if (!client) return { ok: false as const, error: notConfigured };
      try {
        const res = await client.authV2PasswordResetConfirm(input);
        return { ok: true as const, data: res.data };
      } catch (err) {
        return wrapErr(err, "Unable to reset password.");
      }
    },
    [client],
  );

  const logout = useCallback(async () => {
    if (client && session?.accessToken) {
      await client.authLogout().catch(() => {});
    }
    setSession(null);
  }, [client, session?.accessToken]);

  return (
    <MobileAuthContext.Provider
      value={{
        user: session?.user ?? null,
        accessToken: session?.accessToken ?? null,
        apiClient: client,
        isBackendConfigured: mobileConfig.isBackendConfigured,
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
