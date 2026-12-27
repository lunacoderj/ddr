"use client";

import { ApiClientError, createApiClient } from "@ddr/api-client";
import type {
  AuthSessionUser,
  AuthTokenResponse,
  RequestOtpInput,
  RequestOtpResponse,
  VerifyOtpInput,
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
import { isSuperAdminRole } from "./navigation";

/**
 * Thin authentication adapter for `apps/admin` reusing the exact Phase 5
 * Hono API endpoints via `@ddr/api-client`.
 *
 * Security rules:
 *   - NEVER trusts client-stored role metadata alone: verifies live session via
 *     `GET /api/v1/auth/me` on mount / reload.
 *   - Strictly allows ONLY accounts holding active `super_admin` role resolved
 *     server-side.
 *   - Preserves existing session refresh rotation and logout revocation.
 *   - ZERO mock login or hardcoded tokens.
 */

const SESSION_STORAGE_KEY = "ddr.auth.session.v1";

interface StoredSession {
  accessToken: string;
  refreshToken: string;
  expiresAtIso: string;
  refreshExpiresAtIso: string;
  user: AuthSessionUser;
}

export type AuthStatus =
  | "loading"
  | "unconfigured"
  | "unauthenticated"
  | "denied"
  | "authorized";

interface AdminAuthContextValue {
  status: AuthStatus;
  user: AuthSessionUser | null;
  accessToken: string | null;
  apiBaseUrl: string;
  publicWebUrl: string;
  isConfigured: boolean;
  deniedMessage: string | null;
  requestOtp: (
    input: RequestOtpInput,
  ) => Promise<
    | { ok: true; data: RequestOtpResponse }
    | { ok: false; error: string; fieldErrors?: Record<string, string> }
  >;
  verifyOtp: (
    input: VerifyOtpInput,
  ) => Promise<
    | { ok: true; data: AuthTokenResponse }
    | { ok: false; error: string; fieldErrors?: Record<string, string> }
  >;
  refreshSession: () => Promise<boolean>;
  logout: () => Promise<void>;
  getApiClient: () => ReturnType<typeof createApiClient> | null;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

function getApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").trim().replace(/\/+$/, "");
}

function getPublicWebUrl(): string {
  return (process.env.NEXT_PUBLIC_PUBLIC_WEB_URL ?? "http://localhost:3000")
    .trim()
    .replace(/\/+$/, "");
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
    // Ignore privacy mode / storage quota errors
  }
}

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const apiBaseUrl = getApiBaseUrl();
  const publicWebUrl = getPublicWebUrl();
  const isConfigured = apiBaseUrl.length > 0;

  const [session, setSession] = useState<StoredSession | null>(null);
  const [status, setStatus] = useState<AuthStatus>(isConfigured ? "loading" : "unconfigured");
  const [deniedMessage, setDeniedMessage] = useState<string | null>(null);

  const client = useMemo(() => {
    if (!isConfigured) return null;
    return createApiClient({
      baseUrl: apiBaseUrl,
      getAuthToken: () => session?.accessToken ?? null,
    });
  }, [apiBaseUrl, isConfigured, session?.accessToken]);

  // Verify live server-side identity & role on initial load (never trust stored role alone)
  useEffect(() => {
    if (!isConfigured) {
      setStatus("unconfigured");
      return;
    }

    let active = true;
    const existing = readStoredSession();
    if (!existing) {
      setStatus("unauthenticated");
      return;
    }

    const verifyClient = createApiClient({
      baseUrl: apiBaseUrl,
      getAuthToken: () => existing.accessToken,
    });

    (async () => {
      try {
        const meRes = await verifyClient.authMe();
        if (!active) return;
        const verifiedSession: StoredSession = { ...existing, user: meRes.data };
        if (!isSuperAdminRole(meRes.data.roles)) {
          setSession(verifiedSession);
          setDeniedMessage(
            "This workspace is restricted exclusively to authorized Super Admin accounts.",
          );
          setStatus("denied");
          return;
        }
        setSession(verifiedSession);
        writeStoredSession(verifiedSession);
        setDeniedMessage(null);
        setStatus("authorized");
      } catch {
        // Attempt atomic refresh rotation once before forcing re-login
        try {
          const refreshRes = await verifyClient.authRefresh({
            refreshToken: existing.refreshToken,
          });
          if (!active) return;
          const next: StoredSession = {
            accessToken: refreshRes.data.accessToken,
            refreshToken: refreshRes.data.refreshToken,
            expiresAtIso: refreshRes.data.expiresAtIso,
            refreshExpiresAtIso: refreshRes.data.refreshExpiresAtIso,
            user: refreshRes.data.user,
          };
          writeStoredSession(next);
          setSession(next);
          if (!isSuperAdminRole(next.user.roles)) {
            setDeniedMessage(
              "This workspace is restricted exclusively to authorized Super Admin accounts.",
            );
            setStatus("denied");
            return;
          }
          setDeniedMessage(null);
          setStatus("authorized");
        } catch {
          if (!active) return;
          writeStoredSession(null);
          setSession(null);
          setStatus("unauthenticated");
        }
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
            "Authentication backend is not configured (set NEXT_PUBLIC_API_BASE_URL). No mock login is allowed.",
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
          error: "Authentication backend is not configured.",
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
        if (!isSuperAdminRole(res.data.user.roles)) {
          setDeniedMessage(
            "This workspace is restricted exclusively to authorized Super Admin accounts.",
          );
          setStatus("denied");
          return { ok: true as const, data: res.data };
        }
        setDeniedMessage(null);
        setStatus("authorized");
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
      if (!isSuperAdminRole(next.user.roles)) {
        setDeniedMessage(
          "This workspace is restricted exclusively to authorized Super Admin accounts.",
        );
        setStatus("denied");
        return false;
      }
      setStatus("authorized");
      return true;
    } catch {
      setSession(null);
      writeStoredSession(null);
      setStatus("unauthenticated");
      return false;
    }
  }, [client, session?.refreshToken]);

  const logout = useCallback(async () => {
    if (client && session?.accessToken) {
      await client.authLogout().catch(() => {});
    }
    setSession(null);
    writeStoredSession(null);
    setDeniedMessage(null);
    setStatus(isConfigured ? "unauthenticated" : "unconfigured");
  }, [client, isConfigured, session?.accessToken]);

  const getApiClient = useCallback(() => client, [client]);

  return (
    <AdminAuthContext.Provider
      value={{
        status,
        user: session?.user ?? null,
        accessToken: session?.accessToken ?? null,
        apiBaseUrl,
        publicWebUrl,
        isConfigured,
        deniedMessage,
        requestOtp,
        verifyOtp,
        refreshSession,
        logout,
        getApiClient,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error("useAdminAuth must be used inside AdminAuthProvider.");
  return ctx;
}
