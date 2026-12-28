import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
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
import { LocalDevFirebaseAuthAdapter } from "./adapters/firebase-auth.ts";
import { MemoryRateLimitProvider } from "./adapters/rate-limit.ts";
import type { EmailProvider, RateLimitProvider } from "./adapters/types.ts";
import { createApp } from "./index.ts";
import { sha256Hex } from "./services/auth-crypto.ts";

/**
 * Phase 7 — Final Integrated Security Remediation Regression Suite
 * Covers: H-1, M-1, M-2, M-3, M-4, L-1, L-2, L-3, L-4.
 * Runs 100% locally on offline PGlite with zero external connections.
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

const STAGING_ENV = {
  APP_ENV: "staging",
  OTP_PROVIDER: "dlt_sms",
  EMAIL_PROVIDER: "resend",
  EMAIL_API_KEY: "re_mock_staging_only",
  EMAIL_FROM: "noreply@example.invalid",
  STORAGE_PROVIDER: "r2",
  CACHE_PROVIDER: "upstash",
  RATE_LIMIT_PROVIDER: "upstash",
  UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
  UPSTASH_REDIS_REST_TOKEN: "mock_upstash_token",
  PAYMENT_PROVIDER: "razorpay_test",
  RAZORPAY_KEY_ID: "rzp_test_mock_only",
  RAZORPAY_KEY_SECRET: "mock_rzp_secret",
} as never;

const PROD_ENV = {
  APP_ENV: "production",
  NODE_ENV: "production",
  OTP_PROVIDER: "dlt_sms",
  EMAIL_PROVIDER: "resend",
  EMAIL_API_KEY: "re_mock_prod_only",
  EMAIL_FROM: "noreply@example.invalid",
  STORAGE_PROVIDER: "r2",
  CACHE_PROVIDER: "upstash",
  RATE_LIMIT_PROVIDER: "upstash",
  UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
  UPSTASH_REDIS_REST_TOKEN: "mock_upstash_token",
  PAYMENT_PROVIDER: "unconfigured",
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

function makeApp(
  client: PGlite,
  opts?: { rateLimitProvider?: RateLimitProvider; emailProvider?: EmailProvider; fb?: LocalDevFirebaseAuthAdapter },
) {
  const db = drizzle(client, { schema });
  const authV2Repo = createDrizzleAuthV2Repository(db);
  const emailProvider: EmailProvider = opts?.emailProvider ?? {
    mode: "resend",
    send: async () => ({ accepted: true, id: "mock-email-id" }),
  };
  const fb = opts?.fb ?? new LocalDevFirebaseAuthAdapter("development", "test");
  return {
    db,
    authV2Repo,
    app: createApp({
      firebaseAuthProvider: fb,
      emailProvider,
      rateLimitProvider: opts?.rateLimitProvider ?? new MemoryRateLimitProvider(),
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

describe("Phase 7 — Final Security Remediation (H-1 through L-4)", () => {
  it("H-1, M-1, M-2, L-2, L-3: suppresses OTP in staging/prod, blocks legacy SMS OTP & enforces rate limits/Content-Length/cleanup", async () => {
    const client = await setupDb();
    try {
      const sentEmails: string[] = [];
      const mockEmail: EmailProvider = {
        mode: "resend",
        send: async (msg) => {
          sentEmails.push(msg.text);
          return { accepted: true, id: "mock-id" };
        },
      };
      const { app, authV2Repo } = makeApp(client, { emailProvider: mockEmail });

      // Seed active Super Admin (development login helper)
      const saId = (await client.query<{ id: string }>(`
        INSERT INTO public.user_profiles (full_name, username, email, email_verified, primary_mobile, auth_provider, activation_status, account_status, is_protected_super_admin)
        VALUES ('Rem SA', 'rem.sa', 'rem.sa@example.invalid', true, '+919444444401', 'firebase_email', 'active', 'active', true)
        RETURNING id
      `)).rows[0]!.id;
      await client.query(`INSERT INTO public.user_role_assignments (user_id, role, is_active) VALUES ('${saId}', 'super_admin', true)`);
      await client.query(`INSERT INTO public.user_mobile_numbers (user_id, mobile_e164, is_primary, is_verified, verified_at) VALUES ('${saId}', '+919444444401', true, true, now())`);

      const otpReq = await app.request("/api/v1/auth/otp/request", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.40.0.1" }, body: JSON.stringify({ loginType: "staff", phone: "+919444444401" }) }, DEV_ENV);
      const otpData = ((await otpReq.json()) as { data: { challengeId: string; devPreviewCode: string } }).data;
      const saTok = ((await (await app.request("/api/v1/auth/otp/verify", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.40.0.1" }, body: JSON.stringify({ challengeId: otpData.challengeId, code: otpData.devPreviewCode }) }, DEV_ENV)).json()) as { data: { accessToken: string } }).data.accessToken;
      const saH = { Authorization: `Bearer ${saTok}`, "Content-Type": "application/json", "CF-Connecting-IP": "10.40.0.1" };

      // Seed academic rows for valid student provisioning (Faculty is non-login since Migration 0009)
      const pId = (await client.query<{ id: string }>("SELECT id FROM public.colleges WHERE slug = 'paramedical'")).rows[0]!.id;
      const ayH1 = (await client.query<{ id: string }>(`INSERT INTO public.academic_years (label, starts_on, ends_on, is_current) VALUES ('2026-27', '2026-07-01', '2027-06-30', true) RETURNING id`)).rows[0]!.id;
      const crsH1 = (await client.query<{ id: string }>(`INSERT INTO public.courses (college_id, slug, code, title) VALUES ('${pId}', 'h1-crs', 'H1C', 'H1 Course') RETURNING id`)).rows[0]!.id;
      const clsH1 = (await client.query<{ id: string }>(`INSERT INTO public.classes (college_id, course_id, academic_year_id, code, name) VALUES ('${pId}', '${crsH1}', '${ayH1}', 'H1CL', 'H1 Class') RETURNING id`)).rows[0]!.id;
      const secH1 = (await client.query<{ id: string }>(`INSERT INTO public.sections (class_id, label) VALUES ('${clsH1}', 'A') RETURNING id`)).rows[0]!.id;

      // Provision student to get activation credential
      const facRes = await app.request("/api/v1/admin/credentials/provision/student", {
        method: "POST",
        headers: saH,
        body: JSON.stringify({
          username: "fac.rem.h1",
          fullName: "H1 Student",
          phone: "+919444444402",
          collegeSlug: "paramedical",
          courseId: crsH1,
          academicYearId: ayH1,
          classId: clsH1,
          sectionId: secH1,
          admissionNumber: "ADM-H1-001",
          admittedOn: "2026-07-10",
        }),
      }, DEV_ENV);
      assert.equal(facRes.status, 201);
      const actCred = ((await facRes.json()) as { data: { oneTimeActivationCredential: string } }).data.oneTimeActivationCredential;

      // H-1: Under STAGING, activate/start MUST NOT return devPreviewCode
      const stgAct = await app.request("/api/v1/auth/v2/activate/start", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.40.0.2" },
        body: JSON.stringify({ username: "fac.rem.h1", activationCredential: actCred, email: "fac.h1@example.invalid" }),
      }, STAGING_ENV);
      assert.equal(stgAct.status, 200);
      const stgActJson = (await stgAct.json()) as { data: { devPreviewCode?: string } };
      assert.equal(stgActJson.data.devPreviewCode, undefined, "CRITICAL H-1: devPreviewCode leaked in staging activate/start!");

      // H-1: Under STAGING & PRODUCTION, password-reset/request MUST NOT return devPreviewCode
      const stgReset = await app.request("/api/v1/auth/v2/password-reset/request", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.40.0.3" },
        body: JSON.stringify({ email: "rem.sa@example.invalid" }),
      }, STAGING_ENV);
      assert.equal(stgReset.status, 200);
      assert.equal(((await stgReset.json()) as { data: { devPreviewCode?: string } }).data.devPreviewCode, undefined);

      const prodReset = await app.request("/api/v1/auth/v2/password-reset/request", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.40.0.4" },
        body: JSON.stringify({ email: "different.sa@example.invalid" }),
      }, PROD_ENV);
      assert.equal(prodReset.status, 200);
      assert.equal(((await prodReset.json()) as { data: { devPreviewCode?: string } }).data.devPreviewCode, undefined);

      // M-1: Legacy SMS OTP disabled in staging & production
      for (const env of [STAGING_ENV, PROD_ENV]) {
        const r1 = await app.request("/api/v1/auth/otp/request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ loginType: "staff", phone: "+919444444401" }) }, env);
        assert.equal(r1.status, 503);
        const r2 = await app.request("/api/v1/auth/otp/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ challengeId: crypto.randomUUID(), code: "123456" }) }, env);
        assert.equal(r2.status, 503);
        const r3 = await app.request("/api/v1/auth/recovery/request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone: "+919444444401" }) }, env);
        assert.equal(r3.status, 503);
      }

      // M-1: Even in dev_simulator, an unverified accountant session is denied on financial endpoints (403)
      const acctId = (await client.query<{ id: string }>(`
        INSERT INTO public.user_profiles (full_name, username, primary_mobile, auth_provider, activation_status, account_status)
        VALUES ('Legacy Acct', 'leg.acct', '+919444444409', 'accountant_local', 'active', 'active')
        RETURNING id
      `)).rows[0]!.id;
      const nId = (await client.query<{ id: string }>("SELECT id FROM public.colleges WHERE slug = 'nursing'")).rows[0]!.id;
      await client.query(`INSERT INTO public.user_role_assignments (user_id, role, is_active) VALUES ('${acctId}', 'accountant', true)`);
      await client.query(`INSERT INTO public.user_college_assignments (user_id, college_id, is_primary, is_active) VALUES ('${acctId}', '${nId}', true, true)`);
      await client.query(`INSERT INTO public.user_mobile_numbers (user_id, mobile_e164, is_primary, is_verified, verified_at) VALUES ('${acctId}', '+919444444409', true, true, now())`);
      const acctOtp = ((await (await app.request("/api/v1/auth/otp/request", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.40.0.8" }, body: JSON.stringify({ loginType: "staff", phone: "+919444444409" }) }, DEV_ENV)).json()) as { data: { challengeId: string; devPreviewCode: string } }).data;
      const acctVerify = await app.request("/api/v1/auth/otp/verify", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.40.0.8" }, body: JSON.stringify({ challengeId: acctOtp.challengeId, code: acctOtp.devPreviewCode }) }, DEV_ENV);
      assert.equal(acctVerify.status, 200);
      const acctTok = ((await acctVerify.json()) as { data: { accessToken: string } }).data.accessToken;
      const acctFeeDenied = await app.request("/api/v1/fees/college/nursing/overview", { headers: { Authorization: `Bearer ${acctTok}` } }, DEV_ENV);
      assert.equal(acctFeeDenied.status, 403);

      // M-2: Rate limiting on activate/complete & auth/refresh
      let saw429Act = false;
      for (let i = 0; i < 12; i++) {
        const res = await app.request("/api/v1/auth/v2/activate/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.40.0.50" },
          body: JSON.stringify({}),
        }, DEV_ENV);
        if (res.status === 429) {
          assert.ok(res.headers.get("retry-after"));
          saw429Act = true;
          break;
        }
      }
      assert.equal(saw429Act, true, "Expected 429 on repeated activate/complete");

      let saw429Refresh = false;
      for (let i = 0; i < 32; i++) {
        const res = await app.request("/api/v1/auth/refresh", {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.40.0.51" },
          body: JSON.stringify({ refreshToken: "x".repeat(32) }),
        }, DEV_ENV);
        if (res.status === 429) {
          saw429Refresh = true;
          break;
        }
      }
      assert.equal(saw429Refresh, true, "Expected 429 on repeated auth/refresh");

      // M-2: Distributed rate limiter failure MUST fail closed (503)
      const brokenLimiter: RateLimitProvider = {
        mode: "upstash",
        check: async () => { throw new Error("upstash_timeout"); },
      };
      const brokenApp = makeApp(client, { rateLimitProvider: brokenLimiter }).app;
      const failClosedRes = await brokenApp.request("/api/v1/auth/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: "x".repeat(32) }),
      }, DEV_ENV);
      assert.equal(failClosedRes.status, 503);

      // L-2: Content-Length early guards on feedback attachment upload
      const badCl = await app.request(`/api/v1/feedback/tickets/${crypto.randomUUID()}/attachments`, {
        method: "POST",
        headers: { Authorization: `Bearer ${saTok}`, "Content-Length": "not-a-number" },
      }, DEV_ENV);
      assert.equal(badCl.status, 400);
      const hugeCl = await app.request(`/api/v1/feedback/tickets/${crypto.randomUUID()}/attachments`, {
        method: "POST",
        headers: { Authorization: `Bearer ${saTok}`, "Content-Length": String(20 * 1024 * 1024) },
      }, DEV_ENV);
      assert.equal(hugeCl.status, 413);

      // L-3: Unknown workstation challenge does NOT bloat DB with userId=null rows
      const chBefore = Number((await client.query<{ cnt: number }>("SELECT count(*)::int AS cnt FROM public.accountant_workstation_challenges")).rows[0]!.cnt);
      const unkCh = await app.request("/api/v1/auth/v2/accountant/workstation/challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.40.0.60" },
        body: JSON.stringify({ identifier: "nonexistent.acct" }),
      }, DEV_ENV);
      assert.equal(unkCh.status, 200);
      const chAfter = Number((await client.query<{ cnt: number }>("SELECT count(*)::int AS cnt FROM public.accountant_workstation_challenges")).rows[0]!.cnt);
      assert.equal(chAfter, chBefore);

      // L-3: purgeExpiredAuthArtifacts deletes ONLY expired (>60m) rows, preserves active rows, idempotent
      await client.query(`INSERT INTO public.accountant_workstation_challenges (user_id, challenge_hash, created_at, expires_at) VALUES ('${acctId}', '${await sha256Hex("old-ch")}', now() - interval '4 hours', now() - interval '3 hours')`);
      await client.query(`INSERT INTO public.accountant_workstation_challenges (user_id, challenge_hash, expires_at) VALUES ('${acctId}', '${await sha256Hex("fresh-ch")}', now() + interval '5 minutes')`);
      const p1 = await authV2Repo.purgeExpiredAuthArtifacts(60);
      assert.equal(p1.workstationChallenges, 1);
      const p2 = await authV2Repo.purgeExpiredAuthArtifacts(60);
      assert.equal(p2.workstationChallenges, 0);
      assert.equal(Number((await client.query<{ cnt: number }>("SELECT count(*)::int AS cnt FROM public.accountant_workstation_challenges")).rows[0]!.cnt), 1);

      // L-1: Parameterized leadership overviews execute cleanly without sql.raw
      const prinOv = await app.request("/api/v1/admin/leadership/principal", { headers: saH }, DEV_ENV);
      assert.equal(prinOv.status, 200);
      const accOv = await app.request("/api/v1/admin/leadership/accountants", { headers: saH }, DEV_ENV);
      assert.equal(accOv.status, 200);
    } finally {
      await client.close();
    }
  });

  it("M-3, M-4, L-4: enforces mustChangePassword server-side, cross-college hierarchy checks, and atomic activation expiry", async () => {
    const client = await setupDb();
    try {
      const { app, authV2Repo } = makeApp(client);

      const saId = (await client.query<{ id: string }>(`
        INSERT INTO public.user_profiles (full_name, username, email, email_verified, primary_mobile, auth_provider, activation_status, account_status, is_protected_super_admin)
        VALUES ('SA2', 'rem.sa2', 'rem.sa2@example.invalid', true, '+919444444411', 'firebase_email', 'active', 'active', true)
        RETURNING id
      `)).rows[0]!.id;
      await client.query(`INSERT INTO public.user_role_assignments (user_id, role, is_active) VALUES ('${saId}', 'super_admin', true)`);
      await client.query(`INSERT INTO public.user_mobile_numbers (user_id, mobile_e164, is_primary, is_verified, verified_at) VALUES ('${saId}', '+919444444411', true, true, now())`);
      const otpData = ((await (await app.request("/api/v1/auth/otp/request", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.41.0.1" }, body: JSON.stringify({ loginType: "staff", phone: "+919444444411" }) }, DEV_ENV)).json()) as { data: { challengeId: string; devPreviewCode: string } }).data;
      const saTok = ((await (await app.request("/api/v1/auth/otp/verify", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.41.0.1" }, body: JSON.stringify({ challengeId: otpData.challengeId, code: otpData.devPreviewCode }) }, DEV_ENV)).json()) as { data: { accessToken: string } }).data.accessToken;
      const saH = { Authorization: `Bearer ${saTok}`, "Content-Type": "application/json", "CF-Connecting-IP": "10.41.0.1" };

      // M-3: Accountant with temporary password blocked on normal protected routes until changed
      const acctProv = await app.request("/api/v1/admin/credentials/provision/accountant", {
        method: "POST",
        headers: saH,
        body: JSON.stringify({
          username: "acct.temp",
          fullName: "Temp Acct",
          collegeSlug: "nursing",
          initialPassword: "TempPassword#1",
          isTemporaryPassword: true,
        }),
      }, DEV_ENV);
      assert.equal(acctProv.status, 201);

      const loginTemp = await app.request("/api/v1/auth/v2/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.41.0.2" },
        body: JSON.stringify({ identifier: "acct.temp", password: "TempPassword#1" }),
      }, DEV_ENV);
      assert.equal(loginTemp.status, 200);
      const tTok = ((await loginTemp.json()) as { data: { accessToken: string; mustChangePassword: boolean } }).data.accessToken;

      // Allowed path: /auth/me reports mustChangePassword=true
      const meRes = await app.request("/api/v1/auth/me", { headers: { Authorization: `Bearer ${tTok}` } }, DEV_ENV);
      assert.equal(meRes.status, 200);
      assert.equal(((await meRes.json()) as { data: { mustChangePassword: boolean } }).data.mustChangePassword, true);

      // Allowed path: initial workstation registration succeeds
      const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
      const spki = b64(new Uint8Array(await crypto.subtle.exportKey("spki", kp.publicKey)));
      const regRes = await app.request("/api/v1/auth/v2/accountant/workstation/register", {
        method: "POST",
        headers: { Authorization: `Bearer ${tTok}`, "Content-Type": "application/json" },
        body: JSON.stringify({ label: "Temp Desk", publicKeySpki: spki, keyAlgorithm: "ECDSA_P256_SHA256", credentialId: "cred-temp-1" }),
      }, DEV_ENV);
      assert.equal(regRes.status, 201);

      // Blocked path: protected fee endpoint MUST return 403 until temporary password is changed!
      const blockedFee = await app.request("/api/v1/fees/college/nursing/overview", { headers: { Authorization: `Bearer ${tTok}` } }, DEV_ENV);
      assert.equal(blockedFee.status, 403);

      // Change temporary password
      const chg = await app.request("/api/v1/auth/v2/accountant/change-password", {
        method: "POST",
        headers: { Authorization: `Bearer ${tTok}`, "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: "TempPassword#1", newPassword: "PermPassword#2", confirmPassword: "PermPassword#2" }),
      }, DEV_ENV);
      assert.equal(chg.status, 200);

      // Re-login with permanent password + ECDSA signature -> fee overview succeeds (200)
      const ch = ((await (await app.request("/api/v1/auth/v2/accountant/workstation/challenge", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.41.0.2" }, body: JSON.stringify({ identifier: "acct.temp" }) }, DEV_ENV)).json()) as { data: { challenge: string } }).data.challenge;
      const sig = b64(new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, kp.privateKey, new TextEncoder().encode(ch))));
      const pLogin = await app.request("/api/v1/auth/v2/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.41.0.2" },
        body: JSON.stringify({ identifier: "acct.temp", password: "PermPassword#2", workstationCredentialId: "cred-temp-1", workstationChallenge: ch, workstationSignature: sig }),
      }, DEV_ENV);
      assert.equal(pLogin.status, 200);
      const pTok = ((await pLogin.json()) as { data: { accessToken: string } }).data.accessToken;
      const feeOk = await app.request("/api/v1/fees/college/nursing/overview", { headers: { Authorization: `Bearer ${pTok}` } }, DEV_ENV);
      assert.equal(feeOk.status, 200);

      // M-4: Cross-college student & faculty hierarchy checks
      const pId = (await client.query<{ id: string }>("SELECT id FROM public.colleges WHERE slug = 'paramedical'")).rows[0]!.id;
      const nId = (await client.query<{ id: string }>("SELECT id FROM public.colleges WHERE slug = 'nursing'")).rows[0]!.id;
      const ayId = (await client.query<{ id: string }>("INSERT INTO public.academic_years (label, starts_on, ends_on, is_current) VALUES ('2026-27', '2026-07-01', '2027-06-30', true) RETURNING id")).rows[0]!.id;
      const deptN = (await client.query<{ id: string }>(`INSERT INTO public.departments (college_id, code, name) VALUES ('${nId}', 'NURS1', 'Nursing Dept') RETURNING id`)).rows[0]!.id;
      const crsP = (await client.query<{ id: string }>(`INSERT INTO public.courses (college_id, slug, code, title) VALUES ('${pId}', 'bmlt-m4', 'BMLT-M4', 'BMLT M4') RETURNING id`)).rows[0]!.id;
      const clsP = (await client.query<{ id: string }>(`INSERT INTO public.classes (college_id, course_id, academic_year_id, code, name) VALUES ('${pId}', '${crsP}', '${ayId}', 'C1', 'Class 1') RETURNING id`)).rows[0]!.id;
      const secP = (await client.query<{ id: string }>(`INSERT INTO public.sections (class_id, label) VALUES ('${clsP}', 'A') RETURNING id`)).rows[0]!.id;

      // Cross-college student (nursing college + paramedical course) -> 400
      const crossStu = await app.request("/api/v1/admin/credentials/provision/student", {
        method: "POST",
        headers: saH,
        body: JSON.stringify({
          username: "stu.cross",
          fullName: "Cross Student",
          phone: "+919444444420",
          collegeSlug: "nursing",
          admissionNumber: "ADM-CROSS",
          courseId: crsP,
          academicYearId: ayId,
          classId: clsP,
          sectionId: secP,
          admittedOn: "2026-07-10",
        }),
      }, DEV_ENV);
      assert.equal(crossStu.status, 400);

      // Faculty login provisioning is disabled (403) since Migration 0009 (non-login academic profile)
      const crossFac = await app.request("/api/v1/admin/credentials/provision/faculty", {
        method: "POST",
        headers: saH,
        body: JSON.stringify({
          username: "fac.cross",
          fullName: "Cross Faculty",
          phone: "+919444444421",
          collegeSlug: "paramedical",
          employeeCode: "EMP-CROSS",
          designation: "Lecturer",
          departmentId: deptN,
        }),
      }, DEV_ENV);
      assert.equal(crossFac.status, 403);

      // Valid same-college student succeeds (201) + L-4 atomic expiry check in completeUserActivation
      const okStu = await app.request("/api/v1/admin/credentials/provision/student", {
        method: "POST",
        headers: saH,
        body: JSON.stringify({
          username: "stu.ok.l4",
          fullName: "OK Student",
          phone: "+919444444422",
          collegeSlug: "paramedical",
          admissionNumber: "ADM-L4",
          courseId: crsP,
          academicYearId: ayId,
          classId: clsP,
          sectionId: secP,
          admittedOn: "2026-07-10",
        }),
      }, DEV_ENV);
      assert.equal(okStu.status, 201);
      const stuData = ((await okStu.json()) as { data: { userId: string } }).data;
      const credRow = (await client.query<{ id: string }>(`SELECT id FROM public.account_activation_credentials WHERE user_id = '${stuData.userId}' LIMIT 1`)).rows[0]!;

      // Expire credential right before completeUserActivation -> MUST reject!
      await client.query(`UPDATE public.account_activation_credentials SET created_at = now() - interval '2 hours', expires_at = now() - interval '1 second' WHERE id = '${credRow.id}'`);
      await assert.rejects(
        () =>
          authV2Repo.completeUserActivation({
            userId: stuData.userId,
            credentialId: credRow.id,
            email: "l4@example.invalid",
            firebaseUid: "fb-l4-expired",
            authProvider: "firebase_email",
            meta: { requestId: "req-l4", ipAddress: "127.0.0.1" },
          }),
        /expired or already been used/i,
      );
    } finally {
      await client.close();
    }
  });
});
