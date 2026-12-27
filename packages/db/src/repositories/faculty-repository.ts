import { and, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import {
  normalizeIndianPhoneE164,
  type AccountStatus,
  type AssignCourseTeacherInput,
  type AuthSessionUser,
  type ClassTeacherAssignmentDetail,
  type CollegeSlug,
  type FacultyClassTeacherAssignInput,
  type FacultyCourseAssignmentDetail,
  type FacultyDetail,
  type FacultyListItem,
  type FacultyListQuery,
  type FacultySummary,
  type MobileChangeRequestInput,
  type RegisterFacultyInput,
  type UpdateFacultyAffiliationInput,
  type UpdateFacultyProfileInput,
  type UpdateFacultyStatusInput,
} from "@ddr/contracts";
import type { DdrDatabase } from "../client.ts";
import {
  academicYears,
  accountStatusHistory,
  auditLogs,
  authSessions,
  classTeacherAssignments,
  classes,
  colleges,
  courses,
  departments,
  facultyCourseAssignments,
  facultyProfiles,
  mobileNumberChangeRequests,
  sections,
  subjects,
  userCollegeAssignments,
  userMobileNumbers,
  userProfiles,
  userRoleAssignments,
} from "../schema/index.ts";
import type { RequestMeta } from "./auth-repository.ts";
import type { PaginatedResult } from "./public-repository.ts";

export class FacultyDomainError extends Error {
  readonly code:
    | "NOT_FOUND"
    | "CONFLICT"
    | "VALIDATION_ERROR"
    | "CROSS_COLLEGE_MISMATCH"
    | "INVALID_RELATION";
  readonly details?: Record<string, unknown>;

  constructor(
    code: FacultyDomainError["code"],
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "FacultyDomainError";
    this.code = code;
    this.details = details;
  }
}

export interface FacultyRepository {
  getSummary(): Promise<FacultySummary>;
  listFaculty(query: FacultyListQuery): Promise<PaginatedResult<FacultyListItem>>;
  getFacultyById(facultyId: string): Promise<FacultyDetail | null>;
  getActiveClassTeacherForSection(
    sectionId: string,
  ): Promise<ClassTeacherAssignmentDetail | null>;
  registerFaculty(
    input: RegisterFacultyInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<FacultyDetail>;
  updateFacultyProfile(
    facultyId: string,
    input: UpdateFacultyProfileInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<FacultyDetail>;
  updateFacultyAffiliation(
    facultyId: string,
    input: UpdateFacultyAffiliationInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<FacultyDetail>;
  assignCourseTeacher(
    facultyId: string,
    input: AssignCourseTeacherInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<FacultyDetail>;
  deactivateCourseAssignment(
    facultyId: string,
    assignmentId: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<FacultyDetail>;
  assignClassTeacher(
    facultyId: string,
    input: FacultyClassTeacherAssignInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<FacultyDetail>;
  deactivateClassTeacherAssignment(
    facultyId: string,
    assignmentId: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<FacultyDetail>;
  updateFacultyStatus(
    facultyId: string,
    input: UpdateFacultyStatusInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<FacultyDetail>;
  createMobileChangeRequest(
    facultyId: string,
    input: MobileChangeRequestInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ requestId: string; status: "requested" }>;
  completeMobileChangeRequest(
    facultyId: string,
    requestId: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ userId: string; revokedSessions: number }>;
}

type DbOrTx = DdrDatabase | Parameters<Parameters<DdrDatabase["transaction"]>[0]>[0];

function escapeLike(input: string): string {
  return input.replace(/[%_\\]/g, "\\$&");
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

async function validateDepartmentInCollege(
  tx: DbOrTx,
  collegeId: string,
  departmentId: string | null | undefined,
) {
  if (!departmentId) return null;
  const [dept] = await tx
    .select()
    .from(departments)
    .where(eq(departments.id, departmentId))
    .limit(1);
  if (!dept) {
    throw new FacultyDomainError("NOT_FOUND", "Selected department was not found.");
  }
  if (dept.collegeId !== collegeId) {
    throw new FacultyDomainError(
      "CROSS_COLLEGE_MISMATCH",
      "Department does not belong to the selected college.",
    );
  }
  return dept;
}

async function validateCourseTeacherRelation(
  tx: DbOrTx,
  collegeId: string,
  params: {
    courseId: string;
    academicYearId: string;
    subjectId?: string | null;
    sectionId?: string | null;
  },
) {
  const [course] = await tx
    .select()
    .from(courses)
    .where(eq(courses.id, params.courseId))
    .limit(1);
  if (!course) throw new FacultyDomainError("NOT_FOUND", "Selected course was not found.");
  if (course.collegeId !== collegeId) {
    throw new FacultyDomainError(
      "CROSS_COLLEGE_MISMATCH",
      "Course does not belong to the faculty member's college.",
    );
  }

  const [yr] = await tx
    .select()
    .from(academicYears)
    .where(eq(academicYears.id, params.academicYearId))
    .limit(1);
  if (!yr) throw new FacultyDomainError("NOT_FOUND", "Selected academic year was not found.");

  if (params.subjectId) {
    const [sub] = await tx
      .select()
      .from(subjects)
      .where(eq(subjects.id, params.subjectId))
      .limit(1);
    if (!sub) throw new FacultyDomainError("NOT_FOUND", "Selected subject was not found.");
    if (sub.courseId !== course.id) {
      throw new FacultyDomainError(
        "INVALID_RELATION",
        "Subject does not belong to the selected course.",
      );
    }
  }

  if (params.sectionId) {
    const [sec] = await tx
      .select({
        id: sections.id,
        classId: sections.classId,
        courseId: classes.courseId,
        collegeId: classes.collegeId,
        academicYearId: classes.academicYearId,
      })
      .from(sections)
      .innerJoin(classes, eq(classes.id, sections.classId))
      .where(eq(sections.id, params.sectionId))
      .limit(1);
    if (!sec) throw new FacultyDomainError("NOT_FOUND", "Selected section was not found.");
    if (sec.collegeId !== collegeId) {
      throw new FacultyDomainError(
        "CROSS_COLLEGE_MISMATCH",
        "Section does not belong to the faculty member's college.",
      );
    }
    if (sec.courseId !== course.id || sec.academicYearId !== yr.id) {
      throw new FacultyDomainError(
        "INVALID_RELATION",
        "Section does not match the selected course and academic year.",
      );
    }
  }

  return { course, yr };
}

async function validateClassTeacherRelation(
  tx: DbOrTx,
  collegeId: string,
  params: {
    classId: string;
    sectionId: string;
    academicYearId: string;
  },
) {
  const [yr] = await tx
    .select()
    .from(academicYears)
    .where(eq(academicYears.id, params.academicYearId))
    .limit(1);
  if (!yr) throw new FacultyDomainError("NOT_FOUND", "Selected academic year was not found.");

  const [cls] = await tx.select().from(classes).where(eq(classes.id, params.classId)).limit(1);
  if (!cls) throw new FacultyDomainError("NOT_FOUND", "Selected class was not found.");
  if (cls.collegeId !== collegeId) {
    throw new FacultyDomainError(
      "CROSS_COLLEGE_MISMATCH",
      "Class does not belong to the faculty member's college.",
    );
  }
  if (cls.academicYearId !== yr.id) {
    throw new FacultyDomainError(
      "INVALID_RELATION",
      "Class does not belong to the selected academic year.",
    );
  }

  const [sec] = await tx.select().from(sections).where(eq(sections.id, params.sectionId)).limit(1);
  if (!sec) throw new FacultyDomainError("NOT_FOUND", "Selected section was not found.");
  if (sec.classId !== cls.id) {
    throw new FacultyDomainError(
      "INVALID_RELATION",
      "Section does not belong to the selected class.",
    );
  }

  return { cls, sec, yr };
}

async function fetchActiveClassTeacher(
  tx: DbOrTx,
  sectionId: string,
): Promise<ClassTeacherAssignmentDetail | null> {
  const rows = await tx.execute<{
    id: string;
    faculty_id: string;
    faculty_name: string;
    employee_code: string;
    class_id: string;
    class_name: string;
    class_code: string;
    section_id: string;
    section_label: string;
    course_id: string;
    course_title: string;
    college_slug: CollegeSlug;
    academic_year_id: string;
    academic_year_label: string;
    is_active: boolean;
    assigned_from: string;
    assigned_to: string | null;
    created_at: Date | string;
    updated_at: Date | string;
  }>(sql`
    SELECT
      cta.id,
      cta.faculty_id,
      fp.full_name AS faculty_name,
      fp.employee_code,
      cta.class_id,
      cl.name AS class_name,
      cl.code AS class_code,
      cta.section_id,
      sec.label AS section_label,
      cr.id AS course_id,
      cr.title AS course_title,
      col.slug AS college_slug,
      cta.academic_year_id,
      ay.label AS academic_year_label,
      cta.is_active,
      cta.assigned_from::text AS assigned_from,
      cta.assigned_to::text AS assigned_to,
      cta.created_at,
      cta.updated_at
    FROM public.class_teacher_assignments cta
    INNER JOIN public.faculty_profiles fp ON fp.id = cta.faculty_id
    INNER JOIN public.classes cl ON cl.id = cta.class_id
    INNER JOIN public.sections sec ON sec.id = cta.section_id
    INNER JOIN public.courses cr ON cr.id = cl.course_id
    INNER JOIN public.colleges col ON col.id = cl.college_id
    INNER JOIN public.academic_years ay ON ay.id = cta.academic_year_id
    WHERE cta.section_id = ${sectionId}
      AND cta.is_active = true
    LIMIT 1
  `);
  const r = rows.rows[0];
  if (!r) return null;
  return {
    id: r.id,
    facultyId: r.faculty_id,
    facultyName: r.faculty_name,
    employeeCode: r.employee_code,
    classId: r.class_id,
    className: r.class_name,
    classCode: r.class_code,
    sectionId: r.section_id,
    sectionLabel: r.section_label,
    courseId: r.course_id,
    courseTitle: r.course_title,
    collegeSlug: r.college_slug,
    academicYearId: r.academic_year_id,
    academicYearLabel: r.academic_year_label,
    isActive: r.is_active,
    assignedFrom: r.assigned_from,
    assignedTo: r.assigned_to,
    createdAtIso: new Date(r.created_at).toISOString(),
    updatedAtIso: new Date(r.updated_at).toISOString(),
  };
}

async function applyClassTeacherAssignment(
  tx: DbOrTx,
  params: {
    facultyId: string;
    collegeId: string;
    classId: string;
    sectionId: string;
    academicYearId: string;
    replaceExisting: boolean;
    reason?: string;
  },
  actor: AuthSessionUser,
  meta: RequestMeta,
) {
  const { cls, sec, yr } = await validateClassTeacherRelation(tx, params.collegeId, params);

  // Lock the section row to serialize concurrent Class Teacher assignments cleanly
  await tx.execute(sql`SELECT id FROM public.sections WHERE id = ${sec.id} FOR UPDATE`);

  const current = await fetchActiveClassTeacher(tx, sec.id);
  if (current) {
    if (current.facultyId === params.facultyId) {
      throw new FacultyDomainError(
        "CONFLICT",
        "This faculty member is already the active Class Teacher for the selected section.",
      );
    }
    if (!params.replaceExisting) {
      throw new FacultyDomainError(
        "CONFLICT",
        `Section ${sec.label} already has an active Class Teacher (${current.facultyName}, ${current.employeeCode}). Explicit replacement confirmation is required.`,
        { currentAssignment: current },
      );
    }

    await tx
      .update(classTeacherAssignments)
      .set({ isActive: false, assignedTo: todayIsoDate() })
      .where(eq(classTeacherAssignments.id, current.id));

    await tx.insert(auditLogs).values({
      requestId: meta.requestId,
      actorUserId: actor.userId,
      actorRole: actor.primaryRole,
      collegeId: params.collegeId,
      action: "faculty.class_teacher_replaced",
      entityType: "class_teacher_assignments",
      entityId: current.id,
      previousState: { facultyId: current.facultyId, sectionId: sec.id, isActive: true },
      newState: {
        isActive: false,
        replacedByFacultyId: params.facultyId,
        reason: params.reason?.trim() || "Explicit replacement by Super Admin",
      },
      ipAddress: meta.ipAddress ?? null,
    });
  }

  const [created] = await tx
    .insert(classTeacherAssignments)
    .values({
      facultyId: params.facultyId,
      classId: cls.id,
      sectionId: sec.id,
      academicYearId: yr.id,
      isActive: true,
      assignedFrom: todayIsoDate(),
    })
    .returning({ id: classTeacherAssignments.id });

  await tx.insert(auditLogs).values({
    requestId: meta.requestId,
    actorUserId: actor.userId,
    actorRole: actor.primaryRole,
    collegeId: params.collegeId,
    action: "faculty.class_teacher_assigned",
    entityType: "faculty_profiles",
    entityId: params.facultyId,
    newState: {
      assignmentId: created!.id,
      classId: cls.id,
      sectionId: sec.id,
      academicYearId: yr.id,
      replacedAssignmentId: current?.id ?? null,
    },
    ipAddress: meta.ipAddress ?? null,
  });
}

async function fetchFacultyDetail(
  db: DdrDatabase,
  facultyId: string,
): Promise<FacultyDetail | null> {
  const baseRows = await db.execute<{
    id: string;
    user_id: string | null;
    employee_code: string;
    full_name: string;
    designation: string;
    qualification: string | null;
    photo_url: string | null;
    email: string | null;
    primary_mobile: string | null;
    college_id: string;
    college_slug: CollegeSlug;
    college_name: string;
    department_id: string | null;
    department_name: string | null;
    is_active: boolean;
    is_public_listed: boolean;
    account_status: AccountStatus | null;
    created_at: Date | string;
    updated_at: Date | string;
  }>(sql`
    SELECT
      fp.id,
      fp.user_id,
      fp.employee_code,
      fp.full_name,
      fp.designation,
      fp.qualification,
      fp.photo_url,
      up.email,
      up.primary_mobile,
      fp.college_id,
      col.slug AS college_slug,
      col.name AS college_name,
      fp.department_id,
      dept.name AS department_name,
      fp.is_active,
      fp.is_public_listed,
      up.account_status,
      fp.created_at,
      fp.updated_at
    FROM public.faculty_profiles fp
    INNER JOIN public.colleges col ON col.id = fp.college_id
    LEFT JOIN public.departments dept ON dept.id = fp.department_id
    LEFT JOIN public.user_profiles up ON up.id = fp.user_id
    WHERE fp.id = ${facultyId}
    LIMIT 1
  `);
  const base = baseRows.rows[0];
  if (!base) return null;

  const courseRows = await db.execute<{
    id: string;
    faculty_id: string;
    course_id: string;
    course_title: string;
    college_slug: CollegeSlug;
    subject_id: string | null;
    subject_code: string | null;
    subject_title: string | null;
    section_id: string | null;
    section_label: string | null;
    class_name: string | null;
    academic_year_id: string;
    academic_year_label: string;
    is_active: boolean;
    assigned_at: Date | string;
    updated_at: Date | string;
  }>(sql`
    SELECT
      fca.id,
      fca.faculty_id,
      fca.course_id,
      cr.title AS course_title,
      col.slug AS college_slug,
      fca.subject_id,
      sub.code AS subject_code,
      sub.title AS subject_title,
      fca.section_id,
      sec.label AS section_label,
      cl.name AS class_name,
      fca.academic_year_id,
      ay.label AS academic_year_label,
      fca.is_active,
      fca.assigned_at,
      fca.updated_at
    FROM public.faculty_course_assignments fca
    INNER JOIN public.courses cr ON cr.id = fca.course_id
    INNER JOIN public.colleges col ON col.id = cr.college_id
    INNER JOIN public.academic_years ay ON ay.id = fca.academic_year_id
    LEFT JOIN public.subjects sub ON sub.id = fca.subject_id
    LEFT JOIN public.sections sec ON sec.id = fca.section_id
    LEFT JOIN public.classes cl ON cl.id = sec.class_id
    WHERE fca.faculty_id = ${facultyId}
    ORDER BY fca.is_active DESC, fca.assigned_at DESC
  `);

  const ctRows = await db.execute<{
    id: string;
    faculty_id: string;
    faculty_name: string;
    employee_code: string;
    class_id: string;
    class_name: string;
    class_code: string;
    section_id: string;
    section_label: string;
    course_id: string;
    course_title: string;
    college_slug: CollegeSlug;
    academic_year_id: string;
    academic_year_label: string;
    is_active: boolean;
    assigned_from: string;
    assigned_to: string | null;
    created_at: Date | string;
    updated_at: Date | string;
  }>(sql`
    SELECT
      cta.id,
      cta.faculty_id,
      fp.full_name AS faculty_name,
      fp.employee_code,
      cta.class_id,
      cl.name AS class_name,
      cl.code AS class_code,
      cta.section_id,
      sec.label AS section_label,
      cr.id AS course_id,
      cr.title AS course_title,
      col.slug AS college_slug,
      cta.academic_year_id,
      ay.label AS academic_year_label,
      cta.is_active,
      cta.assigned_from::text AS assigned_from,
      cta.assigned_to::text AS assigned_to,
      cta.created_at,
      cta.updated_at
    FROM public.class_teacher_assignments cta
    INNER JOIN public.faculty_profiles fp ON fp.id = cta.faculty_id
    INNER JOIN public.classes cl ON cl.id = cta.class_id
    INNER JOIN public.sections sec ON sec.id = cta.section_id
    INNER JOIN public.courses cr ON cr.id = cl.course_id
    INNER JOIN public.colleges col ON col.id = cl.college_id
    INNER JOIN public.academic_years ay ON ay.id = cta.academic_year_id
    WHERE cta.faculty_id = ${facultyId}
    ORDER BY cta.is_active DESC, cta.created_at DESC
  `);

  const courseAssignments: FacultyCourseAssignmentDetail[] = courseRows.rows.map((r) => ({
    id: r.id,
    facultyId: r.faculty_id,
    courseId: r.course_id,
    courseTitle: r.course_title,
    collegeSlug: r.college_slug,
    subjectId: r.subject_id,
    subjectCode: r.subject_code,
    subjectTitle: r.subject_title,
    sectionId: r.section_id,
    sectionLabel: r.section_label,
    className: r.class_name,
    academicYearId: r.academic_year_id,
    academicYearLabel: r.academic_year_label,
    isActive: r.is_active,
    assignedAtIso: new Date(r.assigned_at).toISOString(),
    updatedAtIso: new Date(r.updated_at).toISOString(),
  }));

  const classTeacherList: ClassTeacherAssignmentDetail[] = ctRows.rows.map((r) => ({
    id: r.id,
    facultyId: r.faculty_id,
    facultyName: r.faculty_name,
    employeeCode: r.employee_code,
    classId: r.class_id,
    className: r.class_name,
    classCode: r.class_code,
    sectionId: r.section_id,
    sectionLabel: r.section_label,
    courseId: r.course_id,
    courseTitle: r.course_title,
    collegeSlug: r.college_slug,
    academicYearId: r.academic_year_id,
    academicYearLabel: r.academic_year_label,
    isActive: r.is_active,
    assignedFrom: r.assigned_from,
    assignedTo: r.assigned_to,
    createdAtIso: new Date(r.created_at).toISOString(),
    updatedAtIso: new Date(r.updated_at).toISOString(),
  }));

  const statusRows = base.user_id
    ? await db
        .select()
        .from(accountStatusHistory)
        .where(eq(accountStatusHistory.userId, base.user_id))
        .orderBy(desc(accountStatusHistory.changedAt))
        .limit(50)
    : [];

  const mobileRows = base.user_id
    ? await db
        .select()
        .from(mobileNumberChangeRequests)
        .where(eq(mobileNumberChangeRequests.userId, base.user_id))
        .orderBy(desc(mobileNumberChangeRequests.createdAt))
        .limit(20)
    : [];

  const auditRows = await db
    .select({
      id: auditLogs.id,
      action: auditLogs.action,
      actorUserId: auditLogs.actorUserId,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .where(and(eq(auditLogs.entityType, "faculty_profiles"), eq(auditLogs.entityId, facultyId)))
    .orderBy(desc(auditLogs.createdAt))
    .limit(50);

  return {
    id: base.id,
    userId: base.user_id,
    employeeCode: base.employee_code,
    fullName: base.full_name,
    designation: base.designation,
    qualification: base.qualification,
    photoUrl: base.photo_url,
    email: base.email,
    primaryMobile: base.primary_mobile,
    collegeId: base.college_id,
    collegeSlug: base.college_slug,
    collegeName: base.college_name,
    departmentId: base.department_id,
    departmentName: base.department_name,
    isActive: base.is_active,
    isPublicListed: base.is_public_listed,
    accountStatus: base.account_status,
    courseAssignments,
    classTeacherAssignments: classTeacherList,
    statusHistory: statusRows.map((s) => ({
      id: s.id,
      previousStatus: s.previousStatus,
      newStatus: s.newStatus,
      reason: s.reason,
      changedByUserId: s.changedByUserId,
      changedAtIso: s.changedAt.toISOString(),
    })),
    mobileChangeRequests: mobileRows.map((m) => ({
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
    createdAtIso: new Date(base.created_at).toISOString(),
    updatedAtIso: new Date(base.updated_at).toISOString(),
  };
}

export function createDrizzleFacultyRepository(rawDb: unknown): FacultyRepository {
  const db = rawDb as DdrDatabase;

  return {
    async getSummary(): Promise<FacultySummary> {
      const totals = await db.execute<{
        total: string;
        active: string;
        inactive: string;
        course_teachers: string;
        class_teachers: string;
      }>(sql`
        SELECT
          COUNT(*)::text AS total,
          COUNT(*) FILTER (WHERE fp.is_active = true AND COALESCE(up.account_status, 'active') = 'active')::text AS active,
          COUNT(*) FILTER (WHERE fp.is_active = false OR COALESCE(up.account_status, 'active') <> 'active')::text AS inactive,
          (SELECT COUNT(DISTINCT faculty_id)::text FROM public.faculty_course_assignments WHERE is_active = true) AS course_teachers,
          (SELECT COUNT(DISTINCT faculty_id)::text FROM public.class_teacher_assignments WHERE is_active = true) AS class_teachers
        FROM public.faculty_profiles fp
        LEFT JOIN public.user_profiles up ON up.id = fp.user_id
      `);
      const t = totals.rows[0]!;

      const byCol = await db.execute<{
        slug: CollegeSlug;
        name: string;
        total: string;
        active: string;
      }>(sql`
        SELECT
          col.slug,
          col.name,
          COUNT(fp.id)::text AS total,
          COUNT(fp.id) FILTER (WHERE fp.is_active = true AND COALESCE(up.account_status, 'active') = 'active')::text AS active
        FROM public.colleges col
        LEFT JOIN public.faculty_profiles fp ON fp.college_id = col.id
        LEFT JOIN public.user_profiles up ON up.id = fp.user_id
        GROUP BY col.id, col.slug, col.name
        ORDER BY col.name ASC
      `);

      return {
        total: Number(t.total),
        active: Number(t.active),
        inactive: Number(t.inactive),
        courseTeachers: Number(t.course_teachers),
        classTeachers: Number(t.class_teachers),
        byCollege: byCol.rows.map((r) => ({
          collegeSlug: r.slug,
          name: r.name,
          total: Number(r.total),
          active: Number(r.active),
        })),
      };
    },

    async listFaculty(query: FacultyListQuery): Promise<PaginatedResult<FacultyListItem>> {
      const offset = (query.page - 1) * query.limit;
      const filters = [];

      if (query.collegeSlug) {
        filters.push(sql`col.slug = ${query.collegeSlug}::public.college_slug`);
      }
      if (query.departmentId) {
        filters.push(sql`fp.department_id = ${query.departmentId}`);
      }
      if (query.status) {
        filters.push(sql`COALESCE(up.account_status, 'active') = ${query.status}::public.account_status`);
      }
      if (query.courseId) {
        filters.push(sql`EXISTS (
          SELECT 1 FROM public.faculty_course_assignments fca_f
          WHERE fca_f.faculty_id = fp.id AND fca_f.is_active = true AND fca_f.course_id = ${query.courseId}
        )`);
      }
      if (query.search?.trim()) {
        const pattern = `%${escapeLike(query.search.trim())}%`;
        filters.push(sql`(fp.full_name ILIKE ${pattern} OR fp.employee_code ILIKE ${pattern} OR fp.designation ILIKE ${pattern})`);
      }

      if (query.assignmentType === "course_teacher") {
        filters.push(sql`COALESCE(fca_cnt.cnt, 0) > 0`);
      } else if (query.assignmentType === "class_teacher") {
        filters.push(sql`COALESCE(cta_cnt.cnt, 0) > 0`);
      } else if (query.assignmentType === "dual") {
        filters.push(sql`COALESCE(fca_cnt.cnt, 0) > 0 AND COALESCE(cta_cnt.cnt, 0) > 0`);
      } else if (query.assignmentType === "unassigned") {
        filters.push(sql`COALESCE(fca_cnt.cnt, 0) = 0 AND COALESCE(cta_cnt.cnt, 0) = 0`);
      }

      const whereClause = filters.length > 0 ? sql`WHERE ${sql.join(filters, sql` AND `)}` : sql``;

      const countRes = await db.execute<{ total: string }>(sql`
        SELECT COUNT(*)::text AS total
        FROM public.faculty_profiles fp
        INNER JOIN public.colleges col ON col.id = fp.college_id
        LEFT JOIN public.user_profiles up ON up.id = fp.user_id
        LEFT JOIN LATERAL (
          SELECT COUNT(*)::int AS cnt FROM public.faculty_course_assignments fca
          WHERE fca.faculty_id = fp.id AND fca.is_active = true
        ) fca_cnt ON true
        LEFT JOIN LATERAL (
          SELECT COUNT(*)::int AS cnt FROM public.class_teacher_assignments cta
          WHERE cta.faculty_id = fp.id AND cta.is_active = true
        ) cta_cnt ON true
        ${whereClause}
      `);
      const total = Number(countRes.rows[0]?.total ?? 0);

      const rows = await db.execute<{
        id: string;
        user_id: string | null;
        employee_code: string;
        full_name: string;
        designation: string;
        qualification: string | null;
        college_slug: CollegeSlug;
        college_name: string;
        department_id: string | null;
        department_name: string | null;
        primary_mobile: string | null;
        email: string | null;
        is_active: boolean;
        is_public_listed: boolean;
        account_status: AccountStatus | null;
        course_cnt: number;
        class_teacher_cnt: number;
        created_at: Date | string;
      }>(sql`
        SELECT
          fp.id,
          fp.user_id,
          fp.employee_code,
          fp.full_name,
          fp.designation,
          fp.qualification,
          col.slug AS college_slug,
          col.name AS college_name,
          fp.department_id,
          dept.name AS department_name,
          up.primary_mobile,
          up.email,
          fp.is_active,
          fp.is_public_listed,
          up.account_status,
          COALESCE(fca_cnt.cnt, 0) AS course_cnt,
          COALESCE(cta_cnt.cnt, 0) AS class_teacher_cnt,
          fp.created_at
        FROM public.faculty_profiles fp
        INNER JOIN public.colleges col ON col.id = fp.college_id
        LEFT JOIN public.departments dept ON dept.id = fp.department_id
        LEFT JOIN public.user_profiles up ON up.id = fp.user_id
        LEFT JOIN LATERAL (
          SELECT COUNT(*)::int AS cnt FROM public.faculty_course_assignments fca
          WHERE fca.faculty_id = fp.id AND fca.is_active = true
        ) fca_cnt ON true
        LEFT JOIN LATERAL (
          SELECT COUNT(*)::int AS cnt FROM public.class_teacher_assignments cta
          WHERE cta.faculty_id = fp.id AND cta.is_active = true
        ) cta_cnt ON true
        ${whereClause}
        ORDER BY fp.created_at DESC, fp.id DESC
        LIMIT ${query.limit} OFFSET ${offset}
      `);

      const items: FacultyListItem[] = rows.rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        employeeCode: r.employee_code,
        fullName: r.full_name,
        designation: r.designation,
        qualification: r.qualification,
        collegeSlug: r.college_slug,
        collegeName: r.college_name,
        departmentId: r.department_id,
        departmentName: r.department_name,
        primaryMobile: r.primary_mobile,
        email: r.email,
        isActive: r.is_active,
        isPublicListed: r.is_public_listed,
        accountStatus: r.account_status,
        activeCourseAssignments: Number(r.course_cnt),
        activeClassTeacherAssignments: Number(r.class_teacher_cnt),
        createdAtIso: new Date(r.created_at).toISOString(),
      }));

      return {
        items,
        page: query.page,
        limit: query.limit,
        total,
        hasMore: offset + items.length < total,
      };
    },

    async getFacultyById(facultyId: string): Promise<FacultyDetail | null> {
      return fetchFacultyDetail(db, facultyId);
    },

    async getActiveClassTeacherForSection(
      sectionId: string,
    ): Promise<ClassTeacherAssignmentDetail | null> {
      return fetchActiveClassTeacher(db, sectionId);
    },

    async registerFaculty(input: RegisterFacultyInput, actor: AuthSessionUser, meta: RequestMeta) {
      const phoneE164 = normalizeIndianPhoneE164(input.phone);
      if (!phoneE164) {
        throw new FacultyDomainError("VALIDATION_ERROR", "Invalid 10-digit Indian mobile number.");
      }

      const facultyId = await db.transaction(async (tx) => {
        const [college] = await tx
          .select()
          .from(colleges)
          .where(eq(colleges.slug, input.collegeSlug))
          .limit(1);
        if (!college) throw new FacultyDomainError("NOT_FOUND", "Selected college was not found.");

        await validateDepartmentInCollege(tx, college.id, input.departmentId);

        const dupCode = await tx
          .select({ id: facultyProfiles.id })
          .from(facultyProfiles)
          .where(ilike(facultyProfiles.employeeCode, input.employeeCode))
          .limit(1);
        if (dupCode.length > 0) {
          throw new FacultyDomainError(
            "CONFLICT",
            "A faculty member with this employee code already exists.",
          );
        }

        const [dupMobile] = await tx
          .select({ id: userProfiles.id })
          .from(userProfiles)
          .where(eq(userProfiles.primaryMobile, phoneE164))
          .limit(1);
        if (dupMobile) {
          throw new FacultyDomainError(
            "CONFLICT",
            "This mobile number is already registered to another account.",
          );
        }

        const isActive = input.initialStatus === "active";

        const [user] = await tx
          .insert(userProfiles)
          .values({
            fullName: input.fullName,
            email: input.email ?? null,
            primaryMobile: phoneE164,
            accountStatus: input.initialStatus,
            activatedAt: isActive ? new Date() : null,
          })
          .returning({ id: userProfiles.id });
        const userId = user!.id;

        await tx.insert(userRoleAssignments).values({
          userId,
          role: "faculty",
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

        const [faculty] = await tx
          .insert(facultyProfiles)
          .values({
            userId,
            collegeId: college.id,
            departmentId: input.departmentId ?? null,
            employeeCode: input.employeeCode,
            fullName: input.fullName,
            designation: input.designation,
            qualification: input.qualification ?? null,
            photoUrl: input.photoUrl?.trim() || null,
            isActive,
            isPublicListed: input.isPublicListed,
          })
          .returning({ id: facultyProfiles.id });
        const fid = faculty!.id;

        for (const ca of input.courseAssignments) {
          await validateCourseTeacherRelation(tx, college.id, ca);
          await tx.insert(facultyCourseAssignments).values({
            facultyId: fid,
            courseId: ca.courseId,
            academicYearId: ca.academicYearId,
            subjectId: ca.subjectId ?? null,
            sectionId: ca.sectionId ?? null,
            isActive: true,
          });
        }

        if (input.classTeacherAssignment) {
          await applyClassTeacherAssignment(
            tx,
            {
              facultyId: fid,
              collegeId: college.id,
              classId: input.classTeacherAssignment.classId,
              sectionId: input.classTeacherAssignment.sectionId,
              academicYearId: input.classTeacherAssignment.academicYearId,
              replaceExisting: input.classTeacherAssignment.replaceExisting,
            },
            actor,
            meta,
          );
        }

        await tx.insert(accountStatusHistory).values({
          userId,
          previousStatus: null,
          newStatus: input.initialStatus,
          reason: "Initial faculty registration",
          changedByUserId: actor.userId,
        });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: college.id,
          action: "faculty.registered",
          entityType: "faculty_profiles",
          entityId: fid,
          newState: {
            employeeCode: input.employeeCode,
            collegeSlug: college.slug,
            departmentId: input.departmentId ?? null,
            status: input.initialStatus,
            courseAssignmentsCount: input.courseAssignments.length,
            hasClassTeacherAssignment: Boolean(input.classTeacherAssignment),
          },
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ? meta.userAgent.slice(0, 300) : null,
        });

        return fid;
      });

      const detail = await fetchFacultyDetail(db, facultyId);
      if (!detail) throw new FacultyDomainError("NOT_FOUND", "Faculty record could not be reloaded.");
      return detail;
    },

    async updateFacultyProfile(facultyId, input, actor, meta) {
      await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(facultyProfiles)
          .where(eq(facultyProfiles.id, facultyId))
          .limit(1);
        if (!existing) throw new FacultyDomainError("NOT_FOUND", "Faculty member not found.");

        await tx
          .update(facultyProfiles)
          .set({
            ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
            ...(input.designation !== undefined ? { designation: input.designation } : {}),
            ...(input.qualification !== undefined ? { qualification: input.qualification } : {}),
            ...(input.photoUrl !== undefined ? { photoUrl: input.photoUrl?.trim() || null } : {}),
            ...(input.isPublicListed !== undefined ? { isPublicListed: input.isPublicListed } : {}),
          })
          .where(eq(facultyProfiles.id, facultyId));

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
          action: "faculty.profile_updated",
          entityType: "faculty_profiles",
          entityId: facultyId,
          previousState: { fullName: existing.fullName, designation: existing.designation },
          newState: { fields: Object.keys(input) },
          ipAddress: meta.ipAddress ?? null,
        });
      });

      return (await fetchFacultyDetail(db, facultyId))!;
    },

    async updateFacultyAffiliation(facultyId, input, actor, meta) {
      await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(facultyProfiles)
          .where(eq(facultyProfiles.id, facultyId))
          .limit(1);
        if (!existing) throw new FacultyDomainError("NOT_FOUND", "Faculty member not found.");

        const [college] = await tx
          .select()
          .from(colleges)
          .where(eq(colleges.slug, input.collegeSlug))
          .limit(1);
        if (!college) throw new FacultyDomainError("NOT_FOUND", "Selected college was not found.");

        await validateDepartmentInCollege(tx, college.id, input.departmentId);

        if (existing.collegeId !== college.id) {
          // Block silent cross-college relocation while active teaching assignments exist in old college
          const activeCourse = await tx
            .select({ id: facultyCourseAssignments.id })
            .from(facultyCourseAssignments)
            .where(
              and(
                eq(facultyCourseAssignments.facultyId, facultyId),
                eq(facultyCourseAssignments.isActive, true),
              ),
            )
            .limit(1);
          const activeCt = await tx
            .select({ id: classTeacherAssignments.id })
            .from(classTeacherAssignments)
            .where(
              and(
                eq(classTeacherAssignments.facultyId, facultyId),
                eq(classTeacherAssignments.isActive, true),
              ),
            )
            .limit(1);
          if (activeCourse.length > 0 || activeCt.length > 0) {
            throw new FacultyDomainError(
              "CONFLICT",
              "Deactivate or reassign active teaching responsibilities before transferring college affiliation.",
            );
          }
        }

        await tx
          .update(facultyProfiles)
          .set({
            collegeId: college.id,
            departmentId: input.departmentId ?? null,
          })
          .where(eq(facultyProfiles.id, facultyId));

        if (existing.userId && existing.collegeId !== college.id) {
          await tx
            .update(userCollegeAssignments)
            .set({ isActive: false, isPrimary: false })
            .where(
              and(
                eq(userCollegeAssignments.userId, existing.userId),
                eq(userCollegeAssignments.collegeId, existing.collegeId),
              ),
            );
          await tx.insert(userCollegeAssignments).values({
            userId: existing.userId,
            collegeId: college.id,
            isPrimary: true,
            isActive: true,
          });
        }

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: college.id,
          action: "faculty.affiliation_updated",
          entityType: "faculty_profiles",
          entityId: facultyId,
          previousState: { collegeId: existing.collegeId, departmentId: existing.departmentId },
          newState: { collegeId: college.id, departmentId: input.departmentId ?? null },
          ipAddress: meta.ipAddress ?? null,
        });
      });

      return (await fetchFacultyDetail(db, facultyId))!;
    },

    async assignCourseTeacher(facultyId, input, actor, meta) {
      await db.transaction(async (tx) => {
        const [fp] = await tx
          .select()
          .from(facultyProfiles)
          .where(eq(facultyProfiles.id, facultyId))
          .limit(1);
        if (!fp) throw new FacultyDomainError("NOT_FOUND", "Faculty member not found.");

        const [college] = await tx
          .select()
          .from(colleges)
          .where(eq(colleges.slug, input.collegeSlug))
          .limit(1);
        if (!college) throw new FacultyDomainError("NOT_FOUND", "Selected college was not found.");
        if (fp.collegeId !== college.id) {
          throw new FacultyDomainError(
            "CROSS_COLLEGE_MISMATCH",
            "Cannot assign a course from a different college than the faculty member's primary college.",
          );
        }

        await validateCourseTeacherRelation(tx, college.id, input);

        // Guard against duplicate active identical assignment while allowing multiple distinct assignments
        const dup = await tx
          .select({ id: facultyCourseAssignments.id })
          .from(facultyCourseAssignments)
          .where(
            and(
              eq(facultyCourseAssignments.facultyId, facultyId),
              eq(facultyCourseAssignments.courseId, input.courseId),
              eq(facultyCourseAssignments.academicYearId, input.academicYearId),
              input.subjectId
                ? eq(facultyCourseAssignments.subjectId, input.subjectId)
                : isNull(facultyCourseAssignments.subjectId),
              input.sectionId
                ? eq(facultyCourseAssignments.sectionId, input.sectionId)
                : isNull(facultyCourseAssignments.sectionId),
              eq(facultyCourseAssignments.isActive, true),
            ),
          )
          .limit(1);
        if (dup.length > 0) {
          throw new FacultyDomainError(
            "CONFLICT",
            "This identical active Course Teacher assignment already exists.",
          );
        }

        const [created] = await tx
          .insert(facultyCourseAssignments)
          .values({
            facultyId,
            courseId: input.courseId,
            academicYearId: input.academicYearId,
            subjectId: input.subjectId ?? null,
            sectionId: input.sectionId ?? null,
            isActive: true,
          })
          .returning({ id: facultyCourseAssignments.id });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: college.id,
          action: "faculty.course_teacher_assigned",
          entityType: "faculty_profiles",
          entityId: facultyId,
          newState: {
            assignmentId: created!.id,
            courseId: input.courseId,
            academicYearId: input.academicYearId,
            subjectId: input.subjectId ?? null,
            sectionId: input.sectionId ?? null,
          },
          ipAddress: meta.ipAddress ?? null,
        });
      });

      return (await fetchFacultyDetail(db, facultyId))!;
    },

    async deactivateCourseAssignment(facultyId, assignmentId, actor, meta) {
      await db.transaction(async (tx) => {
        const [fp] = await tx
          .select()
          .from(facultyProfiles)
          .where(eq(facultyProfiles.id, facultyId))
          .limit(1);
        if (!fp) throw new FacultyDomainError("NOT_FOUND", "Faculty member not found.");

        const [existing] = await tx
          .select()
          .from(facultyCourseAssignments)
          .where(
            and(
              eq(facultyCourseAssignments.id, assignmentId),
              eq(facultyCourseAssignments.facultyId, facultyId),
            ),
          )
          .limit(1);
        if (!existing) throw new FacultyDomainError("NOT_FOUND", "Course Teacher assignment not found.");
        if (!existing.isActive) return;

        await tx
          .update(facultyCourseAssignments)
          .set({ isActive: false })
          .where(eq(facultyCourseAssignments.id, assignmentId));

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: fp.collegeId,
          action: "faculty.course_teacher_deactivated",
          entityType: "faculty_profiles",
          entityId: facultyId,
          previousState: { assignmentId, isActive: true },
          newState: { assignmentId, isActive: false },
          ipAddress: meta.ipAddress ?? null,
        });
      });

      return (await fetchFacultyDetail(db, facultyId))!;
    },

    async assignClassTeacher(facultyId, input, actor, meta) {
      await db.transaction(async (tx) => {
        const [fp] = await tx
          .select()
          .from(facultyProfiles)
          .where(eq(facultyProfiles.id, facultyId))
          .limit(1);
        if (!fp) throw new FacultyDomainError("NOT_FOUND", "Faculty member not found.");

        const [college] = await tx
          .select()
          .from(colleges)
          .where(eq(colleges.slug, input.collegeSlug))
          .limit(1);
        if (!college) throw new FacultyDomainError("NOT_FOUND", "Selected college was not found.");
        if (fp.collegeId !== college.id) {
          throw new FacultyDomainError(
            "CROSS_COLLEGE_MISMATCH",
            "Cannot assign a Class Teacher section from another college.",
          );
        }

        await applyClassTeacherAssignment(
          tx,
          {
            facultyId,
            collegeId: college.id,
            classId: input.classId,
            sectionId: input.sectionId,
            academicYearId: input.academicYearId,
            replaceExisting: input.replaceExisting,
            reason: input.reason,
          },
          actor,
          meta,
        );
      });

      return (await fetchFacultyDetail(db, facultyId))!;
    },

    async deactivateClassTeacherAssignment(facultyId, assignmentId, actor, meta) {
      await db.transaction(async (tx) => {
        const [fp] = await tx
          .select()
          .from(facultyProfiles)
          .where(eq(facultyProfiles.id, facultyId))
          .limit(1);
        if (!fp) throw new FacultyDomainError("NOT_FOUND", "Faculty member not found.");

        const [existing] = await tx
          .select()
          .from(classTeacherAssignments)
          .where(
            and(
              eq(classTeacherAssignments.id, assignmentId),
              eq(classTeacherAssignments.facultyId, facultyId),
            ),
          )
          .limit(1);
        if (!existing) throw new FacultyDomainError("NOT_FOUND", "Class Teacher assignment not found.");
        if (!existing.isActive) return;

        await tx
          .update(classTeacherAssignments)
          .set({ isActive: false, assignedTo: todayIsoDate() })
          .where(eq(classTeacherAssignments.id, assignmentId));

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: fp.collegeId,
          action: "faculty.class_teacher_deactivated",
          entityType: "faculty_profiles",
          entityId: facultyId,
          previousState: { assignmentId, sectionId: existing.sectionId, isActive: true },
          newState: { assignmentId, isActive: false, assignedTo: todayIsoDate() },
          ipAddress: meta.ipAddress ?? null,
        });
      });

      return (await fetchFacultyDetail(db, facultyId))!;
    },

    async updateFacultyStatus(facultyId, input, actor, meta) {
      await db.transaction(async (tx) => {
        const [fp] = await tx
          .select()
          .from(facultyProfiles)
          .where(eq(facultyProfiles.id, facultyId))
          .limit(1);
        if (!fp) throw new FacultyDomainError("NOT_FOUND", "Faculty member not found.");

        let prevAccountStatus: AccountStatus | null = null;
        if (fp.userId) {
          const [up] = await tx
            .select()
            .from(userProfiles)
            .where(eq(userProfiles.id, fp.userId))
            .limit(1);
          prevAccountStatus = up?.accountStatus ?? null;

          await tx
            .update(userProfiles)
            .set({
              accountStatus: input.status,
              ...(input.status === "active" && !up?.activatedAt ? { activatedAt: new Date() } : {}),
            })
            .where(eq(userProfiles.id, fp.userId));

          await tx.insert(accountStatusHistory).values({
            userId: fp.userId,
            previousStatus: prevAccountStatus,
            newStatus: input.status,
            reason: input.reason,
            changedByUserId: actor.userId,
          });

          if (input.status === "suspended" || input.status === "deactivated") {
            await tx
              .update(authSessions)
              .set({ revokedAt: new Date(), revokedByUserId: actor.userId, revokeReason: `faculty_${input.status}` })
              .where(and(eq(authSessions.userId, fp.userId), isNull(authSessions.revokedAt)));
          }
        }

        await tx
          .update(facultyProfiles)
          .set({ isActive: input.status === "active" })
          .where(eq(facultyProfiles.id, facultyId));

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: fp.collegeId,
          action: "faculty.status_updated",
          entityType: "faculty_profiles",
          entityId: facultyId,
          previousState: { accountStatus: prevAccountStatus, isActive: fp.isActive },
          newState: { accountStatus: input.status, isActive: input.status === "active", reason: input.reason },
          ipAddress: meta.ipAddress ?? null,
        });
      });

      return (await fetchFacultyDetail(db, facultyId))!;
    },

    async createMobileChangeRequest(facultyId, input, actor, meta) {
      const newMobileE164 = normalizeIndianPhoneE164(input.newPhone);
      if (!newMobileE164) {
        throw new FacultyDomainError("VALIDATION_ERROR", "Invalid 10-digit Indian mobile number.");
      }

      return db.transaction(async (tx) => {
        const [fp] = await tx
          .select()
          .from(facultyProfiles)
          .where(eq(facultyProfiles.id, facultyId))
          .limit(1);
        if (!fp || !fp.userId) {
          throw new FacultyDomainError("NOT_FOUND", "Faculty account not found.");
        }

        const [up] = await tx
          .select()
          .from(userProfiles)
          .where(eq(userProfiles.id, fp.userId))
          .limit(1);
        if (!up || !up.primaryMobile) {
          throw new FacultyDomainError("NOT_FOUND", "Faculty user profile or mobile number not found.");
        }
        if (up.primaryMobile === newMobileE164) {
          throw new FacultyDomainError("CONFLICT", "New mobile number matches the current registered mobile.");
        }

        const [taken] = await tx
          .select({ id: userProfiles.id })
          .from(userProfiles)
          .where(eq(userProfiles.primaryMobile, newMobileE164))
          .limit(1);
        if (taken) {
          throw new FacultyDomainError("CONFLICT", "This mobile number is already assigned to another account.");
        }

        const [reqRow] = await tx
          .insert(mobileNumberChangeRequests)
          .values({
            userId: fp.userId,
            oldMobileE164: up.primaryMobile,
            newMobileE164,
            reason: input.reason,
            status: "requested",
            requestedByUserId: actor.userId,
          })
          .returning({ id: mobileNumberChangeRequests.id });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: fp.collegeId,
          action: "faculty.mobile_change_requested",
          entityType: "faculty_profiles",
          entityId: facultyId,
          newState: { requestId: reqRow!.id, status: "requested" },
          ipAddress: meta.ipAddress ?? null,
        });

        return { requestId: reqRow!.id, status: "requested" as const };
      });
    },

    async completeMobileChangeRequest(facultyId, requestId, actor, meta) {
      return db.transaction(async (tx) => {
        const [fp] = await tx
          .select()
          .from(facultyProfiles)
          .where(eq(facultyProfiles.id, facultyId))
          .limit(1);
        if (!fp || !fp.userId) throw new FacultyDomainError("NOT_FOUND", "Faculty account not found.");

        const [reqRow] = await tx
          .select()
          .from(mobileNumberChangeRequests)
          .where(
            and(
              eq(mobileNumberChangeRequests.id, requestId),
              eq(mobileNumberChangeRequests.userId, fp.userId),
            ),
          )
          .limit(1);
        if (!reqRow) throw new FacultyDomainError("NOT_FOUND", "Mobile change request not found.");
        if (reqRow.status === "completed" || reqRow.status === "rejected") {
          throw new FacultyDomainError("CONFLICT", "This mobile change request is already closed.");
        }

        const [taken] = await tx
          .select({ id: userProfiles.id })
          .from(userProfiles)
          .where(eq(userProfiles.primaryMobile, reqRow.newMobileE164))
          .limit(1);
        if (taken && taken.id !== fp.userId) {
          throw new FacultyDomainError("CONFLICT", "Target mobile number is now registered to another account.");
        }

        await tx
          .update(userProfiles)
          .set({ primaryMobile: reqRow.newMobileE164 })
          .where(eq(userProfiles.id, fp.userId));

        await tx
          .update(userMobileNumbers)
          .set({ isPrimary: false })
          .where(eq(userMobileNumbers.userId, fp.userId));

        const [existingMob] = await tx
          .select()
          .from(userMobileNumbers)
          .where(
            and(
              eq(userMobileNumbers.userId, fp.userId),
              eq(userMobileNumbers.mobileE164, reqRow.newMobileE164),
            ),
          )
          .limit(1);
        if (existingMob) {
          await tx
            .update(userMobileNumbers)
            .set({ isPrimary: true, isVerified: true, verifiedAt: new Date() })
            .where(eq(userMobileNumbers.id, existingMob.id));
        } else {
          await tx.insert(userMobileNumbers).values({
            userId: fp.userId,
            mobileE164: reqRow.newMobileE164,
            isPrimary: true,
            isVerified: true,
            verifiedAt: new Date(),
          });
        }

        await tx
          .update(mobileNumberChangeRequests)
          .set({ status: "completed", completedAt: new Date(), approvedByUserId: actor.userId })
          .where(eq(mobileNumberChangeRequests.id, requestId));

        const revoked = await tx
          .update(authSessions)
          .set({ revokedAt: new Date(), revokedByUserId: actor.userId, revokeReason: "mobile_number_changed" })
          .where(and(eq(authSessions.userId, fp.userId), isNull(authSessions.revokedAt)))
          .returning({ id: authSessions.id });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: fp.collegeId,
          action: "faculty.mobile_change_completed",
          entityType: "faculty_profiles",
          entityId: facultyId,
          newState: { requestId, revokedSessions: revoked.length },
          ipAddress: meta.ipAddress ?? null,
        });

        return { userId: fp.userId, revokedSessions: revoked.length };
      });
    },
  };
}
