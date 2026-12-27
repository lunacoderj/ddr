import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  createDrizzleAuthRepository,
  createDrizzlePublicRepository,
  createDrizzleRbacRepository,
} from "@ddr/db";
import * as schema from "@ddr/db/schema";
import { PGlite } from "../../../packages/db/node_modules/@electric-sql/pglite/dist/index.js";
import { drizzle } from "../../../packages/db/node_modules/drizzle-orm/pglite/index.js";
import { createApp } from "./index.ts";
import { mapDatabaseError } from "./services/database.ts";

/**
 * LOCAL/OFFLINE PGlite security tests for Phase 6 Stage 1 fixes.
 * SYNTHETIC ISOLATED TEST FIXTURES ONLY — NEVER SEEDED INTO REAL DATABASE.
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, "../../../packages/db/migrations");
const seedPath = path.resolve(__dirname, "../../../packages/db/seeds/0001_verified_colleges.sql");

const DEV_ENV = {
  APP_ENV: "development",
  OTP_PROVIDER: "dev_simulator",
  CORS_ALLOWED_ORIGINS: "http://localhost:3000,http://localhost:8081",
} as never;

async function setupEnv() {
  const client = new PGlite();
  const files = (await readdir(migrationsDir)).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
  for (const file of files) {
    const sql = await readFile(path.join(migrationsDir, file), "utf8");
    for (const chunk of sql.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean)) {
      await client.exec(chunk);
    }
  }
  await client.exec(await readFile(seedPath, "utf8"));
  const db = drizzle(client, { schema });
  const app = createApp({
    repositories: {
      publicRepo: createDrizzlePublicRepository(db),
      authRepo: createDrizzleAuthRepository(db),
      rbacRepo: createDrizzleRbacRepository(db),
    },
  });
  return { client, app };
}

async function loginStaff(
  app: ReturnType<typeof createApp>,
  phone: string,
  ip: string,
  opts?: { deviceFingerprint?: string; workstationToken?: string },
) {
  const reqRes = await app.request(
    "/api/v1/auth/otp/request",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
      body: JSON.stringify({ loginType: "staff", phone }),
    },
    DEV_ENV,
  );
  assert.equal(reqRes.status, 200);
  const reqJson = (await reqRes.json()) as { data: { challengeId: string; devPreviewCode: string } };
  const verRes = await app.request(
    "/api/v1/auth/otp/verify",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
      body: JSON.stringify({
        challengeId: reqJson.data.challengeId,
        code: reqJson.data.devPreviewCode,
        ...(opts?.deviceFingerprint ? { deviceFingerprint: opts.deviceFingerprint, platform: "web" } : {}),
        ...(opts?.workstationToken ? { workstationToken: opts.workstationToken } : {}),
      }),
    },
    DEV_ENV,
  );
  assert.equal(verRes.status, 200);
  return (await verRes.json()) as {
    data: { accessToken: string; user: { userId: string; workstationVerified: boolean } };
  };
}

describe("Phase 6 Stage 1 security & correctness hardening (LOCAL/OFFLINE PGlite)", () => {
  it("maps PostgreSQL SQLSTATE codes and domain errors cleanly without leaking internals", () => {
    const dup = mapDatabaseError({ cause: { code: "23505", detail: "secret phone +919999999999" } });
    assert.equal(dup?.status, 409);
    assert.equal(dup?.code, "CONFLICT");
    assert.ok(!dup?.message.includes("9999999999"));

    const fk = mapDatabaseError({ code: "23503", detail: "Key (course_id)..." });
    assert.equal(fk?.status, 400);
    assert.equal(fk?.code, "VALIDATION_ERROR");

    const chk = mapDatabaseError({ cause: { code: "23514" } });
    assert.equal(chk?.status, 400);
    assert.equal(chk?.code, "VALIDATION_ERROR");

    const badUuid = mapDatabaseError({ code: "22P02" });
    assert.equal(badUuid?.status, 400);

    const notFound = mapDatabaseError(new Error("COLLEGE_NOT_FOUND"));
    assert.equal(notFound?.status, 404);
    assert.equal(notFound?.code, "NOT_FOUND");

    const outage = mapDatabaseError(new Error("ECONNREFUSED"));
    assert.equal(outage, null);
  });

  it("validates accountant workstation eligibility, enforces role-aware device approval, maps provisioning errors, and enforces workstation verification on fee overview", async () => {
    const { client, app } = await setupEnv();
    try {
      const cols = await client.query<{ id: string; slug: string }>("SELECT id, slug::text FROM public.colleges");
      const col = Object.fromEntries(cols.rows.map((r) => [r.slug, r.id])) as Record<string, string>;

      const yearId = (
        await client.query<{ id: string }>(
          "INSERT INTO public.academic_years (label, starts_on, ends_on, is_current) VALUES ('2026-27', '2026-07-01', '2027-06-30', true) RETURNING id",
        )
      ).rows[0]!.id;
      const courseN = (
        await client.query<{ id: string }>(
          "INSERT INTO public.courses (college_id, slug, code, title) VALUES ($1, 't-nurs-s1', 'TNS1', 'Test Nursing S1') RETURNING id",
          [col.nursing],
        )
      ).rows[0]!.id;
      const clsN = (
        await client.query<{ id: string }>(
          "INSERT INTO public.classes (college_id, course_id, academic_year_id, code, name) VALUES ($1, $2, $3, 'C1', 'Class 1') RETURNING id",
          [col.nursing, courseN, yearId],
        )
      ).rows[0]!.id;
      const secN = (
        await client.query<{ id: string }>(
          "INSERT INTO public.sections (class_id, label) VALUES ($1, 'A') RETURNING id",
          [clsN],
        )
      ).rows[0]!.id;

      const mkUser = async (name: string, mobile: string, role: string, collegeId: string | null, status = "active", isProtected = false) => {
        const uid = (
          await client.query<{ id: string }>(
            "INSERT INTO public.user_profiles (full_name, primary_mobile, account_status, is_protected_super_admin) VALUES ($1, $2, $3::public.account_status, $4) RETURNING id",
            [name, mobile, status, isProtected],
          )
        ).rows[0]!.id;
        await client.query("INSERT INTO public.user_role_assignments (user_id, role, is_active) VALUES ($1, $2::public.user_role, true)", [uid, role]);
        if (collegeId) {
          await client.query("INSERT INTO public.user_college_assignments (user_id, college_id, is_primary, is_active) VALUES ($1, $2, true, true)", [uid, collegeId]);
        }
        return uid;
      };

      await mkUser("TEST_SA", "+919800000001", "super_admin", null, "active", true);
      await mkUser("TEST_PR", "+919800000002", "principal", null);
      const activeAccUid = await mkUser("TEST_ACC_OK", "+919800000003", "accountant", col.nursing!);
      const inactiveAccUid = await mkUser("TEST_ACC_OFF", "+919800000004", "accountant", col.nursing!, "suspended");
      const studentUid = await mkUser("TEST_STU", "+919800000005", "student", col.nursing!);
      await client.query(
        "INSERT INTO public.student_profiles (user_id, college_id, admission_number, full_name) VALUES ($1, $2, 'T-STU-S1', 'TEST_STU')",
        [studentUid, col.nursing],
      );

      // 1. Role-aware device approval:
      //    - Super Admin & Principal & Accountant -> pending_approval
      const sa = await loginStaff(app, "+919800000001", "10.1.0.1", { deviceFingerprint: "sa-device-fp-01" });
      const pr = await loginStaff(app, "+919800000002", "10.1.0.2", { deviceFingerprint: "pr-device-fp-01" });
      const accUnverified = await loginStaff(app, "+919800000003", "10.1.0.3", { deviceFingerprint: "acc-device-fp-01" });

      const privDev = await client.query<{ status: string }>(
        "SELECT status::text FROM public.device_registrations WHERE user_id IN ($1, $2, $3)",
        [sa.data.user.userId, pr.data.user.userId, accUnverified.data.user.userId],
      );
      assert.equal(privDev.rows.length, 3);
      assert.ok(privDev.rows.every((r) => r.status === "pending_approval"));

      // Student login -> auto-active
      const stuOtp = (
        await (
          await app.request(
            "/api/v1/auth/otp/request",
            {
              method: "POST",
              headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.1.0.5" },
              body: JSON.stringify({ loginType: "student", identifier: "T-STU-S1", phone: "+919800000005" }),
            },
            DEV_ENV,
          )
        ).json()
      ) as { data: { challengeId: string; devPreviewCode: string } };
      assert.equal(
        (
          await app.request(
            "/api/v1/auth/otp/verify",
            {
              method: "POST",
              headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.1.0.5" },
              body: JSON.stringify({
                challengeId: stuOtp.data.challengeId,
                code: stuOtp.data.devPreviewCode,
                deviceFingerprint: "stu-device-fp-01",
                platform: "android",
              }),
            },
            DEV_ENV,
          )
        ).status,
        200,
      );
      const stuDev = await client.query<{ status: string }>(
        "SELECT status::text FROM public.device_registrations WHERE user_id = $1",
        [studentUid],
      );
      assert.equal(stuDev.rows[0]?.status, "active");

      // Re-login by revoked privileged device does NOT silently promote it to active
      // (Expire previous OTP resend cooldown inside isolated test DB first)
      await client.query("UPDATE public.otp_challenges SET resend_available_at = now() - interval '1 second' WHERE phone_e164 = '+919800000001'");
      await client.query("UPDATE public.device_registrations SET status = 'revoked' WHERE user_id = $1", [sa.data.user.userId]);
      await loginStaff(app, "+919800000001", "10.1.0.6", { deviceFingerprint: "sa-device-fp-01" });
      const saDevAfter = await client.query<{ status: string }>(
        "SELECT status::text FROM public.device_registrations WHERE user_id = $1",
        [sa.data.user.userId],
      );
      assert.equal(saDevAfter.rows[0]?.status, "revoked");

      // 2. Accountant workstation role validation
      // Non-accountant (student) -> 403
      const wsStudent = await app.request(
        `/api/v1/admin/accountants/${studentUid}/workstations`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${sa.data.accessToken}` },
          body: JSON.stringify({ collegeSlug: "nursing", label: "Bad Desk", fingerprint: "bad-fp-student" }),
        },
        DEV_ENV,
      );
      assert.equal(wsStudent.status, 403);

      // Inactive accountant -> 409
      const wsInactive = await app.request(
        `/api/v1/admin/accountants/${inactiveAccUid}/workstations`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${sa.data.accessToken}` },
          body: JSON.stringify({ collegeSlug: "nursing", label: "Bad Desk 2", fingerprint: "bad-fp-inactive" }),
        },
        DEV_ENV,
      );
      assert.equal(wsInactive.status, 409);

      // Active accountant for unassigned college (paramedical) -> 403
      const wsWrongCollege = await app.request(
        `/api/v1/admin/accountants/${activeAccUid}/workstations`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${sa.data.accessToken}` },
          body: JSON.stringify({ collegeSlug: "paramedical", label: "Wrong College", fingerprint: "bad-fp-college" }),
        },
        DEV_ENV,
      );
      assert.equal(wsWrongCollege.status, 403);

      // Valid active assigned accountant -> 201
      const wsOk = await app.request(
        `/api/v1/admin/accountants/${activeAccUid}/workstations`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${sa.data.accessToken}` },
          body: JSON.stringify({ collegeSlug: "nursing", label: "Valid Desk 1", fingerprint: "ok-fp-desk-01" }),
        },
        DEV_ENV,
      );
      assert.equal(wsOk.status, 201);
      const wsToken = ((await wsOk.json()) as { data: { workstationToken: string } }).data.workstationToken;

      // 3. Accountant workstation verification enforcement on fee overview
      // Accountant WITHOUT verified workstation -> 403
      const unverifiedFee = await app.request(
        "/api/v1/fees/college/nursing/overview",
        { headers: { Authorization: `Bearer ${accUnverified.data.accessToken}` } },
        DEV_ENV,
      );
      assert.equal(unverifiedFee.status, 403);

      // Accountant WITH verified workstation -> 200
      await client.query("UPDATE public.otp_challenges SET resend_available_at = now() - interval '1 second' WHERE phone_e164 = '+919800000003'");
      const accVerified = await loginStaff(app, "+919800000003", "10.1.0.9", { workstationToken: wsToken });
      assert.equal(accVerified.data.user.workstationVerified, true);
      assert.equal(
        (
          await app.request(
            "/api/v1/fees/college/nursing/overview",
            { headers: { Authorization: `Bearer ${accVerified.data.accessToken}` } },
            DEV_ENV,
          )
        ).status,
        200,
      );

      // Principal & Super Admin without workstation token -> STILL 200 (never blocked)
      assert.equal(
        (
          await app.request(
            "/api/v1/fees/college/nursing/overview",
            { headers: { Authorization: `Bearer ${pr.data.accessToken}` } },
            DEV_ENV,
          )
        ).status,
        200,
      );
      assert.equal(
        (
          await app.request(
            "/api/v1/fees/college/nursing/overview",
            { headers: { Authorization: `Bearer ${sa.data.accessToken}` } },
            DEV_ENV,
          )
        ).status,
        200,
      );

      // 4. Provisioning error normalization (409 duplicate & 400 FK violation — NOT 503!)
      const dupStuRes = await app.request(
        "/api/v1/admin/provisioning/students",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${sa.data.accessToken}` },
          body: JSON.stringify({
            fullName: "TEST_DUP_STU",
            phone: "9800000099",
            collegeSlug: "nursing",
            admissionNumber: "T-STU-S1",
            courseId: courseN,
            academicYearId: yearId,
            classId: clsN,
            sectionId: secN,
            admittedOn: "2026-07-10",
          }),
        },
        DEV_ENV,
      );
      assert.equal(dupStuRes.status, 409);

      const fkStuRes = await app.request(
        "/api/v1/admin/provisioning/students",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${sa.data.accessToken}` },
          body: JSON.stringify({
            fullName: "TEST_FK_STU",
            phone: "9800000098",
            collegeSlug: "nursing",
            admissionNumber: "T-STU-FK-1",
            courseId: "99999999-9999-4999-8999-999999999999",
            academicYearId: yearId,
            classId: clsN,
            sectionId: secN,
            admittedOn: "2026-07-10",
          }),
        },
        DEV_ENV,
      );
      assert.equal(fkStuRes.status, 400);
    } finally {
      await client.close();
    }
  });
});
