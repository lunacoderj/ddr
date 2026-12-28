import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  createDrizzleAcademicRepository,
  createDrizzleAdminRepository,
  createDrizzleAuthRepository,
  createDrizzlePublicRepository,
  createDrizzleRbacRepository,
  createDrizzleStudentRepository,
} from "@ddr/db";
import * as schema from "@ddr/db/schema";
import { PGlite } from "../../../packages/db/node_modules/@electric-sql/pglite/dist/index.js";
import { drizzle } from "../../../packages/db/node_modules/drizzle-orm/pglite/index.js";
import { createApp } from "./index.ts";

/**
 * LOCAL/OFFLINE PGlite tests for Phase 6 Stage 4 Student Management.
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

async function loginStudent(app: ReturnType<typeof createApp>, identifier: string, phone: string, ip: string) {
  const reqRes = await app.request(
    "/api/v1/auth/otp/request",
    { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip }, body: JSON.stringify({ loginType: "student", identifier, phone }) },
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

describe("Phase 6 Stage 4 Student Management API (LOCAL/OFFLINE PGlite)", () => {
  it("enforces super_admin RBAC, full student lifecycle, hierarchy validation, duplicates, status/mobile session revocation, search/filter/pagination, rollback, and audit logs", async () => {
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
      await mkUser("TEST_SA", "+919700000001", "super_admin", true);
      await mkUser("TEST_PR", "+919700000002", "principal");
      await mkUser("TEST_FAC", "+919700000003", "attendant");
      await mkUser("TEST_ACC", "+919700000004", "accountant");

      // Unauthenticated -> 401
      assert.equal((await app.request("/api/v1/admin/students/summary", {}, DEV_ENV)).status, 401);
      assert.equal((await app.request("/api/v1/admin/students", {}, DEV_ENV)).status, 401);

      const sa = await loginStaff(app, "+919700000001", "10.4.0.1");
      const authHeaders = { "Content-Type": "application/json", Authorization: `Bearer ${sa}` };
      const post = (url: string, body: unknown) => app.request(url, { method: "POST", headers: authHeaders, body: JSON.stringify(body) }, DEV_ENV);
      const patch = (url: string, body: unknown) => app.request(url, { method: "PATCH", headers: authHeaders, body: JSON.stringify(body) }, DEV_ENV);
      const get = (url: string, token = sa) => app.request(url, { headers: { Authorization: `Bearer ${token}` } }, DEV_ENV);

      // Empty DB responses
      const emptySummary = (await (await get("/api/v1/admin/students/summary")).json()) as {
        data: { total: number; active: number; inactive: number; byCollege: unknown[] };
      };
      assert.equal(emptySummary.data.total, 0);
      assert.equal(emptySummary.data.active, 0);
      assert.equal(emptySummary.data.inactive, 0);
      assert.equal(emptySummary.data.byCollege.length, 3);

      const emptyList = (await (await get("/api/v1/admin/students")).json()) as {
        data: unknown[];
        meta: { total: number; page: number };
      };
      assert.equal(emptyList.data.length, 0);
      assert.equal(emptyList.meta.total, 0);

      // Seed synthetic academic hierarchy across two colleges (paramedical & nursing)
      const pmYear = (await (await post("/api/v1/admin/academic/academic-years", { label: "TEST-2026-27", startsOn: "2026-07-01", endsOn: "2027-06-30", isCurrent: true })).json() as { data: { id: string } }).data.id;
      const pmCourse = (await (await post("/api/v1/admin/academic/courses", { collegeSlug: "paramedical", slug: "test-pm-crs", code: "TPMC1", title: "TEST PM Course" })).json() as { data: { id: string } }).data.id;
      const pmClass = (await (await post("/api/v1/admin/academic/classes", { collegeSlug: "paramedical", courseId: pmCourse, academicYearId: pmYear, code: "TEST-PM-Y1", name: "TEST PM Year 1" })).json() as { data: { id: string } }).data.id;
      const pmSecA = (await (await post("/api/v1/admin/academic/sections", { classId: pmClass, label: "A" })).json() as { data: { id: string } }).data.id;
      const pmSecB = (await (await post("/api/v1/admin/academic/sections", { classId: pmClass, label: "B" })).json() as { data: { id: string } }).data.id;

      const nsYear = (await (await post("/api/v1/admin/academic/academic-years", { label: "TEST-NS-2026-27", startsOn: "2026-07-01", endsOn: "2027-06-30", isCurrent: false })).json() as { data: { id: string } }).data.id;
      const nsCourse = (await (await post("/api/v1/admin/academic/courses", { collegeSlug: "nursing", slug: "test-ns-crs", code: "TNSC1", title: "TEST NS Course" })).json() as { data: { id: string } }).data.id;
      const nsClass = (await (await post("/api/v1/admin/academic/classes", { collegeSlug: "nursing", courseId: nsCourse, academicYearId: nsYear, code: "TEST-NS-Y1", name: "TEST NS Year 1" })).json() as { data: { id: string } }).data.id;
      const nsSecA = (await (await post("/api/v1/admin/academic/sections", { classId: nsClass, label: "A" })).json() as { data: { id: string } }).data.id;

      // Register Student 1 (paramedical)
      const createRes1 = await post("/api/v1/admin/students", {
        fullName: "TEST_STUDENT_ALPHA",
        dateOfBirth: "2004-05-12",
        gender: "female",
        guardianName: "TEST_GUARDIAN_1",
        phone: "9800000011",
        email: "alpha@example.test",
        collegeSlug: "paramedical",
        admissionNumber: "TEST-ADM-001",
        admittedOn: "2026-07-10",
        quotaCategory: "general",
        notes: "Synthetic test record",
        courseId: pmCourse,
        academicYearId: pmYear,
        classId: pmClass,
        sectionId: pmSecA,
        rollNumber: "R01",
        initialStatus: "active",
      });
      assert.equal(createRes1.status, 201);
      const student1 = ((await createRes1.json()) as { data: { id: string; userId: string; primaryMobile: string; admissionNumber: string; currentEnrollment: { sectionId: string; rollNumber: string } } }).data;
      assert.equal(student1.primaryMobile, "+919800000011");
      assert.equal(student1.currentEnrollment.rollNumber, "R01");

      // Register Student 2 (nursing)
      const createRes2 = await post("/api/v1/admin/students", {
        fullName: "TEST_STUDENT_BETA",
        phone: "+919800000012",
        collegeSlug: "nursing",
        admissionNumber: "TEST-ADM-002",
        admittedOn: "2026-07-11",
        courseId: nsCourse,
        academicYearId: nsYear,
        classId: nsClass,
        sectionId: nsSecA,
        rollNumber: "N01",
      });
      assert.equal(createRes2.status, 201);

      // Verify ALL 4 non-super_admin roles receive 403 (principal, faculty, accountant, student)
      const studentToken = await loginStudent(app, "TEST-ADM-001", "+919800000011", "10.4.0.11");
      for (const tok of [
        await loginStaff(app, "+919700000002", "10.4.0.2"),
        await loginStaff(app, "+919700000003", "10.4.0.3"),
        await loginStaff(app, "+919700000004", "10.4.0.4"),
        studentToken,
      ]) {
        assert.equal((await get("/api/v1/admin/students", tok)).status, 403);
        assert.equal((await get("/api/v1/admin/students/summary", tok)).status, 403);
        assert.equal((await get(`/api/v1/admin/students/${student1.id}`, tok)).status, 403);
        assert.equal(
          (await app.request("/api/v1/admin/students", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${tok}` }, body: JSON.stringify({}) }, DEV_ENV)).status,
          403,
        );
      }

      // Duplicate admission number -> 409 + transaction rollback (no orphan user_profile)
      const beforeUsers = (await client.query<{ cnt: string }>("SELECT COUNT(*)::text AS cnt FROM public.user_profiles")).rows[0]!.cnt;
      const dupAdm = await post("/api/v1/admin/students", {
        fullName: "TEST_DUP_ADM",
        phone: "9800000099",
        collegeSlug: "paramedical",
        admissionNumber: "TEST-ADM-001",
        admittedOn: "2026-07-12",
        courseId: pmCourse,
        academicYearId: pmYear,
        classId: pmClass,
        sectionId: pmSecB,
      });
      assert.equal(dupAdm.status, 409);
      const afterUsers = (await client.query<{ cnt: string }>("SELECT COUNT(*)::text AS cnt FROM public.user_profiles")).rows[0]!.cnt;
      assert.equal(afterUsers, beforeUsers, "Failed duplicate admission must roll back user_profiles insert");

      // Duplicate roll number within same section -> 409
      const dupRoll = await post("/api/v1/admin/students", {
        fullName: "TEST_DUP_ROLL",
        phone: "9800000098",
        collegeSlug: "paramedical",
        admissionNumber: "TEST-ADM-003",
        admittedOn: "2026-07-12",
        courseId: pmCourse,
        academicYearId: pmYear,
        classId: pmClass,
        sectionId: pmSecA,
        rollNumber: "r01", // case-insensitive duplicate in same section
      });
      assert.equal(dupRoll.status, 409);

      // Cross-college course assignment -> 400
      const crossCollege = await post("/api/v1/admin/students", {
        fullName: "TEST_CROSS_COLLEGE",
        phone: "9800000097",
        collegeSlug: "paramedical",
        admissionNumber: "TEST-ADM-004",
        admittedOn: "2026-07-12",
        courseId: nsCourse, // nursing course in paramedical college!
        academicYearId: pmYear,
        classId: pmClass,
        sectionId: pmSecB,
      });
      assert.equal(crossCollege.status, 400);

      // Invalid class/section combo -> 400
      const badCombo = await post("/api/v1/admin/students", {
        fullName: "TEST_BAD_COMBO",
        phone: "9800000096",
        collegeSlug: "paramedical",
        admissionNumber: "TEST-ADM-005",
        admittedOn: "2026-07-12",
        courseId: pmCourse,
        academicYearId: pmYear,
        classId: pmClass,
        sectionId: nsSecA, // nursing section under paramedical class!
      });
      assert.equal(badCombo.status, 400);

      // Missing parent record -> 404
      const missingParent = await post("/api/v1/admin/students", {
        fullName: "TEST_MISSING_COURSE",
        phone: "9800000095",
        collegeSlug: "paramedical",
        admissionNumber: "TEST-ADM-006",
        admittedOn: "2026-07-12",
        courseId: "00000000-0000-4000-8000-000000000099",
        academicYearId: pmYear,
        classId: pmClass,
        sectionId: pmSecB,
      });
      assert.equal(missingParent.status, 404);

      // Profile update
      const patchRes = await patch(`/api/v1/admin/students/${student1.id}`, {
        fullName: "TEST_STUDENT_ALPHA_UPDATED",
        guardianName: "TEST_GUARDIAN_UPDATED",
      });
      assert.equal(patchRes.status, 200);
      assert.equal(((await patchRes.json()) as { data: { fullName: string } }).data.fullName, "TEST_STUDENT_ALPHA_UPDATED");

      // Same-year academic assignment change updates existing (student, year, course) row cleanly
      const assignRes = await post(`/api/v1/admin/students/${student1.id}/enrollments`, {
        collegeSlug: "paramedical",
        courseId: pmCourse,
        academicYearId: pmYear,
        classId: pmClass,
        sectionId: pmSecB,
        rollNumber: "R02",
        status: "enrolled",
      });
      assert.equal(assignRes.status, 200);
      const reassigned = ((await assignRes.json()) as { data: { currentEnrollment: { sectionId: string; rollNumber: string }; enrollmentHistory: unknown[] } }).data;
      assert.equal(reassigned.currentEnrollment.sectionId, pmSecB);
      assert.equal(reassigned.currentEnrollment.rollNumber, "R02");
      assert.equal(reassigned.enrollmentHistory.length, 1);

      // New academic year enrollment preserves previous year row in enrollmentHistory
      const pmClassY2 = (await (await post("/api/v1/admin/academic/classes", { collegeSlug: "paramedical", courseId: pmCourse, academicYearId: nsYear, code: "TEST-PM-Y2", name: "TEST PM Year 2" })).json() as { data: { id: string } }).data.id;
      const pmSecY2 = (await (await post("/api/v1/admin/academic/sections", { classId: pmClassY2, label: "A" })).json() as { data: { id: string } }).data.id;
      const year2Assign = await post(`/api/v1/admin/students/${student1.id}/enrollments`, {
        collegeSlug: "paramedical",
        courseId: pmCourse,
        academicYearId: nsYear,
        classId: pmClassY2,
        sectionId: pmSecY2,
        rollNumber: "R02",
        status: "enrolled",
      });
      assert.equal(year2Assign.status, 200);
      const promoted = ((await year2Assign.json()) as { data: { currentEnrollment: { academicYearId: string }; enrollmentHistory: unknown[] } }).data;
      assert.equal(promoted.currentEnrollment.academicYearId, nsYear);
      assert.equal(promoted.enrollmentHistory.length, 2);

      // Search (name, admission, roll), filters, and pagination
      const byName = ((await (await get("/api/v1/admin/students?search=ALPHA_UPDATED")).json()) as { data: unknown[]; meta: { total: number } });
      assert.equal(byName.meta.total, 1);
      const byAdm = ((await (await get("/api/v1/admin/students?search=TEST-ADM-002")).json()) as { data: unknown[]; meta: { total: number } });
      assert.equal(byAdm.meta.total, 1);
      const byRoll = ((await (await get("/api/v1/admin/students?search=R02")).json()) as { data: unknown[]; meta: { total: number } });
      assert.equal(byRoll.meta.total, 1);
      const byCollege = ((await (await get("/api/v1/admin/students?collegeSlug=nursing")).json()) as { data: unknown[]; meta: { total: number } });
      assert.equal(byCollege.meta.total, 1);
      const paged = ((await (await get("/api/v1/admin/students?page=1&limit=1")).json()) as { data: unknown[]; meta: { total: number; hasMore: boolean } });
      assert.equal(paged.data.length, 1);
      assert.equal(paged.meta.total, 2);
      assert.equal(paged.meta.hasMore, true);

      // Status transition: active -> suspended revokes active student session immediately
      assert.equal((await get("/api/v1/auth/me", studentToken)).status, 200);
      const suspendRes = await post(`/api/v1/admin/students/${student1.id}/status`, {
        status: "suspended",
        reason: "TEST suspension verification",
      });
      assert.equal(suspendRes.status, 200);
      assert.equal((await get("/api/v1/auth/me", studentToken)).status, 401);

      // Reactivate & verify deactivated + active transitions
      assert.equal((await post(`/api/v1/admin/students/${student1.id}/status`, { status: "deactivated", reason: "TEST archive check" })).status, 200);
      const midSummary = ((await (await get("/api/v1/admin/students/summary")).json()) as { data: { total: number; active: number; inactive: number } }).data;
      assert.equal(midSummary.total, 2);
      assert.equal(midSummary.active, 1);
      assert.equal(midSummary.inactive, 1);
      assert.equal((await post(`/api/v1/admin/students/${student1.id}/status`, { status: "active", reason: "TEST reactivation" })).status, 200);

      // Expire OTP resend cooldown before re-logging in student
      await client.query("UPDATE public.otp_challenges SET resend_available_at = NOW() - INTERVAL '5 minutes'");
      const reactivatedToken = await loginStudent(app, "TEST-ADM-001", "+919800000011", "10.4.0.12");
      assert.equal((await get("/api/v1/auth/me", reactivatedToken)).status, 200);

      // Admin mobile change request + complete revokes sessions & switches login phone
      const mcrRes = await post(`/api/v1/admin/students/${student1.id}/mobile-change-requests`, {
        newPhone: "9800000055",
        reason: "TEST verified mobile update",
      });
      assert.equal(mcrRes.status, 201);
      const requestId = ((await mcrRes.json()) as { data: { requestId: string } }).data.requestId;

      const completeRes = await post(`/api/v1/admin/students/${student1.id}/mobile-change-requests/${requestId}/complete`, {});
      assert.equal(completeRes.status, 200);
      assert.ok(((await completeRes.json()) as { data: { revokedSessions: number } }).data.revokedSessions >= 1);
      assert.equal((await get("/api/v1/auth/me", reactivatedToken)).status, 401);

      // Detail endpoint returns complete history & audit trail
      const detail = ((await (await get(`/api/v1/admin/students/${student1.id}`)).json()) as {
        data: {
          primaryMobile: string;
          statusHistory: unknown[];
          mobileChangeRequests: Array<{ status: string }>;
          auditHistory: unknown[];
        };
      }).data;
      assert.equal(detail.primaryMobile, "+919800000055");
      assert.ok(detail.statusHistory.length >= 3);
      assert.equal(detail.mobileChangeRequests[0]?.status, "completed");
      assert.ok(detail.auditHistory.length >= 5);

      // Missing student -> 404
      assert.equal((await get("/api/v1/admin/students/00000000-0000-4000-8000-000000000099")).status, 404);
    } finally {
      await client.close();
    }
  });
});
