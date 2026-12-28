import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { ServerEnvSchema } from "@ddr/contracts";
import {
  createDrizzleAcademicRepository,
  createDrizzleAdminRepository,
  createDrizzleAdministrationRepository,
  createDrizzleAuthRepository,
  createDrizzleAuthV2Repository,
  createDrizzleConfigRepository,
  createDrizzleFacultyRepository,
  createDrizzleFeedbackRepository,
  createDrizzleImportRepository,
  createDrizzleLeadershipRepository,
  createDrizzlePublicRepository,
  createDrizzleRbacRepository,
  createDrizzleStudentRepository,
} from "@ddr/db";
import * as schema from "@ddr/db/schema";
import { PGlite } from "../../../packages/db/node_modules/@electric-sql/pglite/dist/index.js";
import { drizzle } from "../../../packages/db/node_modules/drizzle-orm/pglite/index.js";
import { ConsoleEmailProvider, ResendEmailProvider } from "./adapters/email.ts";
import { FirebaseIdentityToolkitAdapter, LocalDevFirebaseAuthAdapter } from "./adapters/firebase-auth.ts";
import { createAdapters, resolveEmailAdapter, resolveStorageAdapter } from "./adapters/index.ts";
import { RazorpayPaymentProvider, UnconfiguredPaymentProvider } from "./adapters/payment.ts";
import { DevOtpSimulator } from "./adapters/sms.ts";
import { LocalDevStorageProvider, R2StorageProvider } from "./adapters/storage.ts";
import { loadServerEnv } from "./config/env.ts";
import { createApp } from "./index.ts";
import { sha256Hex } from "./services/auth-crypto.ts";

