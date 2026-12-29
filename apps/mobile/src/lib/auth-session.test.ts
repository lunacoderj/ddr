import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ApiClientError } from "@ddr/api-client";
import type { AuthSessionUser, AuthTokenResponse } from "@ddr/contracts";
import {
  ACCESS_TOKEN_EXPIRY_SKEW_MS,
  createSessionManager,
  SESSION_STORAGE_KEYS,
  type AuthSessionApi,
} from "./auth-session.ts";
import type { SecureSessionStorage } from "./secure-storage.ts";

const NOW_MS = Date.parse("2026-12-29T10:00:00.000Z");

function makeUser(overrides: Partial<AuthSessionUser> = {}): AuthSessionUser {
  return {
    userId: "11111111-1111-4111-8111-111111111111",
    fullName: "Test Student",
    accountStatus: "active",
    primaryRole: "student",
    roles: ["student"],
    collegeSlugs: ["paramedical"],
    portalPath: "/portal/student",
    workstationVerified: false,
    student: null,
    attendant: null,
    faculty: null,
    accountant: null,
    ...overrides,
  };
}

function makeTokens(
  overrides: Partial<AuthTokenResponse> & {
    accessOffsetMs?: number;
    refreshOffsetMs?: number;
  } = {},
): AuthTokenResponse {
  const {
    accessOffsetMs = 15 * 60_000,
    refreshOffsetMs = 7 * 24 * 60 * 60_000,
    ...rest
  } = overrides;
  return {
    accessToken: "access-token-1",
    refreshToken: "refresh-token-1",
    expiresAtIso: new Date(NOW_MS + accessOffsetMs).toISOString(),
    refreshExpiresAtIso: new Date(NOW_MS + refreshOffsetMs).toISOString(),
    user: makeUser(),
    ...rest,
  };
}

function createMemoryStorage(options?: {
  failOnSetKey?: string;
  failOnDeleteKey?: string;
  onSetItem?: (key: string, value: string) => Promise<void> | void;
}): SecureSessionStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    async getItem(key) {
      return data.get(key) ?? null;
    },
    async setItem(key, value) {
      if (options?.onSetItem) {
        await options.onSetItem(key, value);
      }
      if (options?.failOnSetKey === key) {
        throw new Error("Simulated keystore write failure");
      }
      data.set(key, value);
    },
    async deleteItem(key) {
      if (options?.failOnDeleteKey === key) {
        throw new Error("Simulated keystore delete failure");
      }
      data.delete(key);
    },
  };
}

function createMockApi(overrides: Partial<AuthSessionApi> = {}): AuthSessionApi {
  return {
    refresh: async () => {
      throw new Error("Unexpected refresh call");
    },
    fetchMe: async () => makeUser(),
    logout: async () => {},
    ...overrides,
  };
}

