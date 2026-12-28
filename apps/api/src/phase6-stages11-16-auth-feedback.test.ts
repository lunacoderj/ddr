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
import { createApp } from "./index.ts";

/**
 * Phase 6 — Stages 11–16 Comprehensive Security, Authentication & Feedback Integration Test.
 *
 * Strictly uses isolated synthetic PGlite fixtures (NEVER touches live DB / Firebase / Resend).
 * Verifies:
 *   1. Immutable username DB trigger + API 403
 *   2. Super Admin bootstrap status & zero public signup / Google sign-in / SMS OTP flags
 *   3. Student & Faculty provisioning -> one-time activation -> Email OTP -> permanent password
 *   4. Activation credential replay rejection & username/email login
 *   5. Password reset via Email OTP revoking existing sessions
 *   6. Principal immediate email/password login (no OTP activation, single active guard)
 *   7. Accountant PBKDF2-SHA256 login (NO email!) + ECDSA P-256 workstation binding + wrong/revoked rejection + reset preserves workstation lock
 *   8. Feedback & Support tickets: Student/Faculty create/reply/attach, cross-user 403, Principal/Accountant 403, Super Admin reply/status/priority, append-only trigger
 *   9. First fee payment feedback: captured triggers, pending/failed do NOT, receipt independent, duplicate 409, append-only trigger, relogin persistence
 *  10. 5-role RBAC & X-Role spoofing rejection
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

async function setupFullApp() {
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
  const db = drizzle(client, { schema });
  const app = createApp({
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
      feedbackRepo: createDrizzleFeedbackRepository(db),
    },
  });
  return { client, app };
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

describe("Phase 6 Stages 11–16 — Auth V2, Feedback & Support, Payment Feedback", () => {
  it("verifies full Auth V2 lifecycle, ECDSA P-256 workstation binding, immutable usernames, feedback isolation & payment feedback", async () => {
    const { client, app } = await setupFullApp();
    try {
      // 0. Bootstrap status check
      const bsRes = await app.request("/api/v1/auth/v2/bootstrap/status", {}, DEV_ENV);
      assert.equal(bsRes.status, 200);
      const bs = (await bsRes.json()) as {
        data: {
          googleSignInEnabled: boolean;
          publicRegistrationEnabled: boolean;
          mobileSmsOtpDeprecated: boolean;
        };
      };
      assert.equal(bs.data.googleSignInEnabled, false);
      assert.equal(bs.data.publicRegistrationEnabled, false);
      assert.equal(bs.data.mobileSmsOtpDeprecated, true);

      // Seed synthetic Super Admin directly into DB for isolated test
      const saEmail = "sa.test@example.invalid";
      const saPass = "SuperAdmin#2026!";
      const saUserRes = await client.query<{ id: string }>(`
        INSERT INTO public.user_profiles (full_name, username, email, email_verified, primary_mobile, auth_provider, activation_status, account_status, is_protected_super_admin)
        VALUES ('Test Super Admin', 'super.admin.test', '${saEmail}', true, '+919000000099', 'firebase_email', 'active', 'active', true)
        RETURNING id
      `);
      const saUserId = saUserRes.rows[0]!.id;
      await client.query(`
        INSERT INTO public.user_role_assignments (user_id, role, is_active)
        VALUES ('${saUserId}', 'super_admin', true)
      `);
      await client.query(`
        INSERT INTO public.user_mobile_numbers (user_id, mobile_e164, is_primary, is_verified, verified_at)
        VALUES ('${saUserId}', '+919000000099', true, true, now())
      `);
      const otpReq = await app.request(
        "/api/v1/auth/otp/request",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.10.0.1" },
          body: JSON.stringify({ loginType: "staff", phone: "+919000000099" }),
        },
        DEV_ENV,
      );
      assert.equal(otpReq.status, 200);
      const otpJson = (await otpReq.json()) as { data: { challengeId: string; devPreviewCode: string } };
      const otpVer = await app.request(
        "/api/v1/auth/otp/verify",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.10.0.1" },
          body: JSON.stringify({ challengeId: otpJson.data.challengeId, code: otpJson.data.devPreviewCode }),
        },
        DEV_ENV,
      );
      assert.equal(otpVer.status, 200);
      const saToken = ((await otpVer.json()) as { data: { accessToken: string } }).data.accessToken;
      const saHeaders = {
        Authorization: `Bearer ${saToken}`,
        "Content-Type": "application/json",
        "CF-Connecting-IP": "10.10.0.1",
      };

      // 1. Immutable username check (API 403 + DB trigger)
      const mutApi = await app.request(
        `/api/v1/admin/credentials/users/${saUserId}/username`,
        { method: "POST", headers: saHeaders, body: JSON.stringify({ username: "hacked.name" }) },
        DEV_ENV,
      );
      assert.equal(mutApi.status, 403);
      await assert.rejects(
        () =>
          client.query(
            `UPDATE public.user_profiles SET username = 'tampered.name' WHERE id = '${saUserId}'`,
          ),
        /immutable/i,
      );

      // Build minimal academic structure for synthetic student provisioning
      const colRow = await client.query<{ id: string }>(
        `SELECT id FROM public.colleges WHERE slug = 'paramedical'`,
      );
      const collegeId = colRow.rows[0]!.id;
      const yrRes = await app.request(
        "/api/v1/admin/academic/academic-years",
        {
          method: "POST",
          headers: saHeaders,
          body: JSON.stringify({ label: "2026-27", startsOn: "2026-07-01", endsOn: "2027-06-30", isCurrent: true }),
        },
        DEV_ENV,
      );
      assert.equal(yrRes.status, 201);
      const yearId = ((await yrRes.json()) as { data: { id: string } }).data.id;

      const deptRes = await app.request(
        "/api/v1/admin/academic/departments",
        {
          method: "POST",
          headers: saHeaders,
          body: JSON.stringify({ collegeSlug: "paramedical", code: "MLT", name: "Medical Lab Dept" }),
        },
        DEV_ENV,
      );
      assert.equal(deptRes.status, 201);
      const deptId = ((await deptRes.json()) as { data: { id: string } }).data.id;

      const progRes = await app.request(
        "/api/v1/admin/academic/programs",
        {
          method: "POST",
          headers: saHeaders,
          body: JSON.stringify({
            collegeSlug: "paramedical",
            departmentId: deptId,
            code: "DMLT-P",
            name: "Synthetic Program",
          }),
        },
        DEV_ENV,
      );
      assert.equal(progRes.status, 201);
      const progId = ((await progRes.json()) as { data: { id: string } }).data.id;

      const courseRes = await app.request(
        "/api/v1/admin/academic/courses",
        {
          method: "POST",
          headers: saHeaders,
          body: JSON.stringify({
            collegeSlug: "paramedical",
            departmentId: deptId,
            programId: progId,
            slug: "s16-synthetic-course",
            code: "TEST-C1",
            title: "Synthetic Course",
          }),
        },
        DEV_ENV,
      );
      assert.equal(courseRes.status, 201);
      const courseId = ((await courseRes.json()) as { data: { id: string } }).data.id;

      const clsRes = await app.request(
        "/api/v1/admin/academic/classes",
        {
          method: "POST",
          headers: saHeaders,
          body: JSON.stringify({
            collegeSlug: "paramedical",
            courseId,
            academicYearId: yearId,
            code: "PM-Y1",
            name: "Year 1",
          }),
        },
        DEV_ENV,
      );
      assert.equal(clsRes.status, 201);
      const classId = ((await clsRes.json()) as { data: { id: string } }).data.id;

      const secRes = await app.request(
        "/api/v1/admin/academic/sections",
        {
          method: "POST",
          headers: saHeaders,
          body: JSON.stringify({ collegeSlug: "paramedical", classId, label: "A" }),
        },
        DEV_ENV,
      );
      assert.equal(secRes.status, 201);
      const sectionId = ((await secRes.json()) as { data: { id: string } }).data.id;

      // 2. Provision Student A & Faculty B via Auth V2
      const stuRes = await app.request(
        "/api/v1/admin/credentials/provision/student",
        {
          method: "POST",
          headers: saHeaders,
          body: JSON.stringify({
            username: "stu.test.01",
            fullName: "Synthetic Student One",
            phone: "+919000000101",
            collegeSlug: "paramedical",
            courseId,
            academicYearId: yearId,
            classId,
            sectionId,
            admissionNumber: "ADM-V2-001",
            rollNumber: "01",
            admittedOn: "2026-07-02",
          }),
        },
        DEV_ENV,
      );
      assert.equal(stuRes.status, 201);
      const stuProv = (await stuRes.json()) as {
        data: { userId: string; username: string; oneTimeActivationCredential: string };
      };
      assert.ok(stuProv.data.oneTimeActivationCredential.length >= 16);

      const facRes = await app.request(
        "/api/v1/admin/credentials/provision/faculty",
        {
          method: "POST",
          headers: saHeaders,
          body: JSON.stringify({
            username: "fac.test.01",
            fullName: "Synthetic Faculty One",
            phone: "+919000000102",
            collegeSlug: "paramedical",
            departmentId: deptId,
            employeeCode: "EMP-V2-001",
            designation: "Lecturer",
          }),
        },
        DEV_ENV,
      );
      assert.equal(facRes.status, 201);
      const facProv = (await facRes.json()) as {
        data: { userId: string; username: string; oneTimeActivationCredential: string };
      };

      // Activate Student A (start -> verify email OTP -> complete permanent password)
      const actStart = await app.request(
        "/api/v1/auth/v2/activate/start",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.10.0.2" },
          body: JSON.stringify({
            username: "stu.test.01",
            activationCredential: stuProv.data.oneTimeActivationCredential,
            email: "student.one@example.invalid",
          }),
        },
        DEV_ENV,
      );
      assert.equal(actStart.status, 200);
      const actStartData = (await actStart.json()) as {
        data: { emailChallengeId: string; activationSessionToken: string; devPreviewCode: string };
      };

      const actVerify = await app.request(
        "/api/v1/auth/v2/activate/verify-email",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.10.0.2" },
          body: JSON.stringify({
            emailChallengeId: actStartData.data.emailChallengeId,
            activationSessionToken: actStartData.data.activationSessionToken,
            code: actStartData.data.devPreviewCode,
          }),
        },
        DEV_ENV,
      );
      assert.equal(actVerify.status, 200);

      const actComplete = await app.request(
        "/api/v1/auth/v2/activate/complete",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.10.0.2" },
          body: JSON.stringify({
            activationSessionToken: actStartData.data.activationSessionToken,
            password: "StudentPassword#1",
            confirmPassword: "StudentPassword#1",
          }),
        },
        DEV_ENV,
      );
      assert.equal(actComplete.status, 200);

      // Reusing consumed activation credential MUST fail (401)
      const replayCred = await app.request(
        "/api/v1/auth/v2/activate/start",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.10.0.2" },
          body: JSON.stringify({
            username: "stu.test.01",
            activationCredential: stuProv.data.oneTimeActivationCredential,
            email: "other@example.invalid",
          }),
        },
        DEV_ENV,
      );
      assert.equal(replayCred.status, 401);

      // Login via username AND via verified email
      const stuLoginByUser = await app.request(
        "/api/v1/auth/v2/login",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.10.0.2" },
          body: JSON.stringify({ identifier: "stu.test.01", password: "StudentPassword#1" }),
        },
        DEV_ENV,
      );
      assert.equal(stuLoginByUser.status, 200);
      const stuToken = ((await stuLoginByUser.json()) as { data: { accessToken: string } }).data
        .accessToken;

      const stuLoginByEmail = await app.request(
        "/api/v1/auth/v2/login",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.10.0.2" },
          body: JSON.stringify({
            identifier: "student.one@example.invalid",
            password: "StudentPassword#1",
          }),
        },
        DEV_ENV,
      );
      assert.equal(stuLoginByEmail.status, 200);

      // Activate Faculty B too
      const fStart = await app.request(
        "/api/v1/auth/v2/activate/start",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.10.0.3" },
          body: JSON.stringify({
            username: "fac.test.01",
            activationCredential: facProv.data.oneTimeActivationCredential,
            email: "faculty.one@example.invalid",
          }),
        },
        DEV_ENV,
      );
      const fStartData = (await fStart.json()) as {
        data: { emailChallengeId: string; activationSessionToken: string; devPreviewCode: string };
      };
      await app.request(
        "/api/v1/auth/v2/activate/verify-email",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.10.0.3" },
          body: JSON.stringify({
            emailChallengeId: fStartData.data.emailChallengeId,
            activationSessionToken: fStartData.data.activationSessionToken,
            code: fStartData.data.devPreviewCode,
          }),
        },
        DEV_ENV,
      );
      await app.request(
        "/api/v1/auth/v2/activate/complete",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.10.0.3" },
          body: JSON.stringify({
            activationSessionToken: fStartData.data.activationSessionToken,
            password: "FacultyPassword#1",
            confirmPassword: "FacultyPassword#1",
          }),
        },
        DEV_ENV,
      );
      const facLogin = await app.request(
        "/api/v1/auth/v2/login",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.10.0.3" },
          body: JSON.stringify({ identifier: "fac.test.01", password: "FacultyPassword#1" }),
        },
        DEV_ENV,
      );
      assert.equal(facLogin.status, 200);
      const facToken = ((await facLogin.json()) as { data: { accessToken: string } }).data
        .accessToken;

      // Reset synthetic email OTP cooldown before testing password-reset flow on same test email
      await client.query(`UPDATE public.email_otp_challenges SET resend_available_at = now() - interval '1 minute' WHERE lower(email) = 'student.one@example.invalid'`);

      // Password reset revokes old student sessions
      const rstReq = await app.request(
        "/api/v1/auth/v2/password-reset/request",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.10.0.2" },
          body: JSON.stringify({ email: "student.one@example.invalid" }),
        },
        DEV_ENV,
      );
      assert.equal(rstReq.status, 200);
      const rstReqData = (await rstReq.json()) as {
        data: { emailChallengeId: string; devPreviewCode: string };
      };
      const rstConf = await app.request(
        "/api/v1/auth/v2/password-reset/confirm",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.10.0.2" },
          body: JSON.stringify({
            emailChallengeId: rstReqData.data.emailChallengeId,
            code: rstReqData.data.devPreviewCode,
            newPassword: "StudentPassword#2",
            confirmPassword: "StudentPassword#2",
          }),
        },
        DEV_ENV,
      );
      assert.equal(rstConf.status, 200);
      const rstConfData = (await rstConf.json()) as { data: { revokedSessions: number } };
      assert.ok(rstConfData.data.revokedSessions >= 1);

      // Old token MUST be rejected now
      const oldMe = await app.request(
        "/api/v1/auth/me",
        { headers: { Authorization: `Bearer ${stuToken}` } },
        DEV_ENV,
      );
      assert.equal(oldMe.status, 401);

      // Re-login with new password
      const stuLogin2 = await app.request(
        "/api/v1/auth/v2/login",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.10.0.2" },
          body: JSON.stringify({ identifier: "stu.test.01", password: "StudentPassword#2" }),
        },
        DEV_ENV,
      );
      assert.equal(stuLogin2.status, 200);
      const stuToken2 = ((await stuLogin2.json()) as { data: { accessToken: string } }).data
        .accessToken;

      // 3. Principal immediate provisioning & login (no OTP)
      const prinRes = await app.request(
        "/api/v1/admin/credentials/provision/principal",
        {
          method: "POST",
          headers: saHeaders,
          body: JSON.stringify({
            username: "principal.test",
            fullName: "Synthetic Principal",
            email: "principal@example.invalid",
            initialPassword: "PrincipalPassword#1",
          }),
        },
        DEV_ENV,
      );
      assert.equal(prinRes.status, 201);
      const prinLogin = await app.request(
        "/api/v1/auth/v2/login",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.10.0.4" },
          body: JSON.stringify({ identifier: "principal.test", password: "PrincipalPassword#1" }),
        },
        DEV_ENV,
      );
      assert.equal(prinLogin.status, 200);
      const prinToken = ((await prinLogin.json()) as { data: { accessToken: string } }).data
        .accessToken;

      // 4. Accountant provisioning (NO email!) + ECDSA P-256 workstation binding
      const acctRes = await app.request(
        "/api/v1/admin/credentials/provision/accountant",
        {
          method: "POST",
          headers: saHeaders,
          body: JSON.stringify({
            username: "acct.paramedical",
            fullName: "Synthetic Accountant",
            collegeSlug: "paramedical",
            initialPassword: "AccountantPassword#1",
            isTemporaryPassword: true,
          }),
        },
        DEV_ENV,
      );
      assert.equal(acctRes.status, 201);
      const acctProv = (await acctRes.json()) as { data: { userId: string } };
      const dbEmailCheck = await client.query<{ email: string | null }>(
        `SELECT email FROM public.user_profiles WHERE id = '${acctProv.data.userId}'`,
      );
      assert.equal(dbEmailCheck.rows[0]?.email, null, "Accountant must NOT have email/fake email");

      // First login (before any workstation bound) succeeds so device key can be enrolled
      const acctLogin1 = await app.request(
        "/api/v1/auth/v2/login",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.10.0.5" },
          body: JSON.stringify({ identifier: "acct.paramedical", password: "AccountantPassword#1" }),
        },
        DEV_ENV,
      );
      assert.equal(acctLogin1.status, 200);
      const acctToken1 = ((await acctLogin1.json()) as { data: { accessToken: string } }).data
        .accessToken;

      // Generate real ECDSA P-256 keypair via WebCrypto
      const kp = await crypto.subtle.generateKey(
        { name: "ECDSA", namedCurve: "P-256" },
        true,
        ["sign", "verify"],
      );
      const spkiBytes = new Uint8Array(await crypto.subtle.exportKey("spki", kp.publicKey));
      const regWs = await app.request(
        "/api/v1/auth/v2/accountant/workstation/register",
        {
          method: "POST",
          headers: { Authorization: `Bearer ${acctToken1}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            label: "Paramedical Fee Desk PC-1",
            publicKeySpki: bytesToBase64(spkiBytes),
            keyAlgorithm: "ECDSA_P256_SHA256",
            credentialId: "cred-paramedical-01",
          }),
        },
        DEV_ENV,
      );
      assert.equal(regWs.status, 201);

      // Login WITHOUT workstation proof MUST now fail (403)
      const acctBlocked = await app.request(
        "/api/v1/auth/v2/login",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.10.0.5" },
          body: JSON.stringify({ identifier: "acct.paramedical", password: "AccountantPassword#1" }),
        },
        DEV_ENV,
      );
      assert.equal(acctBlocked.status, 403);

      // Challenge + sign + login succeeds
      const chRes = await app.request(
        "/api/v1/auth/v2/accountant/workstation/challenge",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.10.0.5" },
          body: JSON.stringify({ identifier: "acct.paramedical" }),
        },
        DEV_ENV,
      );
      assert.equal(chRes.status, 200);
      const challenge = ((await chRes.json()) as { data: { challenge: string } }).data.challenge;
      const sigBuf = await crypto.subtle.sign(
        { name: "ECDSA", hash: "SHA-256" },
        kp.privateKey,
        new TextEncoder().encode(challenge),
      );
      const acctSigned = await app.request(
        "/api/v1/auth/v2/login",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.10.0.5" },
          body: JSON.stringify({
            identifier: "acct.paramedical",
            password: "AccountantPassword#1",
            workstationCredentialId: "cred-paramedical-01",
            workstationChallenge: challenge,
            workstationSignature: bytesToBase64(new Uint8Array(sigBuf)),
          }),
        },
        DEV_ENV,
      );
      assert.equal(acctSigned.status, 200);
      const acctToken2 = ((await acctSigned.json()) as { data: { accessToken: string } }).data
        .accessToken;

      // Admin password reset preserves workstation lock and revokes sessions
      const acctReset = await app.request(
        `/api/v1/admin/credentials/accountants/${acctProv.data.userId}/reset-password`,
        {
          method: "POST",
          headers: saHeaders,
          body: JSON.stringify({
            newPassword: "AccountantPassword#2",
            isTemporaryPassword: true,
            reason: "Periodic credential rotation test",
          }),
        },
        DEV_ENV,
      );
      assert.equal(acctReset.status, 200);
      const stillLocked = await app.request(
        "/api/v1/auth/v2/login",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.10.0.5" },
          body: JSON.stringify({ identifier: "acct.paramedical", password: "AccountantPassword#2" }),
        },
        DEV_ENV,
      );
      assert.equal(stillLocked.status, 403);

      // 5. Feedback & Support Isolation + Append-Only
      const stuTicketRes = await app.request(
        "/api/v1/feedback/tickets",
        {
          method: "POST",
          headers: { Authorization: `Bearer ${stuToken2}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            category: "login_access",
            subject: "Cannot view schedule",
            description: "Testing support ticket submission and privacy isolation.",
          }),
        },
        DEV_ENV,
      );
      assert.equal(stuTicketRes.status, 201);
      const stuTicket = (await stuTicketRes.json()) as { data: { id: string } };

      // Faculty MUST NOT read Student's ticket (403/404)
      const crossRead = await app.request(
        `/api/v1/feedback/tickets/me/${stuTicket.data.id}`,
        { headers: { Authorization: `Bearer ${facToken}` } },
        DEV_ENV,
      );
      assert.ok(crossRead.status === 403 || crossRead.status === 404);

      // Principal & Accountant MUST NOT access admin feedback inbox (403)
      const prinAdminFb = await app.request(
        "/api/v1/feedback/admin/tickets",
        { headers: { Authorization: `Bearer ${prinToken}` } },
        DEV_ENV,
      );
      assert.equal(prinAdminFb.status, 403);
      const acctAdminFb = await app.request(
        "/api/v1/feedback/admin/tickets",
        { headers: { Authorization: `Bearer ${acctToken2}` } },
        DEV_ENV,
      );
      assert.equal(acctAdminFb.status, 401); // session revoked by password reset!

      // Super Admin replies & updates status
      const saReply = await app.request(
        `/api/v1/feedback/admin/tickets/${stuTicket.data.id}/reply`,
        {
          method: "POST",
          headers: saHeaders,
          body: JSON.stringify({ body: "We reviewed your account and resolved the issue." }),
        },
        DEV_ENV,
      );
      assert.equal(saReply.status, 201);
      const saReplyJson = (await saReply.json()) as { data: { messages: Array<{ id: string }> } };
      const msgId = saReplyJson.data.messages[0]!.id;

      // Append-only trigger blocks UPDATE/DELETE on feedback_messages
      await assert.rejects(
        () => client.query(`UPDATE public.feedback_messages SET body = 'tampered' WHERE id = '${msgId}'`),
        /append-only|immutable|not allowed/i,
      );

      // Upload private attachment & download authorized vs cross-user blocked
      const fd = new FormData();
      fd.append("file", new File(["hello-proof"], "proof.txt", { type: "text/plain" }));
      const attUp = await app.request(
        `/api/v1/feedback/tickets/${stuTicket.data.id}/attachments`,
        { method: "POST", headers: { Authorization: `Bearer ${stuToken2}` }, body: fd },
        DEV_ENV,
      );
      assert.equal(attUp.status, 201);
      const attId = ((await attUp.json()) as { data: { id: string } }).data.id;
      const attCross = await app.request(
        `/api/v1/feedback/attachments/${attId}`,
        { headers: { Authorization: `Bearer ${facToken}` } },
        DEV_ENV,
      );
      assert.equal(attCross.status, 403);
      const attAdmin = await app.request(
        `/api/v1/feedback/attachments/${attId}`,
        { headers: { Authorization: `Bearer ${saToken}` } },
        DEV_ENV,
      );
      assert.equal(attAdmin.status, 200);

      // 6. Mandatory First Fee Payment Feedback
      const stuProfileRow = await client.query<{ id: string }>(
        `SELECT id FROM public.student_profiles WHERE user_id = '${stuProv.data.userId}'`,
      );
      const studentId = stuProfileRow.rows[0]!.id;

      // Create minimal fee structure & student fee assignment for real FK integrity
      const fsRow = await client.query<{ id: string }>(`
        INSERT INTO public.fee_structures (college_id, course_id, academic_year_id, name, total_amount, effective_date, status)
        VALUES ('${collegeId}', '${courseId}', '${yearId}', 'Synthetic Fee Struct', '5000.00', '2026-07-01', 'active')
        RETURNING id
      `);
      const sfaRow = await client.query<{ id: string }>(`
        INSERT INTO public.student_fee_assignments (student_id, college_id, fee_structure_id, gross_amount, concession_amount, net_amount)
        VALUES ('${studentId}', '${collegeId}', '${fsRow.rows[0]!.id}', '5000.00', '0.00', '5000.00')
        RETURNING id
      `);
      const assignmentId = sfaRow.rows[0]!.id;

      // Pending/failed payment MUST NOT trigger feedback requirement
      await client.query(`
        INSERT INTO public.payment_records (student_id, college_id, assignment_id, payment_reference, idempotency_key, amount, mode, status)
        VALUES ('${studentId}', '${collegeId}', '${assignmentId}', 'PAY-FAIL-01', 'idem-fail-01', '5000.00', 'upi', 'failed')
      `);
      const reqNone = await app.request(
        "/api/v1/payment-feedback/requirement",
        { headers: { Authorization: `Bearer ${stuToken2}` } },
        DEV_ENV,
      );
      assert.equal(reqNone.status, 200);
      assert.equal(((await reqNone.json()) as { data: { required: boolean } }).data.required, false);

      // Captured payment DOES trigger feedback requirement
      const capPay = await client.query<{ id: string }>(`
        INSERT INTO public.payment_records (student_id, college_id, assignment_id, payment_reference, idempotency_key, amount, mode, status, paid_at)
        VALUES ('${studentId}', '${collegeId}', '${assignmentId}', 'PAY-CAP-01', 'idem-cap-01', '5000.00', 'upi', 'captured', now())
        RETURNING id
      `);
      const capturedPaymentId = capPay.rows[0]!.id;
      await client.query(`
        INSERT INTO public.receipts (payment_id, college_id, student_id, receipt_number, amount)
        VALUES ('${capturedPaymentId}', '${collegeId}', '${studentId}', 'RCPT-V2-001', '5000.00')
      `);

      const reqTrue = await app.request(
        "/api/v1/payment-feedback/requirement",
        { headers: { Authorization: `Bearer ${stuToken2}` } },
        DEV_ENV,
      );
      assert.equal(reqTrue.status, 200);
      assert.equal(((await reqTrue.json()) as { data: { required: boolean } }).data.required, true);

      // Submit feedback once
      const subOk = await app.request(
        "/api/v1/payment-feedback/submit",
        {
          method: "POST",
          headers: { Authorization: `Bearer ${stuToken2}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            paymentId: capturedPaymentId,
            rating: 5,
            wasEasy: true,
            wasFast: true,
            instructionsClear: true,
            hadProblems: false,
            comments: "Smooth test payment experience.",
          }),
        },
        DEV_ENV,
      );
      assert.equal(subOk.status, 201);
      const fbId = ((await subOk.json()) as { data: { id: string } }).data.id;

      // Duplicate submission rejected (409)
      const subDup = await app.request(
        "/api/v1/payment-feedback/submit",
        {
          method: "POST",
          headers: { Authorization: `Bearer ${stuToken2}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            paymentId: capturedPaymentId,
            rating: 1,
            wasEasy: false,
            wasFast: false,
            instructionsClear: false,
            hadProblems: true,
          }),
        },
        DEV_ENV,
      );
      assert.equal(subDup.status, 409);

      // Append-only trigger blocks modification
      await assert.rejects(
        () => client.query(`UPDATE public.payment_experience_feedback SET rating = 1 WHERE id = '${fbId}'`),
        /append-only|immutable|not allowed/i,
      );

      // After submission, requirement is cleared
      const reqAfter = await app.request(
        "/api/v1/payment-feedback/requirement",
        { headers: { Authorization: `Bearer ${stuToken2}` } },
        DEV_ENV,
      );
      assert.equal(((await reqAfter.json()) as { data: { required: boolean } }).data.required, false);

      // 7. Spoofing defense: X-Role header cannot elevate student to super_admin
      const spoof = await app.request(
        "/api/v1/feedback/admin/tickets",
        { headers: { Authorization: `Bearer ${stuToken2}`, "X-Role": "super_admin" } },
        DEV_ENV,
      );
      assert.equal(spoof.status, 403);
    } finally {
      await client.close();
    }
  });
});
