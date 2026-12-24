import { and, eq, sql } from "drizzle-orm";
import type {
  AuthSessionUser,
  CollegeSlug,
  FacultyAttendanceSummary,
  FacultyStudentAttendanceRow,
  StudentAttendanceSummary,
  SubjectAttendanceStat,
} from "@ddr/contracts";
import type { DdrDatabase } from "../client.ts";
import {
  colleges,
  feeLedgerEntries,
  paymentRecords,
  receipts,
  studentFeeAssignments,
} from "../schema/index.ts";

export interface RbacRepository {
  getStudentOwnAttendance(actor: AuthSessionUser): Promise<StudentAttendanceSummary | null>;
  getFacultyAttendance(
    actor: AuthSessionUser,
    params: { sectionId: string; courseId?: string },
  ): Promise<
    | { ok: true; data: FacultyAttendanceSummary }
    | { ok: false; reason: "FORBIDDEN" }
  >;
  getPrincipalAttendanceSummary(params?: {
    collegeSlug?: CollegeSlug;
    courseId?: string;
    academicYearId?: string;
    sectionId?: string;
    subjectId?: string;
  }): Promise<{
    colleges: Array<{
      collegeSlug: CollegeSlug;
      collegeName: string;
      totalRecords: number;
      avgAttendancePct: number;
    }>;
    sections: Array<{
      collegeSlug: CollegeSlug;
      courseId: string;
      courseTitle: string;
      academicYearId: string;
      sectionId: string;
      sectionLabel: string;
      subjectId: string | null;
      totalRecords: number;
      avgAttendancePct: number;
    }>;
    students: Array<{
      studentId: string;
      admissionNumber: string;
      fullName: string;
      sectionId: string;
      courseId: string;
      subjectId: string | null;
      totalSessions: number;
      presentEquivalent: number;
      attendancePct: number;
    }>;
  }>;
  getStudentOwnFees(actor: AuthSessionUser): Promise<{
    studentId: string;
    assignments: Array<{
      id: string;
      grossAmount: string;
      concessionAmount: string;
      netAmount: string;
      status: string;
    }>;
    payments: Array<{
      id: string;
      paymentReference: string;
      amount: string;
      status: string;
      mode: string;
      paidAt: string | null;
    }>;
    receipts: Array<{
      id: string;
      receiptNumber: string;
      amount: string;
      issuedAt: string;
      isVoided: boolean;
    }>;
    ledger: Array<{
      id: string;
      entryType: string;
      amount: string;
      description: string;
      occurredAt: string;
    }>;
  } | null>;
  getCollegeFeeOverview(collegeSlug: CollegeSlug): Promise<{
    collegeSlug: CollegeSlug;
    totalAssignedNet: string;
    totalCapturedPayments: string;
    assignmentCount: number;
    paymentCount: number;
    receiptCount: number;
  } | null>;
}

/**
 * Enforces the EXACT DDR attendance and fee visibility matrices inside database queries.
 * - Student attendance returns ONLY self records + secure aggregate class averages (ZERO peer info).
 * - Course teacher sees ONLY assigned course/class records.
 * - Class teacher sees all students + subject averages + overall averages for assigned section.
 * - Dual-role faculty receives combined union cleanly without duplicates.
 * - Principal sees 3-college drill-down hierarchy.
 */
