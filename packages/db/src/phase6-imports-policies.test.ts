import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { describe, it } from "node:test";

/**
 * LOCAL/OFFLINE PGlite verification for Phase 6 Migration 0004.
 * SYNTHETIC ISOLATED TEST FIXTURES ONLY — NEVER SEEDED INTO ANY REAL DATABASE.
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, "../migrations");
const phase6RollbackPath = path.resolve(__dirname, "../migrations/rollback/0004_phase6_rollback.sql");
const seedPath = path.resolve(__dirname, "../seeds/0001_verified_colleges.sql");

async function setupDb() {
  const db = new PGlite();
  await db.exec(`
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    END $$;
  `);
  const files = (await readdir(migrationsDir)).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
  for (const file of files) {
    const sql = await readFile(path.join(migrationsDir, file), "utf8");
    for (const chunk of sql.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean)) {
      await db.exec(chunk);
    }
  }
  await db.exec(await readFile(seedPath, "utf8"));
  return db;
}

async function asRole<T>(db: PGlite, role: "anon" | "authenticated", userId: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec(`SET ROLE ${role};`);
  await db.query("SELECT set_config('app.current_user_id', $1, false)", [userId ?? ""]);
  try {
    return await fn();
  } finally {
    await db.exec("RESET ROLE;");
    await db.query("SELECT set_config('app.current_user_id', '', false)");
  }
}

describe("Phase 6 Migration 0004: bulk import tables, attendance policies, constraints & RLS (LOCAL/OFFLINE PGlite)", () => {
  it("enforces constraints, coalesced policy uniqueness, strict RLS isolation, and clean rollback/re-apply", async () => {
    const db = await setupDb();
    try {
      const colRes = await db.query<{ id: string; slug: string }>("SELECT id, slug::text FROM public.colleges");
      const col = Object.fromEntries(colRes.rows.map((r) => [r.slug, r.id])) as Record<string, string>;

      const yearId = (
        await db.query<{ id: string }>(
          "INSERT INTO public.academic_years (label, starts_on, ends_on, is_current) VALUES ('2026-27', '2026-07-01', '2027-06-30', true) RETURNING id",
        )
      ).rows[0]!.id;

      const courseN = (
        await db.query<{ id: string }>(
          "INSERT INTO public.courses (college_id, slug, code, title) VALUES ($1, 't-nurs-pol', 'TNP', 'Test Nursing') RETURNING id",
          [col.nursing],
        )
      ).rows[0]!.id;

      const mkUser = async (name: string, mobile: string, role: string, collegeId: string | null, isProtected = false) => {
        const uid = (
          await db.query<{ id: string }>(
            "INSERT INTO public.user_profiles (full_name, primary_mobile, account_status, is_protected_super_admin) VALUES ($1, $2, 'active', $3) RETURNING id",
            [name, mobile, isProtected],
          )
        ).rows[0]!.id;
        await db.query("INSERT INTO public.user_role_assignments (user_id, role, is_active) VALUES ($1, $2::public.user_role, true)", [uid, role]);
        if (collegeId) {
          await db.query("INSERT INTO public.user_college_assignments (user_id, college_id, is_primary, is_active) VALUES ($1, $2, true, true)", [uid, collegeId]);
        }
        return uid;
      };

      const superUid = await mkUser("TEST_SA", "+919100000001", "super_admin", null, true);
      const principalUid = await mkUser("TEST_PR", "+919100000002", "principal", null);
      const nursFacultyUid = await mkUser("TEST_NF", "+919100000003", "attendant", col.nursing!);
      const paraStudentUid = await mkUser("TEST_PS", "+919100000004", "student", col.paramedical!);

      // 1. Bulk import job + row constraints
      const jobId = (
        await db.query<{ id: string }>(
          `INSERT INTO public.bulk_import_jobs
            (college_id, entity_type, original_filename, status, total_rows, created_by_user_id)
           VALUES ($1, 'students', 'synthetic.csv', 'preview_ready', 1, $2)
           RETURNING id`,
          [col.nursing, superUid],
        )
      ).rows[0]!.id;

      await db.query(
        `INSERT INTO public.bulk_import_rows
          (job_id, row_number, raw_payload, normalized_payload, status, idempotency_key)
         VALUES ($1, 1, '{"name":"TEST_Row"}'::jsonb, '{"fullName":"TEST_Row"}'::jsonb, 'valid', 'job1-r1')`,
        [jobId],
      );

      // Duplicate row_number rejected
      await assert.rejects(
        () =>
          db.query(
            `INSERT INTO public.bulk_import_rows (job_id, row_number, raw_payload, status, idempotency_key)
             VALUES ($1, 1, '{}'::jsonb, 'pending', 'job1-r1-dup')`,
            [jobId],
          ),
        /duplicate key|unique/i,
      );

      // Duplicate idempotency_key rejected
      await assert.rejects(
        () =>
          db.query(
            `INSERT INTO public.bulk_import_rows (job_id, row_number, raw_payload, status, idempotency_key)
             VALUES ($1, 2, '{}'::jsonb, 'pending', 'job1-r1')`,
            [jobId],
          ),
        /duplicate key|unique/i,
      );

      // Negative row count rejected
      await assert.rejects(
        () => db.query("UPDATE public.bulk_import_jobs SET total_rows = -1 WHERE id = $1", [jobId]),
        /chk_bulk_import_jobs_total_rows|check constraint/i,
      );

      // Hard-delete job with rows blocked (ON DELETE restrict)
      await assert.rejects(
        () => db.query("DELETE FROM public.bulk_import_jobs WHERE id = $1", [jobId]),
        /foreign key|restrict/i,
      );

      // 2. Attendance policy constraints & coalesced partial uniqueness
      await db.query(
        `INSERT INTO public.attendance_policies (college_id, course_id, academic_year_id, minimum_attendance_pct, late_attendance_weight, edit_window_hours, is_active, created_by_user_id)
         VALUES ($1, NULL, $2, 75.00, 1.00, 24, true, $3)`,
        [col.nursing, yearId, superUid],
      );

      // Second active college-wide default (course_id IS NULL) MUST fail
      await assert.rejects(
        () =>
          db.query(
            `INSERT INTO public.attendance_policies (college_id, course_id, academic_year_id, minimum_attendance_pct, is_active)
             VALUES ($1, NULL, $2, 80.00, true)`,
            [col.nursing, yearId],
          ),
        /duplicate key|unique/i,
      );

      // Course-specific override succeeds
      await db.query(
        `INSERT INTO public.attendance_policies (college_id, course_id, academic_year_id, minimum_attendance_pct, late_attendance_weight, edit_window_hours, is_active)
         VALUES ($1, $2, $3, 80.00, 0.50, 48, true)`,
        [col.nursing, courseN, yearId],
      );

      // Invalid pct > 100 rejected
      await assert.rejects(
        () =>
          db.query(
            `INSERT INTO public.attendance_policies (college_id, course_id, academic_year_id, minimum_attendance_pct, is_active)
             VALUES ($1, NULL, $2, 101.00, true)`,
            [col.paramedical, yearId],
          ),
        /chk_att_policy_min_pct|check constraint/i,
      );

      // 3. RLS enforcement across roles
      await asRole(db, "anon", null, async () => {
        await assert.rejects(() => db.query("SELECT * FROM public.bulk_import_jobs"), /permission denied/i);
        await assert.rejects(() => db.query("SELECT * FROM public.bulk_import_rows"), /permission denied/i);
        await assert.rejects(() => db.query("SELECT * FROM public.attendance_policies"), /permission denied/i);
      });

      // Super Admin sees jobs, rows, and all policies — CANNOT write directly via Data API
      await asRole(db, "authenticated", superUid, async () => {
        assert.equal((await db.query("SELECT id FROM public.bulk_import_jobs")).rows.length, 1);
        assert.equal((await db.query("SELECT id FROM public.bulk_import_rows")).rows.length, 1);
        assert.equal((await db.query("SELECT id FROM public.attendance_policies")).rows.length, 2);
        await assert.rejects(
          () => db.query("INSERT INTO public.bulk_import_jobs (entity_type, original_filename, created_by_user_id) VALUES ('students', 'bad.csv', $1)", [superUid]),
          /permission denied/i,
        );
      });

      // Principal sees attendance policies, ZERO raw import jobs/rows
      await asRole(db, "authenticated", principalUid, async () => {
        assert.equal((await db.query("SELECT id FROM public.bulk_import_jobs")).rows.length, 0);
        assert.equal((await db.query("SELECT id FROM public.bulk_import_rows")).rows.length, 0);
        assert.equal((await db.query("SELECT id FROM public.attendance_policies")).rows.length, 2);
      });

      // Nursing faculty sees Nursing policies only, ZERO import jobs/rows
      await asRole(db, "authenticated", nursFacultyUid, async () => {
        assert.equal((await db.query("SELECT id FROM public.bulk_import_jobs")).rows.length, 0);
        assert.equal((await db.query("SELECT id FROM public.attendance_policies")).rows.length, 2);
      });

      // Paramedical student sees ZERO Nursing policies & ZERO import jobs/rows
      await asRole(db, "authenticated", paraStudentUid, async () => {
        assert.equal((await db.query("SELECT id FROM public.bulk_import_jobs")).rows.length, 0);
        assert.equal((await db.query("SELECT id FROM public.attendance_policies")).rows.length, 0);
      });

      // 4. Standalone rollback in reverse migration order (0008 -> 0007 -> 0006 -> 0005 -> 0004) leaves 53 tables & existing data intact
      await db.exec(await readFile(path.resolve(__dirname, "../migrations/rollback/0008_phase6_rollback.sql"), "utf8"));
      await db.exec(await readFile(path.resolve(__dirname, "../migrations/rollback/0007_phase6_rollback.sql"), "utf8"));
      await db.exec(await readFile(path.resolve(__dirname, "../migrations/rollback/0006_phase6_rollback.sql"), "utf8"));
      const rollback0005Sql = await readFile(path.resolve(__dirname, "../migrations/rollback/0005_phase6_rollback.sql"), "utf8");
      await db.exec(rollback0005Sql);
      const rollbackSql = await readFile(phase6RollbackPath, "utf8");
      await db.exec(rollbackSql);
      const tblCount = await db.query<{ count: string }>("SELECT count(*)::text AS count FROM pg_tables WHERE schemaname = 'public'");
      assert.equal(tblCount.rows[0]?.count, "63");
      const yrCount = await db.query<{ count: string }>("SELECT count(*)::text AS count FROM public.academic_years");
      assert.equal(yrCount.rows[0]?.count, "1");

      // Re-applying 0004..0008 cleanly restores 76 tables
      for (const f of [
        "0004_phase6_imports_and_policies.sql",
        "0005_phase6_fee_attendance_config.sql",
        "0006_phase6_firebase_auth_and_credentials.sql",
        "0007_phase6_feedback_and_payment_feedback.sql",
        "0008_phase6_auth_v2_security_hardening.sql",
      ]) {
        await db.exec(await readFile(path.join(migrationsDir, f), "utf8"));
      }
      const restoredCount = await db.query<{ count: string }>("SELECT count(*)::text AS count FROM pg_tables WHERE schemaname = 'public'");
      assert.equal(restoredCount.rows[0]?.count, "76");
    } finally {
      await db.close();
    }
  });
});
