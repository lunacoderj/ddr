import { ApiClientError, createApiClient } from "@ddr/api-client";
import type {
  AuthSessionUser,
  AuthTokenResponse,
  RequestOtpInput,
  RequestOtpResponse,
  VerifyOtpInput,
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

interface MobileAuthContextValue {
  user: AuthSessionUser | null;
  accessToken: string | null;
  isBackendConfigured: boolean;
  requestOtp: (
    input: RequestOtpInput,
  ) => Promise<
    { ok: true; data: RequestOtpResponse } | { ok: false; error: string }
  >;
  verifyOtp: (
    input: VerifyOtpInput,
  ) => Promise<
    { ok: true; data: AuthTokenResponse } | { ok: false; error: string }
  >;
  logout: () => Promise<void>;
}

const MobileAuthContext = createContext<MobileAuthContextValue | null>(null);

/**
 * Mobile auth session provider (Expo Go compatible — zero extra native deps).
 * Uses in-memory session storage in Phase 5; migrate token storage to
 * `expo-secure-store` (Android Keystore) before production builds.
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

  const requestOtp = useCallback(
    async (input: RequestOtpInput) => {
      if (!client) {
        return {
          ok: false as const,
          error:
            "Backend authentication is not configured yet (set EXPO_PUBLIC_API_BASE_URL). No mock login is permitted.",
        };
      }
      try {
        const res = await client.authRequestOtp(input);
        return { ok: true as const, data: res.data };
      } catch (err) {
        if (err instanceof ApiClientError) {
          return { ok: false as const, error: err.message };
        }
        return { ok: false as const, error: "Unable to reach the authentication service." };
      }
    },
    [client],
  );

  const verifyOtp = useCallback(
    async (input: VerifyOtpInput) => {
      if (!client) {
        return { ok: false as const, error: "Backend authentication is not configured yet." };
      }
      try {
        const res = await client.authVerifyOtp({ ...input, platform: "android" });
        setSession({
          accessToken: res.data.accessToken,
          refreshToken: res.data.refreshToken,
          expiresAtIso: res.data.expiresAtIso,
          refreshExpiresAtIso: res.data.refreshExpiresAtIso,
          user: res.data.user,
        });
        return { ok: true as const, data: res.data };
      } catch (err) {
        if (err instanceof ApiClientError) {
          return { ok: false as const, error: err.message };
        }
        return { ok: false as const, error: "Unable to verify OTP right now." };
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
        isBackendConfigured: mobileConfig.isBackendConfigured,
        requestOtp,
        verifyOtp,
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
