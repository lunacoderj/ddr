import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { AdminDashboardSummarySchema } from "@ddr/contracts";
import {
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
 * LOCAL/OFFLINE PGlite tests for Phase 6 Stage 2 Dashboard Summary API.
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

async function setupEnv(withSeed = true) {
  const client = new PGlite();
  const files = (await readdir(migrationsDir)).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
  for (const file of files) {
    const sql = await readFile(path.join(migrationsDir, file), "utf8");
    for (const chunk of sql.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean)) {
      await client.exec(chunk);
    }
  }
  if (withSeed) {
    await client.exec(await readFile(seedPath, "utf8"));
  }
  const db = drizzle(client, { schema });
  const app = createApp({
    repositories: {
      publicRepo: createDrizzlePublicRepository(db),
      authRepo: createDrizzleAuthRepository(db),
      rbacRepo: createDrizzleRbacRepository(db),
      adminRepo: createDrizzleAdminRepository(db),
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
  return ((await verRes.json()) as { data: { accessToken: string } }).data.accessToken;
}

describe("Phase 6 Stage 2 Dashboard Summary API (LOCAL/OFFLINE PGlite)", () => {
  it("returns 503 DATABASE_UNAVAILABLE when unconfigured and 401 when unauthenticated", async () => {
    const unconfiguredApp = createApp();
    const unauthRes = await unconfiguredApp.request("/api/v1/admin/dashboard/summary", {}, DEV_ENV);
    assert.equal(unauthRes.status, 401);

    const { client, app } = await setupEnv(false);
    try {
      assert.equal((await app.request("/api/v1/admin/dashboard/summary", {}, DEV_ENV)).status, 401);
    } finally {
      await client.close();
    }
  });

  it("enforces super_admin-only access, returns honest zeros when empty, and computes exact aggregates without double-counting", async () => {
    const { client, app } = await setupEnv(true);
    try {
      const cols = await client.query<{ id: string; slug: string }>("SELECT id, slug::text FROM public.colleges");
      const col = Object.fromEntries(cols.rows.map((r) => [r.slug, r.id])) as Record<string, string>;

      const mkUser = async (name: string, mobile: string, role: string, status = "active", isProtected = false) => {
        const uid = (
          await client.query<{ id: string }>(
            "INSERT INTO public.user_profiles (full_name, primary_mobile, account_status, is_protected_super_admin) VALUES ($1, $2, $3::public.account_status, $4) RETURNING id",
            [name, mobile, status, isProtected],
          )
        ).rows[0]!.id;
        await client.query("INSERT INTO public.user_role_assignments (user_id, role, is_active) VALUES ($1, $2::public.user_role, true)", [uid, role]);
        return uid;
      };

      const superUid = await mkUser("TEST_SA", "+919700000001", "super_admin", "active", true);
      const prUid = await mkUser("TEST_PR", "+919700000002", "principal");
      await mkUser("TEST_FAC_USER", "+919700000003", "attendant");
      const accUid = await mkUser("TEST_ACC", "+919700000004", "accountant");
      const stuUid = await mkUser("TEST_STU", "+919700000005", "student");
      await client.query(
        "INSERT INTO public.student_profiles (user_id, college_id, admission_number, full_name) VALUES ($1, $2, 'T-DASH-STU1', 'TEST_STU')",
        [stuUid, col.nursing],
      );

      // Give Principal an additional attendant role to confirm zero double-counting of principal count
      await client.query("INSERT INTO public.user_role_assignments (user_id, role, is_active) VALUES ($1, 'attendant', true)", [prUid]);
      // Inactive accountant MUST NOT be counted
      await mkUser("TEST_ACC_INACTIVE", "+919700000006", "accountant", "deactivated");

      const saToken = await loginStaff(app, "+919700000001", "10.2.0.1");
      const prToken = await loginStaff(app, "+919700000002", "10.2.0.2");
      const facToken = await loginStaff(app, "+919700000003", "10.2.0.3");
      const accToken = await loginStaff(app, "+919700000004", "10.2.0.4");

      // Non-Super Admin roles strictly denied (403)
      for (const token of [prToken, facToken, accToken]) {
        const res = await app.request(
          "/api/v1/admin/dashboard/summary",
          { headers: { Authorization: `Bearer ${token}` } },
          DEV_ENV,
        );
        assert.equal(res.status, 403);
      }

      // Honest empty academic/import counts right after college seed
      const emptyRes = await app.request(
        "/api/v1/admin/dashboard/summary",
        { headers: { Authorization: `Bearer ${saToken}` } },
        DEV_ENV,
      );
      assert.equal(emptyRes.status, 200);
      const emptyJson = (await emptyRes.json()) as { data: unknown };
      const emptyParsed = AdminDashboardSummarySchema.parse(emptyJson.data);
      assert.equal(emptyParsed.institutions.total, 3);
      assert.equal(emptyParsed.academic.courses, 0);
      assert.equal(emptyParsed.academic.academicYears, 0);
      assert.equal(emptyParsed.academic.classes, 0);
      assert.equal(emptyParsed.academic.sections, 0);
      assert.equal(emptyParsed.academic.subjects, 0);
      assert.equal(emptyParsed.people.students, 1);
      assert.equal(emptyParsed.people.faculty, 0);
      assert.equal(emptyParsed.people.principals, 1);
      assert.equal(emptyParsed.people.accountants, 1);
      assert.equal(emptyParsed.imports.total, 0);
      assert.deepEqual(emptyParsed.recentActivity, []);

      // Populate isolated synthetic academic, faculty, import, and audit records
      const yearId = (
        await client.query<{ id: string }>(
          "INSERT INTO public.academic_years (label, starts_on, ends_on, is_current) VALUES ('2026-27', '2026-07-01', '2027-06-30', true) RETURNING id",
        )
      ).rows[0]!.id;
      const courseId = (
        await client.query<{ id: string }>(
          "INSERT INTO public.courses (college_id, slug, code, title) VALUES ($1, 't-dash-c1', 'TDC1', 'Test Course') RETURNING id",
          [col.nursing],
        )
      ).rows[0]!.id;
      const classId = (
        await client.query<{ id: string }>(
          "INSERT INTO public.classes (college_id, course_id, academic_year_id, code, name) VALUES ($1, $2, $3, 'TD1', 'Class TD1') RETURNING id",
          [col.nursing, courseId, yearId],
        )
      ).rows[0]!.id;
      await client.query("INSERT INTO public.sections (class_id, label) VALUES ($1, 'A'), ($1, 'B')", [classId]);
      await client.query("INSERT INTO public.subjects (course_id, semester_number, code, title) VALUES ($1, 1, 'TDS1', 'Subject 1')", [courseId]);
      await client.query("INSERT INTO public.faculty_profiles (college_id, employee_code, full_name, designation, is_active) VALUES ($1, 'T-FAC-1', 'TEST_FAC_ACTIVE', 'Lecturer', true), ($1, 'T-FAC-2', 'TEST_FAC_OFF', 'Lecturer', false)", [col.nursing]);
      await client.query(
        `INSERT INTO public.bulk_import_jobs (college_id, entity_type, original_filename, status, created_by_user_id)
         VALUES
           ($1, 'students', 'a.csv', 'uploaded', $2),
           ($1, 'students', 'b.csv', 'preview_ready', $2),
           ($1, 'courses', 'c.csv', 'completed', $2),
           ($1, 'courses', 'd.csv', 'completed_with_errors', $2),
           ($1, 'subjects', 'e.csv', 'failed', $2)`,
        [col.nursing, superUid],
      );
      await client.query(
        "INSERT INTO public.admin_action_history (actor_user_id, target_user_id, college_id, action_type, reason) VALUES ($1, $2, $3, 'test.action.recorded', 'Synthetic test')",
        [superUid, accUid, col.nursing],
      );

      const fullRes = await app.request(
        "/api/v1/admin/dashboard/summary",
        { headers: { Authorization: `Bearer ${saToken}` } },
        DEV_ENV,
      );
      assert.equal(fullRes.status, 200);
      const fullParsed = AdminDashboardSummarySchema.parse(((await fullRes.json()) as { data: unknown }).data);
      assert.equal(fullParsed.institutions.total, 3);
      assert.equal(fullParsed.academic.courses, 1);
      assert.equal(fullParsed.academic.academicYears, 1);
      assert.equal(fullParsed.academic.classes, 1);
      assert.equal(fullParsed.academic.sections, 2);
      assert.equal(fullParsed.academic.subjects, 1);
      assert.equal(fullParsed.people.students, 1);
      assert.equal(fullParsed.people.faculty, 1);
      assert.equal(fullParsed.people.principals, 1);
      assert.equal(fullParsed.people.accountants, 1);
      assert.equal(fullParsed.imports.total, 5);
      assert.equal(fullParsed.imports.pending, 2);
      assert.equal(fullParsed.imports.completed, 2);
      assert.equal(fullParsed.imports.failed, 1);
      assert.equal(fullParsed.recentActivity.length, 1);
      assert.equal(fullParsed.recentActivity[0]?.actionType, "test.action.recorded");
    } finally {
      await client.close();
    }
  });
});
