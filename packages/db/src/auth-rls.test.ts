import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { describe, it } from "node:test";

/**
 * SYNTHETIC ISOLATED TEST FIXTURES ONLY — NEVER SEEDED INTO ANY REAL DATABASE.
 * Verifies Phase 5 PostgreSQL RLS enforcement across multiple real identities
 * using SET ROLE authenticated + app.current_user_id (no superuser bypass).
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, "../migrations");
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
    if (file.startsWith("0009_")) continue;
    const sql = await readFile(path.join(migrationsDir, file), "utf8");
    for (const chunk of sql.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean)) {
      await db.exec(chunk);
    }
  }
  await db.exec(await readFile(seedPath, "utf8"));
  return db;
}

async function asUser<T>(db: PGlite, userId: string, fn: () => Promise<T>): Promise<T> {
  await db.exec("SET ROLE authenticated;");
  await db.query("SELECT set_config('app.current_user_id', $1, false)", [userId]);
  try {
    return await fn();
  } finally {
    await db.exec("RESET ROLE;");
    await db.query("SELECT set_config('app.current_user_id', '', false)");
  }
}

describe("Phase 5 PostgreSQL RLS multi-identity isolation (synthetic fixtures)", () => {
  it("enforces student isolation, aggregate-only averages, faculty scope, accountant college scope, principal 3-college oversight, and anon/otp denial", async () => {
    const db = await setupDb();
    try {
      const colRes = await db.query<{ id: string; slug: string }>("SELECT id, slug::text FROM public.colleges");
      const col = Object.fromEntries(colRes.rows.map((r) => [r.slug, r.id])) as Record<string, string>;

      const yearId = (
        await db.query<{ id: string }>(
          "INSERT INTO public.academic_years (label, starts_on, ends_on, is_current) VALUES ('2026-27', '2026-07-01', '2027-06-30', true) RETURNING id",
        )
      ).rows[0]!.id;

      // Two colleges: Nursing (courseA + courseB, sectionA) and Paramedical (courseP, sectionP)
      const courseA = (await db.query<{ id: string }>("INSERT INTO public.courses (college_id, slug, code, title) VALUES ($1, 't-nurs-a', 'NA', 'Test Course A') RETURNING id", [col.nursing])).rows[0]!.id;
      const courseB = (await db.query<{ id: string }>("INSERT INTO public.courses (college_id, slug, code, title) VALUES ($1, 't-nurs-b', 'NB', 'Test Course B') RETURNING id", [col.nursing])).rows[0]!.id;
      const courseP = (await db.query<{ id: string }>("INSERT INTO public.courses (college_id, slug, code, title) VALUES ($1, 't-para-p', 'PP', 'Test Course P') RETURNING id", [col.paramedical])).rows[0]!.id;

      const clsN = (await db.query<{ id: string }>("INSERT INTO public.classes (college_id, course_id, academic_year_id, code, name) VALUES ($1, $2, $3, 'N1', 'Nursing Yr1') RETURNING id", [col.nursing, courseA, yearId])).rows[0]!.id;
      const secA = (await db.query<{ id: string }>("INSERT INTO public.sections (class_id, label) VALUES ($1, 'A') RETURNING id", [clsN])).rows[0]!.id;

      const clsP = (await db.query<{ id: string }>("INSERT INTO public.classes (college_id, course_id, academic_year_id, code, name) VALUES ($1, $2, $3, 'P1', 'Para Yr1') RETURNING id", [col.paramedical, courseP, yearId])).rows[0]!.id;
      const secP = (await db.query<{ id: string }>("INSERT INTO public.sections (class_id, label) VALUES ($1, 'P-A') RETURNING id", [clsP])).rows[0]!.id;

      const mkUser = async (name: string, mobile: string, role: string, collegeId: string | null, isProtected = false) => {
        const uid = (await db.query<{ id: string }>("INSERT INTO public.user_profiles (full_name, primary_mobile, account_status, is_protected_super_admin) VALUES ($1, $2, 'active', $3) RETURNING id", [name, mobile, isProtected])).rows[0]!.id;
        await db.query("INSERT INTO public.user_role_assignments (user_id, role, is_active) VALUES ($1, $2::public.user_role, true)", [uid, role]);
        if (collegeId) {
          await db.query("INSERT INTO public.user_college_assignments (user_id, college_id, is_primary, is_active) VALUES ($1, $2, true, true)", [uid, collegeId]);
        }
        return uid;
      };

      const superUid = await mkUser("TEST_SuperAdmin", "+919000000001", "super_admin", null, true);
      const principalUid = await mkUser("TEST_Principal", "+919000000002", "principal", null);
      const ctUid = await mkUser("TEST_CourseTeacher", "+919000000003", "faculty", col.nursing!);
      const classTeacherUid = await mkUser("TEST_ClassTeacher", "+919000000004", "faculty", col.nursing!);
      const accNursUid = await mkUser("TEST_AccNursing", "+919000000005", "accountant", col.nursing!);
      const stu1Uid = await mkUser("TEST_Student1", "+919000000011", "student", col.nursing!);
      const stu2Uid = await mkUser("TEST_Student2", "+919000000012", "student", col.nursing!);
      const stuPUid = await mkUser("TEST_StudentPara", "+919000000013", "student", col.paramedical!);

      const ctFac = (await db.query<{ id: string }>("INSERT INTO public.faculty_profiles (user_id, college_id, employee_code, full_name, designation) VALUES ($1, $2, 'T-EMP-1', 'TEST_CourseTeacher', 'Lecturer') RETURNING id", [ctUid, col.nursing])).rows[0]!.id;
      const clFac = (await db.query<{ id: string }>("INSERT INTO public.faculty_profiles (user_id, college_id, employee_code, full_name, designation) VALUES ($1, $2, 'T-EMP-2', 'TEST_ClassTeacher', 'Professor') RETURNING id", [classTeacherUid, col.nursing])).rows[0]!.id;
      await db.query("INSERT INTO public.faculty_course_assignments (faculty_id, course_id, section_id, academic_year_id, is_active) VALUES ($1, $2, $3, $4, true)", [ctFac, courseA, secA, yearId]);
      await db.query("INSERT INTO public.class_teacher_assignments (faculty_id, class_id, section_id, academic_year_id, is_active) VALUES ($1, $2, $3, $4, true)", [clFac, clsN, secA, yearId]);

      const stu1 = (await db.query<{ id: string }>("INSERT INTO public.student_profiles (user_id, college_id, admission_number, full_name) VALUES ($1, $2, 'T-ADM-1', 'TEST_Student1') RETURNING id", [stu1Uid, col.nursing])).rows[0]!.id;
      const stu2 = (await db.query<{ id: string }>("INSERT INTO public.student_profiles (user_id, college_id, admission_number, full_name) VALUES ($1, $2, 'T-ADM-2', 'TEST_Student2') RETURNING id", [stu2Uid, col.nursing])).rows[0]!.id;
      const stuP = (await db.query<{ id: string }>("INSERT INTO public.student_profiles (user_id, college_id, admission_number, full_name) VALUES ($1, $2, 'T-ADM-P', 'TEST_StudentPara') RETURNING id", [stuPUid, col.paramedical])).rows[0]!.id;

      await db.query("INSERT INTO public.student_enrollments (student_id, college_id, course_id, class_id, section_id, academic_year_id, roll_number, status) VALUES ($1, $4, $5, $6, $7, $8, 'R1', 'enrolled'), ($2, $4, $5, $6, $7, $8, 'R2', 'enrolled'), ($3, $9, $10, $11, $12, $8, 'RP', 'enrolled')", [stu1, stu2, stuP, col.nursing, courseA, clsN, secA, yearId, col.paramedical, courseP, clsP, secP]);

      // Attendance sessions & records: Student1=present(A)+absent(B), Student2=absent(A)+present(B), StudentP=present(P)
      const sessA = (await db.query<{ id: string }>("INSERT INTO public.attendance_sessions (college_id, course_id, class_id, section_id, faculty_id, session_date, period_label) VALUES ($1, $2, $3, $4, $5, '2026-09-01', 'P1') RETURNING id", [col.nursing, courseA, clsN, secA, ctFac])).rows[0]!.id;
      const sessB = (await db.query<{ id: string }>("INSERT INTO public.attendance_sessions (college_id, course_id, class_id, section_id, faculty_id, session_date, period_label) VALUES ($1, $2, $3, $4, $5, '2026-09-01', 'P2') RETURNING id", [col.nursing, courseB, clsN, secA, clFac])).rows[0]!.id;
      const sessP = (await db.query<{ id: string }>("INSERT INTO public.attendance_sessions (college_id, course_id, class_id, section_id, faculty_id, session_date, period_label) VALUES ($1, $2, $3, $4, $5, '2026-09-01', 'P1') RETURNING id", [col.paramedical, courseP, clsP, secP, clFac])).rows[0]!.id;

      await db.query("INSERT INTO public.student_attendance_records (session_id, student_id, college_id, course_id, status, marked_by_faculty_id) VALUES ($1, $4, $7, $8, 'present', $9), ($1, $5, $7, $8, 'absent', $9), ($2, $4, $7, $10, 'absent', $11), ($2, $5, $7, $10, 'present', $11), ($3, $6, $12, $13, 'present', $11)", [sessA, sessB, sessP, stu1, stu2, stuP, col.nursing, courseA, ctFac, courseB, clFac, col.paramedical, courseP]);

      // Fee records in both colleges
      const fsN = (await db.query<{ id: string }>("INSERT INTO public.fee_structures (college_id, course_id, academic_year_id, name, total_amount) VALUES ($1, $2, $3, 'T-Fee-N', 5000.00) RETURNING id", [col.nursing, courseA, yearId])).rows[0]!.id;
      const fsP = (await db.query<{ id: string }>("INSERT INTO public.fee_structures (college_id, course_id, academic_year_id, name, total_amount) VALUES ($1, $2, $3, 'T-Fee-P', 7000.00) RETURNING id", [col.paramedical, courseP, yearId])).rows[0]!.id;
      await db.query("INSERT INTO public.student_fee_assignments (student_id, college_id, fee_structure_id, gross_amount, concession_amount, net_amount) VALUES ($1, $3, $5, 5000.00, 0.00, 5000.00), ($2, $4, $6, 7000.00, 0.00, 7000.00)", [stu1, stuP, col.nursing, col.paramedical, fsN, fsP]);

      // 1. Student1 sees ONLY Student1's rows (attendance, profile, fees) — ZERO peers
      await asUser(db, stu1Uid, async () => {
        const profiles = await db.query<{ id: string }>("SELECT id FROM public.student_profiles");
        assert.deepEqual(profiles.rows.map((r) => r.id), [stu1]);

        const att = await db.query<{ student_id: string }>("SELECT student_id FROM public.student_attendance_records");
        assert.equal(att.rows.length, 2);
        assert.ok(att.rows.every((r) => r.student_id === stu1));

        const fees = await db.query<{ student_id: string }>("SELECT student_id FROM public.student_fee_assignments");
        assert.deepEqual(fees.rows.map((r) => r.student_id), [stu1]);

        // Aggregate functions return ONLY percentages for own section (50.00%)
        const subjAvgs = await db.query<{ avg_attendance_pct: string }>("SELECT * FROM public.get_class_subject_attendance_averages($1)", [secA]);
        assert.equal(subjAvgs.rows.length, 2);
        assert.ok(subjAvgs.rows.every((r) => r.avg_attendance_pct === "50.00"));
        const ovAvg = await db.query<{ avg_attendance_pct: string }>("SELECT * FROM public.get_class_overall_attendance_average($1)", [secA]);
        assert.equal(ovAvg.rows[0]?.avg_attendance_pct, "50.00");

        // Denied for another college's section
        await assert.rejects(() => db.query("SELECT * FROM public.get_class_subject_attendance_averages($1)", [secP]), /Forbidden/i);
      });

      // 2. Course Teacher sees ONLY courseA attendance in secA — NOT courseB, NOT secP, ZERO fee rows
      await asUser(db, ctUid, async () => {
        const att = await db.query<{ course_id: string }>("SELECT course_id FROM public.student_attendance_records");
        assert.equal(att.rows.length, 2);
        assert.ok(att.rows.every((r) => r.course_id === courseA));
        const fees = await db.query("SELECT * FROM public.student_fee_assignments");
        assert.equal(fees.rows.length, 0);
      });

      // 3. Class Teacher sees ALL records in secA (courseA + courseB = 4 rows), NOT secP, ZERO fee rows
      await asUser(db, classTeacherUid, async () => {
        const att = await db.query<{ course_id: string }>("SELECT course_id FROM public.student_attendance_records");
        assert.equal(att.rows.length, 4);
        const fees = await db.query("SELECT * FROM public.student_fee_assignments");
        assert.equal(fees.rows.length, 0);
      });

      // 4. Accountant (Nursing) sees ONLY Nursing fee/student rows — NOT Paramedical, ZERO attendance
      await asUser(db, accNursUid, async () => {
        const fees = await db.query<{ college_id: string }>("SELECT college_id FROM public.student_fee_assignments");
        assert.deepEqual(fees.rows.map((r) => r.college_id), [col.nursing]);
        const att = await db.query("SELECT * FROM public.student_attendance_records");
        assert.equal(att.rows.length, 0);
      });

      // 5. Principal sees all 3 colleges (attendance=5, fees=2), does NOT see protected Super Admin profile
      await asUser(db, principalUid, async () => {
        const att = await db.query("SELECT id FROM public.student_attendance_records");
        assert.equal(att.rows.length, 5);
        const fees = await db.query("SELECT id FROM public.student_fee_assignments");
        assert.equal(fees.rows.length, 2);
        const saVisible = await db.query("SELECT id FROM public.user_profiles WHERE id = $1", [superUid]);
        assert.equal(saVisible.rows.length, 0);
      });

      // 6. Super Admin sees everything including protected profile
      await asUser(db, superUid, async () => {
        const saVisible = await db.query("SELECT id FROM public.user_profiles WHERE id = $1", [superUid]);
        assert.equal(saVisible.rows.length, 1);
      });

      // 7. authenticated cannot directly read otp_challenges; anon cannot execute aggregate funcs or read auth_sessions
      await asUser(db, stu1Uid, async () => {
        await assert.rejects(() => db.query("SELECT * FROM public.otp_challenges"), /permission denied/i);
      });
      await db.exec("SET ROLE anon;");
      await assert.rejects(() => db.query("SELECT * FROM public.auth_sessions"), /permission denied/i);
      await assert.rejects(() => db.query("SELECT * FROM public.get_class_overall_attendance_average($1)", [secA]), /permission denied/i);
      await db.exec("RESET ROLE;");
    } finally {
      await db.close();
    }
  });
});
