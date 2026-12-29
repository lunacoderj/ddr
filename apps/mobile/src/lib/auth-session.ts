import { ApiClientError } from "@ddr/api-client";
import { LOGIN_ROLES, type AuthSessionUser, type AuthTokenResponse, type UserRole } from "@ddr/contracts";
import type { SecureSessionStorage } from "./secure-storage.ts";

/**
 * Separate compact keys stay well below expo-secure-store's 2048-byte limit per key
 * on Android/iOS and keep tokens isolated from user metadata.
 */
export const SESSION_STORAGE_KEYS = {
  accessToken: "ddr.auth.access_token",
  refreshToken: "ddr.auth.refresh_token",
  expiresAtIso: "ddr.auth.expires_at",
  refreshExpiresAtIso: "ddr.auth.refresh_expires_at",
  user: "ddr.auth.user",
} as const;

const ALL_KEYS = Object.values(SESSION_STORAGE_KEYS);

/** Conservative UTF-8 byte ceiling leaving headroom under SecureStore's 2048-byte per-key limit. */
const MAX_SECURE_STORE_BYTES = 1900;

/** Proactively refresh access token 60 seconds before expiration to prevent races. */
export const ACCESS_TOKEN_EXPIRY_SKEW_MS = 60_000;

export interface StoredAuthSession {
  accessToken: string;
  refreshToken: string;
  expiresAtIso: string;
  refreshExpiresAtIso: string;
  user: AuthSessionUser;
}

export type SessionStatus =
  | "idle"
  | "restoring"
  | "authenticated"
  | "unauthenticated"
  | "expired";

export interface SessionSnapshot {
  status: SessionStatus;
  session: StoredAuthSession | null;
  errorMessage: string | null;
  isRefreshing: boolean;
}

export interface AuthSessionApi {
  refresh(refreshToken: string): Promise<AuthTokenResponse>;
  fetchMe(accessToken: string): Promise<AuthSessionUser>;
  logout(accessToken: string): Promise<void>;
}

export interface SessionManagerOptions {
  storage: SecureSessionStorage;
  api: AuthSessionApi | null;
  now?: () => number;
}

const VALID_ROLES = new Set<string>(LOGIN_ROLES);
const textEncoder = new TextEncoder();

function utf8ByteLength(value: string): number {
  return textEncoder.encode(value).byteLength;
}

function isNonEmptyString(raw: unknown): raw is string {
  return typeof raw === "string" && raw.trim().length > 0;
}

function isValidIsoTimestamp(raw: unknown): raw is string {
  if (typeof raw !== "string" || !raw) return false;
  const ms = Date.parse(raw);
  return Number.isFinite(ms);
}

function isValidUser(raw: unknown): raw is AuthSessionUser {
  if (!raw || typeof raw !== "object") return false;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.userId !== "string" || !obj.userId) return false;
  if (typeof obj.fullName !== "string") return false;
  if (typeof obj.primaryRole !== "string" || !VALID_ROLES.has(obj.primaryRole)) return false;
  if (!Array.isArray(obj.roles) || obj.roles.length === 0) return false;
  if (!obj.roles.every((r) => typeof r === "string" && VALID_ROLES.has(r as UserRole))) {
    return false;
  }
  if (typeof obj.portalPath !== "string" || !obj.portalPath.startsWith("/")) return false;
  return true;
}

function isValidTokenResponse(raw: unknown): raw is AuthTokenResponse {
  if (!raw || typeof raw !== "object") return false;
  const obj = raw as Record<string, unknown>;
  return (
    isNonEmptyString(obj.accessToken) &&
    isNonEmptyString(obj.refreshToken) &&
    isValidIsoTimestamp(obj.expiresAtIso) &&
    isValidIsoTimestamp(obj.refreshExpiresAtIso) &&
    isValidUser(obj.user)
  );
}

/**
 * Serializes `AuthSessionUser` safely under expo-secure-store's 2048-byte limit per key.
 * If nested role context makes the JSON oversized, stores a compact verified projection
 * and relies on `/api/v1/auth/me` to rehydrate full nested details after restore.
 */
