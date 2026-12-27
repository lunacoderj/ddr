import { desc, sql } from "drizzle-orm";
import type { AdminDashboardSummary } from "@ddr/contracts";
import type { DdrDatabase } from "../client.ts";
import { adminActionHistory } from "../schema/index.ts";

/**
 * Super Admin repository (Phase 6 Stage 2 foundation).
 * Uses efficient SQL aggregate queries — never loads full student/faculty tables,
 * never double-counts multi-role users, and returns honest zeros for empty tables.
 */
export interface AdminRepository {
  getDashboardSummary(): Promise<AdminDashboardSummary>;
}

export function createDrizzleAdminRepository(rawDb: unknown): AdminRepository {
  const db = rawDb as DdrDatabase;

  return {
    async getDashboardSummary(): Promise<AdminDashboardSummary> {
      // Single scalar aggregate round-trip for institutions, academic, people, and imports
      const countsRes = await db.execute<{
        institutions_total: number;
        courses_total: number;
        academic_years_total: number;
        classes_total: number;
        sections_total: number;
        subjects_total: number;
        students_total: number;
        faculty_total: number;
        principals_total: number;
        accountants_total: number;
        imports_total: number;
        imports_pending: number;
        imports_completed: number;
        imports_failed: number;
      }>(sql`
        SELECT
          (SELECT count(*)::int FROM public.colleges) AS institutions_total,
          (SELECT count(*)::int FROM public.courses) AS courses_total,
          (SELECT count(*)::int FROM public.academic_years) AS academic_years_total,
          (SELECT count(*)::int FROM public.classes) AS classes_total,
          (SELECT count(*)::int FROM public.sections) AS sections_total,
          (SELECT count(*)::int FROM public.subjects) AS subjects_total,
          (
            SELECT count(DISTINCT sp.id)::int
            FROM public.student_profiles sp
            LEFT JOIN public.user_profiles up ON up.id = sp.user_id
            WHERE sp.status = 'active'
              AND (sp.user_id IS NULL OR up.account_status = 'active')
          ) AS students_total,
          (
            SELECT count(DISTINCT fp.id)::int
            FROM public.faculty_profiles fp
            LEFT JOIN public.user_profiles up ON up.id = fp.user_id
            WHERE fp.is_active = true
              AND (fp.user_id IS NULL OR up.account_status = 'active')
          ) AS faculty_total,
          (
            SELECT count(DISTINCT ura.user_id)::int
            FROM public.user_role_assignments ura
            INNER JOIN public.user_profiles up ON up.id = ura.user_id
            WHERE ura.role = 'principal'::public.user_role
              AND ura.is_active = true
              AND up.account_status = 'active'
          ) AS principals_total,
          (
            SELECT count(DISTINCT ura.user_id)::int
            FROM public.user_role_assignments ura
            INNER JOIN public.user_profiles up ON up.id = ura.user_id
            WHERE ura.role = 'accountant'::public.user_role
              AND ura.is_active = true
              AND up.account_status = 'active'
          ) AS accountants_total,
          (SELECT count(*)::int FROM public.bulk_import_jobs) AS imports_total,
          (
            SELECT count(*)::int
            FROM public.bulk_import_jobs
            WHERE status IN ('uploaded', 'mapped', 'validating', 'preview_ready', 'committing')
          ) AS imports_pending,
          (
            SELECT count(*)::int
            FROM public.bulk_import_jobs
            WHERE status IN ('completed', 'completed_with_errors')
          ) AS imports_completed,
          (
            SELECT count(*)::int
            FROM public.bulk_import_jobs
            WHERE status = 'failed'
          ) AS imports_failed
      `);

      const row = countsRes.rows[0];
      if (!row) {
        throw new Error("Dashboard summary aggregate query returned no row.");
      }

      const recentRows = await db
        .select({
          id: adminActionHistory.id,
          actionType: adminActionHistory.actionType,
          actorUserId: adminActionHistory.actorUserId,
          targetUserId: adminActionHistory.targetUserId,
          performedAt: adminActionHistory.performedAt,
        })
        .from(adminActionHistory)
        .orderBy(desc(adminActionHistory.performedAt))
        .limit(10);

      return {
        institutions: {
          total: Number(row.institutions_total ?? 0),
        },
        academic: {
          courses: Number(row.courses_total ?? 0),
          academicYears: Number(row.academic_years_total ?? 0),
          classes: Number(row.classes_total ?? 0),
          sections: Number(row.sections_total ?? 0),
          subjects: Number(row.subjects_total ?? 0),
        },
        people: {
          students: Number(row.students_total ?? 0),
          faculty: Number(row.faculty_total ?? 0),
          principals: Number(row.principals_total ?? 0),
          accountants: Number(row.accountants_total ?? 0),
        },
        imports: {
          total: Number(row.imports_total ?? 0),
          pending: Number(row.imports_pending ?? 0),
          completed: Number(row.imports_completed ?? 0),
          failed: Number(row.imports_failed ?? 0),
        },
        recentActivity: recentRows.map((a) => ({
          id: a.id,
          actionType: a.actionType,
          actorUserId: a.actorUserId,
          targetUserId: a.targetUserId,
          performedAtIso: a.performedAt.toISOString(),
        })),
        generatedAtIso: new Date().toISOString(),
      };
    },
  };
}
