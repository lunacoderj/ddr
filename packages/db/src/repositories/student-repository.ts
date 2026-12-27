import { and, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import {
  normalizeIndianPhoneE164,
  type AccountStatus,
  type AssignStudentEnrollmentInput,
  type AuthSessionUser,
  type CollegeSlug,
  type MobileChangeRequestInput,
  type RegisterStudentInput,
  type StudentDetail,
  type StudentEnrollmentDetail,
  type StudentListItem,
  type StudentListQuery,
  type StudentSummary,
  type UpdateStudentProfileInput,
  type UpdateStudentStatusInput,
} from "@ddr/contracts";
import type { DdrDatabase } from "../client.ts";
import {
  academicYears,
  accountStatusHistory,
  auditLogs,
  authSessions,
  classes,
  colleges,
  courses,
  mobileNumberChangeRequests,
  sections,
  studentAdmissions,
  studentEnrollments,
  studentProfiles,
  userCollegeAssignments,
  userMobileNumbers,
  userProfiles,
  userRoleAssignments,
} from "../schema/index.ts";
import type { RequestMeta } from "./auth-repository.ts";
import type { PaginatedResult } from "./public-repository.ts";

export class StudentDomainError extends Error {
  readonly code:
    | "NOT_FOUND"
    | "CONFLICT"
    | "VALIDATION_ERROR"
    | "CROSS_COLLEGE_MISMATCH"
    | "INVALID_RELATION";

  constructor(code: StudentDomainError["code"], message: string) {
    super(message);
    this.name = "StudentDomainError";
    this.code = code;
  }
}

export interface StudentRepository {
  getSummary(): Promise<StudentSummary>;
  listStudents(query: StudentListQuery): Promise<PaginatedResult<StudentListItem>>;
  getStudentById(studentId: string): Promise<StudentDetail | null>;
  registerStudent(
    input: RegisterStudentInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<StudentDetail>;
  updateStudentProfile(
    studentId: string,
    input: UpdateStudentProfileInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<StudentDetail>;
  assignEnrollment(
    studentId: string,
    input: AssignStudentEnrollmentInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<StudentDetail>;
  updateStudentStatus(
    studentId: string,
    input: UpdateStudentStatusInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<StudentDetail>;
  createMobileChangeRequest(
    studentId: string,
    input: MobileChangeRequestInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ requestId: string; status: "requested" }>;
  completeMobileChangeRequest(
    studentId: string,
    requestId: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ userId: string; revokedSessions: number }>;
}

type DbOrTx = DdrDatabase | Parameters<Parameters<DdrDatabase["transaction"]>[0]>[0];

function escapeLike(input: string): string {
  return input.replace(/[%_\\]/g, "\\$&");
}

async function validateAcademicAssignment(
  tx: DbOrTx,
  params: {
    collegeSlug: CollegeSlug;
    courseId: string;
    academicYearId: string;
    classId: string;
    sectionId: string;
    rollNumber?: string | null;
    excludeStudentId?: string;
  },
) {
  const [college] = await tx.select().from(colleges).where(eq(colleges.slug, params.collegeSlug)).limit(1);
  if (!college) throw new StudentDomainError("NOT_FOUND", "Selected college was not found.");

  const [course] = await tx.select().from(courses).where(eq(courses.id, params.courseId)).limit(1);
  if (!course) throw new StudentDomainError("NOT_FOUND", "Selected course was not found.");
  if (course.collegeId !== college.id) {
    throw new StudentDomainError("CROSS_COLLEGE_MISMATCH", "Course does not belong to the selected college.");
  }

  const [yr] = await tx.select().from(academicYears).where(eq(academicYears.id, params.academicYearId)).limit(1);
  if (!yr) throw new StudentDomainError("NOT_FOUND", "Selected academic year was not found.");

  const [cls] = await tx.select().from(classes).where(eq(classes.id, params.classId)).limit(1);
  if (!cls) throw new StudentDomainError("NOT_FOUND", "Selected class was not found.");
  if (cls.collegeId !== college.id) {
    throw new StudentDomainError("CROSS_COLLEGE_MISMATCH", "Class does not belong to the selected college.");
  }
  if (cls.courseId !== course.id || cls.academicYearId !== yr.id) {
    throw new StudentDomainError("INVALID_RELATION", "Class does not match the selected course and academic year.");
  }

  const [sec] = await tx.select().from(sections).where(eq(sections.id, params.sectionId)).limit(1);
  if (!sec) throw new StudentDomainError("NOT_FOUND", "Selected section was not found.");
  if (sec.classId !== cls.id) {
    throw new StudentDomainError("INVALID_RELATION", "Section does not belong to the selected class.");
  }

  // Enforce duplicate roll number check within the same section (configurable policy scope)
  const cleanRoll = params.rollNumber?.trim();
  if (cleanRoll) {
    const dupRollRows = await tx.execute<{ student_id: string }>(sql`
      SELECT student_id
      FROM public.student_enrollments
      WHERE section_id = ${sec.id}
        AND lower(roll_number) = lower(${cleanRoll})
        AND status = 'enrolled'
      LIMIT 1
    `);
    const dup = dupRollRows.rows[0];
    if (dup && dup.student_id !== params.excludeStudentId) {
      throw new StudentDomainError(
        "CONFLICT",
        "Another enrolled student in this section already holds this roll number.",
      );
    }
  }

  return { college, course, yr, cls, sec, cleanRoll: cleanRoll || null };
}

async function fetchStudentDetail(db: DbOrTx, studentId: string): Promise<StudentDetail | null> {
  const [sp] = await db
    .select({
      id: studentProfiles.id,
      userId: studentProfiles.userId,
      collegeId: studentProfiles.collegeId,
      collegeSlug: colleges.slug,
      collegeName: colleges.name,
      admissionNumber: studentProfiles.admissionNumber,
      fullName: studentProfiles.fullName,
      dateOfBirth: studentProfiles.dateOfBirth,
      gender: studentProfiles.gender,
      guardianName: studentProfiles.guardianName,
      status: studentProfiles.status,
      createdAt: studentProfiles.createdAt,
      updatedAt: studentProfiles.updatedAt,
      email: userProfiles.email,
      primaryMobile: userProfiles.primaryMobile,
      accountStatus: userProfiles.accountStatus,
    })
    .from(studentProfiles)
    .innerJoin(colleges, eq(studentProfiles.collegeId, colleges.id))
    .leftJoin(userProfiles, eq(studentProfiles.userId, userProfiles.id))
    .where(eq(studentProfiles.id, studentId))
    .limit(1);

  if (!sp) return null;

  const [adm] = await db
    .select({
      id: studentAdmissions.id,
      courseId: studentAdmissions.courseId,
      courseTitle: courses.title,
      academicYearId: studentAdmissions.academicYearId,
      academicYearLabel: academicYears.label,
      admittedOn: studentAdmissions.admittedOn,
      quotaCategory: studentAdmissions.quotaCategory,
      notes: studentAdmissions.notes,
    })
    .from(studentAdmissions)
    .innerJoin(courses, eq(studentAdmissions.courseId, courses.id))
    .innerJoin(academicYears, eq(studentAdmissions.academicYearId, academicYears.id))
    .where(eq(studentAdmissions.studentId, studentId))
    .orderBy(desc(studentAdmissions.createdAt))
    .limit(1);

  const enrRows = await db
    .select({
      id: studentEnrollments.id,
      collegeSlug: colleges.slug,
      courseId: studentEnrollments.courseId,
      courseTitle: courses.title,
      classId: studentEnrollments.classId,
      className: classes.name,
      classCode: classes.code,
      sectionId: studentEnrollments.sectionId,
      sectionLabel: sections.label,
      academicYearId: studentEnrollments.academicYearId,
      academicYearLabel: academicYears.label,
      rollNumber: studentEnrollments.rollNumber,
      status: studentEnrollments.status,
      createdAt: studentEnrollments.createdAt,
    })
    .from(studentEnrollments)
    .innerJoin(colleges, eq(studentEnrollments.collegeId, colleges.id))
    .innerJoin(courses, eq(studentEnrollments.courseId, courses.id))
    .innerJoin(classes, eq(studentEnrollments.classId, classes.id))
    .innerJoin(sections, eq(studentEnrollments.sectionId, sections.id))
    .innerJoin(academicYears, eq(studentEnrollments.academicYearId, academicYears.id))
    .where(eq(studentEnrollments.studentId, studentId))
    .orderBy(desc(academicYears.startsOn), desc(studentEnrollments.createdAt));

  const enrollmentHistory: StudentEnrollmentDetail[] = enrRows.map((e) => ({
    ...e,
    createdAtIso: e.createdAt.toISOString(),
  }));

  const statusHistoryRows = sp.userId
    ? await db
        .select()
        .from(accountStatusHistory)
        .where(eq(accountStatusHistory.userId, sp.userId))
        .orderBy(desc(accountStatusHistory.changedAt))
        .limit(20)
    : [];

  const mobileReqRows = sp.userId
    ? await db
        .select()
        .from(mobileNumberChangeRequests)
        .where(eq(mobileNumberChangeRequests.userId, sp.userId))
        .orderBy(desc(mobileNumberChangeRequests.createdAt))
        .limit(10)
    : [];

  const auditRows = await db
    .select({
      id: auditLogs.id,
      action: auditLogs.action,
      actorUserId: auditLogs.actorUserId,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .where(
      or(
        and(eq(auditLogs.entityType, "student_profiles"), eq(auditLogs.entityId, studentId)),
        ...(sp.userId
          ? [and(eq(auditLogs.entityType, "user_profiles"), eq(auditLogs.entityId, sp.userId))]
          : []),
      ),
    )
    .orderBy(desc(auditLogs.createdAt))
    .limit(25);

  return {
    id: sp.id,
    userId: sp.userId,
    admissionNumber: sp.admissionNumber,
    fullName: sp.fullName,
    dateOfBirth: sp.dateOfBirth,
    gender: sp.gender,
    guardianName: sp.guardianName,
    email: sp.email ?? null,
    primaryMobile: sp.primaryMobile ?? null,
    collegeId: sp.collegeId,
    collegeSlug: sp.collegeSlug,
    collegeName: sp.collegeName,
    status: sp.status,
    accountStatus: sp.accountStatus ?? null,
    admission: adm ?? null,
    currentEnrollment: enrollmentHistory.find((e) => e.status === "enrolled") ?? enrollmentHistory[0] ?? null,
    enrollmentHistory,
    statusHistory: statusHistoryRows.map((s) => ({
      id: s.id,
      previousStatus: s.previousStatus,
      newStatus: s.newStatus,
      reason: s.reason,
      changedByUserId: s.changedByUserId,
      changedAtIso: s.changedAt.toISOString(),
    })),
    mobileChangeRequests: mobileReqRows.map((m) => ({
      id: m.id,
      oldMobileE164: m.oldMobileE164,
      newMobileE164: m.newMobileE164,
      status: m.status,
      reason: m.reason,
      createdAtIso: m.createdAt.toISOString(),
      completedAtIso: m.completedAt ? m.completedAt.toISOString() : null,
    })),
    auditHistory: auditRows.map((a) => ({
      id: a.id,
      action: a.action,
      actorUserId: a.actorUserId,
      createdAtIso: a.createdAt.toISOString(),
    })),
    createdAtIso: sp.createdAt.toISOString(),
    updatedAtIso: sp.updatedAt.toISOString(),
  };
}

export function createDrizzleStudentRepository(rawDb: unknown): StudentRepository {
  const db = rawDb as DdrDatabase;

  return {
    async getSummary() {
      const totRes = await db.execute<{ total: number; active: number }>(sql`
        SELECT
          count(*)::int AS total,
          count(*) FILTER (WHERE status = 'active')::int AS active
        FROM public.student_profiles
      `);
      const byColRes = await db.execute<{
        slug: CollegeSlug;
        name: string;
        total: number;
        active: number;
      }>(sql`
        SELECT
          c.slug::text AS slug,
          c.name,
          count(sp.id)::int AS total,
          count(sp.id) FILTER (WHERE sp.status = 'active')::int AS active
        FROM public.colleges c
        LEFT JOIN public.student_profiles sp ON sp.college_id = c.id
        GROUP BY c.id, c.slug, c.name
        ORDER BY c.name ASC
      `);
      const total = Number(totRes.rows[0]?.total ?? 0);
      const active = Number(totRes.rows[0]?.active ?? 0);
      return {
        total,
        active,
        inactive: Math.max(0, total - active),
        byCollege: byColRes.rows.map((r) => ({
          collegeSlug: r.slug,
          name: r.name,
          total: Number(r.total ?? 0),
          active: Number(r.active ?? 0),
        })),
      };
    },

    async listStudents(query) {
      const clauses = [sql`1 = 1`];
      if (query.collegeSlug) clauses.push(sql`c.slug = ${query.collegeSlug}::public.college_slug`);
      if (query.status) clauses.push(sql`sp.status = ${query.status}`);
      if (query.courseId) clauses.push(sql`ce.course_id = ${query.courseId}::uuid`);
      if (query.academicYearId) clauses.push(sql`ce.academic_year_id = ${query.academicYearId}::uuid`);
      if (query.classId) clauses.push(sql`ce.class_id = ${query.classId}::uuid`);
      if (query.sectionId) clauses.push(sql`ce.section_id = ${query.sectionId}::uuid`);
      if (query.search) {
        const pattern = `%${escapeLike(query.search)}%`;
        clauses.push(
          sql`(sp.full_name ILIKE ${pattern} OR sp.admission_number ILIKE ${pattern} OR COALESCE(ce.roll_number, '') ILIKE ${pattern})`,
        );
      }
      const whereSql = sql.join(clauses, sql` AND `);

      // Single LATERAL join for latest/active enrollment prevents N+1 and row multiplication
      const countRes = await db.execute<{ count: number }>(sql`
        SELECT count(*)::int AS count
        FROM public.student_profiles sp
        INNER JOIN public.colleges c ON c.id = sp.college_id
        LEFT JOIN LATERAL (
          SELECT se.course_id, se.academic_year_id, se.class_id, se.section_id, se.roll_number
          FROM public.student_enrollments se
          WHERE se.student_id = sp.id
          ORDER BY (se.status = 'enrolled') DESC, se.created_at DESC
          LIMIT 1
        ) ce ON true
        WHERE ${whereSql}
      `);
      const total = Number(countRes.rows[0]?.count ?? 0);
      const offset = (query.page - 1) * query.limit;

      const rowsRes = await db.execute<{
        id: string;
        user_id: string | null;
        admission_number: string;
        full_name: string;
        college_slug: CollegeSlug;
        college_name: string;
        primary_mobile: string | null;
        status: string;
        account_status: AccountStatus | null;
        course_id: string | null;
        course_title: string | null;
        academic_year_label: string | null;
        class_name: string | null;
        section_label: string | null;
        roll_number: string | null;
        created_at: string | Date;
      }>(sql`
        SELECT
          sp.id,
          sp.user_id,
          sp.admission_number,
          sp.full_name,
          c.slug::text AS college_slug,
          c.name AS college_name,
          up.primary_mobile,
          sp.status,
          up.account_status::text AS account_status,
          ce.course_id,
          co.title AS course_title,
          ay.label AS academic_year_label,
          cl.name AS class_name,
          sec.label AS section_label,
          ce.roll_number,
          sp.created_at
        FROM public.student_profiles sp
        INNER JOIN public.colleges c ON c.id = sp.college_id
        LEFT JOIN public.user_profiles up ON up.id = sp.user_id
        LEFT JOIN LATERAL (
          SELECT se.course_id, se.academic_year_id, se.class_id, se.section_id, se.roll_number
          FROM public.student_enrollments se
          WHERE se.student_id = sp.id
          ORDER BY (se.status = 'enrolled') DESC, se.created_at DESC
          LIMIT 1
        ) ce ON true
        LEFT JOIN public.courses co ON co.id = ce.course_id
        LEFT JOIN public.academic_years ay ON ay.id = ce.academic_year_id
        LEFT JOIN public.classes cl ON cl.id = ce.class_id
        LEFT JOIN public.sections sec ON sec.id = ce.section_id
        WHERE ${whereSql}
        ORDER BY sp.created_at DESC, sp.full_name ASC
        LIMIT ${query.limit} OFFSET ${offset}
      `);

      return {
        items: rowsRes.rows.map((r) => ({
          id: r.id,
          userId: r.user_id,
          admissionNumber: r.admission_number,
          fullName: r.full_name,
          collegeSlug: r.college_slug,
          collegeName: r.college_name,
          primaryMobile: r.primary_mobile,
          status: r.status,
          accountStatus: r.account_status,
          courseId: r.course_id,
          courseTitle: r.course_title,
          academicYearLabel: r.academic_year_label,
          className: r.class_name,
          sectionLabel: r.section_label,
          rollNumber: r.roll_number,
          createdAtIso: new Date(r.created_at).toISOString(),
        })),
        total,
        page: query.page,
        limit: query.limit,
        hasMore: query.page * query.limit < total,
      };
    },

    async getStudentById(studentId) {
      return fetchStudentDetail(db, studentId);
    },

    async registerStudent(input, actor, meta) {
      const phoneE164 = normalizeIndianPhoneE164(input.phone);
      if (!phoneE164) {
        throw new StudentDomainError("VALIDATION_ERROR", "Enter a valid 10-digit Indian mobile number.");
      }

      const studentId = await db.transaction(async (tx) => {
        const { college, course, yr, cls, sec, cleanRoll } = await validateAcademicAssignment(tx, {
          collegeSlug: input.collegeSlug,
          courseId: input.courseId,
          academicYearId: input.academicYearId,
          classId: input.classId,
          sectionId: input.sectionId,
          rollNumber: input.rollNumber,
        });

        const [user] = await tx
          .insert(userProfiles)
          .values({
            fullName: input.fullName,
            email: input.email ?? null,
            primaryMobile: phoneE164,
            accountStatus: input.initialStatus,
            activatedAt: input.initialStatus === "active" ? new Date() : null,
          })
          .returning({ id: userProfiles.id });
        const userId = user!.id;

        await tx.insert(userRoleAssignments).values({
          userId,
          role: "student",
          isActive: true,
          assignedByUserId: actor.userId,
        });
        await tx.insert(userCollegeAssignments).values({
          userId,
          collegeId: college.id,
          isPrimary: true,
          isActive: true,
        });
        await tx.insert(userMobileNumbers).values({
          userId,
          mobileE164: phoneE164,
          isPrimary: true,
          isVerified: true,
          verifiedAt: new Date(),
        });

        const [student] = await tx
          .insert(studentProfiles)
          .values({
            userId,
            collegeId: college.id,
            admissionNumber: input.admissionNumber,
            fullName: input.fullName,
            dateOfBirth: input.dateOfBirth ?? null,
            gender: input.gender ?? null,
            guardianName: input.guardianName ?? null,
            status: input.initialStatus,
          })
          .returning({ id: studentProfiles.id });
        const sid = student!.id;

        await tx.insert(studentAdmissions).values({
          studentId: sid,
          collegeId: college.id,
          courseId: course.id,
          academicYearId: yr.id,
          admissionNumber: input.admissionNumber,
          admittedOn: input.admittedOn,
          quotaCategory: input.quotaCategory ?? null,
          notes: input.notes ?? null,
        });

        await tx.insert(studentEnrollments).values({
          studentId: sid,
          collegeId: college.id,
          courseId: course.id,
          classId: cls.id,
          sectionId: sec.id,
          academicYearId: yr.id,
          rollNumber: cleanRoll,
          status: "enrolled",
        });

        await tx.insert(accountStatusHistory).values({
          userId,
          previousStatus: null,
          newStatus: input.initialStatus,
          reason: "Initial student registration",
          changedByUserId: actor.userId,
        });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: college.id,
          action: "student.registered",
          entityType: "student_profiles",
          entityId: sid,
          newState: {
            admissionNumber: input.admissionNumber,
            collegeSlug: college.slug,
            courseId: course.id,
            classId: cls.id,
            sectionId: sec.id,
            status: input.initialStatus,
          },
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ? meta.userAgent.slice(0, 300) : null,
        });

        return sid;
      });

      const detail = await fetchStudentDetail(db, studentId);
      if (!detail) throw new StudentDomainError("NOT_FOUND", "Student registration could not be reloaded.");
      return detail;
    },

    async updateStudentProfile(studentId, input, actor, meta) {
      await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(studentProfiles).where(eq(studentProfiles.id, studentId)).limit(1);
        if (!existing) throw new StudentDomainError("NOT_FOUND", "Student not found.");

        await tx
          .update(studentProfiles)
          .set({
            ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
            ...(input.dateOfBirth !== undefined ? { dateOfBirth: input.dateOfBirth } : {}),
            ...(input.gender !== undefined ? { gender: input.gender } : {}),
            ...(input.guardianName !== undefined ? { guardianName: input.guardianName } : {}),
          })
          .where(eq(studentProfiles.id, studentId));

        if (existing.userId && (input.fullName !== undefined || input.email !== undefined)) {
          await tx
            .update(userProfiles)
            .set({
              ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
              ...(input.email !== undefined ? { email: input.email } : {}),
            })
            .where(eq(userProfiles.id, existing.userId));
        }

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: existing.collegeId,
          action: "student.profile_updated",
          entityType: "student_profiles",
          entityId: studentId,
          previousState: { fullName: existing.fullName },
          newState: { fullName: input.fullName ?? existing.fullName, fields: Object.keys(input) },
          ipAddress: meta.ipAddress ?? null,
        });
      });

      return (await fetchStudentDetail(db, studentId))!;
    },

    async assignEnrollment(studentId, input, actor, meta) {
      await db.transaction(async (tx) => {
        const [sp] = await tx.select().from(studentProfiles).where(eq(studentProfiles.id, studentId)).limit(1);
        if (!sp) throw new StudentDomainError("NOT_FOUND", "Student not found.");

        const { college, course, yr, cls, sec, cleanRoll } = await validateAcademicAssignment(tx, {
          collegeSlug: input.collegeSlug,
          courseId: input.courseId,
          academicYearId: input.academicYearId,
          classId: input.classId,
          sectionId: input.sectionId,
          rollNumber: input.rollNumber,
          excludeStudentId: studentId,
        });

        // Student college must match enrollment college
        if (sp.collegeId !== college.id) {
          throw new StudentDomainError(
            "CROSS_COLLEGE_MISMATCH",
            "Student cannot be assigned to a class belonging to another college.",
          );
        }

        // Check existing enrollment for (studentId, academicYearId, courseId)
        const [existing] = await tx
          .select()
          .from(studentEnrollments)
          .where(
            and(
              eq(studentEnrollments.studentId, studentId),
              eq(studentEnrollments.academicYearId, yr.id),
              eq(studentEnrollments.courseId, course.id),
            ),
          )
          .limit(1);

        if (existing) {
          await tx
            .update(studentEnrollments)
            .set({
              classId: cls.id,
              sectionId: sec.id,
              rollNumber: cleanRoll,
              status: input.status,
            })
            .where(eq(studentEnrollments.id, existing.id));
        } else {
          await tx.insert(studentEnrollments).values({
            studentId,
            collegeId: college.id,
            courseId: course.id,
            classId: cls.id,
            sectionId: sec.id,
            academicYearId: yr.id,
            rollNumber: cleanRoll,
            status: input.status,
          });
        }

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: college.id,
          action: "student.enrollment_assigned",
          entityType: "student_profiles",
          entityId: studentId,
          newState: {
            courseId: course.id,
            academicYearId: yr.id,
            classId: cls.id,
            sectionId: sec.id,
            rollNumber: cleanRoll,
            status: input.status,
          },
          ipAddress: meta.ipAddress ?? null,
        });
      });

      return (await fetchStudentDetail(db, studentId))!;
    },

    async updateStudentStatus(studentId, input, actor, meta) {
      await db.transaction(async (tx) => {
        const [sp] = await tx.select().from(studentProfiles).where(eq(studentProfiles.id, studentId)).limit(1);
        if (!sp) throw new StudentDomainError("NOT_FOUND", "Student not found.");

        const prevStatus = sp.status;
        await tx
          .update(studentProfiles)
          .set({ status: input.status })
          .where(eq(studentProfiles.id, studentId));

        let revokedSessions = 0;
        if (sp.userId) {
          const [up] = await tx
            .select({ accountStatus: userProfiles.accountStatus })
            .from(userProfiles)
            .where(eq(userProfiles.id, sp.userId))
            .limit(1);

          await tx
            .update(userProfiles)
            .set({
              accountStatus: input.status,
              ...(input.status === "active" ? { activatedAt: new Date() } : {}),
              ...(input.status === "deactivated" ? { deactivatedAt: new Date() } : {}),
            })
            .where(eq(userProfiles.id, sp.userId));

          await tx.insert(accountStatusHistory).values({
            userId: sp.userId,
            previousStatus: up?.accountStatus ?? null,
            newStatus: input.status,
            reason: input.reason,
            changedByUserId: actor.userId,
          });

          if (input.status === "suspended" || input.status === "deactivated") {
            const revoked = await tx
              .update(authSessions)
              .set({
                revokedAt: new Date(),
                revokedByUserId: actor.userId,
                revokeReason: `Student account ${input.status}: ${input.reason}`,
              })
              .where(and(eq(authSessions.userId, sp.userId), isNull(authSessions.revokedAt)))
              .returning({ id: authSessions.id });
            revokedSessions = revoked.length;
          }
        }

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: sp.collegeId,
          action: "student.status_changed",
          entityType: "student_profiles",
          entityId: studentId,
          previousState: { status: prevStatus },
          newState: { status: input.status, reason: input.reason, revokedSessions },
          ipAddress: meta.ipAddress ?? null,
        });
      });

      return (await fetchStudentDetail(db, studentId))!;
    },

    async createMobileChangeRequest(studentId, input, actor, meta) {
      const newPhoneE164 = normalizeIndianPhoneE164(input.newPhone);
      if (!newPhoneE164) {
        throw new StudentDomainError("VALIDATION_ERROR", "Enter a valid 10-digit Indian mobile number.");
      }

      return db.transaction(async (tx) => {
        const [sp] = await tx.select().from(studentProfiles).where(eq(studentProfiles.id, studentId)).limit(1);
        if (!sp || !sp.userId) {
          throw new StudentDomainError("NOT_FOUND", "Student account not found.");
        }
        const [up] = await tx.select().from(userProfiles).where(eq(userProfiles.id, sp.userId)).limit(1);
        if (!up || !up.primaryMobile) {
          throw new StudentDomainError("NOT_FOUND", "Student registered mobile number not found.");
        }
        if (up.primaryMobile === newPhoneE164) {
          throw new StudentDomainError("VALIDATION_ERROR", "New mobile number must be different from current number.");
        }

        const [req] = await tx
          .insert(mobileNumberChangeRequests)
          .values({
            userId: sp.userId,
            oldMobileE164: up.primaryMobile,
            newMobileE164: newPhoneE164,
            status: "requested",
            reason: input.reason,
            requestedByUserId: actor.userId,
          })
          .returning({ id: mobileNumberChangeRequests.id });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: sp.collegeId,
          action: "student.mobile_change.requested",
          entityType: "student_profiles",
          entityId: studentId,
          newState: { changeRequestId: req!.id, reason: input.reason },
          ipAddress: meta.ipAddress ?? null,
        });

        return { requestId: req!.id, status: "requested" as const };
      });
    },

    async completeMobileChangeRequest(studentId, requestId, actor, meta) {
      return db.transaction(async (tx) => {
        const [sp] = await tx.select().from(studentProfiles).where(eq(studentProfiles.id, studentId)).limit(1);
        if (!sp || !sp.userId) {
          throw new StudentDomainError("NOT_FOUND", "Student account not found.");
        }
        const [req] = await tx
          .select()
          .from(mobileNumberChangeRequests)
          .where(and(eq(mobileNumberChangeRequests.id, requestId), eq(mobileNumberChangeRequests.userId, sp.userId)))
          .limit(1);
        if (!req) throw new StudentDomainError("NOT_FOUND", "Mobile change request not found.");
        if (req.status !== "requested" && req.status !== "approved") {
          throw new StudentDomainError("CONFLICT", "Mobile change request is already closed.");
        }

        await tx
          .update(userProfiles)
          .set({ primaryMobile: req.newMobileE164 })
          .where(eq(userProfiles.id, sp.userId));

        await tx
          .update(userMobileNumbers)
          .set({ isPrimary: false })
          .where(eq(userMobileNumbers.userId, sp.userId));

        await tx.insert(userMobileNumbers).values({
          userId: sp.userId,
          mobileE164: req.newMobileE164,
          isPrimary: true,
          isVerified: true,
          verifiedAt: new Date(),
        });

        await tx
          .update(mobileNumberChangeRequests)
          .set({ status: "completed", approvedByUserId: actor.userId, completedAt: new Date() })
          .where(eq(mobileNumberChangeRequests.id, requestId));

        const revoked = await tx
          .update(authSessions)
          .set({
            revokedAt: new Date(),
            revokedByUserId: actor.userId,
            revokeReason: "Student registered mobile number changed administratively",
          })
          .where(and(eq(authSessions.userId, sp.userId), isNull(authSessions.revokedAt)))
          .returning({ id: authSessions.id });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: sp.collegeId,
          action: "student.mobile_change.completed",
          entityType: "student_profiles",
          entityId: studentId,
          newState: { changeRequestId: requestId, revokedSessions: revoked.length },
          ipAddress: meta.ipAddress ?? null,
        });

        return { userId: sp.userId, revokedSessions: revoked.length };
      });
    },
  };
}
