"use client";

import { ApiClientError, createApiClient } from "@ddr/api-client";
import type {
  AuthSessionUser,
  AuthTokenResponse,
  RequestOtpInput,
  RequestOtpResponse,
  VerifyOtpInput,
} from "@ddr/contracts";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

const SESSION_STORAGE_KEY = "ddr.auth.session.v1";

interface StoredSession {
  accessToken: string;
  refreshToken: string;
  expiresAtIso: string;
  refreshExpiresAtIso: string;
  user: AuthSessionUser;
}

interface AuthContextValue {
  user: AuthSessionUser | null;
  accessToken: string | null;
  isConfigured: boolean;
  isLoading: boolean;
  requestOtp: (input: RequestOtpInput) => Promise<{ ok: true; data: RequestOtpResponse } | { ok: false; error: string; fieldErrors?: Record<string, string> }>;
  verifyOtp: (input: VerifyOtpInput) => Promise<{ ok: true; data: AuthTokenResponse } | { ok: false; error: string; fieldErrors?: Record<string, string> }>;
  refreshSession: () => Promise<boolean>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function getApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").trim().replace(/\/+$/, "");
}

function readStoredSession(): StoredSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed?.accessToken || !parsed?.refreshToken || !parsed?.user) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredSession(session: StoredSession | null) {
  if (typeof window === "undefined") return;
  try {
    if (!session) window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    else window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const apiBaseUrl = getApiBaseUrl();
  const isConfigured = apiBaseUrl.length > 0;
  const [session, setSession] = useState<StoredSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const client = useMemo(() => {
    if (!isConfigured) return null;
    return createApiClient({
      baseUrl: apiBaseUrl,
      getAuthToken: () => session?.accessToken ?? null,
    });
  }, [apiBaseUrl, isConfigured, session?.accessToken]);

  // Re-validate stored session against the centralized backend on mount/reload
  // (never trust stale sessionStorage user/role snapshots if revoked or suspended).
  useEffect(() => {
    const existing = readStoredSession();
    if (!existing) {
      setIsLoading(false);
      return;
    }
    if (!isConfigured) {
      setSession(null);
      writeStoredSession(null);
      setIsLoading(false);
      return;
    }

    let active = true;
    const verifyClient = createApiClient({
      baseUrl: apiBaseUrl,
      getAuthToken: () => existing.accessToken,
    });

    (async () => {
      try {
        const meRes = await verifyClient.authMe();
        if (!active) return;
        const verified: StoredSession = { ...existing, user: meRes.data };
        setSession(verified);
        writeStoredSession(verified);
      } catch {
        // Attempt one atomic refresh rotation before forcing re-login
        try {
          const refreshRes = await verifyClient.authRefresh({
            refreshToken: existing.refreshToken,
          });
          if (!active) return;
          const rotated: StoredSession = {
            accessToken: refreshRes.data.accessToken,
            refreshToken: refreshRes.data.refreshToken,
            expiresAtIso: refreshRes.data.expiresAtIso,
            refreshExpiresAtIso: refreshRes.data.refreshExpiresAtIso,
            user: refreshRes.data.user,
          };
          setSession(rotated);
          writeStoredSession(rotated);
        } catch {
          if (!active) return;
          setSession(null);
          writeStoredSession(null);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [apiBaseUrl, isConfigured]);

  const requestOtp = useCallback(
    async (input: RequestOtpInput) => {
      if (!client) {
        return {
          ok: false as const,
          error:
            "Authentication backend is not configured yet (set NEXT_PUBLIC_API_BASE_URL). No mock login is permitted.",
        };
      }
      try {
        const res = await client.authRequestOtp(input);
        return { ok: true as const, data: res.data };
      } catch (err) {
        if (err instanceof ApiClientError) {
          return { ok: false as const, error: err.message, fieldErrors: err.fieldErrors };
        }
        return { ok: false as const, error: "Unable to reach the authentication service." };
      }
    },
    [client],
  );

  const verifyOtp = useCallback(
    async (input: VerifyOtpInput) => {
      if (!client) {
        return {
          ok: false as const,
          error: "Authentication backend is not configured yet.",
        };
      }
      try {
        const res = await client.authVerifyOtp({ ...input, platform: "web" });
        const next: StoredSession = {
          accessToken: res.data.accessToken,
          refreshToken: res.data.refreshToken,
          expiresAtIso: res.data.expiresAtIso,
          refreshExpiresAtIso: res.data.refreshExpiresAtIso,
          user: res.data.user,
        };
        setSession(next);
        writeStoredSession(next);
        return { ok: true as const, data: res.data };
      } catch (err) {
        if (err instanceof ApiClientError) {
          return { ok: false as const, error: err.message, fieldErrors: err.fieldErrors };
        }
        return { ok: false as const, error: "Unable to verify OTP right now." };
      }
    },
    [client],
  );

  const refreshSession = useCallback(async () => {
    if (!client || !session?.refreshToken) return false;
    try {
      const res = await client.authRefresh({ refreshToken: session.refreshToken });
      const next: StoredSession = {
        accessToken: res.data.accessToken,
        refreshToken: res.data.refreshToken,
        expiresAtIso: res.data.expiresAtIso,
        refreshExpiresAtIso: res.data.refreshExpiresAtIso,
        user: res.data.user,
      };
      setSession(next);
      writeStoredSession(next);
      return true;
    } catch {
      setSession(null);
      writeStoredSession(null);
      return false;
    }
  }, [client, session?.refreshToken]);

  const logout = useCallback(async () => {
    if (client && session?.accessToken) {
      await client.authLogout().catch(() => {});
    }
    setSession(null);
    writeStoredSession(null);
  }, [client, session?.accessToken]);

  return (
    <AuthContext.Provider
      value={{
        user: session?.user ?? null,
        accessToken: session?.accessToken ?? null,
        isConfigured,
        isLoading,
        requestOtp,
        verifyOtp,
        refreshSession,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider.");
  return ctx;
}
