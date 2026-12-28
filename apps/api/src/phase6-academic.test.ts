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
} from "@ddr/db";
import * as schema from "@ddr/db/schema";
import { PGlite } from "../../../packages/db/node_modules/@electric-sql/pglite/dist/index.js";
import { drizzle } from "../../../packages/db/node_modules/drizzle-orm/pglite/index.js";
import { createApp } from "./index.ts";

/**
 * LOCAL/OFFLINE PGlite tests for Phase 6 Stage 3 Academic Management.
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

describe("Phase 6 Stage 3 Academic Management API (LOCAL/OFFLINE PGlite)", () => {
  it("enforces auth/RBAC, CRUD across all 10 academic modules, duplicate 409, cross-college checks, atomic current year, dependency protection, pagination/search/filters, syllabus metadata checks, and audit logs", async () => {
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
      await mkUser("TEST_SA", "+919600000001", "super_admin", true);
      await mkUser("TEST_PR", "+919600000002", "principal");
      await mkUser("TEST_FAC", "+919600000003", "attendant");
      await mkUser("TEST_ACC", "+919600000004", "accountant");

      // 8 & 9: Unauthenticated -> 401; non-super_admin -> 403
      assert.equal((await app.request("/api/v1/admin/academic/colleges", {}, DEV_ENV)).status, 401);
      const sa = await loginStaff(app, "+919600000001", "10.3.0.1");
      for (const [phone, ip] of [["+919600000002", "10.3.0.2"], ["+919600000003", "10.3.0.3"], ["+919600000004", "10.3.0.4"]] as const) {
        const tok = await loginStaff(app, phone, ip);
        assert.equal((await app.request("/api/v1/admin/academic/colleges", { headers: { Authorization: `Bearer ${tok}` } }, DEV_ENV)).status, 403);
        assert.equal((await app.request("/api/v1/admin/academic/departments", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${tok}` }, body: JSON.stringify({ collegeSlug: "nursing", code: "X", name: "Denied" }) }, DEV_ENV)).status, 403);
      }

      const authHeaders = { "Content-Type": "application/json", Authorization: `Bearer ${sa}` };
      const post = (url: string, body: unknown) => app.request(url, { method: "POST", headers: authHeaders, body: JSON.stringify(body) }, DEV_ENV);
      const patch = (url: string, body: unknown) => app.request(url, { method: "PATCH", headers: authHeaders, body: JSON.stringify(body) }, DEV_ENV);
      const get = (url: string) => app.request(url, { headers: { Authorization: `Bearer ${sa}` } }, DEV_ENV);
      const del = (url: string) => app.request(url, { method: "DELETE", headers: { Authorization: `Bearer ${sa}` } }, DEV_ENV);

      // 14: Empty database responses valid
      const emptyDepts = (await (await get("/api/v1/admin/academic/departments")).json()) as { data: unknown[]; meta: { total: number } };
      assert.equal(emptyDepts.data.length, 0);
      assert.equal(emptyDepts.meta.total, 0);

      // 1 & 3: Colleges list & metadata update
      const colsRes = (await (await get("/api/v1/admin/academic/colleges")).json()) as { data: Array<{ slug: string }> };
      assert.equal(colsRes.data.length, 3);
      assert.equal((await patch("/api/v1/admin/academic/colleges/nursing", { overview: "TEST overview", isPublished: true })).status, 200);

      // 2, 4, 5: Departments CRUD + duplicate code & name -> 409
      const dNurs = (await (await post("/api/v1/admin/academic/departments", { collegeSlug: "nursing", code: "n-dept", name: "Test Nursing Dept" })).json()) as { data: { id: string; code: string } };
      assert.equal(dNurs.data.code, "N-DEPT");
      assert.equal((await post("/api/v1/admin/academic/departments", { collegeSlug: "nursing", code: "N-DEPT", name: "Another Name" })).status, 409);
      assert.equal((await post("/api/v1/admin/academic/departments", { collegeSlug: "nursing", code: "N-DEPT2", name: "test nursing dept" })).status, 409);
      const dPara = (await (await post("/api/v1/admin/academic/departments", { collegeSlug: "paramedical", code: "P-DEPT", name: "Test Para Dept" })).json()) as { data: { id: string } };
      assert.equal((await patch(`/api/v1/admin/academic/departments/${dPara.data.id}`, { isActive: false })).status, 200);

      // 6, 7, 10: Cross-college & missing parent checks on Programs & Courses
      assert.equal((await post("/api/v1/admin/academic/programs", { collegeSlug: "nursing", departmentId: dPara.data.id, code: "PR-BAD", name: "Cross College" })).status, 400);
      assert.equal((await post("/api/v1/admin/academic/programs", { collegeSlug: "nursing", departmentId: "99999999-9999-4999-8999-999999999999", code: "PR-MISS", name: "Missing Dept" })).status, 404);
      const progN = (await (await post("/api/v1/admin/academic/programs", { collegeSlug: "nursing", departmentId: dNurs.data.id, code: "PROG-N", name: "Test Nursing Program" })).json()) as { data: { id: string } };

      assert.equal((await post("/api/v1/admin/academic/courses", { collegeSlug: "paramedical", departmentId: dNurs.data.id, slug: "bad-cross", code: "BC1", title: "Bad Cross" })).status, 400);
      const courseN = (await (await post("/api/v1/admin/academic/courses", { collegeSlug: "nursing", departmentId: dNurs.data.id, programId: progN.data.id, slug: "test-nurs-c1", code: "TNC1", title: "Test Nursing Course 1" })).json()) as { data: { id: string } };
      const courseP = (await (await post("/api/v1/admin/academic/courses", { collegeSlug: "paramedical", slug: "test-para-c1", code: "TPC1", title: "Test Para Course 1" })).json()) as { data: { id: string } };
      assert.equal((await post("/api/v1/admin/academic/courses", { collegeSlug: "nursing", slug: "test-nurs-c1", code: "TNC2", title: "Dup Slug" })).status, 409);

      // 11 & 12: Academic years atomic current switch + concurrent requests cannot leave >1 current
      const y1 = (await (await post("/api/v1/admin/academic/academic-years", { label: "2026-27", startsOn: "2026-07-01", endsOn: "2027-06-30", isCurrent: true })).json()) as { data: { id: string; isCurrent: boolean } };
      const y2 = (await (await post("/api/v1/admin/academic/academic-years", { label: "2027-28", startsOn: "2027-07-01", endsOn: "2028-06-30", isCurrent: false })).json()) as { data: { id: string; isCurrent: boolean } };
      assert.equal(y1.data.isCurrent, true);
      assert.equal(y2.data.isCurrent, false);

      // Sequential/concurrent switch attempts serialized by DB partial unique index + transaction
      const switchResults = await Promise.all([
        post(`/api/v1/admin/academic/academic-years/${y2.data.id}/set-current`, {}),
        post(`/api/v1/admin/academic/academic-years/${y1.data.id}/set-current`, {}),
      ]);
      assert.ok(switchResults.every((r) => r.status === 200 || r.status === 409));
      const curCount = await client.query<{ c: string }>("SELECT count(*)::text AS c FROM public.academic_years WHERE is_current = true");
      assert.equal(curCount.rows[0]?.c, "1");

      // Switch explicitly to y1 for downstream tests
      assert.equal((await post(`/api/v1/admin/academic/academic-years/${y1.data.id}/set-current`, {})).status, 200);

      // Semesters + Subjects + Classes + Sections
      const semN = (await (await post("/api/v1/admin/academic/semesters", { academicYearId: y1.data.id, courseId: courseN.data.id, semesterNumber: 1, label: "Semester 1" })).json()) as { data: { id: string } };
      assert.equal((await post("/api/v1/admin/academic/semesters", { academicYearId: y1.data.id, courseId: courseN.data.id, semesterNumber: 1, label: "Dup Sem" })).status, 409);

      const subN = (await (await post("/api/v1/admin/academic/subjects", { courseId: courseN.data.id, semesterNumber: 1, code: "SUB101", title: "Test Subject 1", credits: "4.0" })).json()) as { data: { id: string } };
      assert.equal((await post("/api/v1/admin/academic/subjects", { courseId: courseN.data.id, semesterNumber: 1, code: "SUB101", title: "Dup Subject", credits: "3.0" })).status, 409);

      // Cross-college class rejected
      assert.equal((await post("/api/v1/admin/academic/classes", { collegeSlug: "paramedical", courseId: courseN.data.id, academicYearId: y1.data.id, code: "BAD", name: "Bad Class" })).status, 400);
      const clsN = (await (await post("/api/v1/admin/academic/classes", { collegeSlug: "nursing", courseId: courseN.data.id, academicYearId: y1.data.id, semesterId: semN.data.id, code: "CL1", name: "Test Class 1" })).json()) as { data: { id: string } };

      const secA = (await (await post("/api/v1/admin/academic/sections", { classId: clsN.data.id, label: "a", capacity: 60 })).json()) as { data: { id: string } };
      assert.equal((await post("/api/v1/admin/academic/sections", { classId: clsN.data.id, label: "A" })).status, 409);

      // 18: Syllabus metadata rejects mismatched semester/subject from another course
      const semP = (await (await post("/api/v1/admin/academic/semesters", { academicYearId: y1.data.id, courseId: courseP.data.id, semesterNumber: 1, label: "Para Sem 1" })).json()) as { data: { id: string } };
      assert.equal((await post("/api/v1/admin/academic/syllabus-documents", { courseId: courseN.data.id, semesterId: semP.data.id, title: "Mismatch Sem", storageKey: "syllabi/bad.pdf", mimeType: "application/pdf" })).status, 400);
      const sylOk = await post("/api/v1/admin/academic/syllabus-documents", { courseId: courseN.data.id, semesterId: semN.data.id, subjectId: subN.data.id, title: "Test Syllabus", storageKey: "syllabi/test-c1.pdf", mimeType: "application/pdf" });
      assert.equal(sylOk.status, 201);
      const sylId = ((await sylOk.json()) as { data: { id: string; storageLinked: boolean } }).data;
      assert.equal(sylId.storageLinked, false);

      // 13: Dependent records cannot be silently deleted (409)
      assert.equal((await del(`/api/v1/admin/academic/departments/${dNurs.data.id}`)).status, 409);
      assert.equal((await del(`/api/v1/admin/academic/programs/${progN.data.id}`)).status, 409);
      assert.equal((await del(`/api/v1/admin/academic/courses/${courseN.data.id}`)).status, 409);
      assert.equal((await del(`/api/v1/admin/academic/academic-years/${y1.data.id}`)).status, 409);
      assert.equal((await del(`/api/v1/admin/academic/semesters/${semN.data.id}`)).status, 409);
      assert.equal((await del(`/api/v1/admin/academic/subjects/${subN.data.id}`)).status, 409);
      assert.equal((await del(`/api/v1/admin/academic/classes/${clsN.data.id}`)).status, 409);

      // Safe delete succeeds when no dependents remain
      assert.equal((await del(`/api/v1/admin/academic/syllabus-documents/${sylId.id}`)).status, 200);
      assert.equal((await del(`/api/v1/admin/academic/sections/${secA.data.id}`)).status, 200);

      // 15 & 16: Pagination, search, and college filter
      const page1 = (await (await get("/api/v1/admin/academic/departments?page=1&limit=1")).json()) as { data: unknown[]; meta: { total: number; hasMore: boolean } };
      assert.equal(page1.data.length, 1);
      assert.equal(page1.meta.total, 2);
      assert.equal(page1.meta.hasMore, true);
      const filtered = (await (await get("/api/v1/admin/academic/courses?collegeSlug=nursing&search=Nursing")).json()) as { data: Array<{ collegeSlug: string }> };
      assert.equal(filtered.data.length, 1);
      assert.equal(filtered.data[0]?.collegeSlug, "nursing");

      // 17: Audit logs generated for academic changes
      const auditRes = await client.query<{ c: string }>("SELECT count(*)::text AS c FROM public.audit_logs WHERE action LIKE 'academic.%'");
      assert.ok(Number(auditRes.rows[0]?.c ?? 0) >= 10, "Expected >= 10 academic audit log entries");
    } finally {
      await client.close();
    }
  });
});
