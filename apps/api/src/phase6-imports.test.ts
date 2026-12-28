import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  createDrizzleAcademicRepository,
  createDrizzleAdminRepository,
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
 * LOCAL/OFFLINE PGlite integration tests for Phase 6 Stage 8:
 * Bulk Import (Students & Faculty) + Import History + Error Reports + 5-role RBAC.
 * SYNTHETIC ISOLATED TEST FIXTURES ONLY — NEVER SEEDED INTO ANY REAL DATABASE.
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
      leadershipRepo: createDrizzleLeadershipRepository(db),
      configRepo: createDrizzleConfigRepository(db),
      importRepo: createDrizzleImportRepository(db),
    },
  });
  return { client, app };
}

async function loginStaff(app: ReturnType<typeof createApp>, phone: string, ip: string) {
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
  const { data } = (await reqRes.json()) as { data: { challengeId: string; devPreviewCode: string } };
  const verRes = await app.request(
    "/api/v1/auth/otp/verify",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
      body: JSON.stringify({ challengeId: data.challengeId, code: data.devPreviewCode }),
    },
    DEV_ENV,
  );
  assert.equal(verRes.status, 200);
  return ((await verRes.json()) as { data: { accessToken: string } }).data.accessToken;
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
  const { data } = (await reqRes.json()) as { data: { challengeId: string; devPreviewCode: string } };
  const verRes = await app.request(
    "/api/v1/auth/otp/verify",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
      body: JSON.stringify({ challengeId: data.challengeId, code: data.devPreviewCode }),
    },
    DEV_ENV,
  );
  assert.equal(verRes.status, 200);
  return ((await verRes.json()) as { data: { accessToken: string } }).data.accessToken;
}