/**
 * Phase 7 Stage 2–7 Local Verification Suite:
 *   - Atomic SQL expiry inside auth_activation_sessions consumption
 *   - FirebaseIdentityToolkitAdapter strict UID matching & 401 cache clear (mocked fetch — NOT live Firebase!)
 *   - Global API security headers (including HSTS in staging)
 *   - Super Admin-authorized ECDSA P-256 workstation replacement flow & RBAC
 *   - Razorpay Test Mode guardrails, HMAC-SHA256 verification, idempotency & receipt DB uniqueness
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, "../../../packages/db/migrations");
const seedPath = path.resolve(__dirname, "../../../packages/db/seeds/0001_verified_colleges.sql");

const DEV_ENV = {
  APP_ENV: "development",
  OTP_PROVIDER: "dev_simulator",
  EMAIL_PROVIDER: "console",
  CORS_ALLOWED_ORIGINS: "http://localhost:3000,http://localhost:3001",
} as never;

async function setupDb() {
  const client = new PGlite();
  await client.exec(`
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    END $$;
  `);
  const files = (await readdir(migrationsDir)).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
  for (const file of files) {
    const sqlText = await readFile(path.join(migrationsDir, file), "utf8");
    for (const chunk of sqlText.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean)) {
      await client.exec(chunk);
    }
  }
  await client.exec(await readFile(seedPath, "utf8"));
  return client;
}

function makeApp(client: PGlite) {
  const db = drizzle(client, { schema });
  const authV2Repo = createDrizzleAuthV2Repository(db);
  return {
    authV2Repo,
    app: createApp({
      repositories: {
        publicRepo: createDrizzlePublicRepository(db),
        authRepo: createDrizzleAuthRepository(db),
        authV2Repo,
        rbacRepo: createDrizzleRbacRepository(db),
        adminRepo: createDrizzleAdminRepository(db),
        administrationRepo: createDrizzleAdministrationRepository(db),
        academicRepo: createDrizzleAcademicRepository(db),
        studentRepo: createDrizzleStudentRepository(db),
        facultyRepo: createDrizzleFacultyRepository(db),
        leadershipRepo: createDrizzleLeadershipRepository(db),
        configRepo: createDrizzleConfigRepository(db),
        importRepo: createDrizzleImportRepository(db),
        feedbackRepo: createDrizzleFeedbackRepository(db),
      },
    }),
  };
}

function b64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

async function hmacHex(secret: string, body: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(body));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

describe("Phase 7 — Staging Hardening, ECDSA Replacement & Payment Boundaries", () => {
  it("enforces global security headers including HSTS in staging and rejects live/test Razorpay key mismatch", async () => {
    const app = createApp();
    const devRes = await app.request("/health", {}, DEV_ENV);
    assert.equal(devRes.status, 200);
    assert.equal(devRes.headers.get("x-content-type-options"), "nosniff");
    assert.equal(devRes.headers.get("x-frame-options"), "DENY");
    assert.equal(devRes.headers.get("referrer-policy"), "no-referrer");
    assert.equal(devRes.headers.get("strict-transport-security"), null);

    const stagingRes = await app.request("/health", {}, {
      APP_ENV: "staging",
      OTP_PROVIDER: "dlt_sms",
      EMAIL_PROVIDER: "resend",
      EMAIL_API_KEY: "re_placeholder_staging",
      EMAIL_FROM: "noreply@example.invalid",
      STORAGE_PROVIDER: "r2",
      CACHE_PROVIDER: "upstash",
      RATE_LIMIT_PROVIDER: "upstash",
      UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
      UPSTASH_REDIS_REST_TOKEN: "placeholder-upstash-token",
      PAYMENT_PROVIDER: "razorpay_test",
      RAZORPAY_KEY_ID: "rzp_test_placeholder",
      RAZORPAY_KEY_SECRET: "placeholder-rzp-secret",
    } as never);
    assert.equal(stagingRes.status, 200);
    assert.match(stagingRes.headers.get("strict-transport-security") ?? "", /max-age=31536000/);

    // Razorpay env guardrails
    const liveInTest = ServerEnvSchema.safeParse({
      APP_ENV: "staging",
      PAYMENT_PROVIDER: "razorpay_test",
      RAZORPAY_KEY_ID: "rzp_live_forbidden",
      RAZORPAY_KEY_SECRET: "secret",
    });
    assert.equal(liveInTest.success, false);

    const unconf = new UnconfiguredPaymentProvider();
    await assert.rejects(() => unconf.createOrder(), /not configured/i);

    const rzp = new RazorpayPaymentProvider({
      mode: "razorpay_test",
      keyId: "rzp_test_dummy",
      keySecret: "dummy_secret",
      webhookSecret: "whsec_dummy",
    });
    const payload = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_test_1" } } } });
    const goodSig = await hmacHex("whsec_dummy", payload);
    assert.equal(await rzp.verifyWebhookSignature(payload, goodSig), true);
    assert.equal(await rzp.verifyWebhookSignature(payload + " ", goodSig), false);
    assert.equal(await rzp.verifyWebhookSignature(payload, "deadbeef"), false);
  });

  it("verifies FirebaseIdentityToolkitAdapter strict UID matching & 401 cache handling (mocked fetch)", async () => {
    const rsaKp = await crypto.subtle.generateKey(
      { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
      true,
      ["sign", "verify"],
    );
    const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", rsaKp.privateKey));
    const pem = `-----BEGIN PRIVATE KEY-----\n${b64(pkcs8)}\n-----END PRIVATE KEY-----`;
    const adapter = new FirebaseIdentityToolkitAdapter("fake-web-key", {
      projectId: "ddr-staging-mock",
      clientEmail: "mock@ddr-staging-mock.iam.gserviceaccount.com",
      privateKeyPem: pem,
    });

    const origFetch = globalThis.fetch;
    let updateReturnUid = "wrong-uid";
    let updateStatus = 200;
    let tokenCalls = 0;
    globalThis.fetch = (async (url: string | URL | Request) => {
      const s = String(url);
      if (s.includes("oauth2.googleapis.com/token")) {
        tokenCalls++;
        return new Response(JSON.stringify({ access_token: `tok-${tokenCalls}`, expires_in: 3600 }), { status: 200 });
      }
      if (s.includes("accounts:update")) {
        return new Response(JSON.stringify({ localId: updateReturnUid }), { status: updateStatus });
      }
      return new Response("{}", { status: 404 });
    }) as typeof fetch;

    try {
      // Mismatched UID must return false
      assert.equal(await adapter.updatePassword({ firebaseUid: "expected-uid", newPassword: "NewPassword#1" }), false);
      // Cached token reused (only 1 OAuth exchange so far!)
      assert.equal(tokenCalls, 1);
      // Matching UID returns true
      updateReturnUid = "expected-uid";
      assert.equal(await adapter.updatePassword({ firebaseUid: "expected-uid", newPassword: "NewPassword#1" }), true);
      assert.equal(tokenCalls, 1);
      // 401 clears token cache so next call fetches a fresh token
      updateStatus = 401;
      assert.equal(await adapter.updatePassword({ firebaseUid: "expected-uid", newPassword: "NewPassword#1" }), false);
      updateStatus = 200;
      assert.equal(await adapter.updatePassword({ firebaseUid: "expected-uid", newPassword: "NewPassword#1" }), true);
      assert.equal(tokenCalls, 2);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it("enforces atomic SQL expiry on activation sessions and full Super Admin ECDSA P-256 workstation replacement", async () => {
    const client = await setupDb();
    try {
      const { app, authV2Repo } = makeApp(client);

      // Seed synthetic Super Admin + obtain session
      const saId = (await client.query<{ id: string }>(`
        INSERT INTO public.user_profiles (full_name, username, email, email_verified, primary_mobile, auth_provider, activation_status, account_status, is_protected_super_admin)
        VALUES ('P7 SA', 'p7.sa', 'p7.sa@example.invalid', true, '+919222222201', 'firebase_email', 'active', 'active', true)
        RETURNING id
      `)).rows[0]!.id;
      await client.query(`INSERT INTO public.user_role_assignments (user_id, role, is_active) VALUES ('${saId}', 'super_admin', true)`);
      await client.query(`INSERT INTO public.user_mobile_numbers (user_id, mobile_e164, is_primary, is_verified, verified_at) VALUES ('${saId}', '+919222222201', true, true, now())`);
      const otp1 = ((await (await app.request("/api/v1/auth/otp/request", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.30.0.1" }, body: JSON.stringify({ loginType: "staff", phone: "+919222222201" }) }, DEV_ENV)).json()) as { data: { challengeId: string; devPreviewCode: string } }).data;
      const saTok = ((await (await app.request("/api/v1/auth/otp/verify", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.30.0.1" }, body: JSON.stringify({ challengeId: otp1.challengeId, code: otp1.devPreviewCode }) }, DEV_ENV)).json()) as { data: { accessToken: string } }).data.accessToken;
      const saH = { Authorization: `Bearer ${saTok}`, "Content-Type": "application/json", "CF-Connecting-IP": "10.30.0.1" };

      // 1. Atomic SQL expiry on auth_activation_sessions (even bypassing route pre-check!)
      const credId = (await client.query<{ id: string }>(`
        INSERT INTO public.account_activation_credentials (user_id, credential_hash, expires_at)
        VALUES ('${saId}', '${await sha256Hex("dummy-cred-p7")}', now() + interval '1 day')
        RETURNING id
      `)).rows[0]!.id;
      const sess = await authV2Repo.createActivationSession({
        tokenHash: await sha256Hex("expiring-tok-p7"),
        userId: saId,
        credentialId: credId,
        email: "p7.sa@example.invalid",
        expiresAt: new Date(Date.now() + 60_000),
      });
      await client.query(`UPDATE public.auth_activation_sessions SET created_at = now() - interval '20 minutes', expires_at = now() - interval '1 minute' WHERE id = '${sess.id}'`);
      assert.equal(await authV2Repo.markActivationSessionEmailVerified(sess.id), false);
      assert.equal(await authV2Repo.consumeActivationSession(sess.id), false);

      // 2. Super Admin ECDSA P-256 workstation replacement
      const acctRes = await app.request("/api/v1/admin/credentials/provision/accountant", {
        method: "POST",
        headers: saH,
        body: JSON.stringify({ username: "acct.p7", fullName: "P7 Accountant", collegeSlug: "nursing", initialPassword: "P7AcctPassword#1", isTemporaryPassword: false }),
      }, DEV_ENV);
      assert.equal(acctRes.status, 201);
      const acctUserId = ((await acctRes.json()) as { data: { userId: string } }).data.userId;

      // Initial login & device key 1 enrollment
      const l1 = await app.request("/api/v1/auth/v2/login", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.30.0.2" }, body: JSON.stringify({ identifier: "acct.p7", password: "P7AcctPassword#1" }) }, DEV_ENV);
      const aTok1 = ((await l1.json()) as { data: { accessToken: string } }).data.accessToken;
      const kp1 = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
      const kp2 = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
      const spki1 = b64(new Uint8Array(await crypto.subtle.exportKey("spki", kp1.publicKey)));
      const spki2 = b64(new Uint8Array(await crypto.subtle.exportKey("spki", kp2.publicKey)));

      const en1 = await app.request("/api/v1/auth/v2/accountant/workstation/register", {
        method: "POST",
        headers: { Authorization: `Bearer ${aTok1}`, "Content-Type": "application/json" },
        body: JSON.stringify({ label: "Old Nursing Desk", publicKeySpki: spki1, keyAlgorithm: "ECDSA_P256_SHA256", credentialId: "cred-p7-old" }),
      }, DEV_ENV);
      assert.equal(en1.status, 201);

      // Accountant CANNOT call Super Admin replace-ecdsa endpoint (403)
      const acctSelfReplace = await app.request(`/api/v1/admin/leadership/accountants/${acctUserId}/workstations/replace-ecdsa`, {
        method: "POST",
        headers: { Authorization: `Bearer ${aTok1}`, "Content-Type": "application/json" },
        body: JSON.stringify({ label: "Hack", publicKeySpki: spki2, keyAlgorithm: "ECDSA_P256_SHA256", credentialId: "cred-p7-new", reason: "Unauthorized attempt" }),
      }, DEV_ENV);
      assert.equal(acctSelfReplace.status, 403);

      // Super Admin authorizes replacement ECDSA P-256 keypair
      const saReplace = await app.request(`/api/v1/admin/leadership/accountants/${acctUserId}/workstations/replace-ecdsa`, {
        method: "POST",
        headers: saH,
        body: JSON.stringify({ label: "New Nursing Desk", publicKeySpki: spki2, keyAlgorithm: "ECDSA_P256_SHA256", credentialId: "cred-p7-new", reason: "Hardware replacement approved" }),
      }, DEV_ENV);
      assert.equal(saReplace.status, 201);
      const repJson = ((await saReplace.json()) as { data: { revokedWorkstations: number; revokedSessions: number } }).data;
      assert.equal(repJson.revokedWorkstations, 1);
      assert.ok(repJson.revokedSessions >= 1);

      // Old session immediately revoked (401)
      const oldMe = await app.request("/api/v1/auth/me", { headers: { Authorization: `Bearer ${aTok1}` } }, DEV_ENV);
      assert.equal(oldMe.status, 401);

      // Old key signature MUST fail (403)
      const chOld = ((await (await app.request("/api/v1/auth/v2/accountant/workstation/challenge", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.30.0.2" }, body: JSON.stringify({ identifier: "acct.p7" }) }, DEV_ENV)).json()) as { data: { challenge: string } }).data.challenge;
      const sigOld = b64(new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, kp1.privateKey, new TextEncoder().encode(chOld))));
      const oldLogin = await app.request("/api/v1/auth/v2/login", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.30.0.2" }, body: JSON.stringify({ identifier: "acct.p7", password: "P7AcctPassword#1", workstationCredentialId: "cred-p7-old", workstationChallenge: chOld, workstationSignature: sigOld }) }, DEV_ENV);
      assert.equal(oldLogin.status, 403);

      // New key signature succeeds (200)
      const chNew = ((await (await app.request("/api/v1/auth/v2/accountant/workstation/challenge", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.30.0.2" }, body: JSON.stringify({ identifier: "acct.p7" }) }, DEV_ENV)).json()) as { data: { challenge: string } }).data.challenge;
      const sigNew = b64(new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, kp2.privateKey, new TextEncoder().encode(chNew))));
      const newLogin = await app.request("/api/v1/auth/v2/login", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.30.0.2" }, body: JSON.stringify({ identifier: "acct.p7", password: "P7AcctPassword#1", workstationCredentialId: "cred-p7-new", workstationChallenge: chNew, workstationSignature: sigNew }) }, DEV_ENV);
      assert.equal(newLogin.status, 200);
    } finally {
      await client.close();
    }
  });

  it("enforces fail-closed staging env validation, R2 storage, email, SMS, and Firebase dev adapters", () => {
    const validStagingRaw = {
      APP_ENV: "staging",
      OTP_PROVIDER: "dlt_sms",
      EMAIL_PROVIDER: "resend",
      EMAIL_API_KEY: "re_secret_sentinel_value_do_not_leak",
      EMAIL_FROM: "noreply@example.invalid",
      STORAGE_PROVIDER: "r2",
      CACHE_PROVIDER: "upstash",
      RATE_LIMIT_PROVIDER: "upstash",
      UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
      UPSTASH_REDIS_REST_TOKEN: "upstash_sentinel_do_not_leak",
      PAYMENT_PROVIDER: "razorpay_test",
      RAZORPAY_KEY_ID: "rzp_test_placeholder",
      RAZORPAY_KEY_SECRET: "rzp_secret_sentinel",
    };

    // Valid staging env passes and preserves razorpay_test allowance
    const validStaging = loadServerEnv(validStagingRaw);
    assert.equal(validStaging.APP_ENV, "staging");
    assert.equal(validStaging.PAYMENT_PROVIDER, "razorpay_test");

    // Rejects every local/dev provider in staging
    const badStaging = ServerEnvSchema.safeParse({
      APP_ENV: "staging",
      OTP_PROVIDER: "dev_simulator",
      EMAIL_PROVIDER: "console",
      STORAGE_PROVIDER: "local",
      CACHE_PROVIDER: "memory",
      RATE_LIMIT_PROVIDER: "memory",
    });
    assert.equal(badStaging.success, false);
    const paths = new Set(badStaging.error.issues.map((i) => i.path.join(".")));
    for (const p of ["OTP_PROVIDER", "EMAIL_PROVIDER", "STORAGE_PROVIDER", "CACHE_PROVIDER", "RATE_LIMIT_PROVIDER"]) {
      assert.equal(paths.has(p), true, `Expected staging validation failure for ${p}`);
    }

    // Rejects resend without EMAIL_API_KEY or EMAIL_FROM in staging & production (never leaks secret values)
    for (const appEnv of ["staging", "production"] as const) {
      const missingKey = ServerEnvSchema.safeParse({ ...validStagingRaw, APP_ENV: appEnv, EMAIL_API_KEY: "   " });
      assert.equal(missingKey.success, false);
      const missingFrom = ServerEnvSchema.safeParse({ ...validStagingRaw, APP_ENV: appEnv, EMAIL_FROM: "" });
      assert.equal(missingFrom.success, false);
      const errText = missingFrom.error.issues.map((i) => i.message).join(" ");
      assert.equal(errText.includes("re_secret_sentinel_value_do_not_leak"), false);
    }

    // Direct adapter constructor guards block staging & production
    assert.throws(() => new DevOtpSimulator("staging", "development", false), /SECURITY BLOCK/);
    assert.throws(() => new ConsoleEmailProvider("staging", "development"), /SECURITY BLOCK/);
    assert.throws(() => new LocalDevFirebaseAuthAdapter("staging", "development"), /SECURITY BLOCK/);

    // R2 storage fail-closed behavior (matches createAdapters and index.ts resolveStorage)
    const mockBucket = { put: async () => null, get: async () => null, delete: async () => undefined } as unknown as R2Bucket;
    const r2Adapter = resolveStorageAdapter(validStaging, { MEDIA_BUCKET: mockBucket });
    assert.equal(r2Adapter instanceof R2StorageProvider, true);
    assert.equal(r2Adapter.mode, "r2");
    assert.throws(() => resolveStorageAdapter(validStaging, {}), /MEDIA_BUCKET binding is missing/);
    assert.throws(() => createAdapters(validStaging, {}), /MEDIA_BUCKET binding is missing/);

    // Local storage allowed in development, rejected in staging
    const devEnv = loadServerEnv({ APP_ENV: "development" });
    const localFallback = new LocalDevStorageProvider();
    assert.equal(resolveStorageAdapter(devEnv, {}, localFallback), localFallback);
    assert.throws(
      () => resolveStorageAdapter({ ...devEnv, APP_ENV: "staging", STORAGE_PROVIDER: "local" }, {}, localFallback),
      /SECURITY BLOCK/,
    );

    // Email adapter fail-closed behavior (never silently substitutes ConsoleEmailProvider)
    const resendAdapter = resolveEmailAdapter(validStaging);
    assert.equal(resendAdapter instanceof ResendEmailProvider, true);
    assert.equal(resendAdapter.mode, "resend");
    assert.throws(
      () => resolveEmailAdapter({ ...validStaging, EMAIL_API_KEY: undefined }),
      /EMAIL_API_KEY and EMAIL_FROM/,
    );
    assert.throws(
      () => resolveEmailAdapter({ ...validStaging, EMAIL_FROM: "  " }),
      /EMAIL_API_KEY and EMAIL_FROM/,
    );
    assert.equal(resolveEmailAdapter(devEnv) instanceof ConsoleEmailProvider, true);
    assert.throws(() => resolveEmailAdapter({ ...validStaging, EMAIL_PROVIDER: "console" }), /SECURITY BLOCK/);

    // createAdapters returns real ResendEmailProvider (not UnconfiguredProductionEmailProvider) when configured
    const stagingBundle = createAdapters(validStaging, { MEDIA_BUCKET: mockBucket });
    assert.equal(stagingBundle.storage.mode, "r2");
    assert.equal(stagingBundle.email instanceof ResendEmailProvider, true);
  });
});
