import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  createDrizzleAcademicRepository,
  createDrizzleAdminRepository,
  createDrizzleAuthRepository,
  createDrizzleFacultyRepository,
  createDrizzlePublicRepository,
  createDrizzleRbacRepository,
  createDrizzleStudentRepository,
} from "@ddr/db";
import * as schema from "@ddr/db/schema";
import { PGlite } from "../../../packages/db/node_modules/@electric-sql/pglite/dist/index.js";
import { drizzle } from "../../../packages/db/node_modules/drizzle-orm/pglite/index.js";
import { createApp } from "./index.ts";

/**
 * LOCAL/OFFLINE PGlite tests for Phase 6 Stage 5 Faculty Management.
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
      adminRepo: createDrizzleAdminRepository(db),
      academicRepo: createDrizzleAcademicRepository(db),
      studentRepo: createDrizzleStudentRepository(db),
      facultyRepo: createDrizzleFacultyRepository(db),
    },
  });
  return { client, app };
}

async function loginStaff(app: ReturnType<typeof createApp>, phone: string, ip: string) {
  const reqRes = await app.request(
    "/api/v1/auth/otp/request",
    { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip }, body: JSON.stringify({ loginType: "staff", phone }) },
    DEV_ENV,
  );
  assert.equal(reqRes.status, 200);
  const { data } = (await reqRes.json()) as { data: { challengeId: string; devPreviewCode: string } };
  const verRes = await app.request(
    "/api/v1/auth/otp/verify",
    { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip }, body: JSON.stringify({ challengeId: data.challengeId, code: data.devPreviewCode }) },
    DEV_ENV,
  );
  assert.equal(verRes.status, 200);
  return ((await verRes.json()) as { data: { accessToken: string } }).data.accessToken;
}

describe("Phase 6 Stage 5 Faculty Management API (LOCAL/OFFLINE PGlite)", () => {
  it("enforces super_admin RBAC, faculty lifecycle, Course/Class Teacher rules, concurrent CT protection, explicit replacement, rollback, session revocation, and audit logs", async () => {
    const { client, app } = await setupEnv();
    try {
      const mkUser = async (name: string, mobile: string, role: string, isProtected = false) => {
        const uid = (
          await client.query<{ id: string }>(
            "INSERT INTO public.user_profiles (full_name, primary_mobile, account_status, is_protected_super_admin) VALUES ($1, $2, 'active', $3) RETURNING id",
            [name, mobile, isProtected],
          )
        ).rows[0]!.id;
        await client.query("INSERT INTO public.user_role_assignments (user_id, role, is_active) VALUES ($1, $2::public.user_role, true)", [uid, role]);
        return uid;
      };
      await mkUser("TEST_SA", "+919800000001", "super_admin", true);
      await mkUser("TEST_PR", "+919800000002", "principal");
      await mkUser("TEST_ACC", "+919800000004", "accountant");

      // 16: Unauthenticated -> 401
      assert.equal((await app.request("/api/v1/admin/faculty/summary", {}, DEV_ENV)).status, 401);
      assert.equal((await app.request("/api/v1/admin/faculty", {}, DEV_ENV)).status, 401);

      const sa = await loginStaff(app, "+919800000001", "10.5.0.1");
      const authHeaders = { "Content-Type": "application/json", Authorization: `Bearer ${sa}` };
      const post = (url: string, body: unknown) => app.request(url, { method: "POST", headers: authHeaders, body: JSON.stringify(body) }, DEV_ENV);
      const patch = (url: string, body: unknown) => app.request(url, { method: "PATCH", headers: authHeaders, body: JSON.stringify(body) }, DEV_ENV);
      const get = (url: string, token = sa) => app.request(url, { headers: { Authorization: `Bearer ${token}` } }, DEV_ENV);

      // 20: Empty DB responses
      const emptySummary = ((await (await get("/api/v1/admin/faculty/summary")).json()) as {
        data: { total: number; active: number; inactive: number; courseTeachers: number; classTeachers: number; byCollege: unknown[] };
      }).data;
      assert.equal(emptySummary.total, 0);
      assert.equal(emptySummary.active, 0);
      assert.equal(emptySummary.courseTeachers, 0);
      assert.equal(emptySummary.classTeachers, 0);
      assert.equal(emptySummary.byCollege.length, 3);

      // Seed synthetic academic hierarchy across two colleges
      const yr = (await (await post("/api/v1/admin/academic/academic-years", { label: "TEST-FY-26-27", startsOn: "2026-07-01", endsOn: "2027-06-30", isCurrent: true })).json() as { data: { id: string } }).data.id;
      const deptPm = (await (await post("/api/v1/admin/academic/departments", { collegeSlug: "paramedical", code: "PM-D1", name: "TEST PM Dept" })).json() as { data: { id: string } }).data.id;
      const deptNs = (await (await post("/api/v1/admin/academic/departments", { collegeSlug: "nursing", code: "NS-D1", name: "TEST NS Dept" })).json() as { data: { id: string } }).data.id;
      const crsPm1 = (await (await post("/api/v1/admin/academic/courses", { collegeSlug: "paramedical", slug: "test-f-pm1", code: "TFPM1", title: "TEST PM Course 1" })).json() as { data: { id: string } }).data.id;
      const crsPm2 = (await (await post("/api/v1/admin/academic/courses", { collegeSlug: "paramedical", slug: "test-f-pm2", code: "TFPM2", title: "TEST PM Course 2" })).json() as { data: { id: string } }).data.id;
      const subPm1 = (await (await post("/api/v1/admin/academic/subjects", { courseId: crsPm1, semesterNumber: 1, code: "TSUB1", title: "TEST Subject 1", credits: "3.0" })).json() as { data: { id: string } }).data.id;
      const clsPm = (await (await post("/api/v1/admin/academic/classes", { collegeSlug: "paramedical", courseId: crsPm1, academicYearId: yr, code: "TFCL1", name: "TEST PM Class 1" })).json() as { data: { id: string } }).data.id;
      const secPmA = (await (await post("/api/v1/admin/academic/sections", { classId: clsPm, label: "A" })).json() as { data: { id: string } }).data.id;
      const secPmB = (await (await post("/api/v1/admin/academic/sections", { classId: clsPm, label: "B" })).json() as { data: { id: string } }).data.id;

      const crsNs = (await (await post("/api/v1/admin/academic/courses", { collegeSlug: "nursing", slug: "test-f-ns1", code: "TFNS1", title: "TEST NS Course 1" })).json() as { data: { id: string } }).data.id;
      const clsNs = (await (await post("/api/v1/admin/academic/classes", { collegeSlug: "nursing", courseId: crsNs, academicYearId: yr, code: "TFNCL1", name: "TEST NS Class 1" })).json() as { data: { id: string } }).data.id;
      const secNsA = (await (await post("/api/v1/admin/academic/sections", { classId: clsNs, label: "A" })).json() as { data: { id: string } }).data.id;

      // 4: Cross-college department rejected (400) + missing dept rejected (404)
      assert.equal(
        (await post("/api/v1/admin/faculty", { fullName: "TEST_BAD_DEPT", phone: "9810000001", employeeCode: "EMP-BAD1", designation: "Lecturer", collegeSlug: "paramedical", departmentId: deptNs })).status,
        400,
      );
      assert.equal(
        (await post("/api/v1/admin/faculty", { fullName: "TEST_MISS_DEPT", phone: "9810000002", employeeCode: "EMP-BAD2", designation: "Lecturer", collegeSlug: "paramedical", departmentId: "00000000-0000-4000-8000-000000000099" })).status,
        404,
      );

      // 1: Register Faculty 1 (with Course Teacher)
      const f1Res = await post("/api/v1/admin/faculty", {
        fullName: "TEST_FACULTY_ONE",
        qualification: "M.Sc",
        phone: "9810000011",
        email: "fac1@example.test",
        employeeCode: "TEST-EMP-001",
        designation: "Assistant Professor",
        collegeSlug: "paramedical",
        departmentId: deptPm,
        courseAssignments: [{ courseId: crsPm1, academicYearId: yr, subjectId: subPm1, sectionId: secPmA }],
      });
      assert.equal(f1Res.status, 201);
      const fac1 = ((await f1Res.json()) as { data: { id: string; primaryMobile: string; courseAssignments: Array<{ id: string }> } }).data;
      assert.equal(fac1.primaryMobile, "+919810000011");
      assert.equal(fac1.courseAssignments.length, 1);

      // Register Faculty 2 & Faculty 3 (for concurrent Class Teacher + replacement tests)
      const f2 = ((await (await post("/api/v1/admin/faculty", { fullName: "TEST_FACULTY_TWO", phone: "9810000012", employeeCode: "TEST-EMP-002", designation: "Lecturer", collegeSlug: "paramedical", departmentId: deptPm })).json()) as { data: { id: string } }).data;
      const f3 = ((await (await post("/api/v1/admin/faculty", { fullName: "TEST_FACULTY_THREE", phone: "9810000013", employeeCode: "TEST-EMP-003", designation: "Lecturer", collegeSlug: "nursing", departmentId: deptNs })).json()) as { data: { id: string } }).data;

      // Register a synthetic student to verify student role receives 403 too
      const stuRes = await post("/api/v1/admin/students", {
        fullName: "TEST_STU_RBAC",
        phone: "9810000090",
        collegeSlug: "paramedical",
        admissionNumber: "TEST-FR-STU1",
        admittedOn: "2026-07-10",
        courseId: crsPm1,
        academicYearId: yr,
        classId: clsPm,
        sectionId: secPmA,
      });
      assert.equal(stuRes.status, 201);

      // 15: Verify ALL 4 non-super_admin roles receive 403
      const prTok = await loginStaff(app, "+919800000002", "10.5.0.2");
      const accTok = await loginStaff(app, "+919800000004", "10.5.0.4");
      const fac1Tok = await loginStaff(app, "+919810000011", "10.5.0.11");
      const stuReq = await app.request("/api/v1/auth/otp/request", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.5.0.90" }, body: JSON.stringify({ loginType: "student", identifier: "TEST-FR-STU1", phone: "9810000090" }) }, DEV_ENV);
      const stuOtp = ((await stuReq.json()) as { data: { challengeId: string; devPreviewCode: string } }).data;
      const stuTok = ((await (await app.request("/api/v1/auth/otp/verify", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.5.0.90" }, body: JSON.stringify({ challengeId: stuOtp.challengeId, code: stuOtp.devPreviewCode }) }, DEV_ENV)).json()) as { data: { accessToken: string } }).data.accessToken;

      for (const tok of [prTok, accTok, fac1Tok, stuTok]) {
        assert.equal((await get("/api/v1/admin/faculty", tok)).status, 403);
        assert.equal((await get("/api/v1/admin/faculty/summary", tok)).status, 403);
        assert.equal((await get(`/api/v1/admin/faculty/${fac1.id}`, tok)).status, 403);
      }

      // 2 & 21: Duplicate employee code -> 409 + transaction rollback
      const beforeUsers = (await client.query<{ cnt: string }>("SELECT COUNT(*)::text AS cnt FROM public.user_profiles")).rows[0]!.cnt;
      assert.equal(
        (await post("/api/v1/admin/faculty", { fullName: "TEST_DUP", phone: "9810000088", employeeCode: "test-emp-001", designation: "Lecturer", collegeSlug: "paramedical" })).status,
        409,
      );
      const afterUsers = (await client.query<{ cnt: string }>("SELECT COUNT(*)::text AS cnt FROM public.user_profiles")).rows[0]!.cnt;
      assert.equal(afterUsers, beforeUsers);

      // 3: Profile update
      const profPatch = await patch(`/api/v1/admin/faculty/${fac1.id}`, { fullName: "TEST_FACULTY_ONE_UPD", designation: "Associate Professor", isPublicListed: true });
      assert.equal(profPatch.status, 200);
      assert.equal(((await profPatch.json()) as { data: { fullName: string; isPublicListed: boolean } }).data.isPublicListed, true);

      // 5 & 6: Multiple Course Teacher assignments + duplicate rejected (409)
      assert.equal(
        (await post(`/api/v1/admin/faculty/${fac1.id}/course-assignments`, { collegeSlug: "paramedical", courseId: crsPm1, academicYearId: yr, subjectId: subPm1, sectionId: secPmA })).status,
        409,
      );
      assert.equal(
        (await post(`/api/v1/admin/faculty/${fac1.id}/course-assignments`, { collegeSlug: "paramedical", courseId: crsPm2, academicYearId: yr })).status,
        201,
      );

      // 12: Cross-college Course Teacher & Class Teacher rejected (400)
      assert.equal(
        (await post(`/api/v1/admin/faculty/${fac1.id}/course-assignments`, { collegeSlug: "nursing", courseId: crsNs, academicYearId: yr })).status,
        400,
      );
      assert.equal(
        (await post(`/api/v1/admin/faculty/${f3.id}/class-teacher-assignments`, { collegeSlug: "paramedical", classId: clsPm, sectionId: secPmA, academicYearId: yr })).status,
        400,
      );
      // Invalid cross-college section under right college also rejected
      assert.equal(
        (await post(`/api/v1/admin/faculty/${fac1.id}/class-teacher-assignments`, { collegeSlug: "paramedical", classId: clsPm, sectionId: secNsA, academicYearId: yr })).status,
        400,
      );

      // 7, 8, 9: Concurrent Class Teacher assignment — strictly ONE succeeds!
      const race = await Promise.all([
        post(`/api/v1/admin/faculty/${fac1.id}/class-teacher-assignments`, { collegeSlug: "paramedical", classId: clsPm, sectionId: secPmA, academicYearId: yr }),
        post(`/api/v1/admin/faculty/${f2.id}/class-teacher-assignments`, { collegeSlug: "paramedical", classId: clsPm, sectionId: secPmA, academicYearId: yr }),
      ]);
      const statuses = race.map((r) => r.status).sort();
      assert.deepEqual(statuses, [201, 409]);
      const activeCtRows = await client.query<{ cnt: string }>("SELECT COUNT(*)::text AS cnt FROM public.class_teacher_assignments WHERE section_id = $1 AND is_active = true", [secPmA]);
      assert.equal(activeCtRows.rows[0]!.cnt, "1");

      // Determine winner vs loser and test explicit replacement (10)
      const winner = race[0]!.status === 201 ? fac1.id : f2.id;
      const loser = winner === fac1.id ? f2.id : fac1.id;

      // Without replaceExisting -> 409
      assert.equal(
        (await post(`/api/v1/admin/faculty/${loser}/class-teacher-assignments`, { collegeSlug: "paramedical", classId: clsPm, sectionId: secPmA, academicYearId: yr, replaceExisting: false })).status,
        409,
      );

      // Explicit replacement -> 201, old row archived, lookup returns new winner
      const repRes = await post(`/api/v1/admin/faculty/${fac1.id === winner ? f2.id : fac1.id}/class-teacher-assignments`, {
        collegeSlug: "paramedical",
        classId: clsPm,
        sectionId: secPmA,
        academicYearId: yr,
        replaceExisting: true,
        reason: "TEST handover",
      });
      assert.equal(repRes.status, 201);
      const lookup = ((await (await get(`/api/v1/admin/faculty/class-teacher-lookup?sectionId=${secPmA}`)).json()) as { data: { facultyId: string } }).data;
      assert.equal(lookup.facultyId, loser);

      // 11: Ensure fac1 holds BOTH active Course Teacher + Class Teacher (dual responsibility)
      if (loser !== fac1.id) {
        assert.equal(
          (await post(`/api/v1/admin/faculty/${fac1.id}/class-teacher-assignments`, { collegeSlug: "paramedical", classId: clsPm, sectionId: secPmB, academicYearId: yr })).status,
          201,
        );
      }

      // Blocked cross-college transfer while active assignments exist
      assert.equal(
        (await patch(`/api/v1/admin/faculty/${fac1.id}/affiliation`, { collegeSlug: "nursing", departmentId: deptNs })).status,
        409,
      );

      // 17: Search, filters (dual/course/class/unassigned/college), pagination
      const dualList = ((await (await get("/api/v1/admin/faculty?assignmentType=dual")).json()) as { data: Array<{ id: string }>; meta: { total: number } });
      assert.equal(dualList.meta.total, 1);
      assert.equal(dualList.data[0]!.id, fac1.id);
      const unassigned = ((await (await get("/api/v1/admin/faculty?assignmentType=unassigned")).json()) as { data: unknown[]; meta: { total: number } });
      assert.equal(unassigned.meta.total, 1);
      const searchCode = ((await (await get("/api/v1/admin/faculty?search=TEST-EMP-003")).json()) as { data: unknown[]; meta: { total: number } });
      assert.equal(searchCode.meta.total, 1);
      const paged = ((await (await get("/api/v1/admin/faculty?page=1&limit=1")).json()) as { data: unknown[]; meta: { total: number; hasMore: boolean } });
      assert.equal(paged.data.length, 1);
      assert.equal(paged.meta.total, 3);
      assert.equal(paged.meta.hasMore, true);

      // 13 & 14: Status suspension revokes active faculty session immediately!
      assert.equal((await get("/api/v1/auth/me", fac1Tok)).status, 200);
      assert.equal((await post(`/api/v1/admin/faculty/${fac1.id}/status`, { status: "suspended", reason: "TEST suspend check" })).status, 200);
      assert.equal((await get("/api/v1/auth/me", fac1Tok)).status, 401);
      assert.equal((await post(`/api/v1/admin/faculty/${fac1.id}/status`, { status: "deactivated", reason: "TEST deactivate check" })).status, 200);
      assert.equal((await post(`/api/v1/admin/faculty/${fac1.id}/status`, { status: "active", reason: "TEST reactivate" })).status, 200);

      // Deactivate one course assignment (history preserved)
      const firstCaId = fac1.courseAssignments[0]!.id;
      assert.equal((await post(`/api/v1/admin/faculty/${fac1.id}/course-assignments/${firstCaId}/deactivate`, {})).status, 200);

      // 18 & 19: History & audit logs check
      const detail = ((await (await get(`/api/v1/admin/faculty/${fac1.id}`)).json()) as {
        data: {
          courseAssignments: Array<{ isActive: boolean }>;
          classTeacherAssignments: unknown[];
          statusHistory: unknown[];
          auditHistory: unknown[];
        };
      }).data;
      assert.equal(detail.courseAssignments.length, 2);
      assert.ok(detail.courseAssignments.some((ca) => ca.isActive === false));
      assert.ok(detail.classTeacherAssignments.length >= 1);
      assert.ok(detail.statusHistory.length >= 3);
      assert.ok(detail.auditHistory.length >= 6);
    } finally {
      await client.close();
    }
  });
});