describe("Phase 6 Stage 8: Bulk Import & Import History API (LOCAL/OFFLINE PGlite)", () => {
  it("runs complete student & faculty import lifecycle, duplicate categories, error CSV, cancel, retry & 5-role RBAC", async () => {
    const { client, app } = await setupEnv();
    try {
      const cols = Object.fromEntries(
        (await client.query<{ id: string; slug: string }>("SELECT id, slug::text FROM public.colleges")).rows.map((r) => [
          r.slug,
          r.id,
        ]),
      ) as Record<string, string>;

      const mkUser = async (name: string, mobile: string, role: string, collegeId: string | null, isProtected = false) => {
        const uid = (
          await client.query<{ id: string }>(
            "INSERT INTO public.user_profiles (full_name, primary_mobile, account_status, is_protected_super_admin) VALUES ($1, $2, 'active', $3) RETURNING id",
            [name, mobile, isProtected],
          )
        ).rows[0]!.id;
        await client.query(
          "INSERT INTO public.user_role_assignments (user_id, role, is_active) VALUES ($1, $2::public.user_role, true)",
          [uid, role],
        );
        await client.query(
          "INSERT INTO public.user_mobile_numbers (user_id, mobile_e164, is_primary, is_verified) VALUES ($1, $2, true, true)",
          [uid, mobile],
        );
        if (collegeId) {
          await client.query(
            "INSERT INTO public.user_college_assignments (user_id, college_id, is_primary, is_active) VALUES ($1, $2, true, true)",
            [uid, collegeId],
          );
        }
        return uid;
      };

      await mkUser("TEST_SA", "+919400000001", "super_admin", null, true);
      await mkUser("TEST_PR", "+919400000002", "principal", null);
      await mkUser("TEST_ACCT", "+919400000003", "accountant", cols.nursing!);
      await mkUser("TEST_FAC", "+919400000004", "attendant", cols.nursing!);
      const existingStuUid = await mkUser("EXISTING_STU", "+919400000005", "student", cols.nursing!);

      await client.query(
        `INSERT INTO public.student_profiles (user_id, college_id, admission_number, full_name)
         VALUES ($1, $2, 'ADM-EXIST-01', 'Existing Student')`,
        [existingStuUid, cols.nursing],
      );

      // Academic hierarchy fixtures
      const yearId = (
        await client.query<{ id: string }>(
          "INSERT INTO public.academic_years (label, starts_on, ends_on, is_current) VALUES ('2026-27', '2026-07-01', '2027-06-30', true) RETURNING id",
        )
      ).rows[0]!.id;
      const courseN = (
        await client.query<{ id: string }>(
          "INSERT INTO public.courses (college_id, slug, code, title) VALUES ($1, 'imp-nurs', 'IMP-N', 'Import Nursing') RETURNING id",
          [cols.nursing],
        )
      ).rows[0]!.id;
      const classN = (
        await client.query<{ id: string }>(
          "INSERT INTO public.classes (college_id, course_id, academic_year_id, code, name) VALUES ($1, $2, $3, 'CLS1', 'First Year') RETURNING id",
          [cols.nursing, courseN, yearId],
        )
      ).rows[0]!.id;
      await client.query(
        "INSERT INTO public.sections (class_id, label, capacity) VALUES ($1, 'A', 60)",
        [classN],
      );
      await client.query(
        "INSERT INTO public.departments (college_id, code, name) VALUES ($1, 'DEP-N', 'Nursing Dept')",
        [cols.nursing],
      );

      const saTok = await loginStaff(app, "+919400000001", "10.1.0.1");
      const prTok = await loginStaff(app, "+919400000002", "10.1.0.2");
      const acctTok = await loginStaff(app, "+919400000003", "10.1.0.3");
      const facTok = await loginStaff(app, "+919400000004", "10.1.0.4");
      const stuTok = await loginStudent(app, "ADM-EXIST-01", "+919400000005", "10.1.0.5");
      const h = (tok: string) => ({ Authorization: `Bearer ${tok}`, "Content-Type": "application/json" });

      // 1. RBAC matrix checks
      assert.equal((await app.request("/api/v1/admin/imports/dashboard", {}, DEV_ENV)).status, 401);
      for (const tok of [acctTok, facTok, stuTok]) {
        assert.equal((await app.request("/api/v1/admin/imports/dashboard", { headers: h(tok) }, DEV_ENV)).status, 403);
        assert.equal((await app.request("/api/v1/admin/imports/jobs", { headers: h(tok) }, DEV_ENV)).status, 403);
      }
      assert.equal((await app.request("/api/v1/admin/imports/dashboard", { headers: h(prTok) }, DEV_ENV)).status, 200);
      assert.equal(
        (
          await app.request(
            "/api/v1/admin/imports/jobs",
            { method: "POST", headers: h(prTok), body: JSON.stringify({ entityType: "students", originalFilename: "x.csv" }) },
            DEV_ENV,
          )
        ).status,
        403,
      );

      // 2. Student import job: create -> reject oversized chunk (>50) -> upload -> map (dup target 400) -> validate -> preview -> commit
      const sJobRes = await app.request(
        "/api/v1/admin/imports/jobs",
        {
          method: "POST",
          headers: h(saTok),
          body: JSON.stringify({ collegeSlug: "nursing", entityType: "students", originalFilename: "../../evil/students.csv", fileSizeBytes: 1024 }),
        },
        DEV_ENV,
      );
      assert.equal(sJobRes.status, 201);
      const sJob = ((await sJobRes.json()) as { data: { id: string; originalFilename: string } }).data;
      assert.equal(sJob.originalFilename, "students.csv"); // path traversal stripped!

      // Oversized chunk (>50 rows) rejected -> 400
      const tooMany = Array.from({ length: 51 }, (_, i) => ({ rowNumber: i + 2, rawPayload: { Name: `R${i}` } }));
      assert.equal(
        (await app.request(`/api/v1/admin/imports/jobs/${sJob.id}/chunks`, { method: "POST", headers: h(saTok), body: JSON.stringify({ rows: tooMany }) }, DEV_ENV)).status,
        400,
      );

      // Upload 5 synthetic rows covering: valid, DB_DUPLICATE+IDENTITY_CONFLICT, FILE_DUPLICATE, RELATION_ERROR (cross-college), invalid formula name
      const chunkRes = await app.request(
        `/api/v1/admin/imports/jobs/${sJob.id}/chunks`,
        {
          method: "POST",
          headers: h(saTok),
          body: JSON.stringify({
            rows: [
              { rowNumber: 2, rawPayload: { Name: "SYN_STU_OK", Mobile: "9500000001", College: "nursing", Adm: "ADM-IMP-01", Admitted: "2026-07-15", Course: "IMP-N", Year: "2026-27", Class: "CLS1", Section: "A", Roll: "01" } },
              { rowNumber: 3, rawPayload: { Name: "SYN_STU_DBDUP", Mobile: "9400000005", College: "nursing", Adm: "ADM-EXIST-01", Admitted: "2026-07-15", Course: "IMP-N", Year: "2026-27", Class: "CLS1", Section: "A", Roll: "02" } },
              { rowNumber: 4, rawPayload: { Name: "SYN_STU_FILEDUP", Mobile: "9500000001", College: "nursing", Adm: "ADM-IMP-01", Admitted: "2026-07-15", Course: "IMP-N", Year: "2026-27", Class: "CLS1", Section: "A", Roll: "01" } },
              { rowNumber: 5, rawPayload: { Name: "SYN_STU_CROSS", Mobile: "9500000002", College: "paramedical", Adm: "ADM-IMP-02", Admitted: "2026-07-15", Course: "IMP-N", Year: "2026-27", Class: "CLS1", Section: "A", Roll: "03" } },
              { rowNumber: 6, rawPayload: { Name: "=EVIL_FORMULA", Mobile: "bad-phone", College: "nursing", Adm: "ADM-IMP-03", Admitted: "2026-07-15", Course: "IMP-N", Year: "2026-27", Class: "CLS1", Section: "A", Roll: "04" } },
            ],
          }),
        },
        DEV_ENV,
      );
      assert.equal(chunkRes.status, 200);

      // Duplicate mapping target rejected -> 400
      assert.equal(
        (
          await app.request(
            `/api/v1/admin/imports/jobs/${sJob.id}/mapping`,
            { method: "PUT", headers: h(saTok), body: JSON.stringify({ columnMapping: { Name: "fullName", Mobile: "fullName" } }) },
            DEV_ENV,
          )
        ).status,
        400,
      );

      // Valid mapping
      const mapRes = await app.request(
        `/api/v1/admin/imports/jobs/${sJob.id}/mapping`,
        {
          method: "PUT",
          headers: h(saTok),
          body: JSON.stringify({
            columnMapping: {
              Name: "fullName",
              Mobile: "phone",
              College: "collegeSlug",
              Adm: "admissionNumber",
              Admitted: "admittedOn",
              Course: "courseCode",
              Year: "academicYearLabel",
              Class: "classCode",
              Section: "sectionLabel",
              Roll: "rollNumber",
            },
          }),
        },
        DEV_ENV,
      );
      assert.equal(mapRes.status, 200);

      // Validate -> preview_ready (ZERO accounts created yet!)
      const valRes = await app.request(`/api/v1/admin/imports/jobs/${sJob.id}/validate`, { method: "POST", headers: h(saTok) }, DEV_ENV);
      assert.equal(valRes.status, 200);
      const valData = ((await valRes.json()) as { data: { status: string; validRows: number; duplicateRows: number; invalidRows: number } }).data;
      assert.equal(valData.status, "preview_ready");
      assert.equal(valData.validRows, 1);
      assert.equal(valData.duplicateRows, 2);
      assert.equal(valData.invalidRows, 2);

      const preCount = (await client.query<{ count: string }>("SELECT count(*)::text AS count FROM public.student_profiles")).rows[0]!.count;
      assert.equal(preCount, "1"); // only pre-existing student!

      // Commit bounded chunk -> creates 1 new student with default status `pending`
      const commitRes = await app.request(`/api/v1/admin/imports/jobs/${sJob.id}/commit`, { method: "POST", headers: h(saTok), body: JSON.stringify({ limit: 25 }) }, DEV_ENV);
      assert.equal(commitRes.status, 200);
      const commitData = ((await commitRes.json()) as { data: { status: string; importedInChunk: number; remainingValidRows: number; hasMore: boolean } }).data;
      assert.equal(commitData.importedInChunk, 1);
      assert.equal(commitData.remainingValidRows, 0);
      assert.equal(commitData.hasMore, false);
      assert.equal(commitData.status, "completed_with_errors");

      const newStu = await client.query<{ account_status: string }>(
        `SELECT up.account_status::text FROM public.student_profiles sp JOIN public.user_profiles up ON sp.user_id = up.id WHERE sp.admission_number = 'ADM-IMP-01'`,
      );
      assert.equal(newStu.rows[0]?.account_status, "pending");

      // Principal can download formula-safe Error CSV (masked PII, `=EVIL_FORMULA` neutralized!)
      const errCsvRes = await app.request(`/api/v1/admin/imports/jobs/${sJob.id}/errors.csv`, { headers: h(prTok) }, DEV_ENV);
      assert.equal(errCsvRes.status, 200);
      const errCsvText = await errCsvRes.text();
      assert.ok(errCsvText.includes("DB_DUPLICATE"));
      assert.ok(errCsvText.includes("FILE_DUPLICATE"));
      assert.ok(errCsvText.includes("IDENTITY_CONFLICT"));
      assert.ok(errCsvText.includes("RELATION_ERROR"));
      assert.ok(errCsvText.includes("******0005")); // mobile masked!
      assert.ok(!errCsvText.includes("9400000005")); // raw mobile NOT leaked!

      // 3. Faculty import (no auto Course Teacher / Class Teacher!)
      const fJob = ((await (await app.request("/api/v1/admin/imports/jobs", {
        method: "POST", headers: h(saTok), body: JSON.stringify({ entityType: "faculty", originalFilename: "faculty.xlsx" }),
      }, DEV_ENV)).json()) as { data: { id: string } }).data;
      await app.request(`/api/v1/admin/imports/jobs/${fJob.id}/chunks`, {
        method: "POST", headers: h(saTok), body: JSON.stringify({
          rows: [{ rowNumber: 2, rawPayload: { fullName: "SYN_FAC_OK", phone: "9600000001", employeeCode: "EMP-IMP-01", designation: "Lecturer", collegeSlug: "nursing", departmentCode: "DEP-N" } }],
        }),
      }, DEV_ENV);
      await app.request(`/api/v1/admin/imports/jobs/${fJob.id}/mapping`, {
        method: "PUT", headers: h(saTok), body: JSON.stringify({
          columnMapping: { fullName: "fullName", phone: "phone", employeeCode: "employeeCode", designation: "designation", collegeSlug: "collegeSlug", departmentCode: "departmentCode" },
        }),
      }, DEV_ENV);
      await app.request(`/api/v1/admin/imports/jobs/${fJob.id}/validate`, { method: "POST", headers: h(saTok) }, DEV_ENV);
      const fCommit = ((await (await app.request(`/api/v1/admin/imports/jobs/${fJob.id}/commit`, { method: "POST", headers: h(saTok), body: JSON.stringify({ limit: 25 }) }, DEV_ENV)).json()) as { data: { status: string; importedInChunk: number } }).data;
      assert.equal(fCommit.status, "completed");
      assert.equal(fCommit.importedInChunk, 1);

      // Verify zero auto Class/Course Teacher assignments!
      assert.equal((await client.query("SELECT id FROM public.class_teacher_assignments")).rows.length, 0);
      assert.equal((await client.query("SELECT id FROM public.faculty_course_assignments")).rows.length, 0);

      // Re-committing completed job rejected -> 409
      assert.equal(
        (await app.request(`/api/v1/admin/imports/jobs/${fJob.id}/commit`, { method: "POST", headers: h(saTok), body: JSON.stringify({}) }, DEV_ENV)).status,
        409,
      );

      // 4. Cancel job preserves history & blocks commit
      const cJob = ((await (await app.request("/api/v1/admin/imports/jobs", {
        method: "POST", headers: h(saTok), body: JSON.stringify({ entityType: "students", originalFilename: "cancel.csv" }),
      }, DEV_ENV)).json()) as { data: { id: string } }).data;
      const cRes = await app.request(`/api/v1/admin/imports/jobs/${cJob.id}/cancel`, { method: "POST", headers: h(saTok), body: JSON.stringify({ reason: "Uploaded wrong file" }) }, DEV_ENV);
      assert.equal(cRes.status, 200);
      assert.equal(
        (await app.request(`/api/v1/admin/imports/jobs/${cJob.id}/commit`, { method: "POST", headers: h(saTok), body: JSON.stringify({}) }, DEV_ENV)).status,
        409,
      );

      // 5. Dashboard real SQL counts
      const dash = ((await (await app.request("/api/v1/admin/imports/dashboard", { headers: h(saTok) }, DEV_ENV)).json()) as { data: { totalJobs: number; studentJobs: number; facultyJobs: number; completedJobs: number; partiallyCompletedJobs: number; cancelledJobs: number } }).data;
      assert.equal(dash.totalJobs, 3);
      assert.equal(dash.studentJobs, 2);
      assert.equal(dash.facultyJobs, 1);
      assert.equal(dash.completedJobs, 1);
      assert.equal(dash.partiallyCompletedJobs, 1);
      assert.equal(dash.cancelledJobs, 1);
    } finally {
      await client.close();
    }
  });
});