describe("createSessionManager (secure mobile auth sessions)", () => {
  it("persists all 5 compact keys separately on saveSession and authenticates", async () => {
    const storage = createMemoryStorage();
    const manager = createSessionManager({
      storage,
      api: createMockApi(),
      now: () => NOW_MS,
    });

    const tokens = makeTokens();
    await manager.saveSession(tokens);

    assert.equal(storage.data.get(SESSION_STORAGE_KEYS.accessToken), tokens.accessToken);
    assert.equal(storage.data.get(SESSION_STORAGE_KEYS.refreshToken), tokens.refreshToken);
    assert.equal(storage.data.get(SESSION_STORAGE_KEYS.expiresAtIso), tokens.expiresAtIso);
    assert.equal(
      storage.data.get(SESSION_STORAGE_KEYS.refreshExpiresAtIso),
      tokens.refreshExpiresAtIso,
    );
    assert.ok(storage.data.get(SESSION_STORAGE_KEYS.user));
    assert.equal(manager.getSnapshot().status, "authenticated");
    assert.equal(manager.getSnapshot().session?.user.primaryRole, "student");
  });

  it("rejects non-login legacy roles such as 'faculty' without persisting", async () => {
    const storage = createMemoryStorage();
    const manager = createSessionManager({
      storage,
      api: createMockApi(),
      now: () => NOW_MS,
    });

    const badTokens = makeTokens({
      user: makeUser({
        primaryRole: "faculty" as AuthSessionUser["primaryRole"],
        roles: ["faculty" as AuthSessionUser["primaryRole"]],
      }),
    });

    await assert.rejects(() => manager.saveSession(badTokens), /invalid user role/i);
    assert.equal(storage.data.size, 0);
    assert.equal(manager.getSnapshot().session, null);
  });

  it("rolls back partial keys if secure storage fails mid-write", async () => {
    const storage = createMemoryStorage({
      failOnSetKey: SESSION_STORAGE_KEYS.user,
    });
    const manager = createSessionManager({
      storage,
      api: createMockApi(),
      now: () => NOW_MS,
    });

    await assert.rejects(() => manager.saveSession(makeTokens()), /keystore write failure/i);
    assert.equal(storage.data.size, 0);
    assert.equal(manager.getSnapshot().session, null);
  });

  it("restores a valid saved session and updates user metadata via fetchMe", async () => {
    const storage = createMemoryStorage();
    const freshUser = makeUser({ fullName: "Updated Student Name" });
    let fetchMeToken: string | null = null;

    const api = createMockApi({
      fetchMe: async (token) => {
        fetchMeToken = token;
        return freshUser;
      },
    });

    const manager = createSessionManager({ storage, api, now: () => NOW_MS });
    await manager.saveSession(makeTokens());

    const restarted = createSessionManager({ storage, api, now: () => NOW_MS });
    const snap = await restarted.restoreSession();

    assert.equal(fetchMeToken, "access-token-1");
    assert.equal(snap.status, "authenticated");
    assert.equal(snap.session?.user.fullName, "Updated Student Name");
    assert.equal(snap.errorMessage, null);
  });

  it("handles missing and corrupt stored credentials safely", async () => {
    const emptyStorage = createMemoryStorage();
    const manager1 = createSessionManager({
      storage: emptyStorage,
      api: createMockApi(),
      now: () => NOW_MS,
    });
    const missingSnap = await manager1.restoreSession();
    assert.equal(missingSnap.status, "unauthenticated");
    assert.equal(missingSnap.session, null);

    const corruptStorage = createMemoryStorage();
    await corruptStorage.setItem(SESSION_STORAGE_KEYS.accessToken, "orphan-token");
    await corruptStorage.setItem(SESSION_STORAGE_KEYS.user, "{not-valid-json");

    const manager2 = createSessionManager({
      storage: corruptStorage,
      api: createMockApi(),
      now: () => NOW_MS,
    });
    const corruptSnap = await manager2.restoreSession();
    assert.equal(corruptSnap.status, "unauthenticated");
    assert.equal(corruptSnap.session, null);
    assert.equal(corruptStorage.data.size, 0);

    const legacyRoleStorage = createMemoryStorage();
    const tokens = makeTokens({
      user: makeUser({
        primaryRole: "faculty" as AuthSessionUser["primaryRole"],
        roles: ["faculty" as AuthSessionUser["primaryRole"]],
      }),
    });
    await legacyRoleStorage.setItem(SESSION_STORAGE_KEYS.accessToken, tokens.accessToken);
    await legacyRoleStorage.setItem(SESSION_STORAGE_KEYS.refreshToken, tokens.refreshToken);
    await legacyRoleStorage.setItem(SESSION_STORAGE_KEYS.expiresAtIso, tokens.expiresAtIso);
    await legacyRoleStorage.setItem(
      SESSION_STORAGE_KEYS.refreshExpiresAtIso,
      tokens.refreshExpiresAtIso,
    );
    await legacyRoleStorage.setItem(SESSION_STORAGE_KEYS.user, JSON.stringify(tokens.user));

    const manager3 = createSessionManager({
      storage: legacyRoleStorage,
      api: createMockApi(),
      now: () => NOW_MS,
    });
    const legacySnap = await manager3.restoreSession();
    assert.equal(legacySnap.status, "unauthenticated");
    assert.equal(legacyRoleStorage.data.size, 0);
  });

  it("proactively rotates access token on restore when within expiry skew window", async () => {
    const storage = createMemoryStorage();
    const expiringSoon = makeTokens({
      accessOffsetMs: ACCESS_TOKEN_EXPIRY_SKEW_MS - 5_000,
    });
    const rotated = makeTokens({
      accessToken: "access-token-rotated",
      refreshToken: "refresh-token-rotated",
    });
    let refreshCalls = 0;

    const api = createMockApi({
      refresh: async (rt) => {
        refreshCalls += 1;
        assert.equal(rt, "refresh-token-1");
        return rotated;
      },
      fetchMe: async () => {
        throw new Error("Should refresh before calling fetchMe");
      },
    });

    const initial = createSessionManager({ storage, api, now: () => NOW_MS });
    await initial.saveSession(expiringSoon);

    const restarted = createSessionManager({ storage, api, now: () => NOW_MS });
    const snap = await restarted.restoreSession();

    assert.equal(refreshCalls, 1);
    assert.equal(snap.status, "authenticated");
    assert.equal(snap.session?.accessToken, "access-token-rotated");
    assert.equal(snap.session?.refreshToken, "refresh-token-rotated");
    assert.equal(storage.data.get(SESSION_STORAGE_KEYS.accessToken), "access-token-rotated");
    assert.equal(storage.data.get(SESSION_STORAGE_KEYS.refreshToken), "refresh-token-rotated");
  });

  it("clears credentials and transitions to expired when refresh token is already expired", async () => {
    const storage = createMemoryStorage();
    let refreshCalled = false;
    const api = createMockApi({
      refresh: async () => {
        refreshCalled = true;
        return makeTokens();
      },
    });

    const initial = createSessionManager({ storage, api, now: () => NOW_MS });
    await initial.saveSession(makeTokens({ accessOffsetMs: -10_000, refreshOffsetMs: -1_000 }));

    const restarted = createSessionManager({ storage, api, now: () => NOW_MS });
    const snap = await restarted.restoreSession();

    assert.equal(refreshCalled, false);
    assert.equal(snap.status, "expired");
    assert.equal(snap.session, null);
    assert.ok(snap.errorMessage);
    assert.equal(storage.data.size, 0);
  });

  it("clears credentials on 401/403 refresh failure, but preserves refresh token on transient errors", async () => {
    // 401 invalid/revoked refresh token
    const s401 = createMemoryStorage();
    const m401 = createSessionManager({
      storage: s401,
      api: createMockApi({
        refresh: async () => {
          throw new ApiClientError("Refresh token revoked", 401, null, { code: "UNAUTHORIZED" });
        },
      }),
      now: () => NOW_MS,
    });
    await m401.saveSession(makeTokens());
    const r401 = await m401.refreshSession();
    assert.equal(r401, null);
    assert.equal(m401.getSnapshot().status, "expired");
    assert.equal(s401.data.size, 0);

    // 403 deactivated account
    const s403 = createMemoryStorage();
    const m403 = createSessionManager({
      storage: s403,
      api: createMockApi({
        refresh: async () => {
          throw new ApiClientError("Account is no longer active.", 403, null, {
            code: "FORBIDDEN",
          });
        },
      }),
      now: () => NOW_MS,
    });
    await m403.saveSession(makeTokens());
    const r403 = await m403.refreshSession();
    assert.equal(r403, null);
    assert.equal(m403.getSnapshot().status, "expired");
    assert.match(m403.getSnapshot().errorMessage ?? "", /no longer active/i);
    assert.equal(s403.data.size, 0);

    // 503 transient outage: retain refresh token so user can retry
    const s503 = createMemoryStorage();
    const m503 = createSessionManager({
      storage: s503,
      api: createMockApi({
        refresh: async () => {
          throw new ApiClientError("Service temporarily unavailable", 503, null);
        },
      }),
      now: () => NOW_MS,
    });
    await m503.saveSession(makeTokens());
    const r503 = await m503.refreshSession();
    assert.equal(r503, null);
    assert.equal(m503.getSnapshot().status, "authenticated");
    assert.equal(s503.data.get(SESSION_STORAGE_KEYS.refreshToken), "refresh-token-1");
    assert.ok(m503.getSnapshot().errorMessage);
  });

  it("deduplicates concurrent refresh calls into a single backend rotation", async () => {
    const storage = createMemoryStorage();
    let refreshCount = 0;
    let resolveRefresh!: (val: AuthTokenResponse) => void;

    const api = createMockApi({
      refresh: async () => {
        refreshCount += 1;
        return new Promise<AuthTokenResponse>((resolve) => {
          resolveRefresh = resolve;
        });
      },
    });

    const manager = createSessionManager({ storage, api, now: () => NOW_MS });
    await manager.saveSession(makeTokens({ accessOffsetMs: 1_000 }));

    const p1 = manager.refreshSession();
    const p2 = manager.refreshSession();
    const p3 = manager.getValidAccessToken();
    const p4 = manager.getValidAccessToken();
    const p5 = manager.refreshSession();

    // Wait a microtask so all callers enter the single-flight mutex.
    await Promise.resolve();
    assert.equal(refreshCount, 1);

    resolveRefresh(
      makeTokens({
        accessToken: "access-single-flight",
        refreshToken: "refresh-single-flight",
      }),
    );

    const [r1, r2, t3, t4, r5] = await Promise.all([p1, p2, p3, p4, p5]);
    assert.equal(refreshCount, 1);
    assert.equal(r1?.accessToken, "access-single-flight");
    assert.equal(r2?.accessToken, "access-single-flight");
    assert.equal(t3, "access-single-flight");
    assert.equal(t4, "access-single-flight");
    assert.equal(r5?.accessToken, "access-single-flight");
    assert.equal(storage.data.get(SESSION_STORAGE_KEYS.refreshToken), "refresh-single-flight");
  });

  it("retries failed 401 operations once with rotated token and avoids double-rotation on parallel 401s", async () => {
    const storage = createMemoryStorage();
    let refreshCount = 0;
    let resolveRefresh!: (val: AuthTokenResponse) => void;

    const api = createMockApi({
      refresh: async () => {
        refreshCount += 1;
        return new Promise<AuthTokenResponse>((resolve) => {
          resolveRefresh = resolve;
        });
      },
    });

    const manager = createSessionManager({ storage, api, now: () => NOW_MS });
    await manager.saveSession(makeTokens());

    const callsA: string[] = [];
    const callsB: string[] = [];

    const opA = manager.executeWithAuthRetry(async (token) => {
      callsA.push(token);
      if (token === "access-token-1") {
        throw new ApiClientError("Expired", 401, null, { code: "UNAUTHORIZED" });
      }
      return "ok-A";
    });

    const opB = manager.executeWithAuthRetry(async (token) => {
      callsB.push(token);
      if (token === "access-token-1") {
        throw new ApiClientError("Expired", 401, null, { code: "UNAUTHORIZED" });
      }
      return "ok-B";
    });

    // Request C starts with access-token-1 before rotation resolves, but rejects with 401
    // only after rotation already completed — must reuse access-token-2 without a 2nd refresh.
    let releaseLate401!: () => void;
    const lateCalls: string[] = [];
    const opC = manager.executeWithAuthRetry(async (token) => {
      lateCalls.push(token);
      if (token === "access-token-1") {
        await new Promise<void>((resolve) => {
          releaseLate401 = resolve;
        });
        throw new ApiClientError("Expired", 401, null, { code: "UNAUTHORIZED" });
      }
      return "late-ok";
    });

    await new Promise((r) => setTimeout(r, 10));
    assert.equal(refreshCount, 1);

    resolveRefresh(
      makeTokens({
        accessToken: "access-token-2",
        refreshToken: "refresh-token-2",
      }),
    );

    const [resA, resB] = await Promise.all([opA, opB]);
    assert.equal(resA, "ok-A");
    assert.equal(resB, "ok-B");
    assert.equal(refreshCount, 1);
    assert.deepEqual(callsA, ["access-token-1", "access-token-2"]);
    assert.deepEqual(callsB, ["access-token-1", "access-token-2"]);

    releaseLate401();
    const resC = await opC;
    assert.equal(resC, "late-ok");
    assert.equal(refreshCount, 1);
    assert.deepEqual(lateCalls, ["access-token-1", "access-token-2"]);
  });

  it("clears credentials immediately on offline logout and discards stale in-flight refresh completions", async () => {
    const storage = createMemoryStorage();
    let resolveRefresh!: (val: AuthTokenResponse) => void;
    let logoutCalledWith: string | null = null;

    const api = createMockApi({
      refresh: async () =>
        new Promise<AuthTokenResponse>((resolve) => {
          resolveRefresh = resolve;
        }),
      logout: async (token) => {
        logoutCalledWith = token;
        throw new Error("Offline during logout");
      },
    });

    const manager = createSessionManager({ storage, api, now: () => NOW_MS });
    await manager.saveSession(makeTokens());

    const inflight = manager.refreshSession();
    await manager.logout();

    assert.equal(logoutCalledWith, "access-token-1");
    assert.equal(storage.data.size, 0);
    assert.equal(manager.getSnapshot().status, "unauthenticated");

    // Stale refresh finally resolves after logout — must NOT repopulate state or storage.
    resolveRefresh(
      makeTokens({
        accessToken: "stale-rotated-access",
        refreshToken: "stale-rotated-refresh",
      }),
    );

    const refreshResult = await inflight;
    assert.equal(refreshResult, null);
    assert.equal(storage.data.size, 0);
    assert.equal(manager.getSnapshot().status, "unauthenticated");
    assert.equal(manager.getSnapshot().session, null);
  });

  it("retains cached encrypted session with warning when fetchMe fails offline during restore", async () => {
    const storage = createMemoryStorage();
    const initial = createSessionManager({ storage, api: createMockApi(), now: () => NOW_MS });
    await initial.saveSession(makeTokens());

    const restarted = createSessionManager({
      storage,
      api: createMockApi({
        fetchMe: async () => {
          const err = new Error("Network request failed");
          err.name = "AbortError";
          throw err;
        },
      }),
      now: () => NOW_MS,
    });

    const snap = await restarted.restoreSession();
    assert.equal(snap.status, "authenticated");
    assert.equal(snap.session?.accessToken, "access-token-1");
    assert.match(snap.errorMessage ?? "", /timed out/i);
    assert.equal(storage.data.get(SESSION_STORAGE_KEYS.refreshToken), "refresh-token-1");
  });

  it("clears stored credentials on restore when backend api adapter is unconfigured", async () => {
    const storage = createMemoryStorage();
    const initial = createSessionManager({ storage, api: createMockApi(), now: () => NOW_MS });
    await initial.saveSession(makeTokens());

    const unconfigured = createSessionManager({ storage, api: null, now: () => NOW_MS });
    const snap = await unconfigured.restoreSession();

    assert.equal(snap.status, "unauthenticated");
    assert.equal(snap.session, null);
    assert.equal(storage.data.size, 0);
  });

  it("does not overwrite or wipe User B session when User A refresh races during storage write", async () => {
    let pauseFirstWrite!: () => void;
    let resumeFirstWrite!: () => void;
    let pausedOnce = false;
    const startedFirstWrite = new Promise<void>((resolve) => {
      pauseFirstWrite = resolve;
    });

    const storage = createMemoryStorage({
      onSetItem: async (key, value) => {
        if (!pausedOnce && key === SESSION_STORAGE_KEYS.accessToken && value === "user-a-rotated") {
          pausedOnce = true;
          pauseFirstWrite();
          await new Promise<void>((resolve) => {
            resumeFirstWrite = resolve;
          });
        }
      },
    });

    const api = createMockApi({
      refresh: async () =>
        makeTokens({
          accessToken: "user-a-rotated",
          refreshToken: "user-a-refresh-rotated",
          user: makeUser({ userId: "user-a", fullName: "User A" }),
        }),
    });

    const manager = createSessionManager({ storage, api, now: () => NOW_MS });
    await manager.saveSession(
      makeTokens({
        accessToken: "user-a-access",
        refreshToken: "user-a-refresh",
        user: makeUser({ userId: "user-a", fullName: "User A" }),
      }),
    );

    const refreshA = manager.refreshSession();
    await startedFirstWrite;

    // Account switch occurs while User A's refresh is mid-persist (waiting inside storage lock).
    const saveB = manager.saveSession(
      makeTokens({
        accessToken: "user-b-access",
        refreshToken: "user-b-refresh",
        user: makeUser({ userId: "user-b", fullName: "User B" }),
      }),
    );

    resumeFirstWrite();
    const [resA] = await Promise.all([refreshA, saveB]);

    assert.equal(resA, null);
    assert.equal(manager.getSnapshot().status, "authenticated");
    assert.equal(manager.getSnapshot().session?.user.userId, "user-b");
    assert.equal(storage.data.get(SESSION_STORAGE_KEYS.accessToken), "user-b-access");
    assert.equal(storage.data.get(SESSION_STORAGE_KEYS.refreshToken), "user-b-refresh");
  });

  it("refuses to replay a failed 401 request under User B after an account switch", async () => {
    const storage = createMemoryStorage();
    let refreshCalls = 0;
    const manager = createSessionManager({
      storage,
      api: createMockApi({
        refresh: async () => {
          refreshCalls += 1;
          return makeTokens();
        },
      }),
      now: () => NOW_MS,
    });

    await manager.saveSession(
      makeTokens({
        accessToken: "user-a-access",
        refreshToken: "user-a-refresh",
        user: makeUser({ userId: "user-a", fullName: "User A" }),
      }),
    );

    let releaseA!: () => void;
    let markStartedA!: () => void;
    const startedA = new Promise<void>((resolve) => {
      markStartedA = resolve;
    });
    const tokensSeen: string[] = [];
    const reqA = manager.executeWithAuthRetry(async (token) => {
      tokensSeen.push(token);
      markStartedA();
      await new Promise<void>((resolve) => {
        releaseA = resolve;
      });
      throw new ApiClientError("Expired", 401, null, { code: "UNAUTHORIZED" });
    });

    await startedA;

    // Switch account to User B before User A's request returns 401.
    await manager.saveSession(
      makeTokens({
        accessToken: "user-b-access",
        refreshToken: "user-b-refresh",
        user: makeUser({ userId: "user-b", fullName: "User B" }),
      }),
    );

    releaseA();
    await assert.rejects(() => reqA, (err: unknown) => err instanceof ApiClientError && err.status === 401);
    assert.deepEqual(tokensSeen, ["user-a-access"]);
    assert.equal(refreshCalls, 0);
  });

  it("retries a protected request strictly at most once even if retry also returns 401", async () => {
    const storage = createMemoryStorage();
    let refreshCalls = 0;
    const manager = createSessionManager({
      storage,
      api: createMockApi({
        refresh: async () => {
          refreshCalls += 1;
          return makeTokens({
            accessToken: "rotated-once",
            refreshToken: "refresh-once",
          });
        },
      }),
      now: () => NOW_MS,
    });

    await manager.saveSession(makeTokens());
    const tokensSeen: string[] = [];

    await assert.rejects(
      () =>
        manager.executeWithAuthRetry(async (token) => {
          tokensSeen.push(token);
          throw new ApiClientError("Still unauthorized", 401, null, { code: "UNAUTHORIZED" });
        }),
      (err: unknown) => err instanceof ApiClientError && err.status === 401,
    );

    assert.equal(refreshCalls, 1);
    assert.deepEqual(tokensSeen, ["access-token-1", "rotated-once"]);
  });

  it("transitions to expired if persisting rotated tokens fails after server rotation", async () => {
    let failNow = false;
    const storage = createMemoryStorage({
      onSetItem: (key) => {
        if (failNow && key === SESSION_STORAGE_KEYS.refreshToken) {
          throw new Error("Keystore full");
        }
      },
    });
    const manager = createSessionManager({
      storage,
      api: createMockApi({
        refresh: async () =>
          makeTokens({
            accessToken: "new-server-access",
            refreshToken: "new-server-refresh",
          }),
      }),
      now: () => NOW_MS,
    });

    await manager.saveSession(makeTokens());
    failNow = true;

    const result = await manager.refreshSession();
    assert.equal(result, null);
    assert.equal(manager.getSnapshot().status, "expired");
    assert.equal(manager.getSnapshot().session, null);
    assert.match(manager.getSnapshot().errorMessage ?? "", /unable to save/i);
    assert.equal(storage.data.size, 0);
  });

  it("keeps memory unauthenticated if saveSession fails mid-write while switching sessions", async () => {
    let failNext = false;
    const storage = createMemoryStorage({
      onSetItem: (key) => {
        if (failNext && key === SESSION_STORAGE_KEYS.user) {
          throw new Error("Simulated keystore write failure");
        }
      },
    });
    const manager = createSessionManager({
      storage,
      api: createMockApi(),
      now: () => NOW_MS,
    });

    await manager.saveSession(makeTokens({ user: makeUser({ userId: "user-1" }) }));
    failNext = true;

    await assert.rejects(
      () => manager.saveSession(makeTokens({ user: makeUser({ userId: "user-2" }) })),
      /keystore write failure/i,
    );
    assert.equal(storage.data.size, 0);
    assert.equal(manager.getSnapshot().status, "unauthenticated");
    assert.equal(manager.getSnapshot().session, null);
  });

  it("continues deleting remaining keys on partial delete error and cleans leftovers on restore", async () => {
    const storage = createMemoryStorage({
      failOnDeleteKey: SESSION_STORAGE_KEYS.expiresAtIso,
    });
    const manager = createSessionManager({
      storage,
      api: createMockApi(),
      now: () => NOW_MS,
    });

    await manager.saveSession(makeTokens());
    await manager.logout();

    // Tokens must be deleted even though deleting expiresAtIso threw.
    assert.equal(storage.data.get(SESSION_STORAGE_KEYS.accessToken), undefined);
    assert.equal(storage.data.get(SESSION_STORAGE_KEYS.refreshToken), undefined);
    assert.equal(storage.data.get(SESSION_STORAGE_KEYS.user), undefined);
    assert.equal(storage.data.size, 1);

    // Subsequent restore using healthy storage cleans up the orphaned key safely.
    const cleanStorage = createMemoryStorage();
    for (const [k, v] of storage.data.entries()) {
      cleanStorage.data.set(k, v);
    }
    const restarted = createSessionManager({
      storage: cleanStorage,
      api: createMockApi(),
      now: () => NOW_MS,
    });
    const snap = await restarted.restoreSession();
    assert.equal(snap.status, "unauthenticated");
    assert.equal(cleanStorage.data.size, 0);
  });

  it("compacts oversized user metadata safely under SecureStore's 2048-byte key limit", async () => {
    const storage = createMemoryStorage();
    const oversizedUser = makeUser({
      faculty: {
        id: "fac-1",
        collegeSlug: "paramedical",
        employeeCode: "EMP-1",
        designation: "Professor",
        courseTeacherAssignments: Array.from({ length: 25 }, (_, i) => ({
          courseId: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
          subjectId: `10000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
          sectionId: `20000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
          academicYearId: `30000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
        })),
        classTeacherAssignments: [],
      },
    });

    const manager = createSessionManager({
      storage,
      api: createMockApi({ fetchMe: async () => oversizedUser }),
      now: () => NOW_MS,
    });
    await manager.saveSession(makeTokens({ user: oversizedUser }));

    const storedUserJson = storage.data.get(SESSION_STORAGE_KEYS.user) ?? "";
    assert.ok(new TextEncoder().encode(storedUserJson).byteLength <= 1900);

    const restarted = createSessionManager({
      storage,
      api: createMockApi({ fetchMe: async () => oversizedUser }),
      now: () => NOW_MS,
    });
    const snap = await restarted.restoreSession();
    assert.equal(snap.status, "authenticated");
    assert.equal(snap.session?.user.userId, oversizedUser.userId);
  });

  it("clears session and transitions to expired on malformed refresh response payload", async () => {
    const storage = createMemoryStorage();
    const manager = createSessionManager({
      storage,
      api: createMockApi({
        refresh: async () =>
          makeTokens({
            accessToken: "",
            expiresAtIso: "not-an-iso-timestamp",
          }),
      }),
      now: () => NOW_MS,
    });

    await manager.saveSession(makeTokens());
    const result = await manager.refreshSession();
    assert.equal(result, null);
    assert.equal(manager.getSnapshot().status, "expired");
    assert.equal(manager.getSnapshot().session, null);
    assert.equal(storage.data.size, 0);
  });
});
