import { and, asc, desc, eq, ilike, ne, or, sql } from "drizzle-orm";
import type {
  AcademicCollegeRecord,
  AcademicProgramRecord,
  AcademicYearListQuery,
  AcademicYearRecord,
  AuthSessionUser,
  ClassListQuery,
  ClassRecord,
  CollegeSlug,
  CourseListQuery,
  CourseRecord,
  CreateAcademicProgramInput,
  CreateAcademicYearInput,
  CreateClassInput,
  CreateCourseInput,
  CreateDepartmentInput,
  CreateSectionInput,
  CreateSemesterInput,
  CreateSubjectInput,
  CreateSyllabusDocumentInput,
  DepartmentListQuery,
  DepartmentRecord,
  ProgramListQuery,
  SectionListQuery,
  SectionRecord,
  SemesterListQuery,
  SemesterRecord,
  SubjectListQuery,
  SubjectRecord,
  SyllabusDocumentRecord,
  SyllabusListQuery,
  UpdateAcademicProgramInput,
  UpdateAcademicYearInput,
  UpdateClassInput,
  UpdateCollegeInput,
  UpdateCourseInput,
  UpdateDepartmentInput,
  UpdateSectionInput,
  UpdateSemesterInput,
  UpdateSubjectInput,
  UpdateSyllabusDocumentInput,
} from "@ddr/contracts";
import type { DdrDatabase } from "../client.ts";
import {
  academicPrograms,
  academicYears,
  auditLogs,
  classes,
  colleges,
  courses,
  departments,
  facultyProfiles,
  sections,
  semesters,
  studentAdmissions,
  studentEnrollments,
  subjects,
  syllabusDocuments,
} from "../schema/index.ts";
import type { PaginatedResult } from "./public-repository.ts";
import type { RequestMeta } from "./auth-repository.ts";

/**
 * Typed domain errors thrown by AcademicRepository and cleanly normalized by
 * `apps/api/src/services/database.ts` `mapDatabaseError()`.
 */
export class AcademicDomainError extends Error {
  readonly code:
    | "NOT_FOUND"
    | "CONFLICT"
    | "CROSS_COLLEGE_MISMATCH"
    | "INVALID_RELATION"
    | "HAS_DEPENDENTS"
    | "INVALID_DATE_RANGE";

  constructor(code: AcademicDomainError["code"], message: string) {
    super(message);
    this.name = "AcademicDomainError";
    this.code = code;
  }
}

