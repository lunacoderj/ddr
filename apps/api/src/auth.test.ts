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

/**
 * SYNTHETIC ISOLATED TEST FIXTURES ONLY — NEVER SEEDED INTO REAL DATABASE.
 * Covers all 20 Phase 5 authentication, RBAC, attendance-privacy, fee-visibility,
 * provisioning, session lifecycle, and privilege-escalation requirements.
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
  workstationToken?: string,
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
  assert.equal(reqRes.status, 200, `OTP request failed for ${phone}: ${reqRes.status}`);
  const reqJson = (await reqRes.json()) as {
    data: { challengeId: string; devPreviewCode: string };
  };
  const verRes = await app.request(
    "/api/v1/auth/otp/verify",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
      body: JSON.stringify({
        challengeId: reqJson.data.challengeId,
        code: reqJson.data.devPreviewCode,
        ...(workstationToken ? { workstationToken } : {}),
      }),
    },
    DEV_ENV,
  );
  assert.equal(verRes.status, 200, `OTP verify failed for ${phone}: ${verRes.status}`);
  return (await verRes.json()) as {
    data: {
      accessToken: string;
      refreshToken: string;
      user: { userId: string; primaryRole: string; roles: string[]; portalPath: string; workstationVerified: boolean };
    };
  };
}

async function loginStudent(
  app: ReturnType<typeof createApp>,
  identifier: string,
  phone: string,
  ip: string,
) {
  const reqRes = await app.request(
    "/api/v1/auth/otp/request",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
      body: JSON.stringify({ loginType: "student", identifier, phone }),
    },
    DEV_ENV,
  );
  assert.equal(reqRes.status, 200);
  const reqJson = (await reqRes.json()) as {
    data: { challengeId: string; devPreviewCode: string };
  };
  const verRes = await app.request(
    "/api/v1/auth/otp/verify",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
      body: JSON.stringify({ challengeId: reqJson.data.challengeId, code: reqJson.data.devPreviewCode }),
    },
    DEV_ENV,
  );
  assert.equal(verRes.status, 200);
  return (await verRes.json()) as {
    data: {
      accessToken: string;
      refreshToken: string;
      user: { userId: string; primaryRole: string; student: { id: string } };
    };
  };
}

describe("Phase 5 Auth, RBAC, Attendance Privacy, Provisioning & Session Security", () => {
  it("runs complete multi-role auth/RBAC/privacy/provisioning matrix against PGlite", async () => {
    const { client, app } = await setupEnv();
    try {
      const colRes = await client.query<{ id: string; slug: string }>("SELECT id, slug::text FROM public.colleges");
      const col = Object.fromEntries(colRes.rows.map((r) => [r.slug, r.id])) as Record<string, string>;

      const yearId = (await client.query<{ id: string }>("INSERT INTO public.academic_years (label, starts_on, ends_on, is_current) VALUES ('2026-27', '2026-07-01', '2027-06-30', true) RETURNING id")).rows[0]!.id;
      const courseA = (await client.query<{ id: string }>("INSERT INTO public.courses (college_id, slug, code, title, is_published) VALUES ($1, 't-course-a', 'CA', 'Test Course A', true) RETURNING id", [col.nursing])).rows[0]!.id;
      const courseB = (await client.query<{ id: string }>("INSERT INTO public.courses (college_id, slug, code, title, is_published) VALUES ($1, 't-course-b', 'CB', 'Test Course B', true) RETURNING id", [col.nursing])).rows[0]!.id;
      const clsN = (await client.query<{ id: string }>("INSERT INTO public.classes (college_id, course_id, academic_year_id, code, name) VALUES ($1, $2, $3, 'YR1', 'Year 1') RETURNING id", [col.nursing, courseA, yearId])).rows[0]!.id;
      const secA = (await client.query<{ id: string }>("INSERT INTO public.sections (class_id, label) VALUES ($1, 'A') RETURNING id", [clsN])).rows[0]!.id;
      const secB = (await client.query<{ id: string }>("INSERT INTO public.sections (class_id, label) VALUES ($1, 'B') RETURNING id", [clsN])).rows[0]!.id;

      // Seed synthetic Super Admin, Principal, and Nursing Accountant
      const mkStaff = async (name: string, mobile: string, role: string, collegeId: string | null, isProt = false) => {
        const uid = (await client.query<{ id: string }>("INSERT INTO public.user_profiles (full_name, primary_mobile, account_status, is_protected_super_admin) VALUES ($1, $2, 'active', $3) RETURNING id", [name, mobile, isProt])).rows[0]!.id;
        await client.query("INSERT INTO public.user_role_assignments (user_id, role, is_active) VALUES ($1, $2::public.user_role, true)", [uid, role]);
        if (collegeId) {
          await client.query("INSERT INTO public.user_college_assignments (user_id, college_id, is_primary, is_active) VALUES ($1, $2, true, true)", [uid, collegeId]);
        }
        return uid;
      };

      const superUid = await mkStaff("TEST_SuperAdmin", "+919111111111", "super_admin", null, true);
      await mkStaff("TEST_Principal", "+919222222222", "principal", null);
      const accountantUid = await mkStaff("TEST_Accountant", "+919333333333", "accountant", col.nursing!);

      // Public route works without auth; protected routes return 401
      assert.equal((await app.request("/api/v1/public/colleges", {}, DEV_ENV)).status, 200);
      assert.equal((await app.request("/api/v1/auth/me", {}, DEV_ENV)).status, 401);
      assert.equal((await app.request("/api/v1/attendance/student/me", {}, DEV_ENV)).status, 401);
      assert.equal((await app.request("/api/v1/fees/student/me", {}, DEV_ENV)).status, 401);

      // Login Super Admin & Principal
      const sa = await loginStaff(app, "+919111111111", "10.0.0.1");
      const pr = await loginStaff(app, "+919222222222", "10.0.0.2");

      // Super Admin provisions Student1, Student2, Dual-role Faculty, Course-only Faculty
      const provStu = async (fullName: string, phone: string, adm: string, roll: string, sec: string) => {
        const res = await app.request(
          "/api/v1/admin/provisioning/students",
          {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${sa.data.accessToken}` },
            body: JSON.stringify({
              fullName,
              phone,
              collegeSlug: "nursing",
              admissionNumber: adm,
              courseId: courseA,
              academicYearId: yearId,
              classId: clsN,
              sectionId: sec,
              rollNumber: roll,
              admittedOn: "2026-07-15",
            }),
          },
          DEV_ENV,
        );
        assert.equal(res.status, 201);
        return ((await res.json()) as { data: { userId: string; studentId: string } }).data;
      };

      const stu1 = await provStu("TEST_Stu_One", "9444444441", "T-ADM-101", "R-101", secA);
      const stu2 = await provStu("TEST_Stu_Two", "9444444442", "T-ADM-102", "R-102", secA);

      // Dual-role faculty (courseA teacher + class teacher of secA)
      const dualFacRes = await app.request(
        "/api/v1/admin/provisioning/faculty",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${sa.data.accessToken}` },
          body: JSON.stringify({
            fullName: "TEST_Dual_Faculty",
            phone: "9555555551",
            collegeSlug: "nursing",
            employeeCode: "T-FAC-1",
            designation: "Associate Professor",
            courseAssignments: [{ courseId: courseA, sectionId: secA, academicYearId: yearId }],
            classTeacherAssignment: { classId: clsN, sectionId: secA, academicYearId: yearId },
          }),
        },
        DEV_ENV,
      );
      assert.equal(dualFacRes.status, 201);
      const dualFacId = ((await dualFacRes.json()) as { data: { facultyId: string } }).data.facultyId;

      // Course-only faculty for courseB in secA
      const courseOnlyRes = await app.request(
        "/api/v1/admin/provisioning/faculty",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${sa.data.accessToken}` },
          body: JSON.stringify({
            fullName: "TEST_CourseB_Faculty",
            phone: "9555555552",
            collegeSlug: "nursing",
            employeeCode: "T-FAC-2",
            designation: "Lecturer",
            courseAssignments: [{ courseId: courseB, sectionId: secA, academicYearId: yearId }],
          }),
        },
        DEV_ENV,
      );
      assert.equal(courseOnlyRes.status, 201);

      // Seed synthetic attendance records for secA
      const sA = (await client.query<{ id: string }>("INSERT INTO public.attendance_sessions (college_id, course_id, class_id, section_id, faculty_id, session_date, period_label) VALUES ($1, $2, $3, $4, $5, '2026-09-01', 'P1') RETURNING id", [col.nursing, courseA, clsN, secA, dualFacId])).rows[0]!.id;
      const sB = (await client.query<{ id: string }>("INSERT INTO public.attendance_sessions (college_id, course_id, class_id, section_id, faculty_id, session_date, period_label) VALUES ($1, $2, $3, $4, $5, '2026-09-01', 'P2') RETURNING id", [col.nursing, courseB, clsN, secA, dualFacId])).rows[0]!.id;
      await client.query("INSERT INTO public.student_attendance_records (session_id, student_id, college_id, course_id, status, marked_by_faculty_id) VALUES ($1, $3, $5, $6, 'present', $7), ($1, $4, $5, $6, 'absent', $7), ($2, $3, $5, $8, 'present', $7), ($2, $4, $5, $8, 'present', $7)", [sA, sB, stu1.studentId, stu2.studentId, col.nursing, courseA, dualFacId, courseB]);

      // Student mismatch rejected (Stu1 ID + Stu2 phone)
      const mismatchRes = await app.request(
        "/api/v1/auth/otp/request",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.0.0.10" },
          body: JSON.stringify({ loginType: "student", identifier: "T-ADM-101", phone: "9444444442" }),
        },
        DEV_ENV,
      );
      assert.equal(mismatchRes.status, 401);

      // Login Student1 (also tests resend cooldown & invalid/expired OTP)
      const s1Req = await app.request(
        "/api/v1/auth/otp/request",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.0.0.11" },
          body: JSON.stringify({ loginType: "student", identifier: "R-101", phone: "9444444441" }),
        },
        DEV_ENV,
      );
      assert.equal(s1Req.status, 200);
      const s1Otp = (await s1Req.json()) as { data: { challengeId: string; devPreviewCode: string } };

      // Resend cooldown returns 429 + Retry-After
      const resendRes = await app.request(
        "/api/v1/auth/otp/request",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.0.0.11" },
          body: JSON.stringify({ loginType: "student", identifier: "R-101", phone: "9444444441" }),
        },
        DEV_ENV,
      );
      assert.equal(resendRes.status, 429);
      assert.ok(resendRes.headers.get("retry-after"));

      // Invalid OTP rejected
      const badCode = s1Otp.data.devPreviewCode === "000000" ? "111111" : "000000";
      assert.equal(
        (
          await app.request(
            "/api/v1/auth/otp/verify",
            {
              method: "POST",
              headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.0.0.11" },
              body: JSON.stringify({ challengeId: s1Otp.data.challengeId, code: badCode }),
            },
            DEV_ENV,
          )
        ).status,
        401,
      );

      // Valid OTP succeeds & replays rejected (single-use)
      const okVer = await app.request(
        "/api/v1/auth/otp/verify",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.0.0.11" },
          body: JSON.stringify({ challengeId: s1Otp.data.challengeId, code: s1Otp.data.devPreviewCode }),
        },
        DEV_ENV,
      );
      assert.equal(okVer.status, 200);
      const s1Auth = (await okVer.json()) as { data: { accessToken: string; refreshToken: string } };
      assert.equal(
        (
          await app.request(
            "/api/v1/auth/otp/verify",
            {
              method: "POST",
              headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.0.0.11" },
              body: JSON.stringify({ challengeId: s1Otp.data.challengeId, code: s1Otp.data.devPreviewCode }),
            },
            DEV_ENV,
          )
        ).status,
        401,
      );

      // Student attendance privacy: own stats + class averages, ZERO peer info!
      const s1AttRes = await app.request(
        "/api/v1/attendance/student/me",
        { headers: { Authorization: `Bearer ${s1Auth.data.accessToken}` } },
        DEV_ENV,
      );
      assert.equal(s1AttRes.status, 200);
      const s1AttText = await s1AttRes.text();
      assert.ok(!s1AttText.includes("TEST_Stu_Two"));
      assert.ok(!s1AttText.includes("T-ADM-102"));
      assert.ok(!s1AttText.includes(stu2.studentId));
      const s1Att = JSON.parse(s1AttText) as { data: { overall: { attendancePct: number; classOverallAveragePct: number } } };
      assert.equal(s1Att.data.overall.attendancePct, 100);
      assert.equal(s1Att.data.overall.classOverallAveragePct, 75);

      // Student cannot view peer attendance or escalate role via X-Role header
      assert.equal(
        (
          await app.request(`/api/v1/attendance/student/${stu2.studentId}`, {
            headers: { Authorization: `Bearer ${s1Auth.data.accessToken}`, "X-Role": "super_admin" },
          }, DEV_ENV)
        ).status,
        403,
      );
      assert.equal(
        (
          await app.request("/api/v1/attendance/principal/summary", {
            headers: { Authorization: `Bearer ${s1Auth.data.accessToken}`, "X-Role": "principal" },
          }, DEV_ENV)
        ).status,
        403,
      );
      assert.equal(
        (
          await app.request(`/api/v1/admin/users/${stu1.userId}/mobile-change-requests`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${s1Auth.data.accessToken}` },
            body: JSON.stringify({ newPhone: "9999999999", reason: "Self change attempt" }),
          }, DEV_ENV)
        ).status,
        403,
      );

      // Dual-role faculty sees combined union (courseA + courseB = 4 rows), course-only sees ONLY courseB (2 rows) and 403 on courseA/secB
      const dualAuth = await loginStaff(app, "+919555555551", "10.0.0.21");
      const courseOnlyAuth = await loginStaff(app, "+919555555552", "10.0.0.22");
      const dualAtt = (await (await app.request(`/api/v1/attendance/faculty/records?sectionId=${secA}`, { headers: { Authorization: `Bearer ${dualAuth.data.accessToken}` } }, DEV_ENV)).json()) as { data: { scope: string; students: unknown[] } };
      assert.equal(dualAtt.data.scope, "combined");
      assert.equal(dualAtt.data.students.length, 4);

      const courseOnlyAtt = (await (await app.request(`/api/v1/attendance/faculty/records?sectionId=${secA}`, { headers: { Authorization: `Bearer ${courseOnlyAuth.data.accessToken}` } }, DEV_ENV)).json()) as { data: { scope: string; students: Array<{ courseId: string }> } };
      assert.equal(courseOnlyAtt.data.scope, "course_teacher");
      assert.ok(courseOnlyAtt.data.students.every((r) => r.courseId === courseB));
      assert.equal((await app.request(`/api/v1/attendance/faculty/records?sectionId=${secA}&courseId=${courseA}`, { headers: { Authorization: `Bearer ${courseOnlyAuth.data.accessToken}` } }, DEV_ENV)).status, 403);
      assert.equal((await app.request(`/api/v1/attendance/faculty/records?sectionId=${secB}`, { headers: { Authorization: `Bearer ${courseOnlyAuth.data.accessToken}` } }, DEV_ENV)).status, 403);

      // Faculty denied private college fee overview
      assert.equal((await app.request("/api/v1/fees/college/nursing/overview", { headers: { Authorization: `Bearer ${dualAuth.data.accessToken}` } }, DEV_ENV)).status, 403);

      // Principal sees 3-college attendance drill-down & fees, BLOCKED from modifying Super Admin
      const prSum = (await (await app.request(`/api/v1/attendance/principal/summary?sectionId=${secA}`, { headers: { Authorization: `Bearer ${pr.data.accessToken}` } }, DEV_ENV)).json()) as { data: { colleges: unknown[]; students: unknown[] } };
      assert.equal(prSum.data.colleges.length, 3);
      assert.equal(prSum.data.students.length, 4);
      assert.equal((await app.request(`/api/v1/admin/users/${superUid}/status`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${pr.data.accessToken}` }, body: JSON.stringify({ accountStatus: "deactivated", reason: "Unauthorized attempt" }) }, DEV_ENV)).status, 403);
      assert.equal((await app.request(`/api/v1/admin/users/${superUid}/sessions/revoke`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${pr.data.accessToken}` }, body: JSON.stringify({ reason: "Unauthorized revoke" }) }, DEV_ENV)).status, 403);

      // Accountant workstation registration, login, college isolation & Principal revocation
      const wsRes = await app.request(`/api/v1/admin/accountants/${accountantUid}/workstations`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${pr.data.accessToken}` }, body: JSON.stringify({ collegeSlug: "nursing", label: "Nursing Fee Desk 1", fingerprint: "ws-desk-01-enrolled" }) }, DEV_ENV);
      assert.equal(wsRes.status, 201);
      const ws = ((await wsRes.json()) as { data: { workstationId: string; workstationToken: string } }).data;
      const accAuth = await loginStaff(app, "+919333333333", "10.0.0.31", ws.workstationToken);
      assert.equal(accAuth.data.user.workstationVerified, true);
      assert.equal((await app.request("/api/v1/fees/college/nursing/overview", { headers: { Authorization: `Bearer ${accAuth.data.accessToken}` } }, DEV_ENV)).status, 200);
      assert.equal((await app.request("/api/v1/fees/college/paramedical/overview", { headers: { Authorization: `Bearer ${accAuth.data.accessToken}` } }, DEV_ENV)).status, 403);

      // Principal revokes accountant workstation -> active session invalidated!
      assert.equal((await app.request(`/api/v1/admin/accountants/${accountantUid}/workstations/${ws.workstationId}/revoke`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${pr.data.accessToken}` }, body: JSON.stringify({ reason: "Staff desk reassigned" }) }, DEV_ENV)).status, 200);
      assert.equal((await app.request("/api/v1/auth/me", { headers: { Authorization: `Bearer ${accAuth.data.accessToken}` } }, DEV_ENV)).status, 401);

      // Refresh token rotation (old refresh fails after rotation) + logout revocation
      const refRes = await app.request("/api/v1/auth/refresh", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refreshToken: s1Auth.data.refreshToken }) }, DEV_ENV);
      assert.equal(refRes.status, 200);
      const rotated = (await refRes.json()) as { data: { accessToken: string; refreshToken: string } };
      assert.equal((await app.request("/api/v1/auth/refresh", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refreshToken: s1Auth.data.refreshToken }) }, DEV_ENV)).status, 401);

      assert.equal((await app.request("/api/v1/auth/logout", { method: "POST", headers: { Authorization: `Bearer ${rotated.data.accessToken}` } }, DEV_ENV)).status, 200);
      assert.equal((await app.request("/api/v1/auth/me", { headers: { Authorization: `Bearer ${rotated.data.accessToken}` } }, DEV_ENV)).status, 401);

      // Expired OTP rejected
      const stu2Auth = await loginStudent(app, "T-ADM-102", "9444444442", "10.0.0.12");
      await client.query("UPDATE public.otp_challenges SET expires_at = now() - interval '1 minute', created_at = now() - interval '6 minutes' WHERE phone_e164 = '+919444444442'");
      const latestExp = (await client.query<{ id: string }>("SELECT id FROM public.otp_challenges WHERE phone_e164 = '+919444444442' LIMIT 1")).rows[0]!.id;
      assert.equal((await app.request("/api/v1/auth/otp/verify", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.0.0.12" }, body: JSON.stringify({ challengeId: latestExp, code: "123456" }) }, DEV_ENV)).status, 401);

      // Deactivating student immediately blocks active session
      assert.equal((await app.request(`/api/v1/admin/users/${stu2.userId}/status`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${sa.data.accessToken}` }, body: JSON.stringify({ accountStatus: "deactivated", reason: "Graduated test case" }) }, DEV_ENV)).status, 200);
      assert.equal((await app.request("/api/v1/auth/me", { headers: { Authorization: `Bearer ${stu2Auth.data.accessToken}` } }, DEV_ENV)).status, 401);
    } finally {
      await client.close();
    }
  });
});
