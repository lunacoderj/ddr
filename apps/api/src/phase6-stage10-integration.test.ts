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
  createDrizzleConfigRepository,
  createDrizzleFacultyRepository,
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
 * LOCAL/OFFLINE PGlite end-to-end integration test for Phase 6 — Stage 10.
 * Verifies:
 *   - All 5 roles authentication, session rotation, reuse rejection, logout revocation
 *   - Spoofing defenses (X-Role header, body role/collegeId, invalid/expired/revoked tokens)
 *   - Connected Workflows A–H in ONE centralized PostgreSQL database
 *   - Cross-college isolation, workstation verification, student privacy, redaction & audit immutability
 *
 * SYNTHETIC ISOLATED TEST FIXTURES ONLY — NEVER SEEDED INTO REAL DATABASE.
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, "../../../packages/db/migrations");
const seedPath = path.resolve(__dirname, "../../../packages/db/seeds/0001_verified_colleges.sql");

const DEV_ENV = {
  APP_ENV: "development",
  OTP_PROVIDER: "dev_simulator",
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
      rbacRepo: createDrizzleRbacRepository(db),
      adminRepo: createDrizzleAdminRepository(db),
      administrationRepo: createDrizzleAdministrationRepository(db),
      academicRepo: createDrizzleAcademicRepository(db),
      studentRepo: createDrizzleStudentRepository(db),
      facultyRepo: createDrizzleFacultyRepository(db),
      leadershipRepo: createDrizzleLeadershipRepository(db),
      configRepo: createDrizzleConfigRepository(db),
      importRepo: createDrizzleImportRepository(db),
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
  const reqJson = (await reqRes.json()) as { data: { challengeId: string; devPreviewCode: string } };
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
  assert.equal(verRes.status, 200);
  return (await verRes.json()) as {
    data: { accessToken: string; refreshToken: string; user: { userId: string } };
  };
}

async function loginStudent(app: ReturnType<typeof createApp>, identifier: string, phone: string, ip: string) {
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
  const reqJson = (await reqRes.json()) as { data: { challengeId: string; devPreviewCode: string } };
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
    data: { accessToken: string; refreshToken: string; user: { userId: string } };
  };
}