export interface AcademicRepository {
  // Colleges (metadata/publish only — no create/delete duplicates)
  listColleges(): Promise<AcademicCollegeRecord[]>;
  updateCollege(
    slug: CollegeSlug,
    input: UpdateCollegeInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<AcademicCollegeRecord>;

  // Departments
  listDepartments(query: DepartmentListQuery): Promise<PaginatedResult<DepartmentRecord>>;
  createDepartment(
    input: CreateDepartmentInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<DepartmentRecord>;
  updateDepartment(
    id: string,
    input: UpdateDepartmentInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<DepartmentRecord>;
  deleteDepartment(id: string, actor: AuthSessionUser, meta: RequestMeta): Promise<void>;

  // Academic Programs
  listPrograms(query: ProgramListQuery): Promise<PaginatedResult<AcademicProgramRecord>>;
  createProgram(
    input: CreateAcademicProgramInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<AcademicProgramRecord>;
  updateProgram(
    id: string,
    input: UpdateAcademicProgramInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<AcademicProgramRecord>;
  deleteProgram(id: string, actor: AuthSessionUser, meta: RequestMeta): Promise<void>;

  // Courses
  listCourses(query: CourseListQuery): Promise<PaginatedResult<CourseRecord>>;
  createCourse(
    input: CreateCourseInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<CourseRecord>;
  updateCourse(
    id: string,
    input: UpdateCourseInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<CourseRecord>;
  deleteCourse(id: string, actor: AuthSessionUser, meta: RequestMeta): Promise<void>;

  // Academic Years
  listAcademicYears(query: AcademicYearListQuery): Promise<PaginatedResult<AcademicYearRecord>>;
  createAcademicYear(
    input: CreateAcademicYearInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<AcademicYearRecord>;
  updateAcademicYear(
    id: string,
    input: UpdateAcademicYearInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<AcademicYearRecord>;
  setCurrentAcademicYear(
    id: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<AcademicYearRecord>;
  deleteAcademicYear(id: string, actor: AuthSessionUser, meta: RequestMeta): Promise<void>;

  // Semesters
  listSemesters(query: SemesterListQuery): Promise<PaginatedResult<SemesterRecord>>;
  createSemester(
    input: CreateSemesterInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<SemesterRecord>;
  updateSemester(
    id: string,
    input: UpdateSemesterInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<SemesterRecord>;
  deleteSemester(id: string, actor: AuthSessionUser, meta: RequestMeta): Promise<void>;

  // Subjects
  listSubjects(query: SubjectListQuery): Promise<PaginatedResult<SubjectRecord>>;
  createSubject(
    input: CreateSubjectInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<SubjectRecord>;
  updateSubject(
    id: string,
    input: UpdateSubjectInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<SubjectRecord>;
  deleteSubject(id: string, actor: AuthSessionUser, meta: RequestMeta): Promise<void>;

  // Classes
  listClasses(query: ClassListQuery): Promise<PaginatedResult<ClassRecord>>;
  createClass(
    input: CreateClassInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<ClassRecord>;
  updateClass(
    id: string,
    input: UpdateClassInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<ClassRecord>;
  deleteClass(id: string, actor: AuthSessionUser, meta: RequestMeta): Promise<void>;

  // Sections
  listSections(query: SectionListQuery): Promise<PaginatedResult<SectionRecord>>;
  createSection(
    input: CreateSectionInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<SectionRecord>;
  updateSection(
    id: string,
    input: UpdateSectionInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<SectionRecord>;
  deleteSection(id: string, actor: AuthSessionUser, meta: RequestMeta): Promise<void>;

  // Syllabus Documents (metadata & storage key boundary only)
  listSyllabusDocuments(query: SyllabusListQuery): Promise<PaginatedResult<SyllabusDocumentRecord>>;
  createSyllabusDocument(
    input: CreateSyllabusDocumentInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<SyllabusDocumentRecord>;
  updateSyllabusDocument(
    id: string,
    input: UpdateSyllabusDocumentInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<SyllabusDocumentRecord>;
  deleteSyllabusDocument(id: string, actor: AuthSessionUser, meta: RequestMeta): Promise<void>;
}

function escapeLike(input: string): string {
  return input.replace(/[%_\\]/g, "\\$&");
}

function buildPage<T>(items: T[], total: number, page: number, limit: number): PaginatedResult<T> {
  return { items, total, page, limit, hasMore: page * limit < total };
}

type DbOrTx = DdrDatabase | Parameters<Parameters<DdrDatabase["transaction"]>[0]>[0];

async function writeAcademicAudit(
  tx: DbOrTx,
  meta: RequestMeta,
  actor: AuthSessionUser,
  collegeId: string | null,
  action: string,
  entityType: string,
  entityId: string,
  previousState: Record<string, unknown> | null,
  newState: Record<string, unknown> | null,
) {
  await tx.insert(auditLogs).values({
    requestId: meta.requestId,
    actorUserId: actor.userId,
    actorRole: actor.primaryRole,
    collegeId,
    action,
    entityType,
    entityId,
    previousState,
    newState,
    ipAddress: meta.ipAddress ?? null,
    userAgent: meta.userAgent ? meta.userAgent.slice(0, 300) : null,
  });
}

async function resolveCollegeBySlug(tx: DbOrTx, slug: CollegeSlug) {
  const [row] = await tx.select().from(colleges).where(eq(colleges.slug, slug)).limit(1);
  if (!row) throw new AcademicDomainError("NOT_FOUND", "Selected college was not found.");
  return row;
}

export function createDrizzleAcademicRepository(rawDb: unknown): AcademicRepository {
  const db = rawDb as DdrDatabase;

  return {
    // ------------------------------------------------------------------------
    // Colleges
    // ------------------------------------------------------------------------
    async listColleges() {
      const res = await db.execute<{
        id: string;
        slug: CollegeSlug;
        code: string;
        name: string;
        short_name: string;
        affiliation_text: string | null;
        overview: string | null;
        established_year: number | null;
        is_published: boolean;
        departments_count: number;
        courses_count: number;
        updated_at: string | Date;
      }>(sql`
        SELECT
          c.id,
          c.slug::text AS slug,
          c.code,
          c.name,
          c.short_name,
          c.affiliation_text,
          c.overview,
          c.established_year,
          c.is_published,
          (SELECT count(*)::int FROM public.departments d WHERE d.college_id = c.id) AS departments_count,
          (SELECT count(*)::int FROM public.courses co WHERE co.college_id = c.id) AS courses_count,
          c.updated_at
        FROM public.colleges c
        ORDER BY c.name ASC
      `);
      return res.rows.map((r) => ({
        id: r.id,
        slug: r.slug,
        code: r.code,
        name: r.name,
        shortName: r.short_name,
        affiliationText: r.affiliation_text,
        overview: r.overview,
        establishedYear: r.established_year,
        isPublished: r.is_published,
        departmentsCount: Number(r.departments_count ?? 0),
        coursesCount: Number(r.courses_count ?? 0),
        updatedAtIso: new Date(r.updated_at).toISOString(),
      }));
    },

    async updateCollege(slug, input, actor, meta) {
      return db.transaction(async (tx) => {
        const existing = await resolveCollegeBySlug(tx, slug);
        const [updated] = await tx
          .update(colleges)
          .set({
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.shortName !== undefined ? { shortName: input.shortName } : {}),
            ...(input.affiliationText !== undefined ? { affiliationText: input.affiliationText } : {}),
            ...(input.overview !== undefined ? { overview: input.overview } : {}),
            ...(input.establishedYear !== undefined ? { establishedYear: input.establishedYear } : {}),
            ...(input.isPublished !== undefined ? { isPublished: input.isPublished } : {}),
          })
          .where(eq(colleges.id, existing.id))
          .returning();
        if (!updated) throw new AcademicDomainError("NOT_FOUND", "College not found.");

        await writeAcademicAudit(
          tx,
          meta,
          actor,
          existing.id,
          "academic.college.updated",
          "colleges",
          existing.id,
          { name: existing.name, isPublished: existing.isPublished },
          { name: updated.name, isPublished: updated.isPublished },
        );

        const [deptCnt] = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(departments)
          .where(eq(departments.collegeId, existing.id));
        const [courseCnt] = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(courses)
          .where(eq(courses.collegeId, existing.id));

        return {
          id: updated.id,
          slug: updated.slug,
          code: updated.code,
          name: updated.name,
          shortName: updated.shortName,
          affiliationText: updated.affiliationText,
          overview: updated.overview,
          establishedYear: updated.establishedYear,
          isPublished: updated.isPublished,
          departmentsCount: deptCnt?.count ?? 0,
          coursesCount: courseCnt?.count ?? 0,
          updatedAtIso: updated.updatedAt.toISOString(),
        };
      });
    },

    // ------------------------------------------------------------------------
    // Departments
    // ------------------------------------------------------------------------
    async listDepartments(query) {
      const conds = [];
      if (query.collegeSlug) conds.push(eq(colleges.slug, query.collegeSlug));
      if (query.isActive !== undefined) conds.push(eq(departments.isActive, query.isActive));
      if (query.search) {
        const pattern = `%${escapeLike(query.search)}%`;
        conds.push(or(ilike(departments.name, pattern), ilike(departments.code, pattern)));
      }
      const whereClause = conds.length > 0 ? and(...conds) : undefined;

      const [countRow] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(departments)
        .innerJoin(colleges, eq(departments.collegeId, colleges.id))
        .where(whereClause);

      const rows = await db
        .select({
          id: departments.id,
          collegeId: departments.collegeId,
          collegeSlug: colleges.slug,
          collegeName: colleges.name,
          code: departments.code,
          name: departments.name,
          description: departments.description,
          isActive: departments.isActive,
          createdAt: departments.createdAt,
          updatedAt: departments.updatedAt,
        })
        .from(departments)
        .innerJoin(colleges, eq(departments.collegeId, colleges.id))
        .where(whereClause)
        .orderBy(query.sortOrder === "desc" ? desc(departments.name) : asc(departments.name))
        .limit(query.limit)
        .offset((query.page - 1) * query.limit);

      return buildPage(
        rows.map((r) => ({
          id: r.id,
          collegeId: r.collegeId,
          collegeSlug: r.collegeSlug,
          collegeName: r.collegeName,
          code: r.code,
          name: r.name,
          description: r.description,
          isActive: r.isActive,
          createdAtIso: r.createdAt.toISOString(),
          updatedAtIso: r.updatedAt.toISOString(),
        })),
        countRow?.count ?? 0,
        query.page,
        query.limit,
      );
    },

    async createDepartment(input, actor, meta) {
      return db.transaction(async (tx) => {
        const college = await resolveCollegeBySlug(tx, input.collegeSlug);
        const [dupName] = await tx
          .select({ id: departments.id })
          .from(departments)
          .where(and(eq(departments.collegeId, college.id), ilike(departments.name, input.name)))
          .limit(1);
        if (dupName) {
          throw new AcademicDomainError(
            "CONFLICT",
            "A department with this name already exists in the selected college.",
          );
        }

        const [created] = await tx
          .insert(departments)
          .values({
            collegeId: college.id,
            code: input.code.toUpperCase(),
            name: input.name,
            description: input.description ?? null,
            isActive: input.isActive,
          })
          .returning();

        await writeAcademicAudit(
          tx,
          meta,
          actor,
          college.id,
          "academic.department.created",
          "departments",
          created!.id,
          null,
          { code: created!.code, name: created!.name, collegeSlug: college.slug },
        );

        return {
          id: created!.id,
          collegeId: created!.collegeId,
          collegeSlug: college.slug,
          collegeName: college.name,
          code: created!.code,
          name: created!.name,
          description: created!.description,
          isActive: created!.isActive,
          createdAtIso: created!.createdAt.toISOString(),
          updatedAtIso: created!.updatedAt.toISOString(),
        };
      });
    },

    async updateDepartment(id, input, actor, meta) {
      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(departments)
          .where(eq(departments.id, id))
          .limit(1);
        if (!existing) throw new AcademicDomainError("NOT_FOUND", "Department not found.");

        if (input.name && input.name.toLowerCase() !== existing.name.toLowerCase()) {
          const [dupName] = await tx
            .select({ id: departments.id })
            .from(departments)
            .where(
              and(
                eq(departments.collegeId, existing.collegeId),
                ilike(departments.name, input.name),
                ne(departments.id, id),
              ),
            )
            .limit(1);
          if (dupName) {
            throw new AcademicDomainError(
              "CONFLICT",
              "Another department with this name already exists in this college.",
            );
          }
        }

        const [updated] = await tx
          .update(departments)
          .set({
            ...(input.code !== undefined ? { code: input.code.toUpperCase() } : {}),
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.description !== undefined ? { description: input.description } : {}),
            ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          })
          .where(eq(departments.id, id))
          .returning();

        const [college] = await tx
          .select({ slug: colleges.slug, name: colleges.name })
          .from(colleges)
          .where(eq(colleges.id, existing.collegeId))
          .limit(1);

        await writeAcademicAudit(
          tx,
          meta,
          actor,
          existing.collegeId,
          "academic.department.updated",
          "departments",
          id,
          { code: existing.code, name: existing.name, isActive: existing.isActive },
          { code: updated!.code, name: updated!.name, isActive: updated!.isActive },
        );

        return {
          id: updated!.id,
          collegeId: updated!.collegeId,
          collegeSlug: college!.slug,
          collegeName: college!.name,
          code: updated!.code,
          name: updated!.name,
          description: updated!.description,
          isActive: updated!.isActive,
          createdAtIso: updated!.createdAt.toISOString(),
          updatedAtIso: updated!.updatedAt.toISOString(),
        };
      });
    },

    async deleteDepartment(id, actor, meta) {
      await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(departments).where(eq(departments.id, id)).limit(1);
        if (!existing) throw new AcademicDomainError("NOT_FOUND", "Department not found.");

        const [progCnt] = await tx.select({ c: sql<number>`count(*)::int` }).from(academicPrograms).where(eq(academicPrograms.departmentId, id));
        const [courseCnt] = await tx.select({ c: sql<number>`count(*)::int` }).from(courses).where(eq(courses.departmentId, id));
        const [facCnt] = await tx.select({ c: sql<number>`count(*)::int` }).from(facultyProfiles).where(eq(facultyProfiles.departmentId, id));
        const totalDeps = (progCnt?.c ?? 0) + (courseCnt?.c ?? 0) + (facCnt?.c ?? 0);
        if (totalDeps > 0) {
          throw new AcademicDomainError(
            "HAS_DEPENDENTS",
            `Cannot delete department: ${totalDeps} dependent program, course, or faculty record(s) reference it. Deactivate it instead.`,
          );
        }

        await tx.delete(departments).where(eq(departments.id, id));
        await writeAcademicAudit(tx, meta, actor, existing.collegeId, "academic.department.deleted", "departments", id, { code: existing.code, name: existing.name }, null);
      });
    },

    // ------------------------------------------------------------------------
    // Academic Programs
    // ------------------------------------------------------------------------
    async listPrograms(query) {
      const conds = [];
      if (query.collegeSlug) conds.push(eq(colleges.slug, query.collegeSlug));
      if (query.departmentId) conds.push(eq(academicPrograms.departmentId, query.departmentId));
      if (query.isPublished !== undefined) conds.push(eq(academicPrograms.isPublished, query.isPublished));
      if (query.search) {
        const pattern = `%${escapeLike(query.search)}%`;
        conds.push(or(ilike(academicPrograms.name, pattern), ilike(academicPrograms.code, pattern)));
      }
      const whereClause = conds.length > 0 ? and(...conds) : undefined;

      const [countRow] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(academicPrograms)
        .innerJoin(colleges, eq(academicPrograms.collegeId, colleges.id))
        .where(whereClause);

      const rows = await db
        .select({
          id: academicPrograms.id,
          collegeId: academicPrograms.collegeId,
          collegeSlug: colleges.slug,
          departmentId: academicPrograms.departmentId,
          departmentName: departments.name,
          code: academicPrograms.code,
          name: academicPrograms.name,
          level: academicPrograms.level,
          isPublished: academicPrograms.isPublished,
          createdAt: academicPrograms.createdAt,
          updatedAt: academicPrograms.updatedAt,
        })
        .from(academicPrograms)
        .innerJoin(colleges, eq(academicPrograms.collegeId, colleges.id))
        .leftJoin(departments, eq(academicPrograms.departmentId, departments.id))
        .where(whereClause)
        .orderBy(query.sortOrder === "desc" ? desc(academicPrograms.name) : asc(academicPrograms.name))
        .limit(query.limit)
        .offset((query.page - 1) * query.limit);

      return buildPage(
        rows.map((r) => ({
          id: r.id,
          collegeId: r.collegeId,
          collegeSlug: r.collegeSlug,
          departmentId: r.departmentId,
          departmentName: r.departmentName,
          code: r.code,
          name: r.name,
          level: r.level,
          isPublished: r.isPublished,
          createdAtIso: r.createdAt.toISOString(),
          updatedAtIso: r.updatedAt.toISOString(),
        })),
        countRow?.count ?? 0,
        query.page,
        query.limit,
      );
    },

    async createProgram(input, actor, meta) {
      return db.transaction(async (tx) => {
        const college = await resolveCollegeBySlug(tx, input.collegeSlug);
        let departmentName: string | null = null;
        if (input.departmentId) {
          const [dept] = await tx.select().from(departments).where(eq(departments.id, input.departmentId)).limit(1);
          if (!dept) throw new AcademicDomainError("NOT_FOUND", "Selected department was not found.");
          if (dept.collegeId !== college.id) {
            throw new AcademicDomainError(
              "CROSS_COLLEGE_MISMATCH",
              "Selected department does not belong to the chosen college.",
            );
          }
          departmentName = dept.name;
        }

        const [created] = await tx
          .insert(academicPrograms)
          .values({
            collegeId: college.id,
            departmentId: input.departmentId ?? null,
            code: input.code.toUpperCase(),
            name: input.name,
            level: input.level ?? null,
            isPublished: input.isPublished,
          })
          .returning();

        await writeAcademicAudit(tx, meta, actor, college.id, "academic.program.created", "academic_programs", created!.id, null, { code: created!.code, name: created!.name });

        return {
          id: created!.id,
          collegeId: created!.collegeId,
          collegeSlug: college.slug,
          departmentId: created!.departmentId,
          departmentName,
          code: created!.code,
          name: created!.name,
          level: created!.level,
          isPublished: created!.isPublished,
          createdAtIso: created!.createdAt.toISOString(),
          updatedAtIso: created!.updatedAt.toISOString(),
        };
      });
    },

    async updateProgram(id, input, actor, meta) {
      return db.transaction(async (tx) => {
        const [existing] = await tx.select().from(academicPrograms).where(eq(academicPrograms.id, id)).limit(1);
        if (!existing) throw new AcademicDomainError("NOT_FOUND", "Academic program not found.");

        if (input.departmentId) {
          const [dept] = await tx.select().from(departments).where(eq(departments.id, input.departmentId)).limit(1);
          if (!dept) throw new AcademicDomainError("NOT_FOUND", "Selected department was not found.");
          if (dept.collegeId !== existing.collegeId) {
            throw new AcademicDomainError(
              "CROSS_COLLEGE_MISMATCH",
              "Selected department does not belong to the program's college.",
            );
          }
        }

        const [updated] = await tx
          .update(academicPrograms)
          .set({
            ...(input.departmentId !== undefined ? { departmentId: input.departmentId } : {}),
            ...(input.code !== undefined ? { code: input.code.toUpperCase() } : {}),
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.level !== undefined ? { level: input.level } : {}),
            ...(input.isPublished !== undefined ? { isPublished: input.isPublished } : {}),
          })
          .where(eq(academicPrograms.id, id))
          .returning();

        const [college] = await tx.select({ slug: colleges.slug }).from(colleges).where(eq(colleges.id, existing.collegeId)).limit(1);
        let departmentName: string | null = null;
        if (updated!.departmentId) {
          const [d] = await tx.select({ name: departments.name }).from(departments).where(eq(departments.id, updated!.departmentId)).limit(1);
          departmentName = d?.name ?? null;
        }

        await writeAcademicAudit(tx, meta, actor, existing.collegeId, "academic.program.updated", "academic_programs", id, { code: existing.code, isPublished: existing.isPublished }, { code: updated!.code, isPublished: updated!.isPublished });

        return {
          id: updated!.id,
          collegeId: updated!.collegeId,
          collegeSlug: college!.slug,
          departmentId: updated!.departmentId,
          departmentName,
          code: updated!.code,
          name: updated!.name,
          level: updated!.level,
          isPublished: updated!.isPublished,
          createdAtIso: updated!.createdAt.toISOString(),
          updatedAtIso: updated!.updatedAt.toISOString(),
        };
      });
    },

    async deleteProgram(id, actor, meta) {
      await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(academicPrograms).where(eq(academicPrograms.id, id)).limit(1);
        if (!existing) throw new AcademicDomainError("NOT_FOUND", "Academic program not found.");

        const [cnt] = await tx.select({ c: sql<number>`count(*)::int` }).from(courses).where(eq(courses.programId, id));
        if ((cnt?.c ?? 0) > 0) {
          throw new AcademicDomainError(
            "HAS_DEPENDENTS",
            `Cannot delete program: ${cnt!.c} course(s) reference this program. Unpublish it instead.`,
          );
        }

        await tx.delete(academicPrograms).where(eq(academicPrograms.id, id));
        await writeAcademicAudit(tx, meta, actor, existing.collegeId, "academic.program.deleted", "academic_programs", id, { code: existing.code, name: existing.name }, null);
      });
    },

    // ------------------------------------------------------------------------
    // Courses
    // ------------------------------------------------------------------------
    async listCourses(query) {
      const conds = [];
      if (query.collegeSlug) conds.push(eq(colleges.slug, query.collegeSlug));
      if (query.departmentId) conds.push(eq(courses.departmentId, query.departmentId));
      if (query.programId) conds.push(eq(courses.programId, query.programId));
      if (query.isPublished !== undefined) conds.push(eq(courses.isPublished, query.isPublished));
      if (query.search) {
        const pattern = `%${escapeLike(query.search)}%`;
        conds.push(or(ilike(courses.title, pattern), ilike(courses.code, pattern), ilike(courses.slug, pattern)));
      }
      const whereClause = conds.length > 0 ? and(...conds) : undefined;

      const [countRow] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(courses)
        .innerJoin(colleges, eq(courses.collegeId, colleges.id))
        .where(whereClause);

      const rows = await db
        .select({
          id: courses.id,
          collegeId: courses.collegeId,
          collegeSlug: colleges.slug,
          programId: courses.programId,
          programName: academicPrograms.name,
          departmentId: courses.departmentId,
          departmentName: departments.name,
          slug: courses.slug,
          code: courses.code,
          title: courses.title,
          level: courses.level,
          durationText: courses.durationText,
          intakeText: courses.intakeText,
          eligibilityText: courses.eligibilityText,
          summary: courses.summary,
          syllabusHighlights: courses.syllabusHighlights,
          isPublished: courses.isPublished,
          createdAt: courses.createdAt,
          updatedAt: courses.updatedAt,
        })
        .from(courses)
        .innerJoin(colleges, eq(courses.collegeId, colleges.id))
        .leftJoin(academicPrograms, eq(courses.programId, academicPrograms.id))
        .leftJoin(departments, eq(courses.departmentId, departments.id))
        .where(whereClause)
        .orderBy(query.sortOrder === "desc" ? desc(courses.title) : asc(courses.title))
        .limit(query.limit)
        .offset((query.page - 1) * query.limit);

      return buildPage(
        rows.map((r) => ({
          ...r,
          syllabusHighlights: Array.isArray(r.syllabusHighlights) ? r.syllabusHighlights : [],
          createdAtIso: r.createdAt.toISOString(),
          updatedAtIso: r.updatedAt.toISOString(),
        })),
        countRow?.count ?? 0,
        query.page,
        query.limit,
      );
    },

    async createCourse(input, actor, meta) {
      return db.transaction(async (tx) => {
        const college = await resolveCollegeBySlug(tx, input.collegeSlug);
        let departmentName: string | null = null;
        let programName: string | null = null;
        if (input.departmentId) {
          const [d] = await tx.select().from(departments).where(eq(departments.id, input.departmentId)).limit(1);
          if (!d) throw new AcademicDomainError("NOT_FOUND", "Selected department was not found.");
          if (d.collegeId !== college.id) {
            throw new AcademicDomainError("CROSS_COLLEGE_MISMATCH", "Department does not belong to the chosen college.");
          }
          departmentName = d.name;
        }
        if (input.programId) {
          const [p] = await tx.select().from(academicPrograms).where(eq(academicPrograms.id, input.programId)).limit(1);
          if (!p) throw new AcademicDomainError("NOT_FOUND", "Selected program was not found.");
          if (p.collegeId !== college.id) {
            throw new AcademicDomainError("CROSS_COLLEGE_MISMATCH", "Program does not belong to the chosen college.");
          }
          programName = p.name;
        }

        const [created] = await tx
          .insert(courses)
          .values({
            collegeId: college.id,
            programId: input.programId ?? null,
            departmentId: input.departmentId ?? null,
            slug: input.slug,
            code: input.code.toUpperCase(),
            title: input.title,
            level: input.level ?? null,
            durationText: input.durationText ?? null,
            intakeText: input.intakeText ?? null,
            eligibilityText: input.eligibilityText ?? null,
            summary: input.summary ?? null,
            syllabusHighlights: input.syllabusHighlights,
            isPublished: input.isPublished,
          })
          .returning();

        await writeAcademicAudit(tx, meta, actor, college.id, "academic.course.created", "courses", created!.id, null, { code: created!.code, slug: created!.slug });

        return {
          ...created!,
          collegeSlug: college.slug,
          programName,
          departmentName,
          syllabusHighlights: Array.isArray(created!.syllabusHighlights) ? created!.syllabusHighlights : [],
          createdAtIso: created!.createdAt.toISOString(),
          updatedAtIso: created!.updatedAt.toISOString(),
        };
      });
    },

    async updateCourse(id, input, actor, meta) {
      return db.transaction(async (tx) => {
        const [existing] = await tx.select().from(courses).where(eq(courses.id, id)).limit(1);
        if (!existing) throw new AcademicDomainError("NOT_FOUND", "Course not found.");

        if (input.departmentId) {
          const [d] = await tx.select().from(departments).where(eq(departments.id, input.departmentId)).limit(1);
          if (!d) throw new AcademicDomainError("NOT_FOUND", "Selected department was not found.");
          if (d.collegeId !== existing.collegeId) {
            throw new AcademicDomainError("CROSS_COLLEGE_MISMATCH", "Department does not belong to the course's college.");
          }
        }
        if (input.programId) {
          const [p] = await tx.select().from(academicPrograms).where(eq(academicPrograms.id, input.programId)).limit(1);
          if (!p) throw new AcademicDomainError("NOT_FOUND", "Selected program was not found.");
          if (p.collegeId !== existing.collegeId) {
            throw new AcademicDomainError("CROSS_COLLEGE_MISMATCH", "Program does not belong to the course's college.");
          }
        }

        const [updated] = await tx
          .update(courses)
          .set({
            ...(input.programId !== undefined ? { programId: input.programId } : {}),
            ...(input.departmentId !== undefined ? { departmentId: input.departmentId } : {}),
            ...(input.slug !== undefined ? { slug: input.slug } : {}),
            ...(input.code !== undefined ? { code: input.code.toUpperCase() } : {}),
            ...(input.title !== undefined ? { title: input.title } : {}),
            ...(input.level !== undefined ? { level: input.level } : {}),
            ...(input.durationText !== undefined ? { durationText: input.durationText } : {}),
            ...(input.intakeText !== undefined ? { intakeText: input.intakeText } : {}),
            ...(input.eligibilityText !== undefined ? { eligibilityText: input.eligibilityText } : {}),
            ...(input.summary !== undefined ? { summary: input.summary } : {}),
            ...(input.syllabusHighlights !== undefined ? { syllabusHighlights: input.syllabusHighlights } : {}),
            ...(input.isPublished !== undefined ? { isPublished: input.isPublished } : {}),
          })
          .where(eq(courses.id, id))
          .returning();

        const [colRow] = await tx.select({ slug: colleges.slug }).from(colleges).where(eq(colleges.id, existing.collegeId)).limit(1);
        const [deptRow] = updated!.departmentId
          ? await tx.select({ name: departments.name }).from(departments).where(eq(departments.id, updated!.departmentId)).limit(1)
          : [undefined];
        const [progRow] = updated!.programId
          ? await tx.select({ name: academicPrograms.name }).from(academicPrograms).where(eq(academicPrograms.id, updated!.programId)).limit(1)
          : [undefined];

        await writeAcademicAudit(tx, meta, actor, existing.collegeId, "academic.course.updated", "courses", id, { code: existing.code, isPublished: existing.isPublished }, { code: updated!.code, isPublished: updated!.isPublished });

        return {
          ...updated!,
          collegeSlug: colRow!.slug,
          programName: progRow?.name ?? null,
          departmentName: deptRow?.name ?? null,
          syllabusHighlights: Array.isArray(updated!.syllabusHighlights) ? updated!.syllabusHighlights : [],
          createdAtIso: updated!.createdAt.toISOString(),
          updatedAtIso: updated!.updatedAt.toISOString(),
        };
      });
    },

    async deleteCourse(id, actor, meta) {
      await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(courses).where(eq(courses.id, id)).limit(1);
        if (!existing) throw new AcademicDomainError("NOT_FOUND", "Course not found.");

        const [semCnt] = await tx.select({ c: sql<number>`count(*)::int` }).from(semesters).where(eq(semesters.courseId, id));
        const [subCnt] = await tx.select({ c: sql<number>`count(*)::int` }).from(subjects).where(eq(subjects.courseId, id));
        const [clsCnt] = await tx.select({ c: sql<number>`count(*)::int` }).from(classes).where(eq(classes.courseId, id));
        const [sylCnt] = await tx.select({ c: sql<number>`count(*)::int` }).from(syllabusDocuments).where(eq(syllabusDocuments.courseId, id));
        const [enrCnt] = await tx.select({ c: sql<number>`count(*)::int` }).from(studentEnrollments).where(eq(studentEnrollments.courseId, id));
        const [admCnt] = await tx.select({ c: sql<number>`count(*)::int` }).from(studentAdmissions).where(eq(studentAdmissions.courseId, id));
        const total = (semCnt?.c ?? 0) + (subCnt?.c ?? 0) + (clsCnt?.c ?? 0) + (sylCnt?.c ?? 0) + (enrCnt?.c ?? 0) + (admCnt?.c ?? 0);
        if (total > 0) {
          throw new AcademicDomainError(
            "HAS_DEPENDENTS",
            `Cannot delete course: ${total} dependent semester, subject, class, syllabus, or student record(s) exist. Unpublish it instead.`,
          );
        }

        await tx.delete(courses).where(eq(courses.id, id));
        await writeAcademicAudit(tx, meta, actor, existing.collegeId, "academic.course.deleted", "courses", id, { code: existing.code, slug: existing.slug }, null);
      });
    },

    // ------------------------------------------------------------------------
    // Academic Years (atomic single current year)
    // ------------------------------------------------------------------------
    async listAcademicYears(query) {
      const conds = [];
      if (query.isCurrent !== undefined) conds.push(eq(academicYears.isCurrent, query.isCurrent));
      if (query.search) conds.push(ilike(academicYears.label, `%${escapeLike(query.search)}%`));
      const whereClause = conds.length > 0 ? and(...conds) : undefined;

      const [countRow] = await db.select({ count: sql<number>`count(*)::int` }).from(academicYears).where(whereClause);
      const rows = await db
        .select()
        .from(academicYears)
        .where(whereClause)
        .orderBy(desc(academicYears.startsOn))
        .limit(query.limit)
        .offset((query.page - 1) * query.limit);

      return buildPage(
        rows.map((r) => ({
          id: r.id,
          label: r.label,
          startsOn: r.startsOn,
          endsOn: r.endsOn,
          isCurrent: r.isCurrent,
          createdAtIso: r.createdAt.toISOString(),
          updatedAtIso: r.updatedAt.toISOString(),
        })),
        countRow?.count ?? 0,
        query.page,
        query.limit,
      );
    },

    async createAcademicYear(input, actor, meta) {
      return db.transaction(async (tx) => {
        if (input.isCurrent) {
          await tx.update(academicYears).set({ isCurrent: false }).where(eq(academicYears.isCurrent, true));
        }
        const [created] = await tx
          .insert(academicYears)
          .values({
            label: input.label,
            startsOn: input.startsOn,
            endsOn: input.endsOn,
            isCurrent: input.isCurrent,
          })
          .returning();

        await writeAcademicAudit(tx, meta, actor, null, "academic.year.created", "academic_years", created!.id, null, { label: created!.label, isCurrent: created!.isCurrent });

        return {
          id: created!.id,
          label: created!.label,
          startsOn: created!.startsOn,
          endsOn: created!.endsOn,
          isCurrent: created!.isCurrent,
          createdAtIso: created!.createdAt.toISOString(),
          updatedAtIso: created!.updatedAt.toISOString(),
        };
      });
    },

    async updateAcademicYear(id, input, actor, meta) {
      return db.transaction(async (tx) => {
        const [existing] = await tx.select().from(academicYears).where(eq(academicYears.id, id)).limit(1);
        if (!existing) throw new AcademicDomainError("NOT_FOUND", "Academic year not found.");

        const nextStart = input.startsOn ?? existing.startsOn;
        const nextEnd = input.endsOn ?? existing.endsOn;
        if (nextEnd <= nextStart) {
          throw new AcademicDomainError("INVALID_DATE_RANGE", "End date must be after start date.");
        }

        if (input.isCurrent === true && !existing.isCurrent) {
          await tx.update(academicYears).set({ isCurrent: false }).where(eq(academicYears.isCurrent, true));
        }

        const [updated] = await tx
          .update(academicYears)
          .set({
            ...(input.label !== undefined ? { label: input.label } : {}),
            ...(input.startsOn !== undefined ? { startsOn: input.startsOn } : {}),
            ...(input.endsOn !== undefined ? { endsOn: input.endsOn } : {}),
            ...(input.isCurrent !== undefined ? { isCurrent: input.isCurrent } : {}),
          })
          .where(eq(academicYears.id, id))
          .returning();

        await writeAcademicAudit(tx, meta, actor, null, "academic.year.updated", "academic_years", id, { label: existing.label, isCurrent: existing.isCurrent }, { label: updated!.label, isCurrent: updated!.isCurrent });

        return {
          id: updated!.id,
          label: updated!.label,
          startsOn: updated!.startsOn,
          endsOn: updated!.endsOn,
          isCurrent: updated!.isCurrent,
          createdAtIso: updated!.createdAt.toISOString(),
          updatedAtIso: updated!.updatedAt.toISOString(),
        };
      });
    },

    async setCurrentAcademicYear(id, actor, meta) {
      return db.transaction(async (tx) => {
        const [existing] = await tx.select().from(academicYears).where(eq(academicYears.id, id)).limit(1);
        if (!existing) throw new AcademicDomainError("NOT_FOUND", "Academic year not found.");

        await tx.update(academicYears).set({ isCurrent: false }).where(eq(academicYears.isCurrent, true));
        const [updated] = await tx
          .update(academicYears)
          .set({ isCurrent: true })
          .where(eq(academicYears.id, id))
          .returning();

        await writeAcademicAudit(tx, meta, actor, null, "academic.year.set_current", "academic_years", id, { isCurrent: existing.isCurrent }, { label: updated!.label, isCurrent: true });

        return {
          id: updated!.id,
          label: updated!.label,
          startsOn: updated!.startsOn,
          endsOn: updated!.endsOn,
          isCurrent: updated!.isCurrent,
          createdAtIso: updated!.createdAt.toISOString(),
          updatedAtIso: updated!.updatedAt.toISOString(),
        };
      });
    },

    async deleteAcademicYear(id, actor, meta) {
      await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(academicYears).where(eq(academicYears.id, id)).limit(1);
        if (!existing) throw new AcademicDomainError("NOT_FOUND", "Academic year not found.");

        const [semCnt] = await tx.select({ c: sql<number>`count(*)::int` }).from(semesters).where(eq(semesters.academicYearId, id));
        const [clsCnt] = await tx.select({ c: sql<number>`count(*)::int` }).from(classes).where(eq(classes.academicYearId, id));
        const total = (semCnt?.c ?? 0) + (clsCnt?.c ?? 0);
        if (total > 0) {
          throw new AcademicDomainError("HAS_DEPENDENTS", `Cannot delete academic year: ${total} dependent semester or class record(s) reference it.`);
        }

        await tx.delete(academicYears).where(eq(academicYears.id, id));
        await writeAcademicAudit(tx, meta, actor, null, "academic.year.deleted", "academic_years", id, { label: existing.label }, null);
      });
    },

    // ------------------------------------------------------------------------
    // Semesters
    // ------------------------------------------------------------------------
    async listSemesters(query) {
      const conds = [];
      if (query.collegeSlug) conds.push(eq(colleges.slug, query.collegeSlug));
      if (query.academicYearId) conds.push(eq(semesters.academicYearId, query.academicYearId));
      if (query.courseId) conds.push(eq(semesters.courseId, query.courseId));
      if (query.search) conds.push(ilike(semesters.label, `%${escapeLike(query.search)}%`));
      const whereClause = conds.length > 0 ? and(...conds) : undefined;

      const [countRow] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(semesters)
        .innerJoin(courses, eq(semesters.courseId, courses.id))
        .innerJoin(colleges, eq(courses.collegeId, colleges.id))
        .where(whereClause);

      const rows = await db
        .select({
          id: semesters.id,
          academicYearId: semesters.academicYearId,
          academicYearLabel: academicYears.label,
          courseId: semesters.courseId,
          courseTitle: courses.title,
          collegeSlug: colleges.slug,
          semesterNumber: semesters.semesterNumber,
          label: semesters.label,
          startsOn: semesters.startsOn,
          endsOn: semesters.endsOn,
          createdAt: semesters.createdAt,
          updatedAt: semesters.updatedAt,
        })
        .from(semesters)
        .innerJoin(academicYears, eq(semesters.academicYearId, academicYears.id))
        .innerJoin(courses, eq(semesters.courseId, courses.id))
        .innerJoin(colleges, eq(courses.collegeId, colleges.id))
        .where(whereClause)
        .orderBy(desc(academicYears.startsOn), asc(courses.title), asc(semesters.semesterNumber))
        .limit(query.limit)
        .offset((query.page - 1) * query.limit);

      return buildPage(
        rows.map((r) => ({ ...r, createdAtIso: r.createdAt.toISOString(), updatedAtIso: r.updatedAt.toISOString() })),
        countRow?.count ?? 0,
        query.page,
        query.limit,
      );
    },

    async createSemester(input, actor, meta) {
      return db.transaction(async (tx) => {
        const [yr] = await tx.select().from(academicYears).where(eq(academicYears.id, input.academicYearId)).limit(1);
        if (!yr) throw new AcademicDomainError("NOT_FOUND", "Selected academic year was not found.");
        const [course] = await tx.select().from(courses).where(eq(courses.id, input.courseId)).limit(1);
        if (!course) throw new AcademicDomainError("NOT_FOUND", "Selected course was not found.");
        const [col] = await tx.select({ slug: colleges.slug }).from(colleges).where(eq(colleges.id, course.collegeId)).limit(1);

        const [created] = await tx
          .insert(semesters)
          .values({
            academicYearId: input.academicYearId,
            courseId: input.courseId,
            semesterNumber: input.semesterNumber,
            label: input.label,
            startsOn: input.startsOn ?? null,
            endsOn: input.endsOn ?? null,
          })
          .returning();

        await writeAcademicAudit(tx, meta, actor, course.collegeId, "academic.semester.created", "semesters", created!.id, null, { label: created!.label, semesterNumber: created!.semesterNumber });

        return {
          ...created!,
          academicYearLabel: yr.label,
          courseTitle: course.title,
          collegeSlug: col!.slug,
          createdAtIso: created!.createdAt.toISOString(),
          updatedAtIso: created!.updatedAt.toISOString(),
        };
      });
    },

    async updateSemester(id, input, actor, meta) {
      return db.transaction(async (tx) => {
        const [existing] = await tx.select().from(semesters).where(eq(semesters.id, id)).limit(1);
        if (!existing) throw new AcademicDomainError("NOT_FOUND", "Semester not found.");

        const nextStart = input.startsOn !== undefined ? input.startsOn : existing.startsOn;
        const nextEnd = input.endsOn !== undefined ? input.endsOn : existing.endsOn;
        if (nextStart && nextEnd && nextEnd <= nextStart) {
          throw new AcademicDomainError("INVALID_DATE_RANGE", "End date must be after start date.");
        }

        const [updated] = await tx
          .update(semesters)
          .set({
            ...(input.label !== undefined ? { label: input.label } : {}),
            ...(input.startsOn !== undefined ? { startsOn: input.startsOn } : {}),
            ...(input.endsOn !== undefined ? { endsOn: input.endsOn } : {}),
          })
          .where(eq(semesters.id, id))
          .returning();

        const [yr] = await tx.select({ label: academicYears.label }).from(academicYears).where(eq(academicYears.id, existing.academicYearId)).limit(1);
        const [course] = await tx.select({ title: courses.title, collegeId: courses.collegeId }).from(courses).where(eq(courses.id, existing.courseId)).limit(1);
        const [col] = await tx.select({ slug: colleges.slug }).from(colleges).where(eq(colleges.id, course!.collegeId)).limit(1);

        await writeAcademicAudit(tx, meta, actor, course!.collegeId, "academic.semester.updated", "semesters", id, { label: existing.label }, { label: updated!.label });

        return {
          ...updated!,
          academicYearLabel: yr!.label,
          courseTitle: course!.title,
          collegeSlug: col!.slug,
          createdAtIso: updated!.createdAt.toISOString(),
          updatedAtIso: updated!.updatedAt.toISOString(),
        };
      });
    },

    async deleteSemester(id, actor, meta) {
      await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(semesters).where(eq(semesters.id, id)).limit(1);
        if (!existing) throw new AcademicDomainError("NOT_FOUND", "Semester not found.");
        const [clsCnt] = await tx.select({ c: sql<number>`count(*)::int` }).from(classes).where(eq(classes.semesterId, id));
        const [sylCnt] = await tx.select({ c: sql<number>`count(*)::int` }).from(syllabusDocuments).where(eq(syllabusDocuments.semesterId, id));
        const total = (clsCnt?.c ?? 0) + (sylCnt?.c ?? 0);
        if (total > 0) {
          throw new AcademicDomainError("HAS_DEPENDENTS", `Cannot delete semester: ${total} dependent class or syllabus record(s) reference it.`);
        }
        const [course] = await tx.select({ collegeId: courses.collegeId }).from(courses).where(eq(courses.id, existing.courseId)).limit(1);
        await tx.delete(semesters).where(eq(semesters.id, id));
        await writeAcademicAudit(tx, meta, actor, course?.collegeId ?? null, "academic.semester.deleted", "semesters", id, { label: existing.label }, null);
      });
    },

    // ------------------------------------------------------------------------
    // Subjects
    // ------------------------------------------------------------------------
    async listSubjects(query) {
      const conds = [];
      if (query.collegeSlug) conds.push(eq(colleges.slug, query.collegeSlug));
      if (query.courseId) conds.push(eq(subjects.courseId, query.courseId));
      if (query.semesterNumber !== undefined) conds.push(eq(subjects.semesterNumber, query.semesterNumber));
      if (query.isElective !== undefined) conds.push(eq(subjects.isElective, query.isElective));
      if (query.search) {
        const pattern = `%${escapeLike(query.search)}%`;
        conds.push(or(ilike(subjects.title, pattern), ilike(subjects.code, pattern)));
      }
      const whereClause = conds.length > 0 ? and(...conds) : undefined;

      const [countRow] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(subjects)
        .innerJoin(courses, eq(subjects.courseId, courses.id))
        .innerJoin(colleges, eq(courses.collegeId, colleges.id))
        .where(whereClause);

      const rows = await db
        .select({
          id: subjects.id,
          courseId: subjects.courseId,
          courseTitle: courses.title,
          collegeSlug: colleges.slug,
          semesterNumber: subjects.semesterNumber,
          code: subjects.code,
          title: subjects.title,
          credits: subjects.credits,
          isElective: subjects.isElective,
          createdAt: subjects.createdAt,
          updatedAt: subjects.updatedAt,
        })
        .from(subjects)
        .innerJoin(courses, eq(subjects.courseId, courses.id))
        .innerJoin(colleges, eq(courses.collegeId, colleges.id))
        .where(whereClause)
        .orderBy(asc(courses.title), asc(subjects.semesterNumber), asc(subjects.code))
        .limit(query.limit)
        .offset((query.page - 1) * query.limit);

      return buildPage(
        rows.map((r) => ({ ...r, createdAtIso: r.createdAt.toISOString(), updatedAtIso: r.updatedAt.toISOString() })),
        countRow?.count ?? 0,
        query.page,
        query.limit,
      );
    },

    async createSubject(input, actor, meta) {
      return db.transaction(async (tx) => {
        const [course] = await tx.select().from(courses).where(eq(courses.id, input.courseId)).limit(1);
        if (!course) throw new AcademicDomainError("NOT_FOUND", "Selected course was not found.");
        const [col] = await tx.select({ slug: colleges.slug }).from(colleges).where(eq(colleges.id, course.collegeId)).limit(1);

        const [created] = await tx
          .insert(subjects)
          .values({
            courseId: input.courseId,
            semesterNumber: input.semesterNumber,
            code: input.code.toUpperCase(),
            title: input.title,
            credits: input.credits,
            isElective: input.isElective,
          })
          .returning();

        await writeAcademicAudit(tx, meta, actor, course.collegeId, "academic.subject.created", "subjects", created!.id, null, { code: created!.code, title: created!.title });

        return {
          ...created!,
          courseTitle: course.title,
          collegeSlug: col!.slug,
          createdAtIso: created!.createdAt.toISOString(),
          updatedAtIso: created!.updatedAt.toISOString(),
        };
      });
    },

    async updateSubject(id, input, actor, meta) {
      return db.transaction(async (tx) => {
        const [existing] = await tx.select().from(subjects).where(eq(subjects.id, id)).limit(1);
        if (!existing) throw new AcademicDomainError("NOT_FOUND", "Subject not found.");

        const [updated] = await tx
          .update(subjects)
          .set({
            ...(input.semesterNumber !== undefined ? { semesterNumber: input.semesterNumber } : {}),
            ...(input.code !== undefined ? { code: input.code.toUpperCase() } : {}),
            ...(input.title !== undefined ? { title: input.title } : {}),
            ...(input.credits !== undefined ? { credits: input.credits } : {}),
            ...(input.isElective !== undefined ? { isElective: input.isElective } : {}),
          })
          .where(eq(subjects.id, id))
          .returning();

        const [course] = await tx.select({ title: courses.title, collegeId: courses.collegeId }).from(courses).where(eq(courses.id, existing.courseId)).limit(1);
        const [col] = await tx.select({ slug: colleges.slug }).from(colleges).where(eq(colleges.id, course!.collegeId)).limit(1);

        await writeAcademicAudit(tx, meta, actor, course!.collegeId, "academic.subject.updated", "subjects", id, { code: existing.code, title: existing.title }, { code: updated!.code, title: updated!.title });

        return {
          ...updated!,
          courseTitle: course!.title,
          collegeSlug: col!.slug,
          createdAtIso: updated!.createdAt.toISOString(),
          updatedAtIso: updated!.updatedAt.toISOString(),
        };
      });
    },

    async deleteSubject(id, actor, meta) {
      await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(subjects).where(eq(subjects.id, id)).limit(1);
        if (!existing) throw new AcademicDomainError("NOT_FOUND", "Subject not found.");
        const [sylCnt] = await tx.select({ c: sql<number>`count(*)::int` }).from(syllabusDocuments).where(eq(syllabusDocuments.subjectId, id));
        if ((sylCnt?.c ?? 0) > 0) {
          throw new AcademicDomainError("HAS_DEPENDENTS", `Cannot delete subject: ${sylCnt!.c} syllabus document(s) reference it.`);
        }
        const [course] = await tx.select({ collegeId: courses.collegeId }).from(courses).where(eq(courses.id, existing.courseId)).limit(1);
        await tx.delete(subjects).where(eq(subjects.id, id));
        await writeAcademicAudit(tx, meta, actor, course?.collegeId ?? null, "academic.subject.deleted", "subjects", id, { code: existing.code }, null);
      });
    },

    // ------------------------------------------------------------------------
    // Classes
    // ------------------------------------------------------------------------
    async listClasses(query) {
      const conds = [];
      if (query.collegeSlug) conds.push(eq(colleges.slug, query.collegeSlug));
      if (query.courseId) conds.push(eq(classes.courseId, query.courseId));
      if (query.academicYearId) conds.push(eq(classes.academicYearId, query.academicYearId));
      if (query.semesterId) conds.push(eq(classes.semesterId, query.semesterId));
      if (query.search) {
        const pattern = `%${escapeLike(query.search)}%`;
        conds.push(or(ilike(classes.name, pattern), ilike(classes.code, pattern)));
      }
      const whereClause = conds.length > 0 ? and(...conds) : undefined;

      const [countRow] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(classes)
        .innerJoin(colleges, eq(classes.collegeId, colleges.id))
        .where(whereClause);

      const rows = await db
        .select({
          id: classes.id,
          collegeId: classes.collegeId,
          collegeSlug: colleges.slug,
          courseId: classes.courseId,
          courseTitle: courses.title,
          academicYearId: classes.academicYearId,
          academicYearLabel: academicYears.label,
          semesterId: classes.semesterId,
          semesterLabel: semesters.label,
          code: classes.code,
          name: classes.name,
          sectionsCount: sql<number>`(SELECT count(*)::int FROM public.sections s WHERE s.class_id = ${classes.id})`,
          createdAt: classes.createdAt,
          updatedAt: classes.updatedAt,
        })
        .from(classes)
        .innerJoin(colleges, eq(classes.collegeId, colleges.id))
        .innerJoin(courses, eq(classes.courseId, courses.id))
        .innerJoin(academicYears, eq(classes.academicYearId, academicYears.id))
        .leftJoin(semesters, eq(classes.semesterId, semesters.id))
        .where(whereClause)
        .orderBy(desc(academicYears.startsOn), asc(classes.code))
        .limit(query.limit)
        .offset((query.page - 1) * query.limit);

      return buildPage(
        rows.map((r) => ({
          ...r,
          sectionsCount: Number(r.sectionsCount ?? 0),
          createdAtIso: r.createdAt.toISOString(),
          updatedAtIso: r.updatedAt.toISOString(),
        })),
        countRow?.count ?? 0,
        query.page,
        query.limit,
      );
    },

    async createClass(input, actor, meta) {
      return db.transaction(async (tx) => {
        const college = await resolveCollegeBySlug(tx, input.collegeSlug);
        const [course] = await tx.select().from(courses).where(eq(courses.id, input.courseId)).limit(1);
        if (!course) throw new AcademicDomainError("NOT_FOUND", "Selected course was not found.");
        if (course.collegeId !== college.id) {
          throw new AcademicDomainError("CROSS_COLLEGE_MISMATCH", "Course does not belong to the selected college.");
        }
        const [yr] = await tx.select().from(academicYears).where(eq(academicYears.id, input.academicYearId)).limit(1);
        if (!yr) throw new AcademicDomainError("NOT_FOUND", "Selected academic year was not found.");

        let semesterLabel: string | null = null;
        if (input.semesterId) {
          const [sem] = await tx.select().from(semesters).where(eq(semesters.id, input.semesterId)).limit(1);
          if (!sem) throw new AcademicDomainError("NOT_FOUND", "Selected semester was not found.");
          if (sem.courseId !== course.id || sem.academicYearId !== yr.id) {
            throw new AcademicDomainError(
              "INVALID_RELATION",
              "Semester must belong to the same course and academic year.",
            );
          }
          semesterLabel = sem.label;
        }

        const [created] = await tx
          .insert(classes)
          .values({
            collegeId: college.id,
            courseId: course.id,
            academicYearId: yr.id,
            semesterId: input.semesterId ?? null,
            code: input.code.toUpperCase(),
            name: input.name,
          })
          .returning();

        await writeAcademicAudit(tx, meta, actor, college.id, "academic.class.created", "classes", created!.id, null, { code: created!.code, name: created!.name });

        return {
          ...created!,
          collegeSlug: college.slug,
          courseTitle: course.title,
          academicYearLabel: yr.label,
          semesterLabel,
          sectionsCount: 0,
          createdAtIso: created!.createdAt.toISOString(),
          updatedAtIso: created!.updatedAt.toISOString(),
        };
      });
    },

    async updateClass(id, input, actor, meta) {
      return db.transaction(async (tx) => {
        const [existing] = await tx.select().from(classes).where(eq(classes.id, id)).limit(1);
        if (!existing) throw new AcademicDomainError("NOT_FOUND", "Class not found.");

        if (input.semesterId) {
          const [sem] = await tx.select().from(semesters).where(eq(semesters.id, input.semesterId)).limit(1);
          if (!sem) throw new AcademicDomainError("NOT_FOUND", "Selected semester was not found.");
          if (sem.courseId !== existing.courseId || sem.academicYearId !== existing.academicYearId) {
            throw new AcademicDomainError("INVALID_RELATION", "Semester must belong to the class's course and academic year.");
          }
        }

        const [updated] = await tx
          .update(classes)
          .set({
            ...(input.semesterId !== undefined ? { semesterId: input.semesterId } : {}),
            ...(input.code !== undefined ? { code: input.code.toUpperCase() } : {}),
            ...(input.name !== undefined ? { name: input.name } : {}),
          })
          .where(eq(classes.id, id))
          .returning();

        const [col] = await tx.select({ slug: colleges.slug }).from(colleges).where(eq(colleges.id, existing.collegeId)).limit(1);
        const [course] = await tx.select({ title: courses.title }).from(courses).where(eq(courses.id, existing.courseId)).limit(1);
        const [yr] = await tx.select({ label: academicYears.label }).from(academicYears).where(eq(academicYears.id, existing.academicYearId)).limit(1);
        const [sem] = updated!.semesterId
          ? await tx.select({ label: semesters.label }).from(semesters).where(eq(semesters.id, updated!.semesterId)).limit(1)
          : [undefined];
        const [secCnt] = await tx.select({ c: sql<number>`count(*)::int` }).from(sections).where(eq(sections.classId, id));

        await writeAcademicAudit(tx, meta, actor, existing.collegeId, "academic.class.updated", "classes", id, { code: existing.code, name: existing.name }, { code: updated!.code, name: updated!.name });

        return {
          ...updated!,
          collegeSlug: col!.slug,
          courseTitle: course!.title,
          academicYearLabel: yr!.label,
          semesterLabel: sem?.label ?? null,
          sectionsCount: secCnt?.c ?? 0,
          createdAtIso: updated!.createdAt.toISOString(),
          updatedAtIso: updated!.updatedAt.toISOString(),
        };
      });
    },

    async deleteClass(id, actor, meta) {
      await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(classes).where(eq(classes.id, id)).limit(1);
        if (!existing) throw new AcademicDomainError("NOT_FOUND", "Class not found.");
        const [secCnt] = await tx.select({ c: sql<number>`count(*)::int` }).from(sections).where(eq(sections.classId, id));
        if ((secCnt?.c ?? 0) > 0) {
          throw new AcademicDomainError("HAS_DEPENDENTS", `Cannot delete class: ${secCnt!.c} section(s) belong to this class.`);
        }
        await tx.delete(classes).where(eq(classes.id, id));
        await writeAcademicAudit(tx, meta, actor, existing.collegeId, "academic.class.deleted", "classes", id, { code: existing.code }, null);
      });
    },

    // ------------------------------------------------------------------------
    // Sections
    // ------------------------------------------------------------------------
    async listSections(query) {
      const conds = [];
      if (query.collegeSlug) conds.push(eq(colleges.slug, query.collegeSlug));
      if (query.classId) conds.push(eq(sections.classId, query.classId));
      if (query.courseId) conds.push(eq(classes.courseId, query.courseId));
      if (query.academicYearId) conds.push(eq(classes.academicYearId, query.academicYearId));
      if (query.search) conds.push(ilike(sections.label, `%${escapeLike(query.search)}%`));
      const whereClause = conds.length > 0 ? and(...conds) : undefined;

      const [countRow] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(sections)
        .innerJoin(classes, eq(sections.classId, classes.id))
        .innerJoin(colleges, eq(classes.collegeId, colleges.id))
        .where(whereClause);

      const rows = await db
        .select({
          id: sections.id,
          classId: sections.classId,
          className: classes.name,
          classCode: classes.code,
          collegeSlug: colleges.slug,
          academicYearLabel: academicYears.label,
          label: sections.label,
          capacity: sections.capacity,
          createdAt: sections.createdAt,
          updatedAt: sections.updatedAt,
        })
        .from(sections)
        .innerJoin(classes, eq(sections.classId, classes.id))
        .innerJoin(colleges, eq(classes.collegeId, colleges.id))
        .innerJoin(academicYears, eq(classes.academicYearId, academicYears.id))
        .where(whereClause)
        .orderBy(desc(academicYears.startsOn), asc(classes.code), asc(sections.label))
        .limit(query.limit)
        .offset((query.page - 1) * query.limit);

      return buildPage(
        rows.map((r) => ({ ...r, createdAtIso: r.createdAt.toISOString(), updatedAtIso: r.updatedAt.toISOString() })),
        countRow?.count ?? 0,
        query.page,
        query.limit,
      );
    },

    async createSection(input, actor, meta) {
      return db.transaction(async (tx) => {
        const [cls] = await tx.select().from(classes).where(eq(classes.id, input.classId)).limit(1);
        if (!cls) throw new AcademicDomainError("NOT_FOUND", "Selected class was not found.");
        const [col] = await tx.select({ slug: colleges.slug }).from(colleges).where(eq(colleges.id, cls.collegeId)).limit(1);
        const [yr] = await tx.select({ label: academicYears.label }).from(academicYears).where(eq(academicYears.id, cls.academicYearId)).limit(1);

        const [created] = await tx
          .insert(sections)
          .values({
            classId: cls.id,
            label: input.label.toUpperCase(),
            capacity: input.capacity ?? null,
          })
          .returning();

        await writeAcademicAudit(tx, meta, actor, cls.collegeId, "academic.section.created", "sections", created!.id, null, { label: created!.label, classCode: cls.code });

        return {
          ...created!,
          className: cls.name,
          classCode: cls.code,
          collegeSlug: col!.slug,
          academicYearLabel: yr!.label,
          createdAtIso: created!.createdAt.toISOString(),
          updatedAtIso: created!.updatedAt.toISOString(),
        };
      });
    },

    async updateSection(id, input, actor, meta) {
      return db.transaction(async (tx) => {
        const [existing] = await tx.select().from(sections).where(eq(sections.id, id)).limit(1);
        if (!existing) throw new AcademicDomainError("NOT_FOUND", "Section not found.");
        const [cls] = await tx.select().from(classes).where(eq(classes.id, existing.classId)).limit(1);
        const [col] = await tx.select({ slug: colleges.slug }).from(colleges).where(eq(colleges.id, cls!.collegeId)).limit(1);
        const [yr] = await tx.select({ label: academicYears.label }).from(academicYears).where(eq(academicYears.id, cls!.academicYearId)).limit(1);

        const [updated] = await tx
          .update(sections)
          .set({
            ...(input.label !== undefined ? { label: input.label.toUpperCase() } : {}),
            ...(input.capacity !== undefined ? { capacity: input.capacity } : {}),
          })
          .where(eq(sections.id, id))
          .returning();

        await writeAcademicAudit(tx, meta, actor, cls!.collegeId, "academic.section.updated", "sections", id, { label: existing.label, capacity: existing.capacity }, { label: updated!.label, capacity: updated!.capacity });

        return {
          ...updated!,
          className: cls!.name,
          classCode: cls!.code,
          collegeSlug: col!.slug,
          academicYearLabel: yr!.label,
          createdAtIso: updated!.createdAt.toISOString(),
          updatedAtIso: updated!.updatedAt.toISOString(),
        };
      });
    },

    async deleteSection(id, actor, meta) {
      await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(sections).where(eq(sections.id, id)).limit(1);
        if (!existing) throw new AcademicDomainError("NOT_FOUND", "Section not found.");
        const [enrCnt] = await tx.select({ c: sql<number>`count(*)::int` }).from(studentEnrollments).where(eq(studentEnrollments.sectionId, id));
        if ((enrCnt?.c ?? 0) > 0) {
          throw new AcademicDomainError("HAS_DEPENDENTS", `Cannot delete section: ${enrCnt!.c} student enrollment(s) reference it.`);
        }
        const [cls] = await tx.select({ collegeId: classes.collegeId }).from(classes).where(eq(classes.id, existing.classId)).limit(1);
        await tx.delete(sections).where(eq(sections.id, id));
        await writeAcademicAudit(tx, meta, actor, cls?.collegeId ?? null, "academic.section.deleted", "sections", id, { label: existing.label }, null);
      });
    },