export function createDrizzleRbacRepository(rawDb: unknown): RbacRepository {
  const db = rawDb as DdrDatabase;

  return {
    async getStudentOwnAttendance(actor) {
      if (!actor.student) return null;
      const studentId = actor.student.id;
      const sectionId = actor.student.activeEnrollment?.sectionId ?? null;

      const ownRes = await db.execute<{
        course_id: string;
        course_title: string;
        subject_id: string | null;
        subject_name: string | null;
        total_sessions: number;
        present_count: number;
        late_count: number;
        excused_count: number;
        absent_count: number;
      }>(sql`
        SELECT
          s.course_id,
          c.title AS course_title,
          s.subject_id,
          sub.title AS subject_name,
          COUNT(sar.id)::int AS total_sessions,
          SUM(CASE WHEN sar.status = 'present' THEN 1 ELSE 0 END)::int AS present_count,
          SUM(CASE WHEN sar.status = 'late' THEN 1 ELSE 0 END)::int AS late_count,
          SUM(CASE WHEN sar.status = 'excused' THEN 1 ELSE 0 END)::int AS excused_count,
          SUM(CASE WHEN sar.status = 'absent' THEN 1 ELSE 0 END)::int AS absent_count
        FROM public.student_attendance_records sar
        INNER JOIN public.attendance_sessions s ON s.id = sar.session_id
        INNER JOIN public.courses c ON c.id = s.course_id
        LEFT JOIN public.subjects sub ON sub.id = s.subject_id
        WHERE sar.student_id = ${studentId}
        GROUP BY s.course_id, c.title, s.subject_id, sub.title
        ORDER BY c.title ASC, sub.title ASC NULLS FIRST
      `);

      // Secure aggregate averages scoped to caller via PostgreSQL SECURITY DEFINER function
      const avgMap = new Map<string, number>();
      let classOverallAveragePct = 0;

      if (sectionId) {
        await db.transaction(async (tx) => {
          await tx.execute(sql`SELECT set_config('app.current_user_id', ${actor.userId}, true)`);
          const subjAvgs = await tx.execute<{
            course_id: string;
            subject_id: string | null;
            avg_attendance_pct: string;
          }>(sql`SELECT course_id, subject_id, avg_attendance_pct FROM public.get_class_subject_attendance_averages(${sectionId})`);

          for (const row of subjAvgs.rows) {
            avgMap.set(`${row.course_id}:${row.subject_id ?? "none"}`, Number(row.avg_attendance_pct));
          }

          const overallAvg = await tx.execute<{ avg_attendance_pct: string }>(
            sql`SELECT avg_attendance_pct FROM public.get_class_overall_attendance_average(${sectionId})`,
          );
          classOverallAveragePct = Number(overallAvg.rows[0]?.avg_attendance_pct ?? 0);
        });
      }

      let totalSessions = 0;
      let totalPresentEq = 0;

      const subjects: SubjectAttendanceStat[] = ownRes.rows.map((r) => {
        const presentEq = r.present_count + r.late_count + r.excused_count;
        totalSessions += r.total_sessions;
        totalPresentEq += presentEq;
        const pct = r.total_sessions > 0 ? Math.round((presentEq / r.total_sessions) * 10000) / 100 : 0;
        return {
          courseId: r.course_id,
          courseTitle: r.course_title,
          subjectId: r.subject_id,
          subjectName: r.subject_name,
          totalSessions: r.total_sessions,
          presentCount: r.present_count,
          lateCount: r.late_count,
          excusedCount: r.excused_count,
          absentCount: r.absent_count,
          attendancePct: pct,
          classAveragePct: avgMap.get(`${r.course_id}:${r.subject_id ?? "none"}`) ?? 0,
        };
      });

      const overallPct = totalSessions > 0 ? Math.round((totalPresentEq / totalSessions) * 10000) / 100 : 0;

      return {
        studentId,
        sectionId,
        overall: {
          totalSessions,
          presentEquivalent: totalPresentEq,
          attendancePct: overallPct,
          classOverallAveragePct,
        },
        subjects,
      };
    },

    async getFacultyAttendance(actor, params) {
      if (!actor.faculty) return { ok: false, reason: "FORBIDDEN" };

      const isClassTeacher = actor.faculty.classTeacherAssignments.some(
        (cta) => cta.sectionId === params.sectionId,
      );
      const assignedCourses = actor.faculty.courseTeacherAssignments
        .filter((fca) => !fca.sectionId || fca.sectionId === params.sectionId)
        .map((fca) => fca.courseId);

      const requestedCourseAllowed =
        params.courseId !== undefined && assignedCourses.includes(params.courseId);

      if (!isClassTeacher && assignedCourses.length === 0) {
        return { ok: false, reason: "FORBIDDEN" };
      }
      if (!isClassTeacher && params.courseId && !requestedCourseAllowed) {
        return { ok: false, reason: "FORBIDDEN" };
      }

      const scope: FacultyAttendanceSummary["scope"] =
        isClassTeacher && assignedCourses.length > 0
          ? "combined"
          : isClassTeacher
            ? "class_teacher"
            : "course_teacher";

      const courseFilter = params.courseId
        ? sql`AND s.course_id = ${params.courseId}`
        : isClassTeacher
          ? sql``
          : sql`AND s.course_id IN (${sql.join(
              assignedCourses.map((id) => sql`${id}::uuid`),
              sql`, `,
            )})`;

      const rowsRes = await db.execute<{
        student_id: string;
        admission_number: string;
        full_name: string;
        roll_number: string | null;
        course_id: string;
        subject_id: string | null;
        total_sessions: number;
        present_equivalent: number;
      }>(sql`
        SELECT
          sp.id AS student_id,
          sp.admission_number,
          sp.full_name,
          se.roll_number,
          s.course_id,
          s.subject_id,
          COUNT(sar.id)::int AS total_sessions,
          SUM(CASE WHEN sar.status IN ('present', 'late', 'excused') THEN 1 ELSE 0 END)::int AS present_equivalent
        FROM public.attendance_sessions s
        INNER JOIN public.student_attendance_records sar ON sar.session_id = s.id
        INNER JOIN public.student_profiles sp ON sp.id = sar.student_id
        LEFT JOIN public.student_enrollments se
          ON se.student_id = sp.id AND se.section_id = s.section_id AND se.status = 'enrolled'
        WHERE s.section_id = ${params.sectionId}
        ${courseFilter}
        GROUP BY sp.id, sp.admission_number, sp.full_name, se.roll_number, s.course_id, s.subject_id
        ORDER BY sp.full_name ASC
      `);

      let overallClassPctByStudent = new Map<string, number>();
      if (isClassTeacher) {
        const overallRes = await db.execute<{
          student_id: string;
          total_sessions: number;
          present_equivalent: number;
        }>(sql`
          SELECT
            sar.student_id,
            COUNT(sar.id)::int AS total_sessions,
            SUM(CASE WHEN sar.status IN ('present', 'late', 'excused') THEN 1 ELSE 0 END)::int AS present_equivalent
          FROM public.attendance_sessions s
          INNER JOIN public.student_attendance_records sar ON sar.session_id = s.id
          WHERE s.section_id = ${params.sectionId}
          GROUP BY sar.student_id
        `);
        for (const row of overallRes.rows) {
          const pct =
            row.total_sessions > 0
              ? Math.round((row.present_equivalent / row.total_sessions) * 10000) / 100
              : 0;
          overallClassPctByStudent.set(row.student_id, pct);
        }
      }

      let classOverallAveragePct = 0;
      await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT set_config('app.current_user_id', ${actor.userId}, true)`);
        const ov = await tx.execute<{ avg_attendance_pct: string }>(
          sql`SELECT avg_attendance_pct FROM public.get_class_overall_attendance_average(${params.sectionId})`,
        );
        classOverallAveragePct = Number(ov.rows[0]?.avg_attendance_pct ?? 0);
      });

      let courseTotal = 0;
      let coursePresent = 0;
      const students: FacultyStudentAttendanceRow[] = rowsRes.rows.map((r) => {
        courseTotal += r.total_sessions;
        coursePresent += r.present_equivalent;
        return {
          studentId: r.student_id,
          admissionNumber: r.admission_number,
          fullName: r.full_name,
          rollNumber: r.roll_number,
          courseId: r.course_id,
          subjectId: r.subject_id,
          totalSessions: r.total_sessions,
          presentEquivalent: r.present_equivalent,
          attendancePct:
            r.total_sessions > 0
              ? Math.round((r.present_equivalent / r.total_sessions) * 10000) / 100
              : 0,
          ...(isClassTeacher ? { overallClassPct: overallClassPctByStudent.get(r.student_id) ?? 0 } : {}),
        };
      });

      const courseAveragePct =
        courseTotal > 0 ? Math.round((coursePresent / courseTotal) * 10000) / 100 : null;

      return {
        ok: true,
        data: {
          scope,
          sectionId: params.sectionId,
          courseId: params.courseId ?? null,
          courseAveragePct,
          classOverallAveragePct,
          students,
        },
      };
    },

    async getPrincipalAttendanceSummary(params = {}) {
      const collegeFilter = params.collegeSlug
        ? sql`AND col.slug = ${params.collegeSlug}`
        : sql``;
      const courseFilter = params.courseId ? sql`AND s.course_id = ${params.courseId}` : sql``;
      const yearFilter = params.academicYearId
        ? sql`AND cls.academic_year_id = ${params.academicYearId}`
        : sql``;
      const sectionFilter = params.sectionId
        ? sql`AND s.section_id = ${params.sectionId}`
        : sql``;
      const subjectFilter = params.subjectId
        ? sql`AND s.subject_id = ${params.subjectId}`
        : sql``;

      const collegeRows = await db.execute<{
        college_slug: CollegeSlug;
        college_name: string;
        total_records: number;
        present_equivalent: number;
      }>(sql`
        SELECT
          col.slug::text AS college_slug,
          col.name AS college_name,
          COUNT(sar.id)::int AS total_records,
          COALESCE(SUM(CASE WHEN sar.status IN ('present', 'late', 'excused') THEN 1 ELSE 0 END), 0)::int AS present_equivalent
        FROM public.colleges col
        LEFT JOIN public.attendance_sessions s ON s.college_id = col.id
        LEFT JOIN public.student_attendance_records sar ON sar.session_id = s.id
        WHERE 1 = 1 ${collegeFilter}
        GROUP BY col.slug, col.name
        ORDER BY col.name ASC
      `);

      const sectionRows = await db.execute<{
        college_slug: CollegeSlug;
        course_id: string;
        course_title: string;
        academic_year_id: string;
        section_id: string;
        section_label: string;
        subject_id: string | null;
        total_records: number;
        present_equivalent: number;
      }>(sql`
        SELECT
          col.slug::text AS college_slug,
          c.id AS course_id,
          c.title AS course_title,
          cls.academic_year_id,
          sec.id AS section_id,
          sec.label AS section_label,
          s.subject_id,
          COUNT(sar.id)::int AS total_records,
          SUM(CASE WHEN sar.status IN ('present', 'late', 'excused') THEN 1 ELSE 0 END)::int AS present_equivalent
        FROM public.attendance_sessions s
        INNER JOIN public.colleges col ON col.id = s.college_id
        INNER JOIN public.courses c ON c.id = s.course_id
        INNER JOIN public.classes cls ON cls.id = s.class_id
        INNER JOIN public.sections sec ON sec.id = s.section_id
        LEFT JOIN public.student_attendance_records sar ON sar.session_id = s.id
        WHERE 1 = 1 ${collegeFilter} ${courseFilter} ${yearFilter} ${sectionFilter} ${subjectFilter}
        GROUP BY col.slug, c.id, c.title, cls.academic_year_id, sec.id, sec.label, s.subject_id
        ORDER BY col.slug ASC, c.title ASC, sec.label ASC
      `);

      let studentRows: Array<{
        studentId: string;
        admissionNumber: string;
        fullName: string;
        sectionId: string;
        courseId: string;
        subjectId: string | null;
        totalSessions: number;
        presentEquivalent: number;
        attendancePct: number;
      }> = [];

      if (params.sectionId) {
        const stuRes = await db.execute<{
          student_id: string;
          admission_number: string;
          full_name: string;
          section_id: string;
          course_id: string;
          subject_id: string | null;
          total_sessions: number;
          present_equivalent: number;
        }>(sql`
          SELECT
            sp.id AS student_id,
            sp.admission_number,
            sp.full_name,
            s.section_id,
            s.course_id,
            s.subject_id,
            COUNT(sar.id)::int AS total_sessions,
            SUM(CASE WHEN sar.status IN ('present', 'late', 'excused') THEN 1 ELSE 0 END)::int AS present_equivalent
          FROM public.attendance_sessions s
          INNER JOIN public.colleges col ON col.id = s.college_id
          INNER JOIN public.classes cls ON cls.id = s.class_id
          INNER JOIN public.student_attendance_records sar ON sar.session_id = s.id
          INNER JOIN public.student_profiles sp ON sp.id = sar.student_id
          WHERE s.section_id = ${params.sectionId} ${collegeFilter} ${courseFilter} ${yearFilter} ${subjectFilter}
          GROUP BY sp.id, sp.admission_number, sp.full_name, s.section_id, s.course_id, s.subject_id
          ORDER BY sp.full_name ASC
        `);

        studentRows = stuRes.rows.map((r) => ({
          studentId: r.student_id,
          admissionNumber: r.admission_number,
          fullName: r.full_name,
          sectionId: r.section_id,
          courseId: r.course_id,
          subjectId: r.subject_id,
          totalSessions: r.total_sessions,
          presentEquivalent: r.present_equivalent,
          attendancePct:
            r.total_sessions > 0
              ? Math.round((r.present_equivalent / r.total_sessions) * 10000) / 100
              : 0,
        }));
      }

      return {
        colleges: collegeRows.rows.map((r) => ({
          collegeSlug: r.college_slug,
          collegeName: r.college_name,
          totalRecords: r.total_records,
          avgAttendancePct:
            r.total_records > 0
              ? Math.round((r.present_equivalent / r.total_records) * 10000) / 100
              : 0,
        })),
        sections: sectionRows.rows.map((r) => ({
          collegeSlug: r.college_slug,
          courseId: r.course_id,
          courseTitle: r.course_title,
          academicYearId: r.academic_year_id,
          sectionId: r.section_id,
          sectionLabel: r.section_label,
          subjectId: r.subject_id,
          totalRecords: r.total_records,
          avgAttendancePct:
            r.total_records > 0
              ? Math.round((r.present_equivalent / r.total_records) * 10000) / 100
              : 0,
        })),
        students: studentRows,
      };
    },

    async getStudentOwnFees(actor) {
      if (!actor.student) return null;
      const studentId = actor.student.id;

      const assignments = await db
        .select({
          id: studentFeeAssignments.id,
          grossAmount: studentFeeAssignments.grossAmount,
          concessionAmount: studentFeeAssignments.concessionAmount,
          netAmount: studentFeeAssignments.netAmount,
          status: studentFeeAssignments.status,
        })
        .from(studentFeeAssignments)
        .where(eq(studentFeeAssignments.studentId, studentId));

      const paymentRows = await db
        .select({
          id: paymentRecords.id,
          paymentReference: paymentRecords.paymentReference,
          amount: paymentRecords.amount,
          status: paymentRecords.status,
          mode: paymentRecords.mode,
          paidAt: paymentRecords.paidAt,
        })
        .from(paymentRecords)
        .where(eq(paymentRecords.studentId, studentId));

      const receiptRows = await db
        .select({
          id: receipts.id,
          receiptNumber: receipts.receiptNumber,
          amount: receipts.amount,
          issuedAt: receipts.issuedAt,
          isVoided: receipts.isVoided,
        })
        .from(receipts)
        .where(eq(receipts.studentId, studentId));

      const ledgerRows = await db
        .select({
          id: feeLedgerEntries.id,
          entryType: feeLedgerEntries.entryType,
          amount: feeLedgerEntries.amount,
          description: feeLedgerEntries.description,
          occurredAt: feeLedgerEntries.occurredAt,
        })
        .from(feeLedgerEntries)
        .where(eq(feeLedgerEntries.studentId, studentId));

      return {
        studentId,
        assignments,
        payments: paymentRows.map((p) => ({
          ...p,
          paidAt: p.paidAt ? p.paidAt.toISOString() : null,
        })),
        receipts: receiptRows.map((r) => ({
          ...r,
          issuedAt: r.issuedAt.toISOString(),
        })),
        ledger: ledgerRows.map((l) => ({
          ...l,
          occurredAt: l.occurredAt.toISOString(),
        })),
      };
    },

    async getCollegeFeeOverview(collegeSlug) {
      const [col] = await db
        .select({ id: colleges.id })
        .from(colleges)
        .where(eq(colleges.slug, collegeSlug))
        .limit(1);
      if (!col) return null;

      const assignAgg = await db
        .select({
          count: sql<number>`count(*)::int`,
          totalNet: sql<string>`COALESCE(SUM(${studentFeeAssignments.netAmount}), 0)::numeric(14,2)::text`,
        })
        .from(studentFeeAssignments)
        .where(eq(studentFeeAssignments.collegeId, col.id));

      const payAgg = await db
        .select({
          count: sql<number>`count(*)::int`,
          totalCaptured: sql<string>`COALESCE(SUM(${paymentRecords.amount}), 0)::numeric(14,2)::text`,
        })
        .from(paymentRecords)
        .where(and(eq(paymentRecords.collegeId, col.id), eq(paymentRecords.status, "captured")));

      const rcptAgg = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(receipts)
        .where(eq(receipts.collegeId, col.id));

      return {
        collegeSlug,
        totalAssignedNet: assignAgg[0]?.totalNet ?? "0.00",
        totalCapturedPayments: payAgg[0]?.totalCaptured ?? "0.00",
        assignmentCount: assignAgg[0]?.count ?? 0,
        paymentCount: payAgg[0]?.count ?? 0,
        receiptCount: rcptAgg[0]?.count ?? 0,
      };
    },
  };
}
