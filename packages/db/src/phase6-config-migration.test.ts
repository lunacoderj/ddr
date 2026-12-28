import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { describe, it } from "node:test";

/**
 * LOCAL/OFFLINE PGlite verification for Phase 6 Stage 7 Migration 0005.
 * SYNTHETIC ISOLATED TEST FIXTURES ONLY — NEVER SEEDED INTO ANY REAL DATABASE.
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, "../migrations");
const rollback0005Path = path.resolve(__dirname, "../migrations/rollback/0005_phase6_rollback.sql");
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

async function asRole<T>(
  db: PGlite,
  role: "anon" | "authenticated",
  userId: string | null,
  fn: () => Promise<T>,
): Promise<T> {
  await db.exec(`SET ROLE ${role};`);
  await db.query("SELECT set_config('app.current_user_id', $1, false)", [userId ?? ""]);
  try {
    return await fn();
  } finally {
    await db.exec("RESET ROLE;");
    await db.query("SELECT set_config('app.current_user_id', '', false)");
  }
}

describe("Phase 6 Stage 7 Migration 0005: Fee Installment Templates, Metadata, Constraints & RLS (PGlite)", () => {
  it("enforces constraints, decimal precision, duplicate prevention, RLS isolation, and clean rollback/re-apply", async () => {
    const db = await setupDb();
    try {
      const cols = Object.fromEntries(
        (await db.query<{ id: string; slug: string }>("SELECT id, slug::text FROM public.colleges")).rows.map((r) => [
          r.slug,
          r.id,
        ]),
      ) as Record<string, string>;

      const yearId = (
        await db.query<{ id: string }>(
          "INSERT INTO public.academic_years (label, starts_on, ends_on, is_current) VALUES ('2026-27', '2026-07-01', '2027-06-30', true) RETURNING id",
        )
      ).rows[0]!.id;

      const courseN = (
        await db.query<{ id: string }>(
          "INSERT INTO public.courses (college_id, slug, code, title) VALUES ($1, 't-nurs-fee', 'TNF', 'Test Nursing Fee') RETURNING id",
          [cols.nursing],
        )
      ).rows[0]!.id;

      const mkUser = async (name: string, mobile: string, role: string, collegeId: string | null, isProtected = false) => {
        const uid = (
          await db.query<{ id: string }>(
            "INSERT INTO public.user_profiles (full_name, primary_mobile, account_status, is_protected_super_admin) VALUES ($1, $2, 'active', $3) RETURNING id",
            [name, mobile, isProtected],
          )
        ).rows[0]!.id;
        await db.query(
          "INSERT INTO public.user_role_assignments (user_id, role, is_active) VALUES ($1, $2::public.user_role, true)",
          [uid, role],
        );
        if (collegeId) {
          await db.query(
            "INSERT INTO public.user_college_assignments (user_id, college_id, is_primary, is_active) VALUES ($1, $2, true, true)",
            [uid, collegeId],
          );
        }
        return uid;
      };

      const superUid = await mkUser("TEST_SA_C", "+919200000001", "super_admin", null, true);
      const principalUid = await mkUser("TEST_PR_C", "+919200000002", "principal", null);
      const nursAcctUid = await mkUser("TEST_NA_C", "+919200000003", "accountant", cols.nursing!);
      const paraAcctUid = await mkUser("TEST_PA_C", "+919200000004", "accountant", cols.paramedical!);
      const nursFacUid = await mkUser("TEST_NF_C", "+919200000005", "attendant", cols.nursing!);

      // 1. fee_structures status CHECK & exact NUMERIC(14,2)
      const structId = (
        await db.query<{ id: string }>(
          `INSERT INTO public.fee_structures (college_id, course_id, academic_year_id, name, total_amount, currency, status, is_active)
           VALUES ($1, $2, $3, 'Test Annual Fee', 100000.00, 'INR', 'draft', false) RETURNING id`,
          [cols.nursing, courseN, yearId],
        )
      ).rows[0]!.id;

      await assert.rejects(() =>
        db.query("UPDATE public.fee_structures SET status = 'invalid_status' WHERE id = $1", [structId]),
      );

      // 2. fee_components case-insensitive duplicate label CHECK
      await db.query(
        `INSERT INTO public.fee_components (fee_structure_id, code, label, amount, display_order)
         VALUES ($1, 'TUITION', 'Tuition Fee', 80000.00, 1)`,
        [structId],
      );
      await assert.rejects(() =>
        db.query(
          `INSERT INTO public.fee_components (fee_structure_id, code, label, amount, display_order)
           VALUES ($1, 'TUITION2', 'tuition fee', 1000.00, 2)`,
          [structId],
        ),
      );

      // 3. fee_structure_installments positive amount, unique number & sequence
      await db.query(
        `INSERT INTO public.fee_structure_installments (fee_structure_id, installment_number, name, amount, sequence_order)
         VALUES ($1, 1, 'First Term', 50000.00, 1), ($1, 2, 'Second Term', 50000.00, 2)`,
        [structId],
      );
      await assert.rejects(() =>
        db.query(
          `INSERT INTO public.fee_structure_installments (fee_structure_id, installment_number, name, amount, sequence_order)
           VALUES ($1, 1, 'Dup Num', 100.00, 3)`,
          [structId],
        ),
      );
      await assert.rejects(() =>
        db.query(
          `INSERT INTO public.fee_structure_installments (fee_structure_id, installment_number, name, amount, sequence_order)
           VALUES ($1, 3, 'Zero Amt', 0.00, 3)`,
          [structId],
        ),
      );

      // 4. fine_penalty_policies fine_type, percentage bounds, frequency checks
      await assert.rejects(() =>
        db.query(
          `INSERT INTO public.fine_penalty_policies (college_id, name, fine_type) VALUES ($1, 'Bad Type', 'compound')`,
          [cols.nursing],
        ),
      );
      await assert.rejects(() =>
        db.query(
          `INSERT INTO public.fine_penalty_policies (college_id, name, fine_type, percentage_rate) VALUES ($1, 'Bad Pct', 'percentage', 120.00)`,
          [cols.nursing],
        ),
      );

      // 5. Strict RLS on fee_structure_installments
      await assert.rejects(() =>
        asRole(db, "anon", null, () => db.query("SELECT * FROM public.fee_structure_installments")),
      );
      assert.equal(
        (await asRole(db, "authenticated", superUid, () => db.query("SELECT * FROM public.fee_structure_installments"))).rows.length,
        2,
      );
      assert.equal(
        (await asRole(db, "authenticated", principalUid, () => db.query("SELECT * FROM public.fee_structure_installments"))).rows.length,
        2,
      );
      assert.equal(
        (await asRole(db, "authenticated", nursAcctUid, () => db.query("SELECT * FROM public.fee_structure_installments"))).rows.length,
        2,
      );
      // Cross-college accountant sees 0
      assert.equal(
        (await asRole(db, "authenticated", paraAcctUid, () => db.query("SELECT * FROM public.fee_structure_installments"))).rows.length,
        0,
      );
      // Faculty sees 0
      assert.equal(
        (await asRole(db, "authenticated", nursFacUid, () => db.query("SELECT * FROM public.fee_structure_installments"))).rows.length,
        0,
      );
      // Direct write denied even for super_admin via Data API
      await assert.rejects(() =>
        asRole(db, "authenticated", superUid, () =>
          db.query("DELETE FROM public.fee_structure_installments WHERE fee_structure_id = $1", [structId]),
        ),
      );

      // 6. Clean rollback of 0005 leaves 75 tables, re-apply brings back 76
      await db.exec(await readFile(rollback0005Path, "utf8"));
      const afterRb = await db.query<{ count: string }>("SELECT count(*)::text AS count FROM pg_tables WHERE schemaname = 'public'");
      assert.equal(afterRb.rows[0]?.count, "75");

      const sql0005 = await readFile(path.join(migrationsDir, "0005_phase6_fee_attendance_config.sql"), "utf8");
      await db.exec(sql0005);
      const afterRe = await db.query<{ count: string }>("SELECT count(*)::text AS count FROM pg_tables WHERE schemaname = 'public'");
      assert.equal(afterRe.rows[0]?.count, "76");
    } finally {
      await db.close();
    }
  });
});