    // ------------------------------------------------------------------------
    // Syllabus Documents (metadata & storage key boundary ONLY)
    // ------------------------------------------------------------------------
    async listSyllabusDocuments(query) {
      const conds = [];
      if (query.collegeSlug) conds.push(eq(colleges.slug, query.collegeSlug));
      if (query.courseId) conds.push(eq(syllabusDocuments.courseId, query.courseId));
      if (query.semesterId) conds.push(eq(syllabusDocuments.semesterId, query.semesterId));
      if (query.subjectId) conds.push(eq(syllabusDocuments.subjectId, query.subjectId));
      if (query.isPublished !== undefined) conds.push(eq(syllabusDocuments.isPublished, query.isPublished));
      if (query.search) conds.push(ilike(syllabusDocuments.title, `%${escapeLike(query.search)}%`));
      const whereClause = conds.length > 0 ? and(...conds) : undefined;

      const [countRow] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(syllabusDocuments)
        .innerJoin(courses, eq(syllabusDocuments.courseId, courses.id))
        .innerJoin(colleges, eq(courses.collegeId, colleges.id))
        .where(whereClause);

      const rows = await db
        .select({
          id: syllabusDocuments.id,
          courseId: syllabusDocuments.courseId,
          courseTitle: courses.title,
          collegeSlug: colleges.slug,
          semesterId: syllabusDocuments.semesterId,
          semesterLabel: semesters.label,
          subjectId: syllabusDocuments.subjectId,
          subjectTitle: subjects.title,
          title: syllabusDocuments.title,
          storageKey: syllabusDocuments.storageKey,
          mimeType: syllabusDocuments.mimeType,
          fileSizeBytes: syllabusDocuments.fileSizeBytes,
          isPublished: syllabusDocuments.isPublished,
          createdAt: syllabusDocuments.createdAt,
          updatedAt: syllabusDocuments.updatedAt,
        })
        .from(syllabusDocuments)
        .innerJoin(courses, eq(syllabusDocuments.courseId, courses.id))
        .innerJoin(colleges, eq(courses.collegeId, colleges.id))
        .leftJoin(semesters, eq(syllabusDocuments.semesterId, semesters.id))
        .leftJoin(subjects, eq(syllabusDocuments.subjectId, subjects.id))
        .where(whereClause)
        .orderBy(desc(syllabusDocuments.createdAt))
        .limit(query.limit)
        .offset((query.page - 1) * query.limit);

      return buildPage(
        rows.map((r) => ({
          ...r,
          storageLinked: false as const,
          createdAtIso: r.createdAt.toISOString(),
          updatedAtIso: r.updatedAt.toISOString(),
        })),
        countRow?.count ?? 0,
        query.page,
        query.limit,
      );
    },