function serializeUserForStorage(user: AuthSessionUser): string {
  const full = JSON.stringify(user);
  if (utf8ByteLength(full) <= MAX_SECURE_STORE_BYTES) {
    return full;
  }
  const compact: AuthSessionUser = {
    userId: user.userId,
    fullName: user.fullName,
    accountStatus: user.accountStatus,
    primaryRole: user.primaryRole,
    roles: user.roles,
    collegeSlugs: user.collegeSlugs,
    portalPath: user.portalPath,
    workstationVerified: user.workstationVerified,
    mustChangePassword: user.mustChangePassword,
    student: null,
    attendant: null,
    faculty: null,
    accountant: null,
  };
  const compactJson = JSON.stringify(compact);
  if (utf8ByteLength(compactJson) <= MAX_SECURE_STORE_BYTES) {
    return compactJson;
  }
  throw new Error("User session metadata exceeds secure storage size limit.");
}

function isAuthInvalidError(err: unknown): err is ApiClientError {
  return err instanceof ApiClientError && (err.status === 401 || err.status === 403);
}

function extractSafeErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiClientError) {
    return err.message || fallback;
  }
  if (err instanceof Error && err.name === "AbortError") {
    return "Request timed out. Please check your connection and try again.";
  }
  return fallback;
}

async function clearAllKeys(storage: SecureSessionStorage): Promise<boolean> {
  const results = await Promise.all(
    ALL_KEYS.map((key) =>
      storage
        .deleteItem(key)
        .then(() => true)
        .catch(() => false),
    ),
  );
  return results.every(Boolean);
}

/**
 * Writes all 5 session keys sequentially.
 * - If `isStillCurrent()` turns false before/between writes, aborts cleanly without
 *   clearing storage (a newer epoch owns storage).
 * - If a write fails while still current, rolls back all keys to prevent partial records.
 */
async function persistSessionKeys(
  storage: SecureSessionStorage,
  session: StoredAuthSession,
  isStillCurrent: () => boolean,
): Promise<boolean> {
  if (!isStillCurrent()) return false;

  const serializedUser = serializeUserForStorage(session.user);
  const entries: Array<[string, string]> = [
    [SESSION_STORAGE_KEYS.accessToken, session.accessToken],
    [SESSION_STORAGE_KEYS.refreshToken, session.refreshToken],
    [SESSION_STORAGE_KEYS.expiresAtIso, session.expiresAtIso],
    [SESSION_STORAGE_KEYS.refreshExpiresAtIso, session.refreshExpiresAtIso],
    [SESSION_STORAGE_KEYS.user, serializedUser],
  ];

  try {
    for (const [key, value] of entries) {
      if (!isStillCurrent()) {
        return false;
      }
      await storage.setItem(key, value);
    }
    return isStillCurrent();
  } catch (err) {
    // Only roll back if this write still owns the active epoch; never wipe a newer session.
    if (isStillCurrent()) {
      await clearAllKeys(storage);
    }
    throw err;
  }
}

async function readSessionKeys(storage: SecureSessionStorage): Promise<{
  status: "missing" | "corrupt" | "valid";
  session?: StoredAuthSession;
}> {
  const [accessToken, refreshToken, expiresAtIso, refreshExpiresAtIso, userJson] =
    await Promise.all([
      storage.getItem(SESSION_STORAGE_KEYS.accessToken),
      storage.getItem(SESSION_STORAGE_KEYS.refreshToken),
      storage.getItem(SESSION_STORAGE_KEYS.expiresAtIso),
      storage.getItem(SESSION_STORAGE_KEYS.refreshExpiresAtIso),
      storage.getItem(SESSION_STORAGE_KEYS.user),
    ]);

  const anyPresent = Boolean(
    accessToken || refreshToken || expiresAtIso || refreshExpiresAtIso || userJson,
  );
  if (!anyPresent) return { status: "missing" };

  if (
    !isNonEmptyString(accessToken) ||
    !isNonEmptyString(refreshToken) ||
    !isValidIsoTimestamp(expiresAtIso) ||
    !isValidIsoTimestamp(refreshExpiresAtIso) ||
    !userJson
  ) {
    return { status: "corrupt" };
  }

  let parsedUser: unknown;
  try {
    parsedUser = JSON.parse(userJson);
  } catch {
    return { status: "corrupt" };
  }

  if (!isValidUser(parsedUser)) {
    return { status: "corrupt" };
  }

  return {
    status: "valid",
    session: {
      accessToken,
      refreshToken,
      expiresAtIso,
      refreshExpiresAtIso,
      user: parsedUser,
    },
  };
}

