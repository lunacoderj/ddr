import { and, asc, desc, eq, gt, ilike, isNull, or, sql } from "drizzle-orm";
import type {
  CollegeSlug,
  PublicCollege,
  PublicCourse,
  PublicEnquiryCreateInput,
  PublicEnquiryCreateResponse,
  PublicEvent,
  PublicEventsQuery,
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
  listFaculty(query: PublicListQuery): Promise<PaginatedResult<PublicFacultyMember>>;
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

    async listFaculty(query: PublicListQuery): Promise<PaginatedResult<PublicFacultyMember>> {
      const filters = [sql`1 = 1`];
      if (query.collegeSlug) {
        filters.push(sql`college_slug = ${query.collegeSlug}`);
      }
      if (query.search) {
        const pattern = `%${escapeLike(query.search)}%`;
        filters.push(sql`(full_name ILIKE ${pattern} OR designation ILIKE ${pattern})`);
      }
      const whereSql = sql.join(filters, sql` AND `);

      // Queries the hardened public_faculty_profiles view — never selects employee_code/user_id/phone/email
      const countRes = await db.execute<{ count: number }>(
        sql`SELECT count(*)::int AS count FROM public.public_faculty_profiles WHERE ${whereSql}`,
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
      }>(
        sql`SELECT id, college_slug, full_name, designation, department_name, qualification, photo_url
            FROM public.public_faculty_profiles
            WHERE ${whereSql}
            ORDER BY full_name ASC
            LIMIT ${query.limit} OFFSET ${offset}`,
      );

      const items: PublicFacultyMember[] = res.rows.map((r) => ({
        id: r.id,
        collegeSlug: r.college_slug,
        fullName: r.full_name,
        designation: r.designation,
        department: r.department_name,
        qualification: r.qualification,
        photoUrl: r.photo_url,
        isPublished: true,
      }));

      return buildPage(items, total, query.page, query.limit);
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