    async createSyllabusDocument(input, actor, meta) {
      return db.transaction(async (tx) => {
        const [course] = await tx.select().from(courses).where(eq(courses.id, input.courseId)).limit(1);
        if (!course) throw new AcademicDomainError("NOT_FOUND", "Selected course was not found.");
        const [col] = await tx.select({ slug: colleges.slug }).from(colleges).where(eq(colleges.id, course.collegeId)).limit(1);

        let semesterLabel: string | null = null;
        if (input.semesterId) {
          const [sem] = await tx.select().from(semesters).where(eq(semesters.id, input.semesterId)).limit(1);
          if (!sem) throw new AcademicDomainError("NOT_FOUND", "Selected semester was not found.");
          if (sem.courseId !== course.id) {
            throw new AcademicDomainError("INVALID_RELATION", "Semester must belong to the selected course.");
          }
          semesterLabel = sem.label;
        }

        let subjectTitle: string | null = null;
        if (input.subjectId) {
          const [sub] = await tx.select().from(subjects).where(eq(subjects.id, input.subjectId)).limit(1);
          if (!sub) throw new AcademicDomainError("NOT_FOUND", "Selected subject was not found.");
          if (sub.courseId !== course.id) {
            throw new AcademicDomainError("INVALID_RELATION", "Subject must belong to the selected course.");
          }
          subjectTitle = sub.title;
        }

        const [created] = await tx
          .insert(syllabusDocuments)
          .values({
            courseId: course.id,
            semesterId: input.semesterId ?? null,
            subjectId: input.subjectId ?? null,
            title: input.title,
            storageKey: input.storageKey,
            mimeType: input.mimeType,
            fileSizeBytes: input.fileSizeBytes,
            isPublished: input.isPublished,
          })
          .returning();

        await writeAcademicAudit(tx, meta, actor, course.collegeId, "academic.syllabus.created", "syllabus_documents", created!.id, null, { title: created!.title, storageKey: created!.storageKey });

        return {
          ...created!,
          courseTitle: course.title,
          collegeSlug: col!.slug,
          semesterLabel,
          subjectTitle,
          storageLinked: false as const,
          createdAtIso: created!.createdAt.toISOString(),
          updatedAtIso: created!.updatedAt.toISOString(),
        };
      });
    },