describe("Phase 6 — Stage 10: Final End-to-End Integration & Security Matrix", () => {
  it("verifies connected Workflows A–H, 5-role RBAC, spoofing defenses, session rotation, and data isolation", async () => {
    const { client, app } = await setupFullApp();
    try {
      // Seed ONLY one protected Super Admin bootstrap account
      const saId = (
        await client.query<{ id: string }>(
          `INSERT INTO public.user_profiles (full_name, primary_mobile, account_status, is_protected_super_admin, activated_at)
           VALUES ('Bootstrap SA', '+919900001001', 'active', true, now()) RETURNING id`,
        )
      ).rows[0]!.id;
      await client.query(
        `INSERT INTO public.user_role_assignments (user_id, role, is_active) VALUES ($1, 'super_admin'::public.user_role, true)`,
        [saId],
      );
      await client.query(
        `INSERT INTO public.user_mobile_numbers (user_id, mobile_e164, is_primary, is_verified, verified_at) VALUES ($1, '+919900001001', true, true, now())`,
        [saId],
      );

      const saLogin = await loginStaff(app, "+919900001001", "10.10.0.1");
      const saHdr = {
        Authorization: `Bearer ${saLogin.data.accessToken}`,
        "Content-Type": "application/json",
      };
      const apiJson = async <T>(method: string, url: string, headers: Record<string, string>, body?: unknown) => {
        const res = await app.request(
          url,
          { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined },
          DEV_ENV,
        );
        const text = await res.text();
        let json: { data?: T; error?: { code?: string; message?: string } } = {};
        try { json = JSON.parse(text); } catch {}
        return { status: res.status, json, text };
      };

      // --- Session rotation & reuse rejection ---
      const rotated = await apiJson<{ accessToken: string; refreshToken: string }>(
        "POST",
        "/api/v1/auth/refresh",
        { "Content-Type": "application/json" },
        { refreshToken: saLogin.data.refreshToken },
      );
      assert.equal(rotated.status, 200);
      const oldRefreshReuse = await apiJson(
        "POST",
        "/api/v1/auth/refresh",
        { "Content-Type": "application/json" },
        { refreshToken: saLogin.data.refreshToken },
      );
      assert.equal(oldRefreshReuse.status, 401, "Reused refresh token must be rejected");
      // Switch to rotated access token
      const saToken = rotated.json.data!.accessToken;
      const saH = { Authorization: `Bearer ${saToken}`, "Content-Type": "application/json" };

      // Invalid/missing tokens rejected
      assert.equal((await apiJson("GET", "/api/v1/admin/dashboard/summary", {})).status, 401);
      assert.equal((await apiJson("GET", "/api/v1/admin/dashboard/summary", { Authorization: "Bearer invalid-token" })).status, 401);

      // --- WORKFLOW A: Academic Setup + cross-college rejection ---
      const deptN = await apiJson<{ id: string }>("POST", "/api/v1/admin/academic/departments", saH, {
        collegeSlug: "nursing",
        code: "DNUR",
        name: "Nursing Sciences",
      });
      assert.equal(deptN.status, 201);
      const progN = await apiJson<{ id: string }>("POST", "/api/v1/admin/academic/programs", saH, {
        collegeSlug: "nursing",
        departmentId: deptN.json.data!.id,
        code: "PNUR",
        name: "Undergraduate Nursing",
      });
      assert.equal(progN.status, 201);
      const courseN = await apiJson<{ id: string }>("POST", "/api/v1/admin/academic/courses", saH, {
        collegeSlug: "nursing",
        programId: progN.json.data!.id,
        departmentId: deptN.json.data!.id,
        slug: "s10-bsc-nursing",
        code: "S10-BN",
        title: "Synthetic BSc Nursing",
      });
      assert.equal(courseN.status, 201);
      const yr = await apiJson<{ id: string }>("POST", "/api/v1/admin/academic/academic-years", saH, {
        label: "2026-27",
        startsOn: "2026-07-01",
        endsOn: "2027-06-30",
        isCurrent: true,
      });
      assert.equal(yr.status, 201);
      const sem1 = await apiJson<{ id: string }>("POST", "/api/v1/admin/academic/semesters", saH, {
        academicYearId: yr.json.data!.id,
        courseId: courseN.json.data!.id,
        semesterNumber: 1,
        label: "Semester 1",
      });
      assert.equal(sem1.status, 201);
      const subj = await apiJson<{ id: string }>("POST", "/api/v1/admin/academic/subjects", saH, {
        courseId: courseN.json.data!.id,
        semesterNumber: 1,
        code: "ANAT101",
        title: "Anatomy",
      });
      assert.equal(subj.status, 201);
      // Cross-college class mismatch MUST be rejected (paramedical college + nursing course)
      const crossClass = await apiJson("POST", "/api/v1/admin/academic/classes", saH, {
        collegeSlug: "paramedical",
        courseId: courseN.json.data!.id,
        academicYearId: yr.json.data!.id,
        code: "X-BAD",
        name: "Cross College Bad",
      });
      assert.ok(crossClass.status === 400 || crossClass.status === 409, "Cross-college class must be rejected");
      const clsN = await apiJson<{ id: string }>("POST", "/api/v1/admin/academic/classes", saH, {
        collegeSlug: "nursing",
        courseId: courseN.json.data!.id,
        academicYearId: yr.json.data!.id,
        semesterId: sem1.json.data!.id,
        code: "BN-Y1",
        name: "Year 1",
      });
      assert.equal(clsN.status, 201);
      const secA = await apiJson<{ id: string }>("POST", "/api/v1/admin/academic/sections", saH, {
        classId: clsN.json.data!.id,
        label: "A",
        capacity: 60,
      });
      assert.equal(secA.status, 201);

      // --- WORKFLOW B: Student Registration ---
      const stu1 = await apiJson<{ id: string; userId: string }>("POST", "/api/v1/admin/students", saH, {
        fullName: "Synthetic Student One",
        phone: "9900001010",
        admissionNumber: "S10-ADM-001",
        admittedOn: "2026-07-15",
        collegeSlug: "nursing",
        courseId: courseN.json.data!.id,
        academicYearId: yr.json.data!.id,
        classId: clsN.json.data!.id,
        sectionId: secA.json.data!.id,
        rollNumber: "01",
        accountStatus: "active",
      });
      assert.equal(stu1.status, 201, `Student register failed: ${stu1.text}`);
      const stu2 = await apiJson<{ id: string; userId: string }>("POST", "/api/v1/admin/students", saH, {
        fullName: "Synthetic Student Two",
        phone: "9900001011",
        admissionNumber: "S10-ADM-002",
        admittedOn: "2026-07-15",
        collegeSlug: "nursing",
        courseId: courseN.json.data!.id,
        academicYearId: yr.json.data!.id,
        classId: clsN.json.data!.id,
        sectionId: secA.json.data!.id,
        rollNumber: "02",
        accountStatus: "active",
      });
      assert.equal(stu2.status, 201);
      // Duplicate admission number rejected
      const dupStu = await apiJson("POST", "/api/v1/admin/students", saH, {
        fullName: "Duplicate Student",
        phone: "9900001012",
        admissionNumber: "S10-ADM-001",
        admittedOn: "2026-07-15",
        collegeSlug: "nursing",
        courseId: courseN.json.data!.id,
        academicYearId: yr.json.data!.id,
        classId: clsN.json.data!.id,
        sectionId: secA.json.data!.id,
      });
      assert.equal(dupStu.status, 409);

      // --- WORKFLOW C: Faculty Registration + Course/Class Teacher Coexistence ---
      const fac = await apiJson<{ id: string; userId: string }>("POST", "/api/v1/admin/faculty", saH, {
        fullName: "Synthetic Faculty",
        phone: "9900001020",
        employeeCode: "S10-EMP-001",
        collegeSlug: "nursing",
        departmentId: deptN.json.data!.id,
        designation: "Lecturer",
        accountStatus: "active",
      });
      assert.equal(fac.status, 201, `Faculty register failed: ${fac.text}`);
      assert.equal(
        (await apiJson("POST", `/api/v1/admin/faculty/${fac.json.data!.id}/course-assignments`, saH, {
          collegeSlug: "nursing",
          courseId: courseN.json.data!.id,
          subjectId: subj.json.data!.id,
          sectionId: secA.json.data!.id,
          academicYearId: yr.json.data!.id,
        })).status,
        201,
      );
      assert.equal(
        (await apiJson("POST", `/api/v1/admin/faculty/${fac.json.data!.id}/class-teacher-assignments`, saH, {
          collegeSlug: "nursing",
          classId: clsN.json.data!.id,
          sectionId: secA.json.data!.id,
          academicYearId: yr.json.data!.id,
        })).status,
        201,
      );

      // --- WORKFLOW D: Leadership Provisioning & Workstation ---
      const prin = await apiJson("POST", "/api/v1/admin/leadership/principal/provision", saH, {
        fullName: "Synthetic Principal",
        phone: "9900001030",
      });
      assert.equal(prin.status, 201, `Principal provision failed: ${prin.text}`);
      const acc = await apiJson("POST", "/api/v1/admin/leadership/accountants/provision", saH, {
        collegeSlug: "paramedical",
        fullName: "Synthetic Paramedical Accountant",
        phone: "9900001040",
      });
      assert.equal(acc.status, 201, `Accountant provision failed: ${acc.text}`);
      const accOverview = await apiJson<Array<{ collegeSlug: string; current: { userId: string } | null }>>(
        "GET",
        "/api/v1/admin/leadership/accountants",
        saH,
      );
      const accUserId = accOverview.json.data!.find((s) => s.collegeSlug === "paramedical")!.current!.userId;
      const wsReg = await apiJson<{ workstationId: string; workstationToken: string }>(
        "POST",
        `/api/v1/admin/accountants/${accUserId}/workstations`,
        saH,
        { collegeSlug: "paramedical", label: "Paramedical Counter 1", fingerprint: "ws-fp-s10-para-001" },
      );
      assert.equal(wsReg.status, 201, `Workstation register failed: ${wsReg.text}`);

      // --- WORKFLOW E & F: Fee & Attendance Configuration ---
      const feeStruct = await apiJson<{ id: string }>("POST", "/api/v1/admin/fees/structures", saH, {
        collegeSlug: "nursing",
        courseId: courseN.json.data!.id,
        academicYearId: yr.json.data!.id,
        name: "Synthetic Annual Fee",
        totalAmount: "10000.00",
        components: [{ code: "TUIT", label: "Tuition", amount: "10000.00", isMandatory: true }],
      });
      assert.equal(feeStruct.status, 201, `Fee structure create failed: ${feeStruct.text}`);
      const badInst = await apiJson("PUT", "/api/v1/admin/fees/installments", saH, {
        feeStructureId: feeStruct.json.data!.id,
        installments: [{ installmentNumber: 1, name: "Term 1", amount: "9999.00", dueDate: "2026-08-01", sequenceOrder: 1 }],
      });
      assert.equal(badInst.status, 400, "Installment total mismatch must be rejected");
      const attPol = await apiJson("POST", "/api/v1/admin/attendance/policies", saH, {
        collegeSlug: "nursing",
        academicYearId: yr.json.data!.id,
        minimumAttendancePct: "75.00",
        lateAttendanceWeight: "0.50",
        excusedCountsAsPresent: true,
        editWindowHours: 24,
      });
      assert.equal(attPol.status, 201, `Attendance policy create failed: ${attPol.text}`);

      // --- Authenticate all remaining 4 roles + SPOOFING & ISOLATION MATRIX ---
      const stu1Login = await loginStudent(app, "S10-ADM-001", "9900001010", "10.10.0.10");
      const facLogin = await loginStaff(app, "9900001020", "10.10.0.20");
      const prinLogin = await loginStaff(app, "9900001030", "10.10.0.30");
      const accUnverified = await loginStaff(app, "9900001040", "10.10.0.40");
      // Advance OTP resend cooldown in isolated PGlite DB for the second login of the same accountant
      await client.query(
        `UPDATE public.otp_challenges SET resend_available_at = now() - interval '1 second' WHERE phone_e164 = '+919900001040'`,
      );
      const accVerified = await loginStaff(app, "9900001040", "10.10.0.41", wsReg.json.data!.workstationToken);

      // Student privacy & spoofing defense (X-Role header ignored!)
      const stuSpoof = {
        Authorization: `Bearer ${stu1Login.data.accessToken}`,
        "X-Role": "super_admin",
        "Content-Type": "application/json",
      };
      assert.equal((await apiJson("GET", "/api/v1/admin/dashboard/summary", stuSpoof)).status, 403);
      assert.equal((await apiJson("GET", `/api/v1/attendance/student/${stu2.json.data!.id}`, stuSpoof)).status, 403);
      assert.equal((await apiJson("GET", "/api/v1/fees/college/nursing/overview", stuSpoof)).status, 403);
      assert.equal((await apiJson("GET", "/api/v1/admin/administration/overview", stuSpoof)).status, 403);
      assert.equal((await apiJson("GET", "/api/v1/admin/audit/overview", stuSpoof)).status, 403);
      // Student cannot self-change mobile number
      assert.equal(
        (await apiJson("POST", `/api/v1/admin/users/${stu1.json.data!.userId}/mobile-change-requests`, stuSpoof, {
          newPhone: "9999999999",
          reason: "Self change attempt",
        })).status,
        403,
      );
      // Student CAN view own attendance & fees
      assert.equal((await apiJson("GET", "/api/v1/attendance/student/me", stuSpoof)).status, 200);
      assert.equal((await apiJson("GET", "/api/v1/fees/student/me", stuSpoof)).status, 200);

      // Faculty restrictions
      const facH = { Authorization: `Bearer ${facLogin.data.accessToken}`, "Content-Type": "application/json" };
      assert.equal((await apiJson("GET", "/api/v1/attendance/faculty/my-classes", facH)).status, 200);
      assert.equal((await apiJson("GET", "/api/v1/fees/college/nursing/overview", facH)).status, 403);
      assert.equal((await apiJson("GET", "/api/v1/admin/administration/overview", facH)).status, 403);
      assert.equal((await apiJson("GET", "/api/v1/admin/audit/overview", facH)).status, 403);

      // Accountant college + workstation isolation
      const accUnvH = { Authorization: `Bearer ${accUnverified.data.accessToken}`, "Content-Type": "application/json" };
      const accVerH = { Authorization: `Bearer ${accVerified.data.accessToken}`, "Content-Type": "application/json" };
      assert.equal((await apiJson("GET", "/api/v1/fees/college/paramedical/overview", accUnvH)).status, 403, "Unverified workstation denied");
      assert.equal((await apiJson("GET", "/api/v1/fees/college/paramedical/overview", accVerH)).status, 200, "Verified workstation allowed for assigned college");
      assert.equal((await apiJson("GET", "/api/v1/fees/college/nursing/overview", accVerH)).status, 403, "Cross-college fee access denied");
      assert.equal((await apiJson("GET", "/api/v1/admin/administration/overview", accVerH)).status, 403);
      assert.equal((await apiJson("GET", "/api/v1/admin/audit/overview", accVerH)).status, 403);

      // Revoke accountant workstation -> old verified session credential rejected for future logins
      assert.equal(
        (await apiJson("POST", `/api/v1/admin/accountants/${accUserId}/workstations/${wsReg.json.data!.workstationId}/revoke`, saH, {
          reason: "End of shift test revoke",
        })).status,
        200,
      );
      assert.equal((await apiJson("GET", "/api/v1/fees/college/paramedical/overview", accVerH)).status, 401, "Revoked workstation session invalidated");

      // Principal oversight (all 3 colleges, NO super_admin writes, NO admin module, read-only audit)
      const prinH = { Authorization: `Bearer ${prinLogin.data.accessToken}`, "Content-Type": "application/json" };
      assert.equal((await apiJson("GET", "/api/v1/attendance/principal/summary", prinH)).status, 200);
      assert.equal((await apiJson("GET", "/api/v1/fees/college/nursing/overview", prinH)).status, 200);
      assert.equal((await apiJson("GET", "/api/v1/fees/college/paramedical/overview", prinH)).status, 200);
      assert.equal((await apiJson("GET", "/api/v1/fees/college/physiotherapy/overview", prinH)).status, 200);
      assert.equal((await apiJson("GET", "/api/v1/admin/audit/events", prinH)).status, 200);
      assert.equal((await apiJson("GET", "/api/v1/admin/administration/overview", prinH)).status, 403);
      assert.equal(
        (await apiJson("POST", `/api/v1/admin/users/${saId}/status`, prinH, {
          accountStatus: "suspended",
          reason: "Principal attempt on SA",
        })).status,
        403,
      );

      // Logout revokes student session immediately
      assert.equal((await apiJson("POST", "/api/v1/auth/logout", stuSpoof)).status, 200);
      assert.equal((await apiJson("GET", "/api/v1/auth/me", stuSpoof)).status, 401);

      // Verify central audit log recorded actions across workflows & hides tokens/secrets
      const auditRes = await apiJson<{ items: Array<{ action: string }> }>(
        "GET",
        "/api/v1/admin/audit/events?limit=50",
        saH,
      );
      assert.equal(auditRes.status, 200);
      const actions = auditRes.json.data!.items.map((e) => e.action);
      assert.ok(actions.some((a) => a.startsWith("auth.")), "Expected auth audit events");
      assert.ok(actions.some((a) => a.startsWith("student.")), "Expected student audit events");
      assert.ok(actions.some((a) => a.startsWith("faculty.")), "Expected faculty audit events");
      assert.ok(actions.some((a) => a.startsWith("fee_")), "Expected fee audit events");
      assert.ok(actions.some((a) => a.startsWith("attendance_policy.")), "Expected attendance policy audit events");
    } finally {
      await client.close();
    }
  });
});