/**
 * Pure TypeScript mobile session manager with:
 * - Encrypted persistence via `SecureSessionStorage` (`expo-secure-store` on Android/iOS).
 * - FIFO serialized storage mutations preventing interleaved writes or stale wipes.
 * - Automatic session restoration on launch with live `/api/v1/auth/me` validation.
 * - Atomic refresh-token rotation using verified `POST /api/v1/auth/refresh`.
 * - Single-flight refresh mutex (`inFlightRefresh`) preventing concurrent rotated-token races.
 * - Epoch guard discarding stale refresh completions and preventing cross-account retries.
 * - Safe offline behavior (preserves valid stored tokens during network errors; clears immediately on 401/403).
 * - Zero logging of access tokens, refresh tokens, passwords, or OTP codes.
 */
export function createSessionManager(options: SessionManagerOptions) {
  const { storage, api } = options;
  const now = options.now ?? (() => Date.now());

  let snapshot: SessionSnapshot = {
    status: "idle",
    session: null,
    errorMessage: null,
    isRefreshing: false,
  };
  let epoch = 0;
  let inFlightRefresh: { epoch: number; promise: Promise<StoredAuthSession | null> } | null = null;
  let inFlightRestore: Promise<SessionSnapshot> | null = null;
  let storageChain: Promise<void> = Promise.resolve();
  const listeners = new Set<(next: SessionSnapshot) => void>();

  function withStorageLock<T>(task: () => Promise<T>): Promise<T> {
    const run = storageChain.then(task, task);
    storageChain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  function emit(patch: Partial<SessionSnapshot>) {
    snapshot = { ...snapshot, ...patch };
    for (const listener of listeners) {
      listener(snapshot);
    }
  }

  function isExpired(iso: string, skewMs = 0): boolean {
    const ms = Date.parse(iso);
    return !Number.isFinite(ms) || ms <= now() + skewMs;
  }

  async function clearAndTransition(
    nextStatus: "unauthenticated" | "expired",
    errorMessage: string | null = null,
  ): Promise<void> {
    // Synchronously invalidate epoch so any in-flight refresh/write sees staleness immediately.
    epoch += 1;
    const capturedEpoch = epoch;
    inFlightRefresh = null;

    await withStorageLock(async () => {
      await clearAllKeys(storage);
    });

    if (epoch !== capturedEpoch) {
      return;
    }

    emit({
      status: nextStatus,
      session: null,
      errorMessage,
      isRefreshing: false,
    });
  }

  async function saveSession(tokenResponse: AuthTokenResponse): Promise<StoredAuthSession> {
    if (!isValidTokenResponse(tokenResponse)) {
      throw new Error("Received invalid user role or session payload.");
    }

    const nextSession: StoredAuthSession = {
      accessToken: tokenResponse.accessToken,
      refreshToken: tokenResponse.refreshToken,
      expiresAtIso: tokenResponse.expiresAtIso,
      refreshExpiresAtIso: tokenResponse.refreshExpiresAtIso,
      user: tokenResponse.user,
    };

    epoch += 1;
    const capturedEpoch = epoch;
    inFlightRefresh = null;

    let persisted = false;
    try {
      persisted = await withStorageLock(() =>
        persistSessionKeys(storage, nextSession, () => epoch === capturedEpoch),
      );
    } catch (err) {
      // Storage rolled back to empty while this epoch is still active; keep memory honest.
      if (epoch === capturedEpoch) {
        emit({
          status: "unauthenticated",
          session: null,
          errorMessage: "Unable to save your session securely on this device.",
          isRefreshing: false,
        });
      }
      throw err;
    }

    if (!persisted || epoch !== capturedEpoch) {
      return nextSession;
    }

    emit({
      status: "authenticated",
      session: nextSession,
      errorMessage: null,
      isRefreshing: false,
    });
    return nextSession;
  }

  async function refreshSession(): Promise<StoredAuthSession | null> {
    const current = snapshot.session;
    if (!current || !api) {
      return null;
    }

    if (isExpired(current.refreshExpiresAtIso, 0)) {
      await clearAndTransition(
        "expired",
        "Your session has expired. Please sign in again.",
      );
      return null;
    }

    // Deduplicate concurrent refreshes so rotated single-use refresh tokens never race.
    if (inFlightRefresh && inFlightRefresh.epoch === epoch) {
      return inFlightRefresh.promise;
    }

    const capturedEpoch = epoch;
    const refreshTokenToUse = current.refreshToken;
    emit({ isRefreshing: true });

    const promise = (async (): Promise<StoredAuthSession | null> => {
      let rotatedOnServer = false;
      try {
        const rotated = await api.refresh(refreshTokenToUse);
        rotatedOnServer = true;

        // If user logged out or signed into another account while refresh was in flight,
        // discard stale rotated tokens instead of overwriting the active session state.
        if (epoch !== capturedEpoch) {
          return null;
        }

        if (!isValidTokenResponse(rotated)) {
          await clearAndTransition(
            "expired",
            "Session verification failed. Please sign in again.",
          );
          return null;
        }

        const nextSession: StoredAuthSession = {
          accessToken: rotated.accessToken,
          refreshToken: rotated.refreshToken,
          expiresAtIso: rotated.expiresAtIso,
          refreshExpiresAtIso: rotated.refreshExpiresAtIso,
          user: rotated.user,
        };

        const persisted = await withStorageLock(() =>
          persistSessionKeys(storage, nextSession, () => epoch === capturedEpoch),
        );

        if (!persisted || epoch !== capturedEpoch) {
          return null;
        }

        emit({
          status: "authenticated",
          session: nextSession,
          errorMessage: null,
          isRefreshing: false,
        });
        return nextSession;
      } catch (err) {
        if (epoch !== capturedEpoch) {
          return null;
        }

        // If the backend already rotated/invalidated the old refresh token and secure storage
        // failed to save the new pair, storage was rolled back; fail cleanly to expired instead
        // of retaining an invalidated old refresh token in memory.
        if (rotatedOnServer) {
          await clearAndTransition(
            "expired",
            "Unable to save your refreshed session securely on this device. Please sign in again.",
          );
          return null;
        }

        if (isAuthInvalidError(err)) {
          const msg =
            err.status === 403
              ? err.message || "Your account is no longer active. Please contact administration."
              : "Your session has expired. Please sign in again.";
          await clearAndTransition("expired", msg);
          return null;
        }

        // Transient network / timeout / 5xx / 429 error: preserve stored refresh token for retry.
        emit({
          isRefreshing: false,
          errorMessage: extractSafeErrorMessage(
            err,
            "Unable to refresh session right now. Please check your connection and retry.",
          ),
        });
        return null;
      } finally {
        if (inFlightRefresh?.epoch === capturedEpoch) {
          inFlightRefresh = null;
        }
      }
    })();

    inFlightRefresh = { epoch: capturedEpoch, promise };
    return promise;
  }

  async function restoreSession(): Promise<SessionSnapshot> {
    if (inFlightRestore) {
      return inFlightRestore;
    }

    const restorePromise = (async (): Promise<SessionSnapshot> => {
      emit({ status: "restoring", errorMessage: null });

      const read = await withStorageLock(() => readSessionKeys(storage));
      if (read.status === "missing") {
        emit({ status: "unauthenticated", session: null, errorMessage: null, isRefreshing: false });
        return snapshot;
      }
      if (read.status === "corrupt" || !read.session) {
        await clearAndTransition("unauthenticated", null);
        return snapshot;
      }

      const loaded = read.session;

      if (isExpired(loaded.refreshExpiresAtIso, 0)) {
        await clearAndTransition("expired", "Your session has expired. Please sign in again.");
        return snapshot;
      }

      // Hydrate session in memory so refreshSession() can operate on it.
      epoch += 1;
      const capturedEpoch = epoch;
      emit({
        status: "authenticated",
        session: loaded,
        errorMessage: null,
        isRefreshing: false,
      });

      if (!api) {
        // Backend unconfigured: keep metadata clean without fabricating verification.
        await clearAndTransition("unauthenticated", null);
        return snapshot;
      }

      if (isExpired(loaded.expiresAtIso, ACCESS_TOKEN_EXPIRY_SKEW_MS)) {
        await refreshSession();
        return snapshot;
      }

      try {
        const freshUser = await api.fetchMe(loaded.accessToken);
        if (epoch !== capturedEpoch) return snapshot;

        if (!isValidUser(freshUser)) {
          await clearAndTransition("expired", "Session verification failed. Please sign in again.");
          return snapshot;
        }

        const updated: StoredAuthSession = { ...loaded, user: freshUser };
        let stillCurrent = false;
        try {
          stillCurrent = await withStorageLock(async () => {
            if (epoch !== capturedEpoch) return false;
            await storage.setItem(SESSION_STORAGE_KEYS.user, serializeUserForStorage(freshUser));
            return epoch === capturedEpoch;
          });
        } catch {
          // Keep in-memory verified profile even if non-critical metadata cache write fails.
          stillCurrent = epoch === capturedEpoch;
        }

        if (!stillCurrent || epoch !== capturedEpoch) {
          return snapshot;
        }

        emit({
          status: "authenticated",
          session: updated,
          errorMessage: null,
          isRefreshing: false,
        });
      } catch (err) {
        if (epoch !== capturedEpoch) return snapshot;

        if (err instanceof ApiClientError && err.status === 401) {
          await refreshSession();
        } else if (err instanceof ApiClientError && err.status === 403) {
          await clearAndTransition(
            "expired",
            err.message || "Your account is no longer active. Please contact administration.",
          );
        } else {
          // Offline or temporary backend outage: retain encrypted session for retry.
          emit({
            status: "authenticated",
            session: loaded,
            errorMessage: extractSafeErrorMessage(
              err,
              "Offline mode: showing cached session until connection is restored.",
            ),
            isRefreshing: false,
          });
        }
      }

      return snapshot;
    })().finally(() => {
      inFlightRestore = null;
    });

    inFlightRestore = restorePromise;
    return restorePromise;
  }

  async function getValidAccessToken(): Promise<string | null> {
    const current = snapshot.session;
    if (!current) return null;
    if (isExpired(current.expiresAtIso, ACCESS_TOKEN_EXPIRY_SKEW_MS)) {
      const refreshed = await refreshSession();
      return refreshed?.accessToken ?? null;
    }
    return current.accessToken;
  }

  async function executeWithAuthRetry<T>(
    operation: (accessToken: string) => Promise<T>,
  ): Promise<T> {
    const token = await getValidAccessToken();
    if (!token) {
      throw new ApiClientError(
        snapshot.errorMessage ?? "Your session has expired. Please sign in again.",
        401,
        null,
        { code: "UNAUTHORIZED" },
      );
    }

    // Capture epoch before the call so a logout or account switch never replays
    // this request under a different user's credentials.
    const capturedEpoch = epoch;

    try {
      return await operation(token);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        if (epoch !== capturedEpoch) {
          throw err;
        }
        // If another concurrent request already rotated the SAME session's token,
        // reuse it instead of issuing a redundant refresh rotation.
        const current = snapshot.session;
        if (
          current &&
          current.accessToken !== token &&
          !isExpired(current.expiresAtIso, ACCESS_TOKEN_EXPIRY_SKEW_MS)
        ) {
          return operation(current.accessToken);
        }
        const refreshed = await refreshSession();
        if (!refreshed || epoch !== capturedEpoch) {
          throw err;
        }
        return operation(refreshed.accessToken);
      }
      throw err;
    }
  }

  async function logout(): Promise<void> {
    const tokenToRevoke = snapshot.session?.accessToken ?? null;
    // Immediately invalidate local epoch & storage even if server logout fails offline.
    await clearAndTransition("unauthenticated", null);

    if (api && tokenToRevoke) {
      await api.logout(tokenToRevoke).catch(() => {});
    }
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: (next: SessionSnapshot) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    restoreSession,
    saveSession,
    refreshSession,
    getValidAccessToken,
    executeWithAuthRetry,
    clearError: () => emit({ errorMessage: null }),
    logout,
  };
}
