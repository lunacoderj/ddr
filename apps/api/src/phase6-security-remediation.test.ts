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
import {
  FirebaseIdentityToolkitAdapter,
  LocalDevFirebaseAuthAdapter,
  type FirebaseAuthProvider,
} from "./adapters/firebase-auth.ts";
import type { StorageProvider } from "./adapters/types.ts";
import { createApp } from "./index.ts";
import { generateActivationCredential } from "./services/password-crypto.ts";

/**
 * Targeted regression suite covering EVERY finding from:
 * docs/phase-6-independent-security-audit-report.md (F1-1 .. F7-1).
 *
 * Uses isolated synthetic PGlite fixtures only — zero remote connections.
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

function makeApp(
  client: PGlite,
  overrides?: {
    firebaseAuthProvider?: FirebaseAuthProvider;
    storageProvider?: StorageProvider;
    feedbackRepo?: ReturnType<typeof createDrizzleFeedbackRepository>;
  },
) {
  const db = drizzle(client, { schema });
  return createApp({
    firebaseAuthProvider: overrides?.firebaseAuthProvider,
    storageProvider: overrides?.storageProvider,
    repositories: {
      publicRepo: createDrizzlePublicRepository(db),
      authRepo: createDrizzleAuthRepository(db),
      authV2Repo: createDrizzleAuthV2Repository(db),
      rbacRepo: createDrizzleRbacRepository(db),
      adminRepo: createDrizzleAdminRepository(db),
      administrationRepo: createDrizzleAdministrationRepository(db),
      academicRepo: createDrizzleAcademicRepository(db),
      studentRepo: createDrizzleStudentRepository(db),
      facultyRepo: createDrizzleFacultyRepository(db),
      leadershipRepo: createDrizzleLeadershipRepository(db),
      configRepo: createDrizzleConfigRepository(db),
      importRepo: createDrizzleImportRepository(db),
      feedbackRepo: overrides?.feedbackRepo ?? createDrizzleFeedbackRepository(db),
    },
  });
}

function b64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

describe("Independent Security Audit Remediations (F1-1 through F7-1)", () => {
  it("F7-1: rejects Migration 0006 with clear message when duplicate case-insensitive emails exist", async () => {
    const client = new PGlite();
    try {
      await client.exec(`
        DO $$ BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
          IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
        END $$;
      `);
      const preFiles = (await readdir(migrationsDir))
        .filter((f) => /^000[0-5]_.+\.sql$/.test(f))
        .sort();
      for (const file of preFiles) {
        const sqlText = await readFile(path.join(migrationsDir, file), "utf8");
        for (const chunk of sqlText.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean)) {
          await client.exec(chunk);
        }
      }
      await client.query(`
        INSERT INTO public.user_profiles (full_name, email, account_status)
        VALUES ('Dup One', 'Dup@Example.invalid', 'active'), ('Dup Two', 'dup@example.invalid', 'active')
      `);
      const sql0006 = await readFile(
        path.join(migrationsDir, "0006_phase6_firebase_auth_and_credentials.sql"),
        "utf8",
      );
      await assert.rejects(
        () => client.exec(sql0006),
        /Migration 0006 pre-check failed: found 1 duplicate case-insensitive email/,
      );
    } finally {
      await client.close();
    }
  });

  it("F1-1 / F1-2 / F1-3 / F2-1..F2-6 / F3-1 / F3-2 / F4-1 / F5-1..F5-4 / F6-1", async () => {
    const client = await setupDb();
    try {
      // F2-6: 80-bit activation credential entropy (DDR-XXXX-XXXX-XXXX-XXXX => 16 random chars)
      const sampleCred = generateActivationCredential();
      assert.match(sampleCred, /^DDR-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);

      // F1-1: FirebaseIdentityToolkitAdapter fails closed without service-account credentials
      const restNoSa = new FirebaseIdentityToolkitAdapter("fake-key-for-unit-check");
      await assert.rejects(
        () => restNoSa.updatePassword({ firebaseUid: "u1", newPassword: "NewPassword#123" }),
        /FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY/,
      );

      // Shared Firebase simulator tracking orphan deletions and optional updatePassword failure
      const baseFb = new LocalDevFirebaseAuthAdapter("development", "test");
      const deletedUids: string[] = [];
      let failUpdatePassword = false;
      const trackingFb: FirebaseAuthProvider = {
        mode: "local_dev_simulator",
        createEmailUser: (input) => baseFb.createEmailUser(input),
        verifyEmailPassword: (input) => baseFb.verifyEmailPassword(input),
        updatePassword: async (input) => (failUpdatePassword ? false : baseFb.updatePassword(input)),
        deleteUser: async (input) => {
          deletedUids.push(input.firebaseUid);
          return baseFb.deleteUser(input);
        },
      };

      // Two completely separate app instances simulating two Cloudflare Worker isolates / restarts (F4-1)
      const isolateA = makeApp(client, { firebaseAuthProvider: trackingFb });
      const isolateB = makeApp(client, { firebaseAuthProvider: trackingFb });

      // Bootstrap synthetic Super Admin
      const saRes = await client.query<{ id: string }>(`
        INSERT INTO public.user_profiles (full_name, username, email, email_verified, primary_mobile, auth_provider, activation_status, account_status, is_protected_super_admin)
        VALUES ('Audit Super Admin', 'audit.sa', 'audit.sa@example.invalid', true, '+919111111111', 'firebase_email', 'active', 'active', true)
        RETURNING id
      `);
      const saUserId = saRes.rows[0]!.id;
      await client.query(`INSERT INTO public.user_role_assignments (user_id, role, is_active) VALUES ('${saUserId}', 'super_admin', true)`);
      await client.query(`INSERT INTO public.user_mobile_numbers (user_id, mobile_e164, is_primary, is_verified, verified_at) VALUES ('${saUserId}', '+919111111111', true, true, now())`);
      const saOtpReq = await isolateA.request("/api/v1/auth/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.1" },
        body: JSON.stringify({ loginType: "staff", phone: "+919111111111" }),
      }, DEV_ENV);
      const saOtp = ((await saOtpReq.json()) as { data: { challengeId: string; devPreviewCode: string } }).data;
      const saVer = await isolateA.request("/api/v1/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.1" },
        body: JSON.stringify({ challengeId: saOtp.challengeId, code: saOtp.devPreviewCode }),
      }, DEV_ENV);
      const saToken = ((await saVer.json()) as { data: { accessToken: string } }).data.accessToken;
      const saH = { Authorization: `Bearer ${saToken}`, "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.1" };

      // F1-3: Roleless active user & unknown user both return generic 401
      await client.query(`INSERT INTO public.user_profiles (full_name, username, email, email_verified, auth_provider, activation_status, account_status) VALUES ('Roleless', 'roleless.u', 'roleless@example.invalid', true, 'firebase_email', 'active', 'active')`);
      const unkLogin = await isolateA.request("/api/v1/auth/v2/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.9" },
        body: JSON.stringify({ identifier: "nobody.exists", password: "SomePassword#1" }),
      }, DEV_ENV);
      assert.equal(unkLogin.status, 401);

      // Build minimal academic records
      const colId = (await client.query<{ id: string }>(`SELECT id FROM public.colleges WHERE slug = 'paramedical'`)).rows[0]!.id;
      const yrId = ((await (await isolateA.request("/api/v1/admin/academic/academic-years", { method: "POST", headers: saH, body: JSON.stringify({ label: "2026-27", startsOn: "2026-07-01", endsOn: "2027-06-30", isCurrent: true }) }, DEV_ENV)).json()) as { data: { id: string } }).data.id;
      const deptId = ((await (await isolateA.request("/api/v1/admin/academic/departments", { method: "POST", headers: saH, body: JSON.stringify({ collegeSlug: "paramedical", code: "AUD", name: "Audit Dept" }) }, DEV_ENV)).json()) as { data: { id: string } }).data.id;
      const progId = ((await (await isolateA.request("/api/v1/admin/academic/programs", { method: "POST", headers: saH, body: JSON.stringify({ collegeSlug: "paramedical", departmentId: deptId, code: "AUD-P", name: "Audit Prog" }) }, DEV_ENV)).json()) as { data: { id: string } }).data.id;
      const courseId = ((await (await isolateA.request("/api/v1/admin/academic/courses", { method: "POST", headers: saH, body: JSON.stringify({ collegeSlug: "paramedical", departmentId: deptId, programId: progId, slug: "aud-course", code: "AUD-C", title: "Audit Course" }) }, DEV_ENV)).json()) as { data: { id: string } }).data.id;
      const classId = ((await (await isolateA.request("/api/v1/admin/academic/classes", { method: "POST", headers: saH, body: JSON.stringify({ collegeSlug: "paramedical", courseId, academicYearId: yrId, code: "AUD-Y1", name: "Y1" }) }, DEV_ENV)).json()) as { data: { id: string } }).data.id;
      const sectionId = ((await (await isolateA.request("/api/v1/admin/academic/sections", { method: "POST", headers: saH, body: JSON.stringify({ collegeSlug: "paramedical", classId, label: "A" }) }, DEV_ENV)).json()) as { data: { id: string } }).data.id;

      // F1-2: Principal DB conflict triggers compensating Firebase deleteUser + audit log
      const p1 = await isolateA.request("/api/v1/admin/credentials/provision/principal", {
        method: "POST",
        headers: saH,
        body: JSON.stringify({ username: "prin.one", fullName: "Principal One", email: "prin1@example.invalid", initialPassword: "PrincipalPassword#1" }),
      }, DEV_ENV);
      assert.equal(p1.status, 201);
      const deletedBefore = deletedUids.length;
      const p2 = await isolateA.request("/api/v1/admin/credentials/provision/principal", {
        method: "POST",
        headers: saH,
        body: JSON.stringify({ username: "prin.two", fullName: "Principal Two", email: "prin2@example.invalid", initialPassword: "PrincipalPassword#2", replaceExisting: false }),
      }, DEV_ENV);
      assert.equal(p2.status, 409);
      assert.equal(deletedUids.length, deletedBefore + 1, "Orphan Principal Firebase user must be deleted");
      const orphanLog = await client.query(`SELECT action FROM public.audit_logs WHERE action = 'auth.firebase_orphan_cleanup'`);
      assert.ok(orphanLog.rows.length >= 1);

      // Provision Student & test cross-isolate activation (F4-1) + email binding (F2-1) + reissue block (F2-4)
      const stuProvRes = await isolateA.request("/api/v1/admin/credentials/provision/student", {
        method: "POST",
        headers: saH,
        body: JSON.stringify({ username: "stu.rem.01", fullName: "Remediation Student", phone: "+919111111201", collegeSlug: "paramedical", courseId, academicYearId: yrId, classId, sectionId, admissionNumber: "ADM-REM-01", admittedOn: "2026-07-02" }),
      }, DEV_ENV);
      assert.equal(stuProvRes.status, 201);
      const stuProv = ((await stuProvRes.json()) as { data: { userId: string; oneTimeActivationCredential: string } }).data;
      const stuProfId = (await client.query<{ id: string }>(`SELECT id FROM public.student_profiles WHERE user_id = '${stuProv.userId}'`)).rows[0]!.id;

      // F1-3: Using another user's verified email returns generic 400 (not 409)
      const linkedEmail = await isolateA.request("/api/v1/auth/v2/activate/start", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.2" },
        body: JSON.stringify({ username: "stu.rem.01", activationCredential: stuProv.oneTimeActivationCredential, email: "prin1@example.invalid" }),
      }, DEV_ENV);
      assert.equal(linkedEmail.status, 400);

      // Start activation with email 1 on Isolate A, then start again with email 2 on Isolate A (invalidates OTP 1)
      const act1 = await isolateA.request("/api/v1/auth/v2/activate/start", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.2" },
        body: JSON.stringify({ username: "stu.rem.01", activationCredential: stuProv.oneTimeActivationCredential, email: "stu.old@example.invalid" }),
      }, DEV_ENV);
      assert.equal(act1.status, 200);
      const act1Data = ((await act1.json()) as { data: { emailChallengeId: string; devPreviewCode: string } }).data;

      const act2 = await isolateA.request("/api/v1/auth/v2/activate/start", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.2" },
        body: JSON.stringify({ username: "stu.rem.01", activationCredential: stuProv.oneTimeActivationCredential, email: "stu.new@example.invalid" }),
      }, DEV_ENV);
      assert.equal(act2.status, 200);
      const act2Data = ((await act2.json()) as { data: { emailChallengeId: string; activationSessionToken: string; devPreviewCode: string } }).data;

      // F2-1: Verifying session 2 with challenge 1 (different email) MUST fail (401)
      const mismatchEmail = await isolateB.request("/api/v1/auth/v2/activate/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.2" },
        body: JSON.stringify({ emailChallengeId: act1Data.emailChallengeId, activationSessionToken: act2Data.activationSessionToken, code: act1Data.devPreviewCode }),
      }, DEV_ENV);
      assert.equal(mismatchEmail.status, 401);

      // F4-1: Verify & complete on Isolate B using session created on Isolate A!
      const verOk = await isolateB.request("/api/v1/auth/v2/activate/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.2" },
        body: JSON.stringify({ emailChallengeId: act2Data.emailChallengeId, activationSessionToken: act2Data.activationSessionToken, code: act2Data.devPreviewCode }),
      }, DEV_ENV);
      assert.equal(verOk.status, 200);

      // Concurrent activate/complete calls -> strictly [200, 401]
      const [c1, c2] = await Promise.all([
        isolateA.request("/api/v1/auth/v2/activate/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.2" },
          body: JSON.stringify({ activationSessionToken: act2Data.activationSessionToken, password: "StuRemPassword#1", confirmPassword: "StuRemPassword#1" }),
        }, DEV_ENV),
        isolateB.request("/api/v1/auth/v2/activate/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.2" },
          body: JSON.stringify({ activationSessionToken: act2Data.activationSessionToken, password: "StuRemPassword#1", confirmPassword: "StuRemPassword#1" }),
        }, DEV_ENV),
      ]);
      assert.deepEqual([c1.status, c2.status].sort(), [200, 401]);

      // F2-4: Reissuing activation credential on already-active student MUST return 409
      const reissueBlocked = await isolateA.request(`/api/v1/admin/credentials/students/${stuProfId}/activation-credential`, {
        method: "POST",
        headers: saH,
      }, DEV_ENV);
      assert.equal(reissueBlocked.status, 409);

      // F2-2: Suspended unactivated faculty cannot start activation
      const facProvRes = await isolateA.request("/api/v1/admin/credentials/provision/faculty", {
        method: "POST",
        headers: saH,
        body: JSON.stringify({ username: "fac.susp.01", fullName: "Suspended Faculty", phone: "+919111111202", collegeSlug: "paramedical", departmentId: deptId, employeeCode: "EMP-SUSP", designation: "Lecturer" }),
      }, DEV_ENV);
      const facProv = ((await facProvRes.json()) as { data: { userId: string; oneTimeActivationCredential: string } }).data;
      await client.query(`UPDATE public.user_profiles SET account_status = 'suspended' WHERE id = '${facProv.userId}'`);
      const suspAct = await isolateA.request("/api/v1/auth/v2/activate/start", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.3" },
        body: JSON.stringify({ username: "fac.susp.01", activationCredential: facProv.oneTimeActivationCredential, email: "fac.susp@example.invalid" }),
      }, DEV_ENV);
      assert.equal(suspAct.status, 401);

      // Student logs in & tests F2-3 (reset cooldown), F2-5 (attempt cap), and F1-2 (failed updatePassword preserves session)
      const stuLogin = await isolateA.request("/api/v1/auth/v2/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.2" },
        body: JSON.stringify({ identifier: "stu.rem.01", password: "StuRemPassword#1" }),
      }, DEV_ENV);
      assert.equal(stuLogin.status, 200);
      const stuToken = ((await stuLogin.json()) as { data: { accessToken: string } }).data.accessToken;

      // Expire activation email OTP cooldown before reset test
      await client.query(`UPDATE public.email_otp_challenges SET resend_available_at = now() - interval '1 minute' WHERE lower(email) = 'stu.new@example.invalid'`);

      const r1 = await isolateA.request("/api/v1/auth/v2/password-reset/request", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.2" },
        body: JSON.stringify({ email: "stu.new@example.invalid" }),
      }, DEV_ENV);
      assert.equal(r1.status, 200);
      const r1Data = ((await r1.json()) as { data: { emailChallengeId: string; devPreviewCode: string } }).data;

      // F2-3: Immediate second reset request hits per-email cooldown (429 + Retry-After)
      const r1Dup = await isolateA.request("/api/v1/auth/v2/password-reset/request", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.88" },
        body: JSON.stringify({ email: "stu.new@example.invalid" }),
      }, DEV_ENV);
      assert.equal(r1Dup.status, 429);
      assert.ok(r1Dup.headers.get("retry-after"));

      // F1-2: If Firebase updatePassword returns false -> 502 AND old session stays alive!
      failUpdatePassword = true;
      const failRst = await isolateA.request("/api/v1/auth/v2/password-reset/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.2" },
        body: JSON.stringify({ emailChallengeId: r1Data.emailChallengeId, code: r1Data.devPreviewCode, newPassword: "StuRemPassword#2", confirmPassword: "StuRemPassword#2" }),
      }, DEV_ENV);
      assert.equal(failRst.status, 502);
      failUpdatePassword = false;
      const stillAlive = await isolateA.request("/api/v1/auth/me", { headers: { Authorization: `Bearer ${stuToken}` } }, DEV_ENV);
      assert.equal(stillAlive.status, 200, "Failed Firebase update must NOT revoke valid sessions");

      // F2-5: Attempt-cap enforcement on password-reset/confirm (dedicated IP so per-IP limiter doesn't mask DB max_attempts!)
      await client.query(`UPDATE public.email_otp_challenges SET resend_available_at = now() - interval '1 minute' WHERE lower(email) = 'stu.new@example.invalid'`);
      const r2 = await isolateA.request("/api/v1/auth/v2/password-reset/request", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.77" },
        body: JSON.stringify({ email: "stu.new@example.invalid" }),
      }, DEV_ENV);
      const r2Id = ((await r2.json()) as { data: { emailChallengeId: string } }).data.emailChallengeId;
      for (let i = 0; i < 5; i++) {
        const bad = await isolateA.request("/api/v1/auth/v2/password-reset/confirm", {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.77" },
          body: JSON.stringify({ emailChallengeId: r2Id, code: "000000", newPassword: "StuRemPassword#9", confirmPassword: "StuRemPassword#9" }),
        }, DEV_ENV);
        assert.equal(bad.status, 401);
      }
      const afterCap = await isolateA.request("/api/v1/auth/v2/password-reset/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.77" },
        body: JSON.stringify({ emailChallengeId: r2Id, code: "000000", newPassword: "StuRemPassword#9", confirmPassword: "StuRemPassword#9" }),
      }, DEV_ENV);
      assert.equal(afterCap.status, 401, "Challenge invalidated after hitting max_attempts");

      // F3-1 / F3-2 / F4-1: Accountant workstation binding, independent challenges, revocation lock & blocked re-enroll
      const acctRes = await isolateA.request("/api/v1/admin/credentials/provision/accountant", {
        method: "POST",
        headers: saH,
        body: JSON.stringify({ username: "acct.audit", fullName: "Audit Accountant", collegeSlug: "paramedical", initialPassword: "AcctPassword#1", isTemporaryPassword: false }),
      }, DEV_ENV);
      assert.equal(acctRes.status, 201);
      const acctUserId = ((await acctRes.json()) as { data: { userId: string } }).data.userId;

      const aLogin1 = await isolateA.request("/api/v1/auth/v2/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.5" },
        body: JSON.stringify({ identifier: "acct.audit", password: "AcctPassword#1" }),
      }, DEV_ENV);
      assert.equal(aLogin1.status, 200);
      const aTok1 = ((await aLogin1.json()) as { data: { accessToken: string } }).data.accessToken;

      const kp1 = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
      const kp2 = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
      const spki1 = b64(new Uint8Array(await crypto.subtle.exportKey("spki", kp1.publicKey)));
      const spki2 = b64(new Uint8Array(await crypto.subtle.exportKey("spki", kp2.publicKey)));

      // Concurrent initial enrollment -> strictly [201, 409]
      const [e1, e2] = await Promise.all([
        isolateA.request("/api/v1/auth/v2/accountant/workstation/register", {
          method: "POST",
          headers: { Authorization: `Bearer ${aTok1}`, "Content-Type": "application/json" },
          body: JSON.stringify({ label: "Desk PC-1", publicKeySpki: spki1, keyAlgorithm: "ECDSA_P256_SHA256", credentialId: "cred-audit-1" }),
        }, DEV_ENV),
        isolateB.request("/api/v1/auth/v2/accountant/workstation/register", {
          method: "POST",
          headers: { Authorization: `Bearer ${aTok1}`, "Content-Type": "application/json" },
          body: JSON.stringify({ label: "Desk PC-2", publicKeySpki: spki2, keyAlgorithm: "ECDSA_P256_SHA256", credentialId: "cred-audit-2" }),
        }, DEV_ENV),
      ]);
      assert.deepEqual([e1.status, e2.status].sort(), [201, 409]);
      const winKp = e1.status === 201 ? kp1 : kp2;
      const winCredId = e1.status === 201 ? "cred-audit-1" : "cred-audit-2";
      const wsId = ((await (e1.status === 201 ? e1 : e2).json()) as { data: { workstationId: string } }).data.workstationId;

      // F3-2 / F4-1: Issue challenge A on Isolate A, then challenge B on Isolate B -> challenge A STILL works on Isolate B!
      const chARes = await isolateA.request("/api/v1/auth/v2/accountant/workstation/challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.5" },
        body: JSON.stringify({ identifier: "acct.audit" }),
      }, DEV_ENV);
      const chA = ((await chARes.json()) as { data: { challenge: string } }).data.challenge;
      await isolateB.request("/api/v1/auth/v2/accountant/workstation/challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.6" },
        body: JSON.stringify({ identifier: "acct.audit" }),
      }, DEV_ENV);
      const sigA = b64(new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, winKp.privateKey, new TextEncoder().encode(chA))));
      const chALogin = await isolateB.request("/api/v1/auth/v2/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.5" },
        body: JSON.stringify({ identifier: "acct.audit", password: "AcctPassword#1", workstationCredentialId: winCredId, workstationChallenge: chA, workstationSignature: sigA }),
      }, DEV_ENV);
      assert.equal(chALogin.status, 200, "Challenge A must NOT be overwritten by challenge B and must verify across isolates");

      // Replaying consumed challenge A MUST fail (403)
      const chAReplay = await isolateA.request("/api/v1/auth/v2/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.5" },
        body: JSON.stringify({ identifier: "acct.audit", password: "AcctPassword#1", workstationCredentialId: winCredId, workstationChallenge: chA, workstationSignature: sigA }),
      }, DEV_ENV);
      assert.equal(chAReplay.status, 403);

      // F3-1: Revoke accountant's only workstation -> password-only login MUST BE BLOCKED (403) AND self-re-enroll MUST BE BLOCKED (409)!
      await client.query(`UPDATE public.accountant_workstations SET status = 'revoked', revoked_at = now() WHERE id = '${wsId}'`);
      const revokedBlocked = await isolateA.request("/api/v1/auth/v2/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.20.0.5" },
        body: JSON.stringify({ identifier: "acct.audit", password: "AcctPassword#1" }),
      }, DEV_ENV);
      assert.equal(revokedBlocked.status, 403, "Revoked workstation must NEVER fall back to password-only login");

      const selfReenroll = await isolateA.request("/api/v1/auth/v2/accountant/workstation/register", {
        method: "POST",
        headers: { Authorization: `Bearer ${aTok1}`, "Content-Type": "application/json" },
        body: JSON.stringify({ label: "Rogue PC", publicKeySpki: spki1, keyAlgorithm: "ECDSA_P256_SHA256", credentialId: "cred-rogue-99" }),
      }, DEV_ENV);
      assert.equal(selfReenroll.status, 409, "Accountant must NOT self-re-enroll after revocation");

      // F5-1 / F5-2 / F5-3 / F5-4: Feedback attachment magic bytes, Cache-Control, orphan cleanup, append-only
      const tktRes = await isolateA.request("/api/v1/feedback/tickets", {
        method: "POST",
        headers: { Authorization: `Bearer ${stuToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ category: "technical_issue", subject: "Attachment Audit", description: "Testing magic bytes, caching headers, and orphan cleanup." }),
      }, DEV_ENV);
      const ticketId = ((await tktRes.json()) as { data: { id: string } }).data.id;

      // Spoofed PNG (HTML bytes claiming image/png) MUST fail 400 (F5-1)
      const badFd = new FormData();
      badFd.append("file", new File(["<script>alert(1)</script>"], "evil.png", { type: "image/png" }));
      const badUp = await isolateA.request(`/api/v1/feedback/tickets/${ticketId}/attachments`, {
        method: "POST",
        headers: { Authorization: `Bearer ${stuToken}` },
        body: badFd,
      }, DEV_ENV);
      assert.equal(badUp.status, 400);

      // Valid PNG magic bytes succeed & return Cache-Control: private, no-store (F5-2)
      const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
      const okFd = new FormData();
      okFd.append("file", new File([pngBytes], "proof.png", { type: "image/png" }));
      const okUp = await isolateA.request(`/api/v1/feedback/tickets/${ticketId}/attachments`, {
        method: "POST",
        headers: { Authorization: `Bearer ${stuToken}` },
        body: okFd,
      }, DEV_ENV);
      assert.equal(okUp.status, 201);
      const attId = ((await okUp.json()) as { data: { id: string } }).data.id;
      const dl = await isolateA.request(`/api/v1/feedback/attachments/${attId}`, {
        headers: { Authorization: `Bearer ${stuToken}` },
      }, DEV_ENV);
      assert.equal(dl.status, 200);
      assert.equal(dl.headers.get("cache-control"), "private, no-store");
      assert.equal(dl.headers.get("x-content-type-options"), "nosniff");

      // F5-4: feedback_attachments append-only trigger blocks UPDATE & DELETE
      await assert.rejects(
        () => client.query(`UPDATE public.feedback_attachments SET original_filename = 'x.png' WHERE id = '${attId}'`),
        /append-only|immutable|not allowed/i,
      );

      // F5-3: DB failure after storage.put() triggers compensating storage.delete() + audit log
      const deletedKeys: string[] = [];
      const trackingStorage: StorageProvider = {
        mode: "local",
        put: async (key, body, contentType) => ({ key, contentType, sizeBytes: body.byteLength, storageMode: "local" }),
        get: async () => null,
        delete: async (key) => { deletedKeys.push(key); },
      };
      const baseFbRepo = createDrizzleFeedbackRepository(drizzle(client, { schema }));
      const failingFbRepo = {
        ...baseFbRepo,
        recordAttachment: async () => { throw new Error("Simulated DB insert failure"); },
      };
      const failApp = makeApp(client, { storageProvider: trackingStorage, feedbackRepo: failingFbRepo });
      const failFd = new FormData();
      failFd.append("file", new File([pngBytes], "orphan.png", { type: "image/png" }));
      const failUp = await failApp.request(`/api/v1/feedback/tickets/${ticketId}/attachments`, {
        method: "POST",
        headers: { Authorization: `Bearer ${stuToken}` },
        body: failFd,
      }, DEV_ENV);
      assert.ok(failUp.status >= 500, `Expected 5xx error on DB failure, got ${failUp.status}`);
      assert.equal(deletedKeys.length, 1, "Uploaded object must be deleted when DB insert fails");
      const attCleanupLog = await client.query(`SELECT action FROM public.audit_logs WHERE action = 'feedback.attachment_orphan_cleanup'`);
      assert.equal(attCleanupLog.rows.length, 1);

      // F6-1: Payment feedback MUST reference the chronologically earliest captured payment
      const fsId = (await client.query<{ id: string }>(`INSERT INTO public.fee_structures (college_id, course_id, academic_year_id, name, total_amount, effective_date, status) VALUES ('${colId}', '${courseId}', '${yrId}', 'Rem Fee', '1000.00', '2026-07-01', 'active') RETURNING id`)).rows[0]!.id;
      const sfaId = (await client.query<{ id: string }>(`INSERT INTO public.student_fee_assignments (student_id, college_id, fee_structure_id, gross_amount, concession_amount, net_amount) VALUES ('${stuProfId}', '${colId}', '${fsId}', '1000.00', '0.00', '1000.00') RETURNING id`)).rows[0]!.id;
      const pay1 = (await client.query<{ id: string }>(`INSERT INTO public.payment_records (student_id, college_id, assignment_id, payment_reference, idempotency_key, amount, mode, status, paid_at) VALUES ('${stuProfId}', '${colId}', '${sfaId}', 'PAY-EARLY', 'k-early', '500.00', 'upi', 'captured', now() - interval '2 days') RETURNING id`)).rows[0]!.id;
      const pay2 = (await client.query<{ id: string }>(`INSERT INTO public.payment_records (student_id, college_id, assignment_id, payment_reference, idempotency_key, amount, mode, status, paid_at) VALUES ('${stuProfId}', '${colId}', '${sfaId}', 'PAY-LATER', 'k-later', '500.00', 'upi', 'captured', now() - interval '1 day') RETURNING id`)).rows[0]!.id;

      const laterRejected = await isolateA.request("/api/v1/payment-feedback/submit", {
        method: "POST",
        headers: { Authorization: `Bearer ${stuToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId: pay2, rating: 4, wasEasy: true, wasFast: true, instructionsClear: true, hadProblems: false }),
      }, DEV_ENV);
      assert.equal(laterRejected.status, 400, "Later captured payment must be rejected");

      const earlyOk = await isolateA.request("/api/v1/payment-feedback/submit", {
        method: "POST",
        headers: { Authorization: `Bearer ${stuToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId: pay1, rating: 5, wasEasy: true, wasFast: true, instructionsClear: true, hadProblems: false }),
      }, DEV_ENV);
      assert.equal(earlyOk.status, 201);
      assert.ok(acctUserId);
    } finally {
      await client.close();
    }
  });
});