    async updateSyllabusDocument(id, input, actor, meta) {
      return db.transaction(async (tx) => {
        const [existing] = await tx.select().from(syllabusDocuments).where(eq(syllabusDocuments.id, id)).limit(1);
        if (!existing) throw new AcademicDomainError("NOT_FOUND", "Syllabus document not found.");

        if (input.semesterId) {
          const [sem] = await tx.select().from(semesters).where(eq(semesters.id, input.semesterId)).limit(1);
          if (!sem) throw new AcademicDomainError("NOT_FOUND", "Selected semester was not found.");
          if (sem.courseId !== existing.courseId) {
            throw new AcademicDomainError("INVALID_RELATION", "Semester must belong to the syllabus document's course.");
          }
        }
        if (input.subjectId) {
          const [sub] = await tx.select().from(subjects).where(eq(subjects.id, input.subjectId)).limit(1);
          if (!sub) throw new AcademicDomainError("NOT_FOUND", "Selected subject was not found.");
          if (sub.courseId !== existing.courseId) {
            throw new AcademicDomainError("INVALID_RELATION", "Subject must belong to the syllabus document's course.");
          }
        }

        const [updated] = await tx
          .update(syllabusDocuments)
          .set({
            ...(input.semesterId !== undefined ? { semesterId: input.semesterId } : {}),
            ...(input.subjectId !== undefined ? { subjectId: input.subjectId } : {}),
            ...(input.title !== undefined ? { title: input.title } : {}),
            ...(input.storageKey !== undefined ? { storageKey: input.storageKey } : {}),
            ...(input.mimeType !== undefined ? { mimeType: input.mimeType } : {}),
            ...(input.fileSizeBytes !== undefined ? { fileSizeBytes: input.fileSizeBytes } : {}),
            ...(input.isPublished !== undefined ? { isPublished: input.isPublished } : {}),
          })
          .where(eq(syllabusDocuments.id, id))
          .returning();

        const [course] = await tx.select({ title: courses.title, collegeId: courses.collegeId }).from(courses).where(eq(courses.id, existing.courseId)).limit(1);
        const [col] = await tx.select({ slug: colleges.slug }).from(colleges).where(eq(colleges.id, course!.collegeId)).limit(1);
        const [sem] = updated!.semesterId
          ? await tx.select({ label: semesters.label }).from(semesters).where(eq(semesters.id, updated!.semesterId)).limit(1)
          : [undefined];
        const [sub] = updated!.subjectId
          ? await tx.select({ title: subjects.title }).from(subjects).where(eq(subjects.id, updated!.subjectId)).limit(1)
          : [undefined];

        await writeAcademicAudit(tx, meta, actor, course!.collegeId, "academic.syllabus.updated", "syllabus_documents", id, { title: existing.title, isPublished: existing.isPublished }, { title: updated!.title, isPublished: updated!.isPublished });

        return {
          ...updated!,
          courseTitle: course!.title,
          collegeSlug: col!.slug,
          semesterLabel: sem?.label ?? null,
          subjectTitle: sub?.title ?? null,
          storageLinked: false as const,
          createdAtIso: updated!.createdAt.toISOString(),
          updatedAtIso: updated!.updatedAt.toISOString(),
        };
      });
    },

    async deleteSyllabusDocument(id, actor, meta) {
      await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(syllabusDocuments).where(eq(syllabusDocuments.id, id)).limit(1);
        if (!existing) throw new AcademicDomainError("NOT_FOUND", "Syllabus document not found.");
        const [course] = await tx.select({ collegeId: courses.collegeId }).from(courses).where(eq(courses.id, existing.courseId)).limit(1);
        await tx.delete(syllabusDocuments).where(eq(syllabusDocuments.id, id));
        await writeAcademicAudit(tx, meta, actor, course?.collegeId ?? null, "academic.syllabus.deleted", "syllabus_documents", id, { title: existing.title }, null);
      });
    },
  };
}
