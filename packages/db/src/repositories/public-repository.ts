import { and, asc, desc, eq, gt, ilike, isNull, or, sql } from "drizzle-orm";
import type {
  CollegeSlug,
  PublicCollege,
  PublicCourse,
  PublicEnquiryCreateInput,
  PublicEnquiryCreateResponse,
  PublicEvent,
  PublicEventsQuery,
  PublicFacultyFilterQuery,
  PublicFacultyMember,
  PublicListQuery,
  PublicNotice,
} from "@ddr/contracts";
import type { DdrDatabase } from "../client.ts";
import {
  achievements,
  admissionEnquiries,
  auditLogs,
  colleges,
  courses,
  events,
  notices,
} from "../schema/index.ts";

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

export interface CreateEnquiryContext {
  requestId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export type CreateEnquiryOutcome =
  | { ok: true; data: PublicEnquiryCreateResponse }
  | { ok: false; reason: "COLLEGE_NOT_FOUND" | "COURSE_NOT_FOUND" };

/**
 * Clean repository boundary for public read-only data and admission enquiries.
 * Allows plugging in real PostgreSQL (`pg`), embedded PGlite tests, or honest
 * DB-unavailable responses without duplicating SQL or exposing private fields.
 */
export interface PublicRepository {
  probeHealth(): Promise<boolean>;
  listColleges(): Promise<PublicCollege[]>;
  getCollegeBySlug(slug: CollegeSlug): Promise<PublicCollege | null>;
  listCourses(query: PublicListQuery): Promise<PaginatedResult<PublicCourse>>;
  getCourseBySlug(slug: string): Promise<PublicCourse | null>;
  listNotices(query: PublicListQuery): Promise<PaginatedResult<PublicNotice>>;
  listEvents(query: PublicEventsQuery): Promise<PaginatedResult<PublicEvent>>;
  listFaculty(query: PublicFacultyFilterQuery): Promise<PaginatedResult<PublicFacultyMember>>;
  listPublicFacultyFilterOptions(collegeSlug?: CollegeSlug): Promise<{
    courses: Array<{ id: string; title: string; collegeSlug: CollegeSlug }>;
    academicYears: Array<{ id: string; label: string }>;
    subjects: Array<{ id: string; title: string; code: string; courseId: string }>;
  }>;
  createAdmissionEnquiry(
    input: PublicEnquiryCreateInput,
    ctx: CreateEnquiryContext,
  ): Promise<CreateEnquiryOutcome>;
}

function generateReferenceCode(): string {
  const year = new Date().getUTCFullYear();
  const bytes = new Uint8Array(4);
  globalThis.crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
  return `DDR-${year}-${hex}`;
}

function normalizeOptional(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function escapeLike(input: string): string {
  return input.replace(/[%_\\]/g, "\\$&");
}

function buildPage<T>(items: T[], total: number, page: number, limit: number): PaginatedResult<T> {
  return {
    items,
    total,
    page,
    limit,
    hasMore: page * limit < total,
  };
}

/**
 * Creates a Drizzle-backed PublicRepository.
 * Compatible with both `drizzle-orm/node-postgres` and `drizzle-orm/pglite`.
 */
export function createDrizzlePublicRepository(rawDb: unknown): PublicRepository {
  const db = rawDb as DdrDatabase;

  return {
    async probeHealth(): Promise<boolean> {
      try {
        await db.execute(sql`SELECT 1`);
        return true;
      } catch {
        return false;
      }
    },

    async listColleges(): Promise<PublicCollege[]> {
      const rows = await db
        .select({
          id: colleges.id,
          slug: colleges.slug,
          name: colleges.name,
          shortName: colleges.shortName,
          affiliationText: colleges.affiliationText,
          overview: colleges.overview,
          establishedYear: colleges.establishedYear,
          isPublished: colleges.isPublished,
        })
        .from(colleges)
        .where(eq(colleges.isPublished, true))
        .orderBy(asc(colleges.name));

      return rows.map((row) => ({
        id: row.id,
        slug: row.slug,
        name: row.name,
        shortName: row.shortName,
        affiliationText: row.affiliationText,
        overview: row.overview,
        establishedYear: row.establishedYear,
        isPublished: true as const,
      }));
    },

    async getCollegeBySlug(slug: CollegeSlug): Promise<PublicCollege | null> {
      const rows = await db
        .select({
          id: colleges.id,
          slug: colleges.slug,
          name: colleges.name,
          shortName: colleges.shortName,
          affiliationText: colleges.affiliationText,
          overview: colleges.overview,
          establishedYear: colleges.establishedYear,
          isPublished: colleges.isPublished,
        })
        .from(colleges)
        .where(and(eq(colleges.slug, slug), eq(colleges.isPublished, true)))
        .limit(1);

      const row = rows[0];
      if (!row) return null;
      return {
        id: row.id,
        slug: row.slug,
        name: row.name,
        shortName: row.shortName,
        affiliationText: row.affiliationText,
        overview: row.overview,
        establishedYear: row.establishedYear,
        isPublished: true,
      };
    },

    async listCourses(query: PublicListQuery): Promise<PaginatedResult<PublicCourse>> {
      const conditions = [eq(courses.isPublished, true), eq(colleges.isPublished, true)];
      if (query.collegeSlug) {
        conditions.push(eq(colleges.slug, query.collegeSlug));
      }
      if (query.search) {
        const pattern = `%${escapeLike(query.search)}%`;
        const searchCond = or(ilike(courses.title, pattern), ilike(courses.summary, pattern));
        if (searchCond) conditions.push(searchCond);
      }
      const whereClause = and(...conditions);

      const countRows = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(courses)
        .innerJoin(colleges, eq(courses.collegeId, colleges.id))
        .where(whereClause);
      const total = countRows[0]?.count ?? 0;

      const rows = await db
        .select({
          id: courses.id,
          slug: courses.slug,
          collegeSlug: colleges.slug,
          title: courses.title,
          level: courses.level,
          durationText: courses.durationText,
          intakeText: courses.intakeText,
          eligibilityText: courses.eligibilityText,
          summary: courses.summary,
          syllabusHighlights: courses.syllabusHighlights,
          isPublished: courses.isPublished,
        })
        .from(courses)
        .innerJoin(colleges, eq(courses.collegeId, colleges.id))
        .where(whereClause)
        .orderBy(asc(courses.title))
        .limit(query.limit)
        .offset((query.page - 1) * query.limit);

      return buildPage(
        rows.map((r) => ({
          id: r.id,
          slug: r.slug,
          collegeSlug: r.collegeSlug,
          title: r.title,
          level: r.level,
          durationText: r.durationText,
          intakeText: r.intakeText,
          eligibilityText: r.eligibilityText,
          summary: r.summary,
          syllabusHighlights: Array.isArray(r.syllabusHighlights) ? r.syllabusHighlights : [],
          isPublished: true,
        })),
        total,
        query.page,
        query.limit,
      );
    },

    async getCourseBySlug(slug: string): Promise<PublicCourse | null> {
      const rows = await db
        .select({
          id: courses.id,
          slug: courses.slug,
          collegeSlug: colleges.slug,
          title: courses.title,
          level: courses.level,
          durationText: courses.durationText,
          intakeText: courses.intakeText,
          eligibilityText: courses.eligibilityText,
          summary: courses.summary,
          syllabusHighlights: courses.syllabusHighlights,
          isPublished: courses.isPublished,
        })
        .from(courses)
        .innerJoin(colleges, eq(courses.collegeId, colleges.id))
        .where(
          and(
            eq(courses.slug, slug),
            eq(courses.isPublished, true),
            eq(colleges.isPublished, true),
          ),
        )
        .limit(1);

      const r = rows[0];
      if (!r) return null;
      return {
        id: r.id,
        slug: r.slug,
        collegeSlug: r.collegeSlug,
        title: r.title,
        level: r.level,
        durationText: r.durationText,
        intakeText: r.intakeText,
        eligibilityText: r.eligibilityText,
        summary: r.summary,
        syllabusHighlights: Array.isArray(r.syllabusHighlights) ? r.syllabusHighlights : [],
        isPublished: true,
      };
    },

    async listNotices(query: PublicListQuery): Promise<PaginatedResult<PublicNotice>> {
      const nowCond = or(isNull(notices.expiresAt), gt(notices.expiresAt, sql`now()`));
      const conditions = [eq(notices.isPublished, true)];
      if (nowCond) conditions.push(nowCond);
      if (query.collegeSlug) {
        const scopeCond = or(eq(colleges.slug, query.collegeSlug), isNull(notices.collegeId));
        if (scopeCond) conditions.push(scopeCond);
      }
      if (query.search) {
        const pattern = `%${escapeLike(query.search)}%`;
        const searchCond = or(ilike(notices.title, pattern), ilike(notices.summary, pattern));
        if (searchCond) conditions.push(searchCond);
      }
      const whereClause = and(...conditions);

      const countRows = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(notices)
        .leftJoin(colleges, eq(notices.collegeId, colleges.id))
        .where(whereClause);
      const total = countRows[0]?.count ?? 0;

      const rows = await db
        .select({
          id: notices.id,
          collegeSlug: colleges.slug,
          title: notices.title,
          category: notices.category,
          publishedAt: notices.publishedAt,
          createdAt: notices.createdAt,
          summary: notices.summary,
          attachmentUrl: notices.attachmentUrl,
        })
        .from(notices)
        .leftJoin(colleges, eq(notices.collegeId, colleges.id))
        .where(whereClause)
        .orderBy(desc(sql`COALESCE(${notices.publishedAt}, ${notices.createdAt})`))
        .limit(query.limit)
        .offset((query.page - 1) * query.limit);

      return buildPage(
        rows.map((r) => ({
          id: r.id,
          collegeSlug: r.collegeSlug ?? "group",
          title: r.title,
          category: r.category,
          publishedAtIso: (r.publishedAt ?? r.createdAt).toISOString(),
          summary: r.summary,
          attachmentUrl: r.attachmentUrl,
          isPublished: true,
        })),
        total,
        query.page,
        query.limit,
      );
    },

    async listEvents(query: PublicEventsQuery): Promise<PaginatedResult<PublicEvent>> {
      const items: PublicEvent[] = [];

      if (query.kind === "all" || query.kind === "event") {
        const conds = [eq(events.isPublished, true)];
        if (query.collegeSlug) {
          const scopeCond = or(eq(colleges.slug, query.collegeSlug), isNull(events.collegeId));
          if (scopeCond) conds.push(scopeCond);
        }
        if (query.search) {
          const pattern = `%${escapeLike(query.search)}%`;
          const searchCond = or(ilike(events.title, pattern), ilike(events.summary, pattern));
          if (searchCond) conds.push(searchCond);
        }
        const rows = await db
          .select({
            id: events.id,
            collegeSlug: colleges.slug,
            title: events.title,
            eventDate: events.eventDate,
            summary: events.summary,
            imageUrl: events.imageUrl,
          })
          .from(events)
          .leftJoin(colleges, eq(events.collegeId, colleges.id))
          .where(and(...conds))
          .orderBy(desc(events.eventDate), desc(events.createdAt));

        for (const r of rows) {
          items.push({
            id: r.id,
            collegeSlug: r.collegeSlug ?? "group",
            title: r.title,
            kind: "event",
            eventDateIso: r.eventDate,
            summary: r.summary,
            imageUrl: r.imageUrl,
            isPublished: true,
          });
        }
      }

      if (query.kind === "all" || query.kind === "achievement") {
        const conds = [eq(achievements.isPublished, true)];
        if (query.collegeSlug) {
          const scopeCond = or(
            eq(colleges.slug, query.collegeSlug),
            isNull(achievements.collegeId),
          );
          if (scopeCond) conds.push(scopeCond);
        }
        if (query.search) {
          const pattern = `%${escapeLike(query.search)}%`;
          const searchCond = or(
            ilike(achievements.title, pattern),
            ilike(achievements.summary, pattern),
          );
          if (searchCond) conds.push(searchCond);
        }
        const rows = await db
          .select({
            id: achievements.id,
            collegeSlug: colleges.slug,
            title: achievements.title,
            achievedOn: achievements.achievedOn,
            summary: achievements.summary,
            imageUrl: achievements.imageUrl,
          })
          .from(achievements)
          .leftJoin(colleges, eq(achievements.collegeId, colleges.id))
          .where(and(...conds))
          .orderBy(desc(achievements.achievedOn), desc(achievements.createdAt));

        for (const r of rows) {
          items.push({
            id: r.id,
            collegeSlug: r.collegeSlug ?? "group",
            title: r.title,
            kind: "achievement",
            eventDateIso: r.achievedOn,
            summary: r.summary,
            imageUrl: r.imageUrl,
            isPublished: true,
          });
        }
      }

      items.sort((a, b) => (b.eventDateIso ?? "").localeCompare(a.eventDateIso ?? ""));
      const total = items.length;
      const start = (query.page - 1) * query.limit;
      return buildPage(items.slice(start, start + query.limit), total, query.page, query.limit);
    },

    async listFaculty(query: PublicFacultyFilterQuery): Promise<PaginatedResult<PublicFacultyMember>> {
      const filters = [sql`1 = 1`];
      if (query.collegeSlug) {
        filters.push(sql`p.college_slug = ${query.collegeSlug}`);
      }
      if (query.search) {
        const pattern = `%${escapeLike(query.search)}%`;
        filters.push(
          sql`(p.full_name ILIKE ${pattern} OR p.designation ILIKE ${pattern} OR COALESCE(p.department_name, '') ILIKE ${pattern} OR COALESCE(p.qualification, '') ILIKE ${pattern})`,
        );
      }
      if (query.courseId) {
        filters.push(
          sql`EXISTS (
            SELECT 1 FROM public.faculty_course_assignments fca
            WHERE fca.faculty_id = p.id
              AND fca.is_active = true
              AND fca.course_id = ${query.courseId}::uuid
          )`,
        );
      }
      if (query.academicYearId) {
        filters.push(
          sql`EXISTS (
            SELECT 1 FROM public.faculty_course_assignments fca
            WHERE fca.faculty_id = p.id
              AND fca.is_active = true
              AND fca.academic_year_id = ${query.academicYearId}::uuid
          )`,
        );
      }
      if (query.subjectId) {
        filters.push(
          sql`EXISTS (
            SELECT 1 FROM public.faculty_course_assignments fca
            WHERE fca.faculty_id = p.id
              AND fca.is_active = true
              AND fca.subject_id = ${query.subjectId}::uuid
          )`,
        );
      }
      const whereSql = sql.join(filters, sql` AND `);

      // Queries the hardened public_faculty_profiles view — never selects employee_code/user_id/phone/email
      const countRes = await db.execute<{ count: number }>(
        sql`SELECT count(*)::int AS count FROM public.public_faculty_profiles p WHERE ${whereSql}`,
      );
      const total = Number(countRes.rows[0]?.count ?? 0);

      const offset = (query.page - 1) * query.limit;
      const res = await db.execute<{
        id: string;
        college_slug: CollegeSlug;
        full_name: string;
        designation: string;
        department_name: string | null;
        qualification: string | null;
        photo_url: string | null;
        gender: string | null;
        teaching_experience_years: number | null;
        experience_summary: string | null;
      }>(
        sql`SELECT
              p.id, p.college_slug, p.full_name, p.designation, p.department_name,
              p.qualification, p.photo_url, p.gender, p.teaching_experience_years, p.experience_summary
            FROM public.public_faculty_profiles p
            WHERE ${whereSql}
            ORDER BY p.full_name ASC
            LIMIT ${query.limit} OFFSET ${offset}`,
      );

      const facultyIds = res.rows.map((r) => r.id);
      const coursesByFaculty = new Map<string, Array<{ id: string; title: string }>>();
      const yearsByFaculty = new Map<string, Array<{ id: string; label: string }>>();
      const subjectsByFaculty = new Map<string, Array<{ id: string; title: string; code: string }>>();
      const ctByFaculty = new Map<string, Array<{ className: string; sectionLabel: string }>>();

      if (facultyIds.length > 0) {
        const idList = sql.join(
          facultyIds.map((id) => sql`${id}::uuid`),
          sql`, `,
        );
        const fcaRes = await db.execute<{
          faculty_id: string;
          course_id: string;
          course_title: string;
          academic_year_id: string;
          academic_year_label: string;
          subject_id: string | null;
          subject_title: string | null;
          subject_code: string | null;
        }>(sql`
          SELECT
            fca.faculty_id,
            cr.id AS course_id,
            cr.title AS course_title,
            ay.id AS academic_year_id,
            ay.label AS academic_year_label,
            sub.id AS subject_id,
            sub.title AS subject_title,
            sub.code AS subject_code
          FROM public.faculty_course_assignments fca
          INNER JOIN public.courses cr ON cr.id = fca.course_id
          INNER JOIN public.academic_years ay ON ay.id = fca.academic_year_id
          LEFT JOIN public.subjects sub ON sub.id = fca.subject_id
          WHERE fca.is_active = true
            AND fca.faculty_id IN (${idList})
        `);

        for (const row of fcaRes.rows) {
          const cList = coursesByFaculty.get(row.faculty_id) ?? [];
          if (!cList.some((c) => c.id === row.course_id)) {
            cList.push({ id: row.course_id, title: row.course_title });
            coursesByFaculty.set(row.faculty_id, cList);
          }
          const yList = yearsByFaculty.get(row.faculty_id) ?? [];
          if (!yList.some((y) => y.id === row.academic_year_id)) {
            yList.push({ id: row.academic_year_id, label: row.academic_year_label });
            yearsByFaculty.set(row.faculty_id, yList);
          }
          if (row.subject_id && row.subject_title && row.subject_code) {
            const sList = subjectsByFaculty.get(row.faculty_id) ?? [];
            if (!sList.some((s) => s.id === row.subject_id)) {
              sList.push({ id: row.subject_id, title: row.subject_title, code: row.subject_code });
              subjectsByFaculty.set(row.faculty_id, sList);
            }
          }
        }

        const ctRes = await db.execute<{
          faculty_id: string;
          class_name: string;
          section_label: string;
        }>(sql`
          SELECT cta.faculty_id, cl.name AS class_name, sec.label AS section_label
          FROM public.class_teacher_assignments cta
          INNER JOIN public.classes cl ON cl.id = cta.class_id
          INNER JOIN public.sections sec ON sec.id = cta.section_id
          WHERE cta.is_active = true
            AND cta.faculty_id IN (${idList})
        `);
        for (const row of ctRes.rows) {
          const list = ctByFaculty.get(row.faculty_id) ?? [];
          list.push({ className: row.class_name, sectionLabel: row.section_label });
          ctByFaculty.set(row.faculty_id, list);
        }
      }

      const items: PublicFacultyMember[] = res.rows.map((r) => ({
        id: r.id,
        collegeSlug: r.college_slug,
        fullName: r.full_name,
        designation: r.designation,
        department: r.department_name,
        qualification: r.qualification,
        gender: r.gender,
        teachingExperienceYears: r.teaching_experience_years,
        experienceSummary: r.experience_summary,
        photoUrl: r.photo_url,
        courses: coursesByFaculty.get(r.id) ?? [],
        academicYears: yearsByFaculty.get(r.id) ?? [],
        subjects: subjectsByFaculty.get(r.id) ?? [],
        classTeacherSections: ctByFaculty.get(r.id) ?? [],
        isPublished: true,
      }));

      return buildPage(items, total, query.page, query.limit);
    },

    async listPublicFacultyFilterOptions(collegeSlug?: CollegeSlug) {
      const colFilter = collegeSlug ? sql`AND c.slug = ${collegeSlug}::public.college_slug` : sql``;
      const courseRes = await db.execute<{ id: string; title: string; college_slug: CollegeSlug }>(sql`
        SELECT DISTINCT cr.id, cr.title, c.slug AS college_slug
        FROM public.courses cr
        INNER JOIN public.colleges c ON c.id = cr.college_id
        WHERE cr.is_published = true AND c.is_published = true ${colFilter}
        ORDER BY cr.title ASC
      `);
      const yearRes = await db.execute<{ id: string; label: string }>(sql`
        SELECT id, label FROM public.academic_years ORDER BY label DESC
      `);
      const subRes = await db.execute<{ id: string; title: string; code: string; course_id: string }>(sql`
        SELECT DISTINCT s.id, s.title, s.code, s.course_id
        FROM public.subjects s
        INNER JOIN public.courses cr ON cr.id = s.course_id
        INNER JOIN public.colleges c ON c.id = cr.college_id
        WHERE cr.is_published = true AND c.is_published = true ${colFilter}
        ORDER BY s.title ASC
      `);
      return {
        courses: courseRes.rows.map((r) => ({ id: r.id, title: r.title, collegeSlug: r.college_slug })),
        academicYears: yearRes.rows.map((r) => ({ id: r.id, label: r.label })),
        subjects: subRes.rows.map((r) => ({ id: r.id, title: r.title, code: r.code, courseId: r.course_id })),
      };
    },

    async createAdmissionEnquiry(
      input: PublicEnquiryCreateInput,
      ctx: CreateEnquiryContext,
    ): Promise<CreateEnquiryOutcome> {
      const collegeRows = await db
        .select({ id: colleges.id })
        .from(colleges)
        .where(and(eq(colleges.slug, input.collegeSlug), eq(colleges.isPublished, true)))
        .limit(1);
      const college = collegeRows[0];
      if (!college) {
        return { ok: false, reason: "COLLEGE_NOT_FOUND" };
      }

      let preferredCourseId: string | null = null;
      const programInterest = normalizeOptional(input.programInterest);
      if (programInterest) {
        const matched = await db
          .select({ id: courses.id })
          .from(courses)
          .where(
            and(
              eq(courses.collegeId, college.id),
              eq(courses.isPublished, true),
              or(eq(courses.slug, programInterest), ilike(courses.title, programInterest)),
            ),
          )
          .limit(1);
        preferredCourseId = matched[0]?.id ?? null;
      }

      const referenceCode = generateReferenceCode();
      const inserted = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(admissionEnquiries)
          .values({
            referenceCode,
            collegeId: college.id,
            preferredCourseId,
            preferredCourseText: programInterest,
            applicantName: input.fullName.trim(),
            mobileNumber: input.phone.trim(),
            email: normalizeOptional(input.email),
            qualification: normalizeOptional(input.qualification),
            message: normalizeOptional(input.message),
            consentAccepted: true,
            status: "new",
            source: input.source,
            requestId: ctx.requestId,
          })
          .returning({
            id: admissionEnquiries.id,
            referenceCode: admissionEnquiries.referenceCode,
            status: admissionEnquiries.status,
            createdAt: admissionEnquiries.createdAt,
          });

        if (!row) {
          throw new Error("Admission enquiry insert returned no row.");
        }

        // Write non-PII audit entry atomically (never log phone/email/message in audit metadata)
        await tx.insert(auditLogs).values({
          requestId: ctx.requestId,
          actorUserId: null,
          actorRole: null,
          collegeId: college.id,
          action: "public.enquiry.created",
          entityType: "admission_enquiries",
          entityId: row.id,
          previousState: null,
          newState: {
            referenceCode: row.referenceCode,
            collegeSlug: input.collegeSlug,
            status: row.status,
            source: input.source,
            consentAccepted: true,
          },
          ipAddress: ctx.ipAddress ?? null,
          userAgent: ctx.userAgent ? ctx.userAgent.slice(0, 300) : null,
        });

        return row;
      });

      return {
        ok: true,
        data: {
          id: inserted.id,
          referenceCode: inserted.referenceCode,
          status: inserted.status,
          persisted: true,
          receivedAtIso: inserted.createdAt.toISOString(),
        },
      };
    },
  };
}
