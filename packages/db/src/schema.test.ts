import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { describe, it } from "node:test";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, "../migrations");
const rollbackPath = path.resolve(__dirname, "../migrations/rollback/0000_phase4_rollback.sql");
const phase6RollbackPath = path.resolve(__dirname, "../migrations/rollback/0004_phase6_rollback.sql");
const stage7RollbackPath = path.resolve(__dirname, "../migrations/rollback/0005_phase6_rollback.sql");
const stage11AuthRollbackPath = path.resolve(__dirname, "../migrations/rollback/0006_phase6_rollback.sql");
const stage11FeedbackRollbackPath = path.resolve(__dirname, "../migrations/rollback/0007_phase6_rollback.sql");
const stage18HardeningRollbackPath = path.resolve(__dirname, "../migrations/rollback/0008_phase6_rollback.sql");
const seedPath = path.resolve(__dirname, "../seeds/0001_verified_colleges.sql");

async function execMigrationSql(db: PGlite, sql: string) {
  const chunks = sql
    .split("--> statement-breakpoint")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const chunk of chunks) {
    await db.exec(chunk);
  }
}

async function applyAllMigrations(db: PGlite, createSupabaseRoles = true) {
  if (createSupabaseRoles) {
    await db.exec(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
          CREATE ROLE anon NOLOGIN;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
          CREATE ROLE authenticated NOLOGIN;
        END IF;
      END $$;
    `);
  }
  const files = (await readdir(migrationsDir)).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
  for (const file of files) {
    const sql = await readFile(path.join(migrationsDir, file), "utf8");
    await execMigrationSql(db, sql);
  }
}

async function setupSeededDb(): Promise<PGlite> {
  const db = new PGlite();
  await applyAllMigrations(db, true);
  const seedSql = await readFile(seedPath, "utf8");
  await db.exec(seedSql);
  return db;
}

async function getCollegeId(db: PGlite, slug: string): Promise<string> {
  const res = await db.query<{ id: string }>("SELECT id FROM public.colleges WHERE slug = $1", [
    slug,
  ]);
  assert.ok(res.rows[0]?.id, `Expected college ${slug}`);
  return res.rows[0].id;
}

describe("Phase 4 PostgreSQL migrations, constraints, triggers, and RLS (PGlite)", () => {
  it("applies all migrations, seeds 3 verified colleges idempotently, and rolls back cleanly", async () => {
    const db = new PGlite();
    try {
      await applyAllMigrations(db, true);
      const seedSql = await readFile(seedPath, "utf8");
      await db.exec(seedSql);
      await db.exec(seedSql); // idempotency check

      const collegesRes = await db.query<{ slug: string; name: string }>(
        "SELECT slug::text, name FROM public.colleges ORDER BY slug",
      );
      assert.deepEqual(collegesRes.rows, [
        { slug: "nursing", name: "DDR College of Nursing" },
        { slug: "paramedical", name: "DDR Paramedical College" },
        { slug: "physiotherapy", name: "DDR College of Physiotherapy" },
      ]);

      // Zero fabricated data in other public content tables
      for (const tbl of ["courses", "faculty_profiles", "notices", "events", "achievements", "facilities", "gallery_items"]) {
        const countRes = await db.query<{ count: string }>(`SELECT count(*)::text AS count FROM public.${tbl}`);
        assert.equal(countRes.rows[0]?.count, "0", `${tbl} must start empty`);
      }

      // All 76 tables (70 prior + 6 Migration 0010) have RLS enabled
      const rlsRes = await db.query<{ tablename: string; rowsecurity: boolean }>(
        "SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
      );
      assert.equal(rlsRes.rows.length, 76, "Expected exactly 76 public tables");
      for (const row of rlsRes.rows) {
        assert.equal(row.rowsecurity, true, `RLS must be enabled on ${row.tablename}`);
      }

      // PostgreSQL user_role enum contains the 5 approved login roles (+ legacy 'faculty' blocked by trigger from active login)
      const rolesRes = await db.query<{ enumlabel: string }>(
        `SELECT e.enumlabel
         FROM pg_enum e
         JOIN pg_type t ON e.enumtypid = t.oid
         WHERE t.typname = 'user_role'
         ORDER BY e.enumsortorder`,
      );
      assert.deepEqual(
        rolesRes.rows.map((r) => r.enumlabel),
        ["super_admin", "principal", "faculty", "student", "accountant", "attendant"],
      );

      // Verify standalone Migration 0010 rollback removes ONLY 0010 tables (leaves 70 tables)
      const migration0010RollbackPath = path.resolve(
        migrationsDir,
        "rollback/0010_dynamic_academic_rollback.sql",
      );
      await db.exec(await readFile(migration0010RollbackPath, "utf8"));
      const after0010Rollback = await db.query<{ count: string }>(
        "SELECT count(*)::text AS count FROM pg_tables WHERE schemaname = 'public'",
      );
      assert.equal(after0010Rollback.rows[0]?.count, "70");

      // Verify standalone Migration 0009 rollback removes ONLY 0009 tables (leaves 66 tables)
      const migration0009RollbackPath = path.resolve(
        migrationsDir,
        "rollback/0009_attendance_rules_rollback.sql",
      );
      await db.exec(await readFile(migration0009RollbackPath, "utf8"));
      const after0009Rollback = await db.query<{ count: string }>(
        "SELECT count(*)::text AS count FROM pg_tables WHERE schemaname = 'public'",
      );
      assert.equal(after0009Rollback.rows[0]?.count, "66");

      // Verify standalone Migration 0008 rollback removes ONLY 0008 objects (leaves 64 tables)
      await db.exec(await readFile(stage18HardeningRollbackPath, "utf8"));
      const afterStage18Rollback = await db.query<{ count: string }>(
        "SELECT count(*)::text AS count FROM pg_tables WHERE schemaname = 'public'",
      );
      assert.equal(afterStage18Rollback.rows[0]?.count, "64");

      // Verify standalone Stage 13/14 rollback removes ONLY migration 0007 objects (leaves 60 tables)
      const stage11FbRollbackSql = await readFile(stage11FeedbackRollbackPath, "utf8");
      await db.exec(stage11FbRollbackSql);
      const afterStage11FbRollback = await db.query<{ count: string }>(
        "SELECT count(*)::text AS count FROM pg_tables WHERE schemaname = 'public'",
      );
      assert.equal(afterStage11FbRollback.rows[0]?.count, "60");

      // Verify standalone Stage 11 auth rollback removes ONLY migration 0006 objects (leaves 57 tables)
      const stage11AuthRollbackSql = await readFile(stage11AuthRollbackPath, "utf8");
      await db.exec(stage11AuthRollbackSql);
      const afterStage11AuthRollback = await db.query<{ count: string }>(
        "SELECT count(*)::text AS count FROM pg_tables WHERE schemaname = 'public'",
      );
      assert.equal(afterStage11AuthRollback.rows[0]?.count, "57");

      // Verify standalone Stage 7 rollback removes ONLY migration 0005 objects (leaves 56 tables)
      const stage7RollbackSql = await readFile(stage7RollbackPath, "utf8");
      await db.exec(stage7RollbackSql);
      const afterStage7Rollback = await db.query<{ count: string }>(
        "SELECT count(*)::text AS count FROM pg_tables WHERE schemaname = 'public'",
      );
      assert.equal(afterStage7Rollback.rows[0]?.count, "56");

      // Verify standalone Phase 6 rollback removes ONLY migration 0004 objects (leaves 53 tables)
      const phase6RollbackSql = await readFile(phase6RollbackPath, "utf8");
      await db.exec(phase6RollbackSql);
      const afterPhase6Rollback = await db.query<{ count: string }>(
        "SELECT count(*)::text AS count FROM pg_tables WHERE schemaname = 'public'",
      );
      assert.equal(afterPhase6Rollback.rows[0]?.count, "53");

      // Verify full rollback removes all remaining tables, view, and enums — then re-apply succeeds
      const rollbackSql = await readFile(rollbackPath, "utf8");
      await db.exec(rollbackSql);
      const afterRollback = await db.query<{ count: string }>(
        "SELECT count(*)::text AS count FROM pg_tables WHERE schemaname = 'public'",
      );
      assert.equal(afterRollback.rows[0]?.count, "0");

      await applyAllMigrations(db, false);
      const reapplied = await db.query<{ count: string }>(
        "SELECT count(*)::text AS count FROM pg_tables WHERE schemaname = 'public'",
      );
      assert.equal(reapplied.rows[0]?.count, "76");
    } finally {
      await db.close();
    }
  });

  it("enforces foreign keys, single active class teacher per section, and duplicate attendance prevention", async () => {
    const db = await setupSeededDb();
    try {
      const paramedicalId = await getCollegeId(db, "paramedical");

      // Invalid FK rejected
      await assert.rejects(() =>
        db.query(
          "INSERT INTO public.departments (college_id, code, name) VALUES ('00000000-0000-0000-0000-000000000099', 'LAB', 'Test')",
        ),
      );

      // Build academic fixtures
      const year = (
        await db.query<{ id: string }>(
          "INSERT INTO public.academic_years (label, starts_on, ends_on, is_current) VALUES ('2026-27', '2026-07-01', '2027-06-30', true) RETURNING id",
        )
      ).rows[0]!.id;
      const course = (
        await db.query<{ id: string }>(
          "INSERT INTO public.courses (college_id, slug, code, title, is_published) VALUES ($1, 'test-course', 'TC1', 'Test Course', false) RETURNING id",
          [paramedicalId],
        )
      ).rows[0]!.id;
      const cls = (
        await db.query<{ id: string }>(
          "INSERT INTO public.classes (college_id, course_id, academic_year_id, code, name) VALUES ($1, $2, $3, 'YR1', 'Year 1') RETURNING id",
          [paramedicalId, course, year],
        )
      ).rows[0]!.id;
      const section = (
        await db.query<{ id: string }>(
          "INSERT INTO public.sections (class_id, label) VALUES ($1, 'A') RETURNING id",
          [cls],
        )
      ).rows[0]!.id;
      const faculty1 = (
        await db.query<{ id: string }>(
          "INSERT INTO public.faculty_profiles (college_id, employee_code, full_name, designation) VALUES ($1, 'EMP-1', 'Faculty One', 'Lecturer') RETURNING id",
          [paramedicalId],
        )
      ).rows[0]!.id;
      const faculty2 = (
        await db.query<{ id: string }>(
          "INSERT INTO public.faculty_profiles (college_id, employee_code, full_name, designation) VALUES ($1, 'EMP-2', 'Faculty Two', 'Lecturer') RETURNING id",
          [paramedicalId],
        )
      ).rows[0]!.id;
      const student = (
        await db.query<{ id: string }>(
          "INSERT INTO public.student_profiles (college_id, admission_number, full_name) VALUES ($1, 'ADM-001', 'Student One') RETURNING id",
          [paramedicalId],
        )
      ).rows[0]!.id;

      // Single active class teacher per section
      await db.query(
        "INSERT INTO public.class_teacher_assignments (faculty_id, class_id, section_id, academic_year_id, is_active) VALUES ($1, $2, $3, $4, true)",
        [faculty1, cls, section, year],
      );
      await assert.rejects(
        () =>
          db.query(
            "INSERT INTO public.class_teacher_assignments (faculty_id, class_id, section_id, academic_year_id, is_active) VALUES ($1, $2, $3, $4, true)",
            [faculty2, cls, section, year],
          ),
        /duplicate key|unique/i,
      );
      // Historical inactive assignment allowed
      await db.query(
        "INSERT INTO public.class_teacher_assignments (faculty_id, class_id, section_id, academic_year_id, is_active) VALUES ($1, $2, $3, $4, false)",
        [faculty2, cls, section, year],
      );

      // Attendance session duplicate prevention even when subject_id IS NULL
      const sessionId = (
        await db.query<{ id: string }>(
          `INSERT INTO public.attendance_sessions (college_id, course_id, class_id, section_id, subject_id, faculty_id, session_date, period_label)
           VALUES ($1, $2, $3, $4, NULL, $5, '2026-08-01', 'P1') RETURNING id`,
          [paramedicalId, course, cls, section, faculty1],
        )
      ).rows[0]!.id;
      await assert.rejects(
        () =>
          db.query(
            `INSERT INTO public.attendance_sessions (college_id, course_id, class_id, section_id, subject_id, faculty_id, session_date, period_label)
             VALUES ($1, $2, $3, $4, NULL, $5, '2026-08-01', 'P1')`,
            [paramedicalId, course, cls, section, faculty2],
          ),
        /duplicate key|unique/i,
      );

      // Duplicate student attendance record blocked
      const recordId = (
        await db.query<{ id: string }>(
          `INSERT INTO public.student_attendance_records (session_id, student_id, college_id, course_id, status, marked_by_faculty_id)
           VALUES ($1, $2, $3, $4, 'present', $5) RETURNING id`,
          [sessionId, student, paramedicalId, course, faculty1],
        )
      ).rows[0]!.id;
      await assert.rejects(
        () =>
          db.query(
            `INSERT INTO public.student_attendance_records (session_id, student_id, college_id, course_id, status, marked_by_faculty_id)
             VALUES ($1, $2, $3, $4, 'absent', $5)`,
            [sessionId, student, paramedicalId, course, faculty1],
          ),
        /duplicate key|unique/i,
      );

      // Attendance corrections are append-only
      const corrId = (
        await db.query<{ id: string }>(
          `INSERT INTO public.attendance_corrections (attendance_record_id, previous_status, new_status, reason, corrected_by_faculty_id, is_class_teacher_correction)
           VALUES ($1, 'present', 'excused', 'Medical leave note', $2, true) RETURNING id`,
          [recordId, faculty1],
        )
      ).rows[0]!.id;
      await assert.rejects(
        () =>
          db.query("UPDATE public.attendance_corrections SET reason = 'Tampered' WHERE id = $1", [
            corrId,
          ]),
        /append-only/i,
      );
      await assert.rejects(
        () => db.query("DELETE FROM public.attendance_corrections WHERE id = $1", [corrId]),
        /append-only/i,
      );
    } finally {
      await db.close();
    }
  });

  it("enforces NUMERIC(14,2) financial precision, duplicate payment/receipt prevention, and append-only central ledger", async () => {
    const db = await setupSeededDb();
    try {
      // Zero float/double/real columns in financial tables
      const floatCheck = await db.query<{ table_name: string; column_name: string; data_type: string }>(
        `SELECT table_name, column_name, data_type
         FROM information_schema.columns
         WHERE table_schema = 'public'
           AND (table_name LIKE 'fee_%' OR table_name IN ('payment_records', 'receipts', 'refunds_and_adjustments', 'fine_penalty_policies'))
           AND data_type IN ('real', 'double precision')`,
      );
      assert.equal(floatCheck.rows.length, 0, "Financial tables must never use float/double");

      const numericCheck = await db.query<{ numeric_precision: number; numeric_scale: number }>(
        `SELECT numeric_precision, numeric_scale
         FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'fee_ledger_entries' AND column_name = 'amount'`,
      );
      assert.equal(numericCheck.rows[0]?.numeric_precision, 14);
      assert.equal(numericCheck.rows[0]?.numeric_scale, 2);

      const nursingId = await getCollegeId(db, "nursing");
      const year = (
        await db.query<{ id: string }>(
          "INSERT INTO public.academic_years (label, starts_on, ends_on) VALUES ('2026-27', '2026-07-01', '2027-06-30') RETURNING id",
        )
      ).rows[0]!.id;
      const course = (
        await db.query<{ id: string }>(
          "INSERT INTO public.courses (college_id, slug, code, title) VALUES ($1, 'fin-course', 'FC1', 'Fin Test') RETURNING id",
          [nursingId],
        )
      ).rows[0]!.id;
      const student = (
        await db.query<{ id: string }>(
          "INSERT INTO public.student_profiles (college_id, admission_number, full_name) VALUES ($1, 'FIN-001', 'Ledger Test') RETURNING id",
          [nursingId],
        )
      ).rows[0]!.id;
      const feeStructure = (
        await db.query<{ id: string }>(
          "INSERT INTO public.fee_structures (college_id, course_id, academic_year_id, name, total_amount) VALUES ($1, $2, $3, 'Test Fee', 10000.50) RETURNING id",
          [nursingId, course, year],
        )
      ).rows[0]!.id;

      // Reject negative fee structure & wrong currency
      await assert.rejects(() =>
        db.query(
          "INSERT INTO public.fee_structures (college_id, course_id, academic_year_id, name, total_amount) VALUES ($1, $2, $3, 'Neg', -1.00)",
          [nursingId, course, year],
        ),
      );
      await assert.rejects(() =>
        db.query(
          "INSERT INTO public.fee_structures (college_id, course_id, academic_year_id, name, total_amount, currency) VALUES ($1, $2, $3, 'USD Fee', 100.00, 'USD')",
          [nursingId, course, year],
        ),
      );

      const assignment = (
        await db.query<{ id: string }>(
          `INSERT INTO public.student_fee_assignments (student_id, college_id, fee_structure_id, gross_amount, concession_amount, net_amount)
           VALUES ($1, $2, $3, 10000.50, 500.25, 9500.25) RETURNING id`,
          [student, nursingId, feeStructure],
        )
      ).rows[0]!.id;

      // Reject inconsistent net payable amount
      await assert.rejects(() =>
        db.query(
          `INSERT INTO public.student_fee_assignments (student_id, college_id, fee_structure_id, gross_amount, concession_amount, net_amount)
           VALUES ($1, $2, $3, 10000.50, 500.00, 9999.00)`,
          [student, nursingId, feeStructure],
        ),
      );

      // Duplicate payment idempotency key blocked
      const payId = (
        await db.query<{ id: string }>(
          `INSERT INTO public.payment_records (student_id, college_id, assignment_id, idempotency_key, payment_reference, mode, status, amount)
           VALUES ($1, $2, $3, 'idem-001', 'PAY-001', 'cash', 'captured', 2500.15) RETURNING id`,
          [student, nursingId, assignment],
        )
      ).rows[0]!.id;
      await assert.rejects(
        () =>
          db.query(
            `INSERT INTO public.payment_records (student_id, college_id, assignment_id, idempotency_key, payment_reference, mode, status, amount)
             VALUES ($1, $2, $3, 'idem-001', 'PAY-002', 'cash', 'captured', 2500.15)`,
            [student, nursingId, assignment],
          ),
        /duplicate key|unique/i,
      );

      // Duplicate receipt number blocked
      await db.query(
        `INSERT INTO public.receipts (receipt_number, payment_id, student_id, college_id, amount)
         VALUES ('RCPT-0001', $1, $2, $3, 2500.15)`,
        [payId, student, nursingId],
      );
      await assert.rejects(
        () =>
          db.query(
            `INSERT INTO public.receipts (receipt_number, payment_id, student_id, college_id, amount)
             VALUES ('RCPT-0001', $1, $2, $3, 2500.15)`,
            [payId, student, nursingId],
          ),
        /duplicate key|unique/i,
      );

      // Append-only central ledger + exact decimal arithmetic preserved
      const ledgerId = (
        await db.query<{ id: string; amount: string }>(
          `INSERT INTO public.fee_ledger_entries (college_id, student_id, assignment_id, entry_type, amount, idempotency_key, payment_id, description)
           VALUES ($1, $2, $3, 'credit', 2500.15, 'ledger-idem-001', $4, 'Installment payment') RETURNING id, amount::text`,
          [nursingId, student, assignment, payId],
        )
      ).rows[0]!;
      assert.equal(ledgerId.amount, "2500.15");

      // Duplicate ledger idempotency key blocked
      await assert.rejects(
        () =>
          db.query(
            `INSERT INTO public.fee_ledger_entries (college_id, student_id, assignment_id, entry_type, amount, idempotency_key, payment_id, description)
             VALUES ($1, $2, $3, 'credit', 2500.15, 'ledger-idem-001', $4, 'Duplicate entry')`,
            [nursingId, student, assignment, payId],
          ),
        /duplicate key|unique/i,
      );

      await assert.rejects(
        () =>
          db.query("UPDATE public.fee_ledger_entries SET amount = 0.01 WHERE id = $1", [
            ledgerId.id,
          ]),
        /append-only/i,
      );
      await assert.rejects(
        () => db.query("DELETE FROM public.fee_ledger_entries WHERE id = $1", [ledgerId.id]),
        /append-only/i,
      );

      // ON DELETE RESTRICT prevents silently deleting student with financial history
      await assert.rejects(
        () => db.query("DELETE FROM public.student_profiles WHERE id = $1", [student]),
        /foreign key|restrict/i,
      );
    } finally {
      await db.close();
    }
  });

  it("protects Super Admin accounts, enforces audit immutability, admission consent, and RLS/view privacy", async () => {
    const db = await setupSeededDb();
    try {
      const physioId = await getCollegeId(db, "physiotherapy");

      // Protected Super Admin profile & role guards
      const superAdminId = (
        await db.query<{ id: string }>(
          `INSERT INTO public.user_profiles (full_name, account_status, is_protected_super_admin)
           VALUES ('Root Admin', 'active', true) RETURNING id`,
        )
      ).rows[0]!.id;
      const superRoleId = (
        await db.query<{ id: string }>(
          `INSERT INTO public.user_role_assignments (user_id, role, is_active)
           VALUES ($1, 'super_admin', true) RETURNING id`,
          [superAdminId],
        )
      ).rows[0]!.id;

      // Cannot deactivate, delete, clear flag, or alter without super-admin session context
      await assert.rejects(
        () =>
          db.query(
            "UPDATE public.user_profiles SET account_status = 'deactivated' WHERE id = $1",
            [superAdminId],
          ),
        /Super Admin/i,
      );
      await assert.rejects(
        () => db.query("DELETE FROM public.user_profiles WHERE id = $1", [superAdminId]),
        /Super Admin/i,
      );
      await assert.rejects(
        () =>
          db.query(
            "UPDATE public.user_profiles SET is_protected_super_admin = false WHERE id = $1",
            [superAdminId],
          ),
        /Super Admin/i,
      );
      await assert.rejects(
        () =>
          db.query("UPDATE public.user_profiles SET full_name = 'Hijacked' WHERE id = $1", [
            superAdminId,
          ]),
        /Super Admin/i,
      );
      await assert.rejects(
        () =>
          db.query("UPDATE public.user_role_assignments SET is_active = false WHERE id = $1", [
            superRoleId,
          ]),
        /Super Admin/i,
      );
      await assert.rejects(
        () => db.query("DELETE FROM public.user_role_assignments WHERE id = $1", [superRoleId]),
        /Super Admin/i,
      );

      // Audit logs are strictly append-only
      const auditId = (
        await db.query<{ id: string }>(
          "INSERT INTO public.audit_logs (action, entity_type) VALUES ('test.event', 'system') RETURNING id",
        )
      ).rows[0]!.id;
      await assert.rejects(
        () => db.query("UPDATE public.audit_logs SET action = 'mutated' WHERE id = $1", [auditId]),
        /append-only/i,
      );
      await assert.rejects(
        () => db.query("DELETE FROM public.audit_logs WHERE id = $1", [auditId]),
        /append-only/i,
      );

      // Admission enquiry requires consent_accepted = true
      await assert.rejects(() =>
        db.query(
          `INSERT INTO public.admission_enquiries (reference_code, college_id, applicant_name, mobile_number, consent_accepted)
           VALUES ('DDR-BAD-1', $1, 'No Consent', '9876543210', false)`,
          [physioId],
        ),
      );

      // Public faculty view hides private columns and unlisted staff
      await db.query(
        `INSERT INTO public.faculty_profiles (college_id, employee_code, full_name, designation, is_active, is_public_listed)
         VALUES ($1, 'PRIV-1', 'Public Faculty', 'Professor', true, true),
                ($1, 'PRIV-2', 'Private Faculty', 'Lecturer', true, false)`,
        [physioId],
      );
      const viewCols = await db.query<{ column_name: string }>(
        "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'public_faculty_profiles'",
      );
      const colNames = viewCols.rows.map((r) => r.column_name);
      assert.ok(!colNames.includes("employee_code"));
      assert.ok(!colNames.includes("user_id"));

      const viewRows = await db.query<{ full_name: string }>(
        "SELECT full_name FROM public.public_faculty_profiles",
      );
      assert.deepEqual(viewRows.rows, [{ full_name: "Public Faculty" }]);

      // Verify anon role can only read published public rows and is denied private tables
      await db.query(
        "INSERT INTO public.notices (college_id, title, category, summary, is_published) VALUES ($1, 'Live Notice', 'general', 'Public', true), ($1, 'Draft Notice', 'general', 'Hidden', false)",
        [physioId],
      );
      await db.exec("SET ROLE anon;");
      const anonNotices = await db.query<{ title: string }>("SELECT title FROM public.notices");
      assert.deepEqual(anonNotices.rows, [{ title: "Live Notice" }]);

      for (const deniedTable of [
        "student_profiles",
        "admission_enquiries",
        "fee_ledger_entries",
        "audit_logs",
        "user_profiles",
        "faculty_profiles",
      ]) {
        await assert.rejects(
          () => db.query(`SELECT * FROM public.${deniedTable} LIMIT 1`),
          /permission denied/i,
          `anon must be denied SELECT on ${deniedTable}`,
        );
      }
      await db.exec("RESET ROLE;");
    } finally {
      await db.close();
    }
  });
});
