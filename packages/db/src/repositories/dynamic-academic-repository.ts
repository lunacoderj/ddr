import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import type {
  AcademicDependencySummary,
  AcademicEntityStatus,
  AuthSessionUser,
  CollegeImageRecord,
  CollegeSlug,
  CourseAcademicYearRecord,
  CourseCurriculumSemesterRecord,
  CourseImageRecord,
  CourseTrainingRecord,
  CreateCollegeImageInput,
  CreateCourseAcademicYearInput,
  CreateCourseCurriculumSemesterInput,
  CreateCourseImageInput,
  CreateCourseTrainingInput,
  CreateDynamicCourseInput,
  CreateDynamicSubjectInput,
  CreateSubjectResourceInput,
  DynamicCollegeRecord,
  DynamicCourseRecord,
  DynamicSubjectRecord,
  PublicDynamicCollegeDetail,
  PublicDynamicCollegeSummary,
  PublicDynamicCourseDetail,
  PublicDynamicCourseSummary,
  PublicDynamicSubjectNode,
  ReorderAcademicItemsInput,
  SubjectResourceRecord,
  UpdateCollegeImageInput,
  UpdateCourseAcademicYearInput,
  UpdateCourseCurriculumSemesterInput,
  UpdateCourseImageInput,
  UpdateCourseTrainingInput,
  UpdateDynamicCollegeInput,
  UpdateDynamicCourseInput,
  UpdateDynamicSubjectInput,
  UpdateSubjectResourceInput,
} from "@ddr/contracts";
import type { DdrDatabase } from "../client.ts";
import {
  auditLogs,
  collegeImages,
  colleges,
  courseAcademicYears,
  courseCurriculumSemesters,
  courseImages,
  courses,
  courseTraining,
  departments,
  facultyProfiles,
  subjectResources,
  subjects,
} from "../schema/index.ts";
import type { RequestMeta } from "./auth-repository.ts";

export class DynamicAcademicDomainError extends Error {
  readonly code: "NOT_FOUND" | "CONFLICT" | "HAS_DEPENDENTS" | "VALIDATION";
  readonly details?: Record<string, unknown>;

  constructor(
    code: DynamicAcademicDomainError["code"],
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "DynamicAcademicDomainError";
    this.code = code;
    this.details = details;
  }
}

type DbOrTx = DdrDatabase | Parameters<Parameters<DdrDatabase["transaction"]>[0]>[0];

async function writeAudit(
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

function toIso(v: Date | string | null | undefined): string {
  if (!v) return new Date(0).toISOString();
  return v instanceof Date ? v.toISOString() : new Date(v).toISOString();
}

function toNum(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export interface DynamicAcademicRepository {
  // Admin — Colleges
  listColleges(includeArchived?: boolean): Promise<DynamicCollegeRecord[]>;
  getCollegeById(id: string): Promise<DynamicCollegeRecord | null>;
  updateCollege(
    id: string,
    input: UpdateDynamicCollegeInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<DynamicCollegeRecord>;
  getCollegeDependencies(id: string): Promise<AcademicDependencySummary>;
  archiveCollege(
    id: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<DynamicCollegeRecord>;
  restoreCollege(
    id: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<DynamicCollegeRecord>;

  // Admin — College Images
  listCollegeImages(collegeId?: string): Promise<CollegeImageRecord[]>;
  createCollegeImage(
    input: CreateCollegeImageInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<CollegeImageRecord>;
  updateCollegeImage(
    id: string,
    input: UpdateCollegeImageInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<CollegeImageRecord>;
  deleteCollegeImage(
    id: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ storageKey: string | null }>;
  reorderCollegeImages(
    input: ReorderAcademicItemsInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<void>;

  // Admin — Courses
  listCourses(filters?: {
    collegeId?: string;
    status?: AcademicEntityStatus;
    verificationStatus?: "pending" | "verified";
    search?: string;
    includeArchived?: boolean;
  }): Promise<DynamicCourseRecord[]>;
  getCourseById(id: string): Promise<DynamicCourseRecord | null>;
  createCourse(
    input: CreateDynamicCourseInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<DynamicCourseRecord>;
  updateCourse(
    id: string,
    input: UpdateDynamicCourseInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<DynamicCourseRecord>;
  getCourseDependencies(id: string): Promise<AcademicDependencySummary>;
  archiveCourse(
    id: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<DynamicCourseRecord>;
  restoreCourse(
    id: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<DynamicCourseRecord>;
  deleteCourse(id: string, actor: AuthSessionUser, meta: RequestMeta): Promise<void>;
  reorderCourses(
    input: ReorderAcademicItemsInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<void>;

  // Admin — Course Images
  listCourseImages(courseId?: string): Promise<CourseImageRecord[]>;
  createCourseImage(
    input: CreateCourseImageInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<CourseImageRecord>;
  updateCourseImage(
    id: string,
    input: UpdateCourseImageInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<CourseImageRecord>;
  deleteCourseImage(
    id: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ storageKey: string | null }>;
  reorderCourseImages(
    input: ReorderAcademicItemsInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<void>;

  // Admin — Course Academic Years
  listCourseAcademicYears(courseId?: string): Promise<CourseAcademicYearRecord[]>;
  createCourseAcademicYear(
    input: CreateCourseAcademicYearInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<CourseAcademicYearRecord>;
  updateCourseAcademicYear(
    id: string,
    input: UpdateCourseAcademicYearInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<CourseAcademicYearRecord>;
  getCourseAcademicYearDependencies(id: string): Promise<AcademicDependencySummary>;
  deleteCourseAcademicYear(id: string, actor: AuthSessionUser, meta: RequestMeta): Promise<void>;
  reorderCourseAcademicYears(
    input: ReorderAcademicItemsInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<void>;

  // Admin — Course Curriculum Semesters
  listCourseCurriculumSemesters(
    courseId?: string,
    academicYearId?: string,
  ): Promise<CourseCurriculumSemesterRecord[]>;
  createCourseCurriculumSemester(
    input: CreateCourseCurriculumSemesterInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<CourseCurriculumSemesterRecord>;
  updateCourseCurriculumSemester(
    id: string,
    input: UpdateCourseCurriculumSemesterInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<CourseCurriculumSemesterRecord>;
  getCurriculumSemesterDependencies(id: string): Promise<AcademicDependencySummary>;
  deleteCourseCurriculumSemester(
    id: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<void>;
  reorderCourseCurriculumSemesters(
    input: ReorderAcademicItemsInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<void>;

  // Admin — Subjects (Extended)
  listSubjects(filters?: {
    courseId?: string;
    courseAcademicYearId?: string;
    curriculumSemesterId?: string;
    status?: AcademicEntityStatus;
  }): Promise<DynamicSubjectRecord[]>;
  createSubject(
    input: CreateDynamicSubjectInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<DynamicSubjectRecord>;
  updateSubject(
    id: string,
    input: UpdateDynamicSubjectInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<DynamicSubjectRecord>;
  getSubjectDependencies(id: string): Promise<AcademicDependencySummary>;
  deleteSubject(id: string, actor: AuthSessionUser, meta: RequestMeta): Promise<void>;
  reorderSubjects(
    input: ReorderAcademicItemsInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<void>;

  // Admin — Course Training
  listCourseTraining(courseId?: string): Promise<CourseTrainingRecord[]>;
  createCourseTraining(
    input: CreateCourseTrainingInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<CourseTrainingRecord>;
  updateCourseTraining(
    id: string,
    input: UpdateCourseTrainingInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<CourseTrainingRecord>;
  deleteCourseTraining(id: string, actor: AuthSessionUser, meta: RequestMeta): Promise<void>;
  reorderCourseTraining(
    input: ReorderAcademicItemsInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<void>;

  // Admin — Subject Resources
  listSubjectResources(subjectId?: string, courseId?: string): Promise<SubjectResourceRecord[]>;
  createSubjectResource(
    input: CreateSubjectResourceInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<SubjectResourceRecord>;
  updateSubjectResource(
    id: string,
    input: UpdateSubjectResourceInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<SubjectResourceRecord>;
  deleteSubjectResource(
    id: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ storageKey: string | null }>;
  reorderSubjectResources(
    input: ReorderAcademicItemsInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<void>;

  // Public read-only endpoints (strictly published + non-deleted)
  listPublicColleges(): Promise<PublicDynamicCollegeSummary[]>;
  getPublicCollegeDetail(slug: string): Promise<PublicDynamicCollegeDetail | null>;
  listPublicCourses(collegeSlug?: string): Promise<PublicDynamicCourseSummary[]>;
  getPublicCourseDetail(slug: string): Promise<PublicDynamicCourseDetail | null>;
  isStorageKeyPubliclyAccessible(storageKey: string): Promise<boolean>;
}

export function createDrizzleDynamicAcademicRepository(rawDb: unknown): DynamicAcademicRepository {
  const db = rawDb as DdrDatabase;

  async function mapColleges(whereArchived: boolean): Promise<DynamicCollegeRecord[]> {
    const cond = whereArchived ? sql`true` : sql`c.deleted_at IS NULL`;
    const res = await db.execute<Record<string, unknown>>(sql`
      SELECT
        c.*,
        (SELECT COUNT(*)::int FROM public.courses cr WHERE cr.college_id = c.id AND cr.deleted_at IS NULL) AS courses_count,
        (SELECT COUNT(*)::int FROM public.college_images ci WHERE ci.college_id = c.id) AS images_count,
        (SELECT COUNT(*)::int FROM public.departments d WHERE d.college_id = c.id) AS departments_count
      FROM public.colleges c
      WHERE ${cond}
      ORDER BY c.display_order ASC, c.name ASC
    `);
    return res.rows.map((r) => ({
      id: String(r.id),
      slug: r.slug as CollegeSlug,
      code: String(r.code),
      name: String(r.name),
      shortName: String(r.short_name),
      shortDescription: r.short_description ? String(r.short_description) : null,
      overview: r.overview ? String(r.overview) : null,
      collegeType: r.college_type ? String(r.college_type) : null,
      affiliationText: r.affiliation_text ? String(r.affiliation_text) : null,
      establishedYear: r.established_year === null || r.established_year === undefined ? null : toNum(r.established_year),
      address: r.address ? String(r.address) : null,
      city: r.city ? String(r.city) : null,
      district: r.district ? String(r.district) : null,
      state: r.state ? String(r.state) : null,
      pincode: r.pincode ? String(r.pincode) : null,
      contactNumber: r.contact_number ? String(r.contact_number) : null,
      email: r.email ? String(r.email) : null,
      website: r.website ? String(r.website) : null,
      principalName: r.principal_name ? String(r.principal_name) : null,
      logoUrl: r.logo_url ? String(r.logo_url) : null,
      coverImageUrl: r.cover_image_url ? String(r.cover_image_url) : null,
      status: (r.status as AcademicEntityStatus) ?? "published",
      isPublished: Boolean(r.is_published),
      displayOrder: toNum(r.display_order),
      associatedHospitalName: r.associated_hospital_name ? String(r.associated_hospital_name) : null,
      associatedHospitalDescription: r.associated_hospital_description
        ? String(r.associated_hospital_description)
        : null,
      deletedAtIso: r.deleted_at ? toIso(r.deleted_at as Date | string) : null,
      coursesCount: toNum(r.courses_count),
      imagesCount: toNum(r.images_count),
      departmentsCount: toNum(r.departments_count),
      createdAtIso: toIso(r.created_at as Date | string),
      updatedAtIso: toIso(r.updated_at as Date | string),
    }));
  }

  async function mapCourseRowById(id: string): Promise<DynamicCourseRecord | null> {
    const res = await db.execute<Record<string, unknown>>(sql`
      SELECT
        cr.*,
        c.slug AS college_slug,
        c.name AS college_name,
        d.name AS department_name,
        p.name AS program_name,
        (SELECT COUNT(*)::int FROM public.course_academic_years y WHERE y.course_id = cr.id) AS years_count,
        (SELECT COUNT(*)::int FROM public.subjects s WHERE s.course_id = cr.id) AS subjects_count,
        (SELECT COUNT(*)::int FROM public.course_images ci WHERE ci.course_id = cr.id) AS images_count,
        (SELECT COUNT(*)::int FROM public.course_training ct WHERE ct.course_id = cr.id) AS training_count
      FROM public.courses cr
      INNER JOIN public.colleges c ON c.id = cr.college_id
      LEFT JOIN public.departments d ON d.id = cr.department_id
      LEFT JOIN public.academic_programs p ON p.id = cr.program_id
      WHERE cr.id = ${id}::uuid
      LIMIT 1
    `);
    const r = res.rows[0];
    if (!r) return null;
    return rowToCourse(r);
  }

  function rowToCourse(r: Record<string, unknown>): DynamicCourseRecord {
    return {
      id: String(r.id),
      collegeId: String(r.college_id),
      collegeSlug: r.college_slug as CollegeSlug,
      collegeName: String(r.college_name),
      departmentId: r.department_id ? String(r.department_id) : null,
      departmentName: r.department_name ? String(r.department_name) : null,
      programId: r.program_id ? String(r.program_id) : null,
      programName: r.program_name ? String(r.program_name) : null,
      slug: String(r.slug),
      code: String(r.code),
      title: String(r.title),
      shortName: r.short_name ? String(r.short_name) : null,
      level: r.level ? String(r.level) : null,
      courseCategory: r.course_category ? String(r.course_category) : null,
      summary: r.summary ? String(r.summary) : null,
      overview: r.overview ? String(r.overview) : null,
      eligibilityText: r.eligibility_text ? String(r.eligibility_text) : null,
      admissionInformation: r.admission_information ? String(r.admission_information) : null,
      durationValue: r.duration_value === null || r.duration_value === undefined ? null : toNum(r.duration_value),
      durationUnit: (r.duration_unit as DynamicCourseRecord["durationUnit"]) ?? null,
      durationText: r.duration_text ? String(r.duration_text) : null,
      intakeText: r.intake_text ? String(r.intake_text) : null,
      totalAcademicYears:
        r.total_academic_years === null || r.total_academic_years === undefined
          ? null
          : toNum(r.total_academic_years),
      totalSemesters:
        r.total_semesters === null || r.total_semesters === undefined
          ? null
          : toNum(r.total_semesters),
      internshipDuration: r.internship_duration ? String(r.internship_duration) : null,
      internshipDescription: r.internship_description ? String(r.internship_description) : null,
      careerOpportunities: r.career_opportunities ? String(r.career_opportunities) : null,
      trainingOverview: r.training_overview ? String(r.training_overview) : null,
      syllabusDocumentUrl: r.syllabus_document_url ? String(r.syllabus_document_url) : null,
      courseCoverImageUrl: r.course_cover_image_url ? String(r.course_cover_image_url) : null,
      syllabusHighlights: Array.isArray(r.syllabus_highlights)
        ? r.syllabus_highlights.map((x) => String(x))
        : [],
      status: (r.status as AcademicEntityStatus) ?? "draft",
      verificationStatus: (r.verification_status as DynamicCourseRecord["verificationStatus"]) ?? "pending",
      isPublished: Boolean(r.is_published),
      displayOrder: toNum(r.display_order),
      deletedAtIso: r.deleted_at ? toIso(r.deleted_at as Date | string) : null,
      yearsCount: toNum(r.years_count),
      subjectsCount: toNum(r.subjects_count),
      imagesCount: toNum(r.images_count),
      trainingCount: toNum(r.training_count),
      createdAtIso: toIso(r.created_at as Date | string),
      updatedAtIso: toIso(r.updated_at as Date | string),
    };
  }

  async function mapSubjectById(id: string): Promise<DynamicSubjectRecord | null> {
    const res = await db.execute<Record<string, unknown>>(sql`
      SELECT
        s.*,
        cr.title AS course_title,
        c.slug AS college_slug,
        y.year_title,
        cs.semester_name,
        (SELECT COUNT(*)::int FROM public.subject_resources sr WHERE sr.subject_id = s.id) AS resources_count
      FROM public.subjects s
      INNER JOIN public.courses cr ON cr.id = s.course_id
      INNER JOIN public.colleges c ON c.id = cr.college_id
      LEFT JOIN public.course_academic_years y ON y.id = s.course_academic_year_id
      LEFT JOIN public.course_curriculum_semesters cs ON cs.id = s.curriculum_semester_id
      WHERE s.id = ${id}::uuid
      LIMIT 1
    `);
    const r = res.rows[0];
    return r ? rowToSubject(r) : null;
  }

  function rowToSubject(r: Record<string, unknown>): DynamicSubjectRecord {
    return {
      id: String(r.id),
      courseId: String(r.course_id),
      courseTitle: String(r.course_title),
      collegeSlug: r.college_slug as CollegeSlug,
      courseAcademicYearId: r.course_academic_year_id ? String(r.course_academic_year_id) : null,
      yearTitle: r.year_title ? String(r.year_title) : null,
      curriculumSemesterId: r.curriculum_semester_id ? String(r.curriculum_semester_id) : null,
      semesterName: r.semester_name ? String(r.semester_name) : null,
      semesterNumber: toNum(r.semester_number),
      code: String(r.code),
      title: String(r.title),
      description: r.description ? String(r.description) : null,
      subjectType: (r.subject_type as DynamicSubjectRecord["subjectType"]) ?? "Theory",
      credits: String(r.credits ?? "0"),
      isElective: Boolean(r.is_elective),
      theoryHours: r.theory_hours === null || r.theory_hours === undefined ? null : toNum(r.theory_hours),
      practicalHours:
        r.practical_hours === null || r.practical_hours === undefined
          ? null
          : toNum(r.practical_hours),
      clinicalHours:
        r.clinical_hours === null || r.clinical_hours === undefined
          ? null
          : toNum(r.clinical_hours),
      syllabusUrl: r.syllabus_url ? String(r.syllabus_url) : null,
      status: (r.status as AcademicEntityStatus) ?? "published",
      displayOrder: toNum(r.display_order),
      resourcesCount: toNum(r.resources_count),
      createdAtIso: toIso(r.created_at as Date | string),
      updatedAtIso: toIso(r.updated_at as Date | string),
    };
  }

  async function computeCollegeDeps(id: string): Promise<AcademicDependencySummary> {
    const res = await db.execute<Record<string, unknown>>(sql`
      SELECT
        (SELECT COUNT(*)::int FROM public.courses WHERE college_id = ${id}::uuid) AS courses,
        (SELECT COUNT(*)::int FROM public.departments WHERE college_id = ${id}::uuid) AS departments,
        (SELECT COUNT(*)::int FROM public.academic_programs WHERE college_id = ${id}::uuid) AS programs,
        (SELECT COUNT(*)::int FROM public.classes WHERE college_id = ${id}::uuid) AS classes,
        (SELECT COUNT(*)::int FROM public.student_admissions WHERE college_id = ${id}::uuid) AS admissions,
        (SELECT COUNT(*)::int FROM public.faculty_profiles WHERE college_id = ${id}::uuid) AS faculty,
        (SELECT COUNT(*)::int FROM public.college_images WHERE college_id = ${id}::uuid) AS images
    `);
    const r = res.rows[0] ?? {};
    const breakdown: Record<string, number> = {
      courses: toNum(r.courses),
      departments: toNum(r.departments),
      programs: toNum(r.programs),
      classes: toNum(r.classes),
      admissions: toNum(r.admissions),
      faculty: toNum(r.faculty),
      images: toNum(r.images),
    };
    const totalDependents = Object.values(breakdown).reduce((a, b) => a + b, 0);
    return {
      entityType: "college",
      entityId: id,
      canHardDelete: totalDependents === 0,
      totalDependents,
      breakdown,
    };
  }

  async function computeCourseDeps(id: string): Promise<AcademicDependencySummary> {
    const res = await db.execute<Record<string, unknown>>(sql`
      SELECT
        (SELECT COUNT(*)::int FROM public.course_academic_years WHERE course_id = ${id}::uuid) AS curriculum_years,
        (SELECT COUNT(*)::int FROM public.subjects WHERE course_id = ${id}::uuid) AS subjects,
        (SELECT COUNT(*)::int FROM public.course_images WHERE course_id = ${id}::uuid) AS images,
        (SELECT COUNT(*)::int FROM public.course_training WHERE course_id = ${id}::uuid) AS training_records,
        (SELECT COUNT(*)::int FROM public.semesters WHERE course_id = ${id}::uuid) AS cohort_semesters,
        (SELECT COUNT(*)::int FROM public.classes WHERE course_id = ${id}::uuid) AS classes,
        (SELECT COUNT(*)::int FROM public.student_admissions WHERE course_id = ${id}::uuid) AS admissions
    `);
    const r = res.rows[0] ?? {};
    const breakdown: Record<string, number> = {
      curriculum_years: toNum(r.curriculum_years),
      subjects: toNum(r.subjects),
      images: toNum(r.images),
      training_records: toNum(r.training_records),
      cohort_semesters: toNum(r.cohort_semesters),
      classes: toNum(r.classes),
      admissions: toNum(r.admissions),
    };
    const totalDependents = Object.values(breakdown).reduce((a, b) => a + b, 0);
    return {
      entityType: "course",
      entityId: id,
      canHardDelete: totalDependents === 0,
      totalDependents,
      breakdown,
    };
  }

  return {
    // ------------------------------------------------------------------------
    // Colleges
    // ------------------------------------------------------------------------
    async listColleges(includeArchived = false) {
      return mapColleges(includeArchived);
    },

    async getCollegeById(id) {
      const all = await mapColleges(true);
      return all.find((c) => c.id === id) ?? null;
    },

    async updateCollege(id, input, actor, meta) {
      await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(colleges).where(eq(colleges.id, id)).limit(1);
        if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "College not found.");

        const nextStatus = input.status ?? (existing.status as AcademicEntityStatus);
        const isPublished = nextStatus === "published";

        await tx
          .update(colleges)
          .set({
            ...(input.code !== undefined ? { code: input.code } : {}),
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.shortName !== undefined ? { shortName: input.shortName } : {}),
            ...(input.shortDescription !== undefined ? { shortDescription: input.shortDescription } : {}),
            ...(input.overview !== undefined ? { overview: input.overview } : {}),
            ...(input.collegeType !== undefined ? { collegeType: input.collegeType } : {}),
            ...(input.affiliationText !== undefined ? { affiliationText: input.affiliationText } : {}),
            ...(input.establishedYear !== undefined ? { establishedYear: input.establishedYear } : {}),
            ...(input.address !== undefined ? { address: input.address } : {}),
            ...(input.city !== undefined ? { city: input.city } : {}),
            ...(input.district !== undefined ? { district: input.district } : {}),
            ...(input.state !== undefined ? { state: input.state } : {}),
            ...(input.pincode !== undefined ? { pincode: input.pincode } : {}),
            ...(input.contactNumber !== undefined ? { contactNumber: input.contactNumber } : {}),
            ...(input.email !== undefined ? { email: input.email } : {}),
            ...(input.website !== undefined ? { website: input.website } : {}),
            ...(input.principalName !== undefined ? { principalName: input.principalName } : {}),
            ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl } : {}),
            ...(input.coverImageUrl !== undefined ? { coverImageUrl: input.coverImageUrl } : {}),
            ...(input.displayOrder !== undefined ? { displayOrder: input.displayOrder } : {}),
            ...(input.associatedHospitalName !== undefined
              ? { associatedHospitalName: input.associatedHospitalName }
              : {}),
            ...(input.associatedHospitalDescription !== undefined
              ? { associatedHospitalDescription: input.associatedHospitalDescription }
              : {}),
            status: nextStatus,
            isPublished,
          })
          .where(eq(colleges.id, id));

        await writeAudit(
          tx,
          meta,
          actor,
          id,
          "dynamic_college.updated",
          "college",
          id,
          { name: existing.name, status: existing.status, isPublished: existing.isPublished },
          { ...input, status: nextStatus, isPublished },
        );
      });
      const updated = await this.getCollegeById(id);
      if (!updated) throw new DynamicAcademicDomainError("NOT_FOUND", "College not found.");
      return updated;
    },

    async getCollegeDependencies(id) {
      const [existing] = await db.select().from(colleges).where(eq(colleges.id, id)).limit(1);
      if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "College not found.");
      return computeCollegeDeps(id);
    },

    async archiveCollege(id, actor, meta) {
      await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(colleges).where(eq(colleges.id, id)).limit(1);
        if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "College not found.");
        await tx
          .update(colleges)
          .set({ status: "inactive", isPublished: false, deletedAt: new Date() })
          .where(eq(colleges.id, id));
        await writeAudit(
          tx,
          meta,
          actor,
          id,
          "dynamic_college.archived",
          "college",
          id,
          { status: existing.status, isPublished: existing.isPublished },
          { status: "inactive", isPublished: false, archived: true },
        );
      });
      const updated = await this.getCollegeById(id);
      if (!updated) throw new DynamicAcademicDomainError("NOT_FOUND", "College not found.");
      return updated;
    },

    async restoreCollege(id, actor, meta) {
      await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(colleges).where(eq(colleges.id, id)).limit(1);
        if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "College not found.");
        await tx
          .update(colleges)
          .set({ status: "draft", isPublished: false, deletedAt: null })
          .where(eq(colleges.id, id));
        await writeAudit(
          tx,
          meta,
          actor,
          id,
          "dynamic_college.restored",
          "college",
          id,
          { status: existing.status, deletedAt: existing.deletedAt },
          { status: "draft", isPublished: false, deletedAt: null },
        );
      });
      const updated = await this.getCollegeById(id);
      if (!updated) throw new DynamicAcademicDomainError("NOT_FOUND", "College not found.");
      return updated;
    },

    // ------------------------------------------------------------------------
    // College Images
    // ------------------------------------------------------------------------
    async listCollegeImages(collegeId) {
      const cond = collegeId ? sql`ci.college_id = ${collegeId}::uuid` : sql`true`;
      const res = await db.execute<Record<string, unknown>>(sql`
        SELECT ci.*, c.name AS college_name, c.slug AS college_slug
        FROM public.college_images ci
        INNER JOIN public.colleges c ON c.id = ci.college_id
        WHERE ${cond}
        ORDER BY ci.display_order ASC, ci.created_at DESC
      `);
      return res.rows.map((r) => ({
        id: String(r.id),
        collegeId: String(r.college_id),
        collegeName: String(r.college_name),
        collegeSlug: r.college_slug as CollegeSlug,
        storageKey: r.storage_key ? String(r.storage_key) : null,
        imageUrl: String(r.image_url),
        imageTitle: String(r.image_title),
        imageDescription: r.image_description ? String(r.image_description) : null,
        imageCategory: r.image_category as CollegeImageRecord["imageCategory"],
        altText: r.alt_text ? String(r.alt_text) : null,
        mimeType: r.mime_type ? String(r.mime_type) : null,
        fileSizeBytes:
          r.file_size_bytes === null || r.file_size_bytes === undefined
            ? null
            : toNum(r.file_size_bytes),
        displayOrder: toNum(r.display_order),
        isFeatured: Boolean(r.is_featured),
        createdAtIso: toIso(r.created_at as Date | string),
        updatedAtIso: toIso(r.updated_at as Date | string),
      }));
    },

    async createCollegeImage(input, actor, meta) {
      const id = await db.transaction(async (tx) => {
        const [col] = await tx.select().from(colleges).where(eq(colleges.id, input.collegeId)).limit(1);
        if (!col) throw new DynamicAcademicDomainError("NOT_FOUND", "College not found.");
        const [inserted] = await tx
          .insert(collegeImages)
          .values({
            collegeId: input.collegeId,
            storageKey: input.storageKey ?? null,
            imageUrl: input.imageUrl,
            imageTitle: input.imageTitle,
            imageDescription: input.imageDescription ?? null,
            imageCategory: input.imageCategory,
            altText: input.altText ?? null,
            mimeType: input.mimeType ?? null,
            fileSizeBytes: input.fileSizeBytes ?? null,
            displayOrder: input.displayOrder,
            isFeatured: input.isFeatured,
          })
          .returning({ id: collegeImages.id });
        await writeAudit(
          tx,
          meta,
          actor,
          input.collegeId,
          "college_image.created",
          "college_image",
          inserted!.id,
          null,
          { imageTitle: input.imageTitle, imageCategory: input.imageCategory, isFeatured: input.isFeatured },
        );
        return inserted!.id;
      });
      const rows = await this.listCollegeImages(input.collegeId);
      const found = rows.find((x) => x.id === id);
      if (!found) throw new DynamicAcademicDomainError("NOT_FOUND", "College image not found.");
      return found;
    },

    async updateCollegeImage(id, input, actor, meta) {
      const collegeId = await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(collegeImages)
          .where(eq(collegeImages.id, id))
          .limit(1);
        if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "College image not found.");
        await tx
          .update(collegeImages)
          .set({
            ...(input.storageKey !== undefined ? { storageKey: input.storageKey } : {}),
            ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
            ...(input.imageTitle !== undefined ? { imageTitle: input.imageTitle } : {}),
            ...(input.imageDescription !== undefined ? { imageDescription: input.imageDescription } : {}),
            ...(input.imageCategory !== undefined ? { imageCategory: input.imageCategory } : {}),
            ...(input.altText !== undefined ? { altText: input.altText } : {}),
            ...(input.mimeType !== undefined ? { mimeType: input.mimeType } : {}),
            ...(input.fileSizeBytes !== undefined ? { fileSizeBytes: input.fileSizeBytes } : {}),
            ...(input.displayOrder !== undefined ? { displayOrder: input.displayOrder } : {}),
            ...(input.isFeatured !== undefined ? { isFeatured: input.isFeatured } : {}),
          })
          .where(eq(collegeImages.id, id));
        await writeAudit(
          tx,
          meta,
          actor,
          existing.collegeId,
          "college_image.updated",
          "college_image",
          id,
          { imageTitle: existing.imageTitle, displayOrder: existing.displayOrder },
          { ...input },
        );
        return existing.collegeId;
      });
      const rows = await this.listCollegeImages(collegeId);
      const found = rows.find((x) => x.id === id);
      if (!found) throw new DynamicAcademicDomainError("NOT_FOUND", "College image not found.");
      return found;
    },

    async deleteCollegeImage(id, actor, meta) {
      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(collegeImages)
          .where(eq(collegeImages.id, id))
          .limit(1);
        if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "College image not found.");
        await tx.delete(collegeImages).where(eq(collegeImages.id, id));
        await writeAudit(
          tx,
          meta,
          actor,
          existing.collegeId,
          "college_image.deleted",
          "college_image",
          id,
          { imageTitle: existing.imageTitle, storageKey: existing.storageKey },
          null,
        );
        return { storageKey: existing.storageKey };
      });
    },

    async reorderCollegeImages(input, actor, meta) {
      await db.transaction(async (tx) => {
        for (const item of input.items) {
          await tx
            .update(collegeImages)
            .set({ displayOrder: item.displayOrder })
            .where(eq(collegeImages.id, item.id));
        }
        await writeAudit(
          tx,
          meta,
          actor,
          null,
          "college_image.reordered",
          "college_image",
          input.items[0]!.id,
          null,
          { count: input.items.length },
        );
      });
    },

    // ------------------------------------------------------------------------
    // Courses
    // ------------------------------------------------------------------------
    async listCourses(filters = {}) {
      const clauses = [];
      if (!filters.includeArchived) clauses.push(sql`cr.deleted_at IS NULL`);
      if (filters.collegeId) clauses.push(sql`cr.college_id = ${filters.collegeId}::uuid`);
      if (filters.status) clauses.push(sql`cr.status = ${filters.status}`);
      if (filters.verificationStatus) {
        clauses.push(sql`cr.verification_status = ${filters.verificationStatus}`);
      }
      if (filters.search?.trim()) {
        const pat = `%${filters.search.trim()}%`;
        clauses.push(sql`(cr.title ILIKE ${pat} OR cr.code ILIKE ${pat} OR cr.slug ILIKE ${pat})`);
      }
      const whereSql =
        clauses.length > 0 ? sql.join(clauses, sql` AND `) : sql`true`;

      const res = await db.execute<Record<string, unknown>>(sql`
        SELECT
          cr.*,
          c.slug AS college_slug,
          c.name AS college_name,
          d.name AS department_name,
          p.name AS program_name,
          (SELECT COUNT(*)::int FROM public.course_academic_years y WHERE y.course_id = cr.id) AS years_count,
          (SELECT COUNT(*)::int FROM public.subjects s WHERE s.course_id = cr.id) AS subjects_count,
          (SELECT COUNT(*)::int FROM public.course_images ci WHERE ci.course_id = cr.id) AS images_count,
          (SELECT COUNT(*)::int FROM public.course_training ct WHERE ct.course_id = cr.id) AS training_count
        FROM public.courses cr
        INNER JOIN public.colleges c ON c.id = cr.college_id
        LEFT JOIN public.departments d ON d.id = cr.department_id
        LEFT JOIN public.academic_programs p ON p.id = cr.program_id
        WHERE ${whereSql}
        ORDER BY c.display_order ASC, cr.display_order ASC, cr.title ASC
      `);
      return res.rows.map(rowToCourse);
    },

    async getCourseById(id) {
      return mapCourseRowById(id);
    },

    async createCourse(input, actor, meta) {
      const id = await db.transaction(async (tx) => {
        const [col] = await tx.select().from(colleges).where(eq(colleges.id, input.collegeId)).limit(1);
        if (!col) throw new DynamicAcademicDomainError("NOT_FOUND", "College not found.");

        const isPublished = input.status === "published";
        const [inserted] = await tx
          .insert(courses)
          .values({
            collegeId: input.collegeId,
            departmentId: input.departmentId ?? null,
            programId: input.programId ?? null,
            slug: input.slug,
            code: input.code,
            title: input.title,
            shortName: input.shortName ?? null,
            level: input.level ?? null,
            courseCategory: input.courseCategory ?? null,
            summary: input.summary ?? null,
            overview: input.overview ?? null,
            eligibilityText: input.eligibilityText ?? null,
            admissionInformation: input.admissionInformation ?? null,
            durationValue: input.durationValue ?? null,
            durationUnit: input.durationUnit ?? null,
            durationText: input.durationText ?? null,
            intakeText: input.intakeText ?? null,
            totalAcademicYears: input.totalAcademicYears ?? null,
            totalSemesters: input.totalSemesters ?? null,
            internshipDuration: input.internshipDuration ?? null,
            internshipDescription: input.internshipDescription ?? null,
            careerOpportunities: input.careerOpportunities ?? null,
            trainingOverview: input.trainingOverview ?? null,
            syllabusDocumentUrl: input.syllabusDocumentUrl ?? null,
            courseCoverImageUrl: input.courseCoverImageUrl ?? null,
            syllabusHighlights: input.syllabusHighlights ?? [],
            status: input.status,
            verificationStatus: input.verificationStatus,
            isPublished,
            displayOrder: input.displayOrder,
          })
          .returning({ id: courses.id });

        await writeAudit(
          tx,
          meta,
          actor,
          input.collegeId,
          "dynamic_course.created",
          "course",
          inserted!.id,
          null,
          {
            slug: input.slug,
            code: input.code,
            title: input.title,
            status: input.status,
            verificationStatus: input.verificationStatus,
            isPublished,
          },
        );
        return inserted!.id;
      });
      const created = await mapCourseRowById(id);
      if (!created) throw new DynamicAcademicDomainError("NOT_FOUND", "Course not found.");
      return created;
    },

    async updateCourse(id, input, actor, meta) {
      await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(courses).where(eq(courses.id, id)).limit(1);
        if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "Course not found.");

        const nextStatus = input.status ?? (existing.status as AcademicEntityStatus);
        const isPublished = nextStatus === "published";

        await tx
          .update(courses)
          .set({
            ...(input.departmentId !== undefined ? { departmentId: input.departmentId } : {}),
            ...(input.programId !== undefined ? { programId: input.programId } : {}),
            ...(input.slug !== undefined ? { slug: input.slug } : {}),
            ...(input.code !== undefined ? { code: input.code } : {}),
            ...(input.title !== undefined ? { title: input.title } : {}),
            ...(input.shortName !== undefined ? { shortName: input.shortName } : {}),
            ...(input.level !== undefined ? { level: input.level } : {}),
            ...(input.courseCategory !== undefined ? { courseCategory: input.courseCategory } : {}),
            ...(input.summary !== undefined ? { summary: input.summary } : {}),
            ...(input.overview !== undefined ? { overview: input.overview } : {}),
            ...(input.eligibilityText !== undefined ? { eligibilityText: input.eligibilityText } : {}),
            ...(input.admissionInformation !== undefined
              ? { admissionInformation: input.admissionInformation }
              : {}),
            ...(input.durationValue !== undefined ? { durationValue: input.durationValue } : {}),
            ...(input.durationUnit !== undefined ? { durationUnit: input.durationUnit } : {}),
            ...(input.durationText !== undefined ? { durationText: input.durationText } : {}),
            ...(input.intakeText !== undefined ? { intakeText: input.intakeText } : {}),
            ...(input.totalAcademicYears !== undefined
              ? { totalAcademicYears: input.totalAcademicYears }
              : {}),
            ...(input.totalSemesters !== undefined ? { totalSemesters: input.totalSemesters } : {}),
            ...(input.internshipDuration !== undefined
              ? { internshipDuration: input.internshipDuration }
              : {}),
            ...(input.internshipDescription !== undefined
              ? { internshipDescription: input.internshipDescription }
              : {}),
            ...(input.careerOpportunities !== undefined
              ? { careerOpportunities: input.careerOpportunities }
              : {}),
            ...(input.trainingOverview !== undefined ? { trainingOverview: input.trainingOverview } : {}),
            ...(input.syllabusDocumentUrl !== undefined
              ? { syllabusDocumentUrl: input.syllabusDocumentUrl }
              : {}),
            ...(input.courseCoverImageUrl !== undefined
              ? { courseCoverImageUrl: input.courseCoverImageUrl }
              : {}),
            ...(input.syllabusHighlights !== undefined
              ? { syllabusHighlights: input.syllabusHighlights }
              : {}),
            ...(input.verificationStatus !== undefined
              ? { verificationStatus: input.verificationStatus }
              : {}),
            ...(input.displayOrder !== undefined ? { displayOrder: input.displayOrder } : {}),
            status: nextStatus,
            isPublished,
          })
          .where(eq(courses.id, id));

        await writeAudit(
          tx,
          meta,
          actor,
          existing.collegeId,
          "dynamic_course.updated",
          "course",
          id,
          {
            title: existing.title,
            status: existing.status,
            verificationStatus: existing.verificationStatus,
            isPublished: existing.isPublished,
          },
          { ...input, status: nextStatus, isPublished },
        );
      });
      const updated = await mapCourseRowById(id);
      if (!updated) throw new DynamicAcademicDomainError("NOT_FOUND", "Course not found.");
      return updated;
    },

    async getCourseDependencies(id) {
      const [existing] = await db.select().from(courses).where(eq(courses.id, id)).limit(1);
      if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "Course not found.");
      return computeCourseDeps(id);
    },

    async archiveCourse(id, actor, meta) {
      await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(courses).where(eq(courses.id, id)).limit(1);
        if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "Course not found.");
        await tx
          .update(courses)
          .set({ status: "inactive", isPublished: false, deletedAt: new Date() })
          .where(eq(courses.id, id));
        await writeAudit(
          tx,
          meta,
          actor,
          existing.collegeId,
          "dynamic_course.archived",
          "course",
          id,
          { status: existing.status, isPublished: existing.isPublished },
          { status: "inactive", isPublished: false, archived: true },
        );
      });
      const updated = await mapCourseRowById(id);
      if (!updated) throw new DynamicAcademicDomainError("NOT_FOUND", "Course not found.");
      return updated;
    },

    async restoreCourse(id, actor, meta) {
      await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(courses).where(eq(courses.id, id)).limit(1);
        if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "Course not found.");
        await tx
          .update(courses)
          .set({ status: "draft", isPublished: false, deletedAt: null })
          .where(eq(courses.id, id));
        await writeAudit(
          tx,
          meta,
          actor,
          existing.collegeId,
          "dynamic_course.restored",
          "course",
          id,
          { status: existing.status, deletedAt: existing.deletedAt },
          { status: "draft", isPublished: false, deletedAt: null },
        );
      });
      const updated = await mapCourseRowById(id);
      if (!updated) throw new DynamicAcademicDomainError("NOT_FOUND", "Course not found.");
      return updated;
    },

    async deleteCourse(id, actor, meta) {
      const deps = await this.getCourseDependencies(id);
      if (!deps.canHardDelete) {
        throw new DynamicAcademicDomainError(
          "HAS_DEPENDENTS",
          `Cannot delete course because ${deps.totalDependents} dependent record(s) exist. Archive it instead.`,
          deps.breakdown,
        );
      }
      await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(courses).where(eq(courses.id, id)).limit(1);
        if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "Course not found.");
        await tx.delete(courses).where(eq(courses.id, id));
        await writeAudit(
          tx,
          meta,
          actor,
          existing.collegeId,
          "dynamic_course.deleted",
          "course",
          id,
          { title: existing.title, slug: existing.slug, code: existing.code },
          null,
        );
      });
    },

    async reorderCourses(input, actor, meta) {
      await db.transaction(async (tx) => {
        for (const item of input.items) {
          await tx
            .update(courses)
            .set({ displayOrder: item.displayOrder })
            .where(eq(courses.id, item.id));
        }
        await writeAudit(
          tx,
          meta,
          actor,
          null,
          "dynamic_course.reordered",
          "course",
          input.items[0]!.id,
          null,
          { count: input.items.length },
        );
      });
    },

    // ------------------------------------------------------------------------
    // Course Images
    // ------------------------------------------------------------------------
    async listCourseImages(courseId) {
      const cond = courseId ? sql`ci.course_id = ${courseId}::uuid` : sql`true`;
      const res = await db.execute<Record<string, unknown>>(sql`
        SELECT ci.*, cr.title AS course_title
        FROM public.course_images ci
        INNER JOIN public.courses cr ON cr.id = ci.course_id
        WHERE ${cond}
        ORDER BY ci.display_order ASC, ci.created_at DESC
      `);
      return res.rows.map((r) => ({
        id: String(r.id),
        courseId: String(r.course_id),
        courseTitle: String(r.course_title),
        storageKey: r.storage_key ? String(r.storage_key) : null,
        imageUrl: String(r.image_url),
        imageTitle: String(r.image_title),
        imageDescription: r.image_description ? String(r.image_description) : null,
        imageCategory: r.image_category as CourseImageRecord["imageCategory"],
        altText: r.alt_text ? String(r.alt_text) : null,
        mimeType: r.mime_type ? String(r.mime_type) : null,
        fileSizeBytes:
          r.file_size_bytes === null || r.file_size_bytes === undefined
            ? null
            : toNum(r.file_size_bytes),
        displayOrder: toNum(r.display_order),
        isFeatured: Boolean(r.is_featured),
        createdAtIso: toIso(r.created_at as Date | string),
        updatedAtIso: toIso(r.updated_at as Date | string),
      }));
    },

    async createCourseImage(input, actor, meta) {
      const id = await db.transaction(async (tx) => {
        const [cr] = await tx.select().from(courses).where(eq(courses.id, input.courseId)).limit(1);
        if (!cr) throw new DynamicAcademicDomainError("NOT_FOUND", "Course not found.");
        const [inserted] = await tx
          .insert(courseImages)
          .values({
            courseId: input.courseId,
            storageKey: input.storageKey ?? null,
            imageUrl: input.imageUrl,
            imageTitle: input.imageTitle,
            imageDescription: input.imageDescription ?? null,
            imageCategory: input.imageCategory,
            altText: input.altText ?? null,
            mimeType: input.mimeType ?? null,
            fileSizeBytes: input.fileSizeBytes ?? null,
            displayOrder: input.displayOrder,
            isFeatured: input.isFeatured,
          })
          .returning({ id: courseImages.id });
        await writeAudit(
          tx,
          meta,
          actor,
          cr.collegeId,
          "course_image.created",
          "course_image",
          inserted!.id,
          null,
          { courseId: input.courseId, imageTitle: input.imageTitle, imageCategory: input.imageCategory },
        );
        return inserted!.id;
      });
      const rows = await this.listCourseImages(input.courseId);
      const found = rows.find((x) => x.id === id);
      if (!found) throw new DynamicAcademicDomainError("NOT_FOUND", "Course image not found.");
      return found;
    },

    async updateCourseImage(id, input, actor, meta) {
      const courseId = await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(courseImages)
          .where(eq(courseImages.id, id))
          .limit(1);
        if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "Course image not found.");
        await tx
          .update(courseImages)
          .set({
            ...(input.storageKey !== undefined ? { storageKey: input.storageKey } : {}),
            ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
            ...(input.imageTitle !== undefined ? { imageTitle: input.imageTitle } : {}),
            ...(input.imageDescription !== undefined ? { imageDescription: input.imageDescription } : {}),
            ...(input.imageCategory !== undefined ? { imageCategory: input.imageCategory } : {}),
            ...(input.altText !== undefined ? { altText: input.altText } : {}),
            ...(input.mimeType !== undefined ? { mimeType: input.mimeType } : {}),
            ...(input.fileSizeBytes !== undefined ? { fileSizeBytes: input.fileSizeBytes } : {}),
            ...(input.displayOrder !== undefined ? { displayOrder: input.displayOrder } : {}),
            ...(input.isFeatured !== undefined ? { isFeatured: input.isFeatured } : {}),
          })
          .where(eq(courseImages.id, id));
        await writeAudit(
          tx,
          meta,
          actor,
          null,
          "course_image.updated",
          "course_image",
          id,
          { imageTitle: existing.imageTitle, displayOrder: existing.displayOrder },
          { ...input },
        );
        return existing.courseId;
      });
      const rows = await this.listCourseImages(courseId);
      const found = rows.find((x) => x.id === id);
      if (!found) throw new DynamicAcademicDomainError("NOT_FOUND", "Course image not found.");
      return found;
    },

    async deleteCourseImage(id, actor, meta) {
      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(courseImages)
          .where(eq(courseImages.id, id))
          .limit(1);
        if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "Course image not found.");
        await tx.delete(courseImages).where(eq(courseImages.id, id));
        await writeAudit(
          tx,
          meta,
          actor,
          null,
          "course_image.deleted",
          "course_image",
          id,
          { courseId: existing.courseId, imageTitle: existing.imageTitle, storageKey: existing.storageKey },
          null,
        );
        return { storageKey: existing.storageKey };
      });
    },

    async reorderCourseImages(input, actor, meta) {
      await db.transaction(async (tx) => {
        for (const item of input.items) {
          await tx
            .update(courseImages)
            .set({ displayOrder: item.displayOrder })
            .where(eq(courseImages.id, item.id));
        }
        await writeAudit(
          tx,
          meta,
          actor,
          null,
          "course_image.reordered",
          "course_image",
          input.items[0]!.id,
          null,
          { count: input.items.length },
        );
      });
    },

    // ------------------------------------------------------------------------
    // Course Academic Years (Curriculum Years)
    // ------------------------------------------------------------------------
    async listCourseAcademicYears(courseId) {
      const cond = courseId ? sql`y.course_id = ${courseId}::uuid` : sql`true`;
      const res = await db.execute<Record<string, unknown>>(sql`
        SELECT
          y.*,
          cr.title AS course_title,
          c.slug AS college_slug,
          (SELECT COUNT(*)::int FROM public.course_curriculum_semesters cs WHERE cs.academic_year_id = y.id) AS semesters_count,
          (SELECT COUNT(*)::int FROM public.subjects s WHERE s.course_academic_year_id = y.id) AS subjects_count
        FROM public.course_academic_years y
        INNER JOIN public.courses cr ON cr.id = y.course_id
        INNER JOIN public.colleges c ON c.id = cr.college_id
        WHERE ${cond}
        ORDER BY cr.title ASC, y.display_order ASC, y.year_number ASC
      `);
      return res.rows.map((r) => ({
        id: String(r.id),
        courseId: String(r.course_id),
        courseTitle: String(r.course_title),
        collegeSlug: r.college_slug as CollegeSlug,
        yearNumber: toNum(r.year_number),
        yearTitle: String(r.year_title),
        description: r.description ? String(r.description) : null,
        duration: r.duration ? String(r.duration) : null,
        displayOrder: toNum(r.display_order),
        semestersCount: toNum(r.semesters_count),
        subjectsCount: toNum(r.subjects_count),
        createdAtIso: toIso(r.created_at as Date | string),
        updatedAtIso: toIso(r.updated_at as Date | string),
      }));
    },

    async createCourseAcademicYear(input, actor, meta) {
      const id = await db.transaction(async (tx) => {
        const [cr] = await tx.select().from(courses).where(eq(courses.id, input.courseId)).limit(1);
        if (!cr) throw new DynamicAcademicDomainError("NOT_FOUND", "Course not found.");
        const [inserted] = await tx
          .insert(courseAcademicYears)
          .values({
            courseId: input.courseId,
            yearNumber: input.yearNumber,
            yearTitle: input.yearTitle,
            description: input.description ?? null,
            duration: input.duration ?? null,
            displayOrder: input.displayOrder,
          })
          .returning({ id: courseAcademicYears.id });
        await writeAudit(
          tx,
          meta,
          actor,
          cr.collegeId,
          "course_academic_year.created",
          "course_academic_year",
          inserted!.id,
          null,
          { courseId: input.courseId, yearNumber: input.yearNumber, yearTitle: input.yearTitle },
        );
        return inserted!.id;
      });
      const rows = await this.listCourseAcademicYears(input.courseId);
      const found = rows.find((x) => x.id === id);
      if (!found) throw new DynamicAcademicDomainError("NOT_FOUND", "Academic year not found.");
      return found;
    },

    async updateCourseAcademicYear(id, input, actor, meta) {
      const courseId = await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(courseAcademicYears)
          .where(eq(courseAcademicYears.id, id))
          .limit(1);
        if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "Academic year not found.");
        await tx
          .update(courseAcademicYears)
          .set({
            ...(input.yearNumber !== undefined ? { yearNumber: input.yearNumber } : {}),
            ...(input.yearTitle !== undefined ? { yearTitle: input.yearTitle } : {}),
            ...(input.description !== undefined ? { description: input.description } : {}),
            ...(input.duration !== undefined ? { duration: input.duration } : {}),
            ...(input.displayOrder !== undefined ? { displayOrder: input.displayOrder } : {}),
          })
          .where(eq(courseAcademicYears.id, id));
        await writeAudit(
          tx,
          meta,
          actor,
          null,
          "course_academic_year.updated",
          "course_academic_year",
          id,
          { yearTitle: existing.yearTitle, yearNumber: existing.yearNumber },
          { ...input },
        );
        return existing.courseId;
      });
      const rows = await this.listCourseAcademicYears(courseId);
      const found = rows.find((x) => x.id === id);
      if (!found) throw new DynamicAcademicDomainError("NOT_FOUND", "Academic year not found.");
      return found;
    },

    async getCourseAcademicYearDependencies(id) {
      const [existing] = await db
        .select()
        .from(courseAcademicYears)
        .where(eq(courseAcademicYears.id, id))
        .limit(1);
      if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "Academic year not found.");
      const res = await db.execute<Record<string, unknown>>(sql`
        SELECT
          (SELECT COUNT(*)::int FROM public.course_curriculum_semesters WHERE academic_year_id = ${id}::uuid) AS semesters,
          (SELECT COUNT(*)::int FROM public.subjects WHERE course_academic_year_id = ${id}::uuid) AS subjects,
          (SELECT COUNT(*)::int FROM public.course_training WHERE course_academic_year_id = ${id}::uuid) AS training_records
      `);
      const r = res.rows[0] ?? {};
      const breakdown = {
        semesters: toNum(r.semesters),
        subjects: toNum(r.subjects),
        training_records: toNum(r.training_records),
      };
      const totalDependents = breakdown.semesters + breakdown.subjects + breakdown.training_records;
      return {
        entityType: "course_academic_year",
        entityId: id,
        canHardDelete: totalDependents === 0,
        totalDependents,
        breakdown,
      };
    },

    async deleteCourseAcademicYear(id, actor, meta) {
      const deps = await this.getCourseAcademicYearDependencies(id);
      if (!deps.canHardDelete) {
        throw new DynamicAcademicDomainError(
          "HAS_DEPENDENTS",
          `Cannot delete academic year because ${deps.totalDependents} dependent record(s) exist.`,
          deps.breakdown,
        );
      }
      await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(courseAcademicYears)
          .where(eq(courseAcademicYears.id, id))
          .limit(1);
        if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "Academic year not found.");
        await tx.delete(courseAcademicYears).where(eq(courseAcademicYears.id, id));
        await writeAudit(
          tx,
          meta,
          actor,
          null,
          "course_academic_year.deleted",
          "course_academic_year",
          id,
          { yearTitle: existing.yearTitle, courseId: existing.courseId },
          null,
        );
      });
    },

    async reorderCourseAcademicYears(input, actor, meta) {
      await db.transaction(async (tx) => {
        for (const item of input.items) {
          await tx
            .update(courseAcademicYears)
            .set({ displayOrder: item.displayOrder })
            .where(eq(courseAcademicYears.id, item.id));
        }
        await writeAudit(
          tx,
          meta,
          actor,
          null,
          "course_academic_year.reordered",
          "course_academic_year",
          input.items[0]!.id,
          null,
          { count: input.items.length },
        );
      });
    },

    // ------------------------------------------------------------------------
    // Course Curriculum Semesters
    // ------------------------------------------------------------------------
    async listCourseCurriculumSemesters(courseId, academicYearId) {
      const clauses = [];
      if (courseId) clauses.push(sql`cs.course_id = ${courseId}::uuid`);
      if (academicYearId) clauses.push(sql`cs.academic_year_id = ${academicYearId}::uuid`);
      const whereSql = clauses.length > 0 ? sql.join(clauses, sql` AND `) : sql`true`;
      const res = await db.execute<Record<string, unknown>>(sql`
        SELECT
          cs.*,
          cr.title AS course_title,
          y.year_title,
          y.year_number,
          (SELECT COUNT(*)::int FROM public.subjects s WHERE s.curriculum_semester_id = cs.id) AS subjects_count
        FROM public.course_curriculum_semesters cs
        INNER JOIN public.courses cr ON cr.id = cs.course_id
        INNER JOIN public.course_academic_years y ON y.id = cs.academic_year_id
        WHERE ${whereSql}
        ORDER BY cr.title ASC, y.year_number ASC, cs.display_order ASC, cs.semester_number ASC
      `);
      return res.rows.map((r) => ({
        id: String(r.id),
        courseId: String(r.course_id),
        courseTitle: String(r.course_title),
        academicYearId: String(r.academic_year_id),
        yearTitle: String(r.year_title),
        yearNumber: toNum(r.year_number),
        semesterNumber: toNum(r.semester_number),
        semesterName: String(r.semester_name),
        description: r.description ? String(r.description) : null,
        displayOrder: toNum(r.display_order),
        subjectsCount: toNum(r.subjects_count),
        createdAtIso: toIso(r.created_at as Date | string),
        updatedAtIso: toIso(r.updated_at as Date | string),
      }));
    },

    async createCourseCurriculumSemester(input, actor, meta) {
      const id = await db.transaction(async (tx) => {
        const [ay] = await tx
          .select()
          .from(courseAcademicYears)
          .where(eq(courseAcademicYears.id, input.academicYearId))
          .limit(1);
        if (!ay) throw new DynamicAcademicDomainError("NOT_FOUND", "Curriculum academic year not found.");
        if (ay.courseId !== input.courseId) {
          throw new DynamicAcademicDomainError(
            "VALIDATION",
            "Selected academic year does not belong to this course.",
          );
        }
        const [inserted] = await tx
          .insert(courseCurriculumSemesters)
          .values({
            courseId: input.courseId,
            academicYearId: input.academicYearId,
            semesterNumber: input.semesterNumber,
            semesterName: input.semesterName,
            description: input.description ?? null,
            displayOrder: input.displayOrder,
          })
          .returning({ id: courseCurriculumSemesters.id });
        await writeAudit(
          tx,
          meta,
          actor,
          null,
          "course_curriculum_semester.created",
          "course_curriculum_semester",
          inserted!.id,
          null,
          { courseId: input.courseId, academicYearId: input.academicYearId, semesterName: input.semesterName },
        );
        return inserted!.id;
      });
      const rows = await this.listCourseCurriculumSemesters(input.courseId, input.academicYearId);
      const found = rows.find((x) => x.id === id);
      if (!found) throw new DynamicAcademicDomainError("NOT_FOUND", "Curriculum semester not found.");
      return found;
    },

    async updateCourseCurriculumSemester(id, input, actor, meta) {
      const existingCourseId = await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(courseCurriculumSemesters)
          .where(eq(courseCurriculumSemesters.id, id))
          .limit(1);
        if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "Curriculum semester not found.");
        await tx
          .update(courseCurriculumSemesters)
          .set({
            ...(input.semesterNumber !== undefined ? { semesterNumber: input.semesterNumber } : {}),
            ...(input.semesterName !== undefined ? { semesterName: input.semesterName } : {}),
            ...(input.description !== undefined ? { description: input.description } : {}),
            ...(input.displayOrder !== undefined ? { displayOrder: input.displayOrder } : {}),
          })
          .where(eq(courseCurriculumSemesters.id, id));
        await writeAudit(
          tx,
          meta,
          actor,
          null,
          "course_curriculum_semester.updated",
          "course_curriculum_semester",
          id,
          { semesterName: existing.semesterName },
          { ...input },
        );
        return existing.courseId;
      });
      const rows = await this.listCourseCurriculumSemesters(existingCourseId);
      const found = rows.find((x) => x.id === id);
      if (!found) throw new DynamicAcademicDomainError("NOT_FOUND", "Curriculum semester not found.");
      return found;
    },

    async getCurriculumSemesterDependencies(id) {
      const [existing] = await db
        .select()
        .from(courseCurriculumSemesters)
        .where(eq(courseCurriculumSemesters.id, id))
        .limit(1);
      if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "Curriculum semester not found.");
      const res = await db.execute<Record<string, unknown>>(sql`
        SELECT (SELECT COUNT(*)::int FROM public.subjects WHERE curriculum_semester_id = ${id}::uuid) AS subjects
      `);
      const count = toNum(res.rows[0]?.subjects);
      return {
        entityType: "course_curriculum_semester",
        entityId: id,
        canHardDelete: count === 0,
        totalDependents: count,
        breakdown: { subjects: count },
      };
    },

    async deleteCourseCurriculumSemester(id, actor, meta) {
      const deps = await this.getCurriculumSemesterDependencies(id);
      if (!deps.canHardDelete) {
        throw new DynamicAcademicDomainError(
          "HAS_DEPENDENTS",
          `Cannot delete semester because ${deps.totalDependents} subject(s) are assigned to it.`,
          deps.breakdown,
        );
      }
      await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(courseCurriculumSemesters)
          .where(eq(courseCurriculumSemesters.id, id))
          .limit(1);
        if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "Curriculum semester not found.");
        await tx.delete(courseCurriculumSemesters).where(eq(courseCurriculumSemesters.id, id));
        await writeAudit(
          tx,
          meta,
          actor,
          null,
          "course_curriculum_semester.deleted",
          "course_curriculum_semester",
          id,
          { semesterName: existing.semesterName },
          null,
        );
      });
    },

    async reorderCourseCurriculumSemesters(input, actor, meta) {
      await db.transaction(async (tx) => {
        for (const item of input.items) {
          await tx
            .update(courseCurriculumSemesters)
            .set({ displayOrder: item.displayOrder })
            .where(eq(courseCurriculumSemesters.id, item.id));
        }
        await writeAudit(
          tx,
          meta,
          actor,
          null,
          "course_curriculum_semester.reordered",
          "course_curriculum_semester",
          input.items[0]!.id,
          null,
          { count: input.items.length },
        );
      });
    },

    // ------------------------------------------------------------------------
    // Subjects (Extended)
    // ------------------------------------------------------------------------
    async listSubjects(filters = {}) {
      const clauses = [];
      if (filters.courseId) clauses.push(sql`s.course_id = ${filters.courseId}::uuid`);
      if (filters.courseAcademicYearId) {
        clauses.push(sql`s.course_academic_year_id = ${filters.courseAcademicYearId}::uuid`);
      }
      if (filters.curriculumSemesterId) {
        clauses.push(sql`s.curriculum_semester_id = ${filters.curriculumSemesterId}::uuid`);
      }
      if (filters.status) clauses.push(sql`s.status = ${filters.status}`);
      const whereSql = clauses.length > 0 ? sql.join(clauses, sql` AND `) : sql`true`;
      const res = await db.execute<Record<string, unknown>>(sql`
        SELECT
          s.*,
          cr.title AS course_title,
          c.slug AS college_slug,
          y.year_title,
          cs.semester_name,
          (SELECT COUNT(*)::int FROM public.subject_resources sr WHERE sr.subject_id = s.id) AS resources_count
        FROM public.subjects s
        INNER JOIN public.courses cr ON cr.id = s.course_id
        INNER JOIN public.colleges c ON c.id = cr.college_id
        LEFT JOIN public.course_academic_years y ON y.id = s.course_academic_year_id
        LEFT JOIN public.course_curriculum_semesters cs ON cs.id = s.curriculum_semester_id
        WHERE ${whereSql}
        ORDER BY cr.title ASC, s.display_order ASC, s.code ASC
      `);
      return res.rows.map(rowToSubject);
    },

    async createSubject(input, actor, meta) {
      const id = await db.transaction(async (tx) => {
        const [cr] = await tx.select().from(courses).where(eq(courses.id, input.courseId)).limit(1);
        if (!cr) throw new DynamicAcademicDomainError("NOT_FOUND", "Course not found.");
        if (input.courseAcademicYearId) {
          const [ay] = await tx
            .select()
            .from(courseAcademicYears)
            .where(eq(courseAcademicYears.id, input.courseAcademicYearId))
            .limit(1);
          if (!ay || ay.courseId !== input.courseId) {
            throw new DynamicAcademicDomainError(
              "VALIDATION",
              "Academic year does not belong to the selected course.",
            );
          }
        }
        if (input.curriculumSemesterId) {
          const [sem] = await tx
            .select()
            .from(courseCurriculumSemesters)
            .where(eq(courseCurriculumSemesters.id, input.curriculumSemesterId))
            .limit(1);
          if (!sem || sem.courseId !== input.courseId) {
            throw new DynamicAcademicDomainError(
              "VALIDATION",
              "Curriculum semester does not belong to the selected course.",
            );
          }
        }
        const [inserted] = await tx
          .insert(subjects)
          .values({
            courseId: input.courseId,
            courseAcademicYearId: input.courseAcademicYearId ?? null,
            curriculumSemesterId: input.curriculumSemesterId ?? null,
            semesterNumber: input.semesterNumber,
            code: input.code,
            title: input.title,
            description: input.description ?? null,
            subjectType: input.subjectType,
            credits: String(input.credits),
            isElective: input.isElective,
            theoryHours: input.theoryHours ?? null,
            practicalHours: input.practicalHours ?? null,
            clinicalHours: input.clinicalHours ?? null,
            syllabusUrl: input.syllabusUrl ?? null,
            status: input.status,
            displayOrder: input.displayOrder,
          })
          .returning({ id: subjects.id });
        await writeAudit(
          tx,
          meta,
          actor,
          cr.collegeId,
          "dynamic_subject.created",
          "subject",
          inserted!.id,
          null,
          { courseId: input.courseId, code: input.code, title: input.title, subjectType: input.subjectType },
        );
        return inserted!.id;
      });
      const created = await mapSubjectById(id);
      if (!created) throw new DynamicAcademicDomainError("NOT_FOUND", "Subject not found.");
      return created;
    },

    async updateSubject(id, input, actor, meta) {
      await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(subjects).where(eq(subjects.id, id)).limit(1);
        if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "Subject not found.");
        await tx
          .update(subjects)
          .set({
            ...(input.courseAcademicYearId !== undefined
              ? { courseAcademicYearId: input.courseAcademicYearId }
              : {}),
            ...(input.curriculumSemesterId !== undefined
              ? { curriculumSemesterId: input.curriculumSemesterId }
              : {}),
            ...(input.semesterNumber !== undefined ? { semesterNumber: input.semesterNumber } : {}),
            ...(input.code !== undefined ? { code: input.code } : {}),
            ...(input.title !== undefined ? { title: input.title } : {}),
            ...(input.description !== undefined ? { description: input.description } : {}),
            ...(input.subjectType !== undefined ? { subjectType: input.subjectType } : {}),
            ...(input.credits !== undefined ? { credits: String(input.credits) } : {}),
            ...(input.isElective !== undefined ? { isElective: input.isElective } : {}),
            ...(input.theoryHours !== undefined ? { theoryHours: input.theoryHours } : {}),
            ...(input.practicalHours !== undefined ? { practicalHours: input.practicalHours } : {}),
            ...(input.clinicalHours !== undefined ? { clinicalHours: input.clinicalHours } : {}),
            ...(input.syllabusUrl !== undefined ? { syllabusUrl: input.syllabusUrl } : {}),
            ...(input.status !== undefined ? { status: input.status } : {}),
            ...(input.displayOrder !== undefined ? { displayOrder: input.displayOrder } : {}),
          })
          .where(eq(subjects.id, id));
        await writeAudit(
          tx,
          meta,
          actor,
          null,
          "dynamic_subject.updated",
          "subject",
          id,
          { code: existing.code, title: existing.title, status: existing.status },
          { ...input },
        );
      });
      const updated = await mapSubjectById(id);
      if (!updated) throw new DynamicAcademicDomainError("NOT_FOUND", "Subject not found.");
      return updated;
    },

    async getSubjectDependencies(id) {
      const [existing] = await db.select().from(subjects).where(eq(subjects.id, id)).limit(1);
      if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "Subject not found.");
      const res = await db.execute<Record<string, unknown>>(sql`
        SELECT
          (SELECT COUNT(*)::int FROM public.subject_resources WHERE subject_id = ${id}::uuid) AS resources,
          (SELECT COUNT(*)::int FROM public.syllabus_documents WHERE subject_id = ${id}::uuid) AS syllabus_documents,
          (SELECT COUNT(*)::int FROM public.faculty_course_assignments WHERE subject_id = ${id}::uuid) AS faculty_assignments
      `);
      const r = res.rows[0] ?? {};
      const breakdown = {
        resources: toNum(r.resources),
        syllabus_documents: toNum(r.syllabus_documents),
        faculty_assignments: toNum(r.faculty_assignments),
      };
      const totalDependents =
        breakdown.resources + breakdown.syllabus_documents + breakdown.faculty_assignments;
      return {
        entityType: "subject",
        entityId: id,
        canHardDelete: totalDependents === 0,
        totalDependents,
        breakdown,
      };
    },

    async deleteSubject(id, actor, meta) {
      const deps = await this.getSubjectDependencies(id);
      if (!deps.canHardDelete) {
        throw new DynamicAcademicDomainError(
          "HAS_DEPENDENTS",
          `Cannot delete subject because ${deps.totalDependents} dependent record(s) exist.`,
          deps.breakdown,
        );
      }
      await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(subjects).where(eq(subjects.id, id)).limit(1);
        if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "Subject not found.");
        await tx.delete(subjects).where(eq(subjects.id, id));
        await writeAudit(
          tx,
          meta,
          actor,
          null,
          "dynamic_subject.deleted",
          "subject",
          id,
          { code: existing.code, title: existing.title },
          null,
        );
      });
    },

    async reorderSubjects(input, actor, meta) {
      await db.transaction(async (tx) => {
        for (const item of input.items) {
          await tx
            .update(subjects)
            .set({ displayOrder: item.displayOrder })
            .where(eq(subjects.id, item.id));
        }
        await writeAudit(
          tx,
          meta,
          actor,
          null,
          "dynamic_subject.reordered",
          "subject",
          input.items[0]!.id,
          null,
          { count: input.items.length },
        );
      });
    },

    // ------------------------------------------------------------------------
    // Course Training
    // ------------------------------------------------------------------------
    async listCourseTraining(courseId) {
      const cond = courseId ? sql`ct.course_id = ${courseId}::uuid` : sql`true`;
      const res = await db.execute<Record<string, unknown>>(sql`
        SELECT ct.*, cr.title AS course_title, y.year_title
        FROM public.course_training ct
        INNER JOIN public.courses cr ON cr.id = ct.course_id
        LEFT JOIN public.course_academic_years y ON y.id = ct.course_academic_year_id
        WHERE ${cond}
        ORDER BY cr.title ASC, ct.display_order ASC, ct.created_at ASC
      `);
      return res.rows.map((r) => ({
        id: String(r.id),
        courseId: String(r.course_id),
        courseTitle: String(r.course_title),
        courseAcademicYearId: r.course_academic_year_id ? String(r.course_academic_year_id) : null,
        yearTitle: r.year_title ? String(r.year_title) : null,
        trainingTitle: String(r.training_title),
        trainingType: r.training_type as CourseTrainingRecord["trainingType"],
        trainingDescription: r.training_description ? String(r.training_description) : null,
        learningObjectives: r.learning_objectives ? String(r.learning_objectives) : null,
        trainingLocation: r.training_location ? String(r.training_location) : null,
        duration: r.duration ? String(r.duration) : null,
        assessmentMethod: r.assessment_method ? String(r.assessment_method) : null,
        displayOrder: toNum(r.display_order),
        createdAtIso: toIso(r.created_at as Date | string),
        updatedAtIso: toIso(r.updated_at as Date | string),
      }));
    },

    async createCourseTraining(input, actor, meta) {
      const id = await db.transaction(async (tx) => {
        const [cr] = await tx.select().from(courses).where(eq(courses.id, input.courseId)).limit(1);
        if (!cr) throw new DynamicAcademicDomainError("NOT_FOUND", "Course not found.");
        const [inserted] = await tx
          .insert(courseTraining)
          .values({
            courseId: input.courseId,
            courseAcademicYearId: input.courseAcademicYearId ?? null,
            trainingTitle: input.trainingTitle,
            trainingType: input.trainingType,
            trainingDescription: input.trainingDescription ?? null,
            learningObjectives: input.learningObjectives ?? null,
            trainingLocation: input.trainingLocation ?? null,
            duration: input.duration ?? null,
            assessmentMethod: input.assessmentMethod ?? null,
            displayOrder: input.displayOrder,
          })
          .returning({ id: courseTraining.id });
        await writeAudit(
          tx,
          meta,
          actor,
          cr.collegeId,
          "course_training.created",
          "course_training",
          inserted!.id,
          null,
          { courseId: input.courseId, trainingTitle: input.trainingTitle, trainingType: input.trainingType },
        );
        return inserted!.id;
      });
      const rows = await this.listCourseTraining(input.courseId);
      const found = rows.find((x) => x.id === id);
      if (!found) throw new DynamicAcademicDomainError("NOT_FOUND", "Training record not found.");
      return found;
    },

    async updateCourseTraining(id, input, actor, meta) {
      const courseId = await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(courseTraining)
          .where(eq(courseTraining.id, id))
          .limit(1);
        if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "Training record not found.");
        await tx
          .update(courseTraining)
          .set({
            ...(input.courseAcademicYearId !== undefined
              ? { courseAcademicYearId: input.courseAcademicYearId }
              : {}),
            ...(input.trainingTitle !== undefined ? { trainingTitle: input.trainingTitle } : {}),
            ...(input.trainingType !== undefined ? { trainingType: input.trainingType } : {}),
            ...(input.trainingDescription !== undefined
              ? { trainingDescription: input.trainingDescription }
              : {}),
            ...(input.learningObjectives !== undefined
              ? { learningObjectives: input.learningObjectives }
              : {}),
            ...(input.trainingLocation !== undefined ? { trainingLocation: input.trainingLocation } : {}),
            ...(input.duration !== undefined ? { duration: input.duration } : {}),
            ...(input.assessmentMethod !== undefined ? { assessmentMethod: input.assessmentMethod } : {}),
            ...(input.displayOrder !== undefined ? { displayOrder: input.displayOrder } : {}),
          })
          .where(eq(courseTraining.id, id));
        await writeAudit(
          tx,
          meta,
          actor,
          null,
          "course_training.updated",
          "course_training",
          id,
          { trainingTitle: existing.trainingTitle },
          { ...input },
        );
        return existing.courseId;
      });
      const rows = await this.listCourseTraining(courseId);
      const found = rows.find((x) => x.id === id);
      if (!found) throw new DynamicAcademicDomainError("NOT_FOUND", "Training record not found.");
      return found;
    },

    async deleteCourseTraining(id, actor, meta) {
      await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(courseTraining)
          .where(eq(courseTraining.id, id))
          .limit(1);
        if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "Training record not found.");
        await tx.delete(courseTraining).where(eq(courseTraining.id, id));
        await writeAudit(
          tx,
          meta,
          actor,
          null,
          "course_training.deleted",
          "course_training",
          id,
          { trainingTitle: existing.trainingTitle },
          null,
        );
      });
    },

    async reorderCourseTraining(input, actor, meta) {
      await db.transaction(async (tx) => {
        for (const item of input.items) {
          await tx
            .update(courseTraining)
            .set({ displayOrder: item.displayOrder })
            .where(eq(courseTraining.id, item.id));
        }
        await writeAudit(
          tx,
          meta,
          actor,
          null,
          "course_training.reordered",
          "course_training",
          input.items[0]!.id,
          null,
          { count: input.items.length },
        );
      });
    },

    // ------------------------------------------------------------------------
    // Subject Resources
    // ------------------------------------------------------------------------
    async listSubjectResources(subjectId, courseId) {
      const clauses = [];
      if (subjectId) clauses.push(sql`sr.subject_id = ${subjectId}::uuid`);
      if (courseId) clauses.push(sql`s.course_id = ${courseId}::uuid`);
      const whereSql = clauses.length > 0 ? sql.join(clauses, sql` AND `) : sql`true`;
      const res = await db.execute<Record<string, unknown>>(sql`
        SELECT sr.*, s.title AS subject_title, s.course_id
        FROM public.subject_resources sr
        INNER JOIN public.subjects s ON s.id = sr.subject_id
        WHERE ${whereSql}
        ORDER BY sr.display_order ASC, sr.created_at DESC
      `);
      return res.rows.map((r) => ({
        id: String(r.id),
        subjectId: String(r.subject_id),
        subjectTitle: String(r.subject_title),
        courseId: String(r.course_id),
        resourceTitle: String(r.resource_title),
        resourceDescription: r.resource_description ? String(r.resource_description) : null,
        resourceType: r.resource_type as SubjectResourceRecord["resourceType"],
        storageKey: r.storage_key ? String(r.storage_key) : null,
        resourceUrl: r.resource_url ? String(r.resource_url) : null,
        mimeType: r.mime_type ? String(r.mime_type) : null,
        fileSizeBytes:
          r.file_size_bytes === null || r.file_size_bytes === undefined
            ? null
            : toNum(r.file_size_bytes),
        isPublished: Boolean(r.is_published),
        displayOrder: toNum(r.display_order),
        createdAtIso: toIso(r.created_at as Date | string),
        updatedAtIso: toIso(r.updated_at as Date | string),
      }));
    },

    async createSubjectResource(input, actor, meta) {
      const id = await db.transaction(async (tx) => {
        const [subj] = await tx
          .select()
          .from(subjects)
          .where(eq(subjects.id, input.subjectId))
          .limit(1);
        if (!subj) throw new DynamicAcademicDomainError("NOT_FOUND", "Subject not found.");
        const [inserted] = await tx
          .insert(subjectResources)
          .values({
            subjectId: input.subjectId,
            resourceTitle: input.resourceTitle,
            resourceDescription: input.resourceDescription ?? null,
            resourceType: input.resourceType,
            storageKey: input.storageKey ?? null,
            resourceUrl: input.resourceUrl ?? null,
            mimeType: input.mimeType ?? null,
            fileSizeBytes: input.fileSizeBytes ?? null,
            isPublished: input.isPublished,
            displayOrder: input.displayOrder,
          })
          .returning({ id: subjectResources.id });
        await writeAudit(
          tx,
          meta,
          actor,
          null,
          "subject_resource.created",
          "subject_resource",
          inserted!.id,
          null,
          {
            subjectId: input.subjectId,
            resourceTitle: input.resourceTitle,
            resourceType: input.resourceType,
            isPublished: input.isPublished,
          },
        );
        return inserted!.id;
      });
      const rows = await this.listSubjectResources(input.subjectId);
      const found = rows.find((x) => x.id === id);
      if (!found) throw new DynamicAcademicDomainError("NOT_FOUND", "Subject resource not found.");
      return found;
    },

    async updateSubjectResource(id, input, actor, meta) {
      const subjectId = await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(subjectResources)
          .where(eq(subjectResources.id, id))
          .limit(1);
        if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "Subject resource not found.");
        await tx
          .update(subjectResources)
          .set({
            ...(input.resourceTitle !== undefined ? { resourceTitle: input.resourceTitle } : {}),
            ...(input.resourceDescription !== undefined
              ? { resourceDescription: input.resourceDescription }
              : {}),
            ...(input.resourceType !== undefined ? { resourceType: input.resourceType } : {}),
            ...(input.storageKey !== undefined ? { storageKey: input.storageKey } : {}),
            ...(input.resourceUrl !== undefined ? { resourceUrl: input.resourceUrl } : {}),
            ...(input.mimeType !== undefined ? { mimeType: input.mimeType } : {}),
            ...(input.fileSizeBytes !== undefined ? { fileSizeBytes: input.fileSizeBytes } : {}),
            ...(input.isPublished !== undefined ? { isPublished: input.isPublished } : {}),
            ...(input.displayOrder !== undefined ? { displayOrder: input.displayOrder } : {}),
          })
          .where(eq(subjectResources.id, id));
        await writeAudit(
          tx,
          meta,
          actor,
          null,
          "subject_resource.updated",
          "subject_resource",
          id,
          { resourceTitle: existing.resourceTitle, isPublished: existing.isPublished },
          { ...input },
        );
        return existing.subjectId;
      });
      const rows = await this.listSubjectResources(subjectId);
      const found = rows.find((x) => x.id === id);
      if (!found) throw new DynamicAcademicDomainError("NOT_FOUND", "Subject resource not found.");
      return found;
    },

    async deleteSubjectResource(id, actor, meta) {
      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(subjectResources)
          .where(eq(subjectResources.id, id))
          .limit(1);
        if (!existing) throw new DynamicAcademicDomainError("NOT_FOUND", "Subject resource not found.");
        await tx.delete(subjectResources).where(eq(subjectResources.id, id));
        await writeAudit(
          tx,
          meta,
          actor,
          null,
          "subject_resource.deleted",
          "subject_resource",
          id,
          { resourceTitle: existing.resourceTitle, storageKey: existing.storageKey },
          null,
        );
        return { storageKey: existing.storageKey };
      });
    },

    async reorderSubjectResources(input, actor, meta) {
      await db.transaction(async (tx) => {
        for (const item of input.items) {
          await tx
            .update(subjectResources)
            .set({ displayOrder: item.displayOrder })
            .where(eq(subjectResources.id, item.id));
        }
        await writeAudit(
          tx,
          meta,
          actor,
          null,
          "subject_resource.reordered",
          "subject_resource",
          input.items[0]!.id,
          null,
          { count: input.items.length },
        );
      });
    },

    // ------------------------------------------------------------------------
    // Public Read-Only Queries (Strictly Published & Non-Archived)
    // ------------------------------------------------------------------------
    async listPublicColleges() {
      const res = await db.execute<Record<string, unknown>>(sql`
        SELECT
          c.*,
          (SELECT COUNT(*)::int FROM public.courses cr WHERE cr.college_id = c.id AND cr.is_published = true AND cr.status = 'published' AND cr.deleted_at IS NULL) AS courses_count,
          (SELECT COUNT(*)::int FROM public.college_images ci WHERE ci.college_id = c.id) AS images_count
        FROM public.colleges c
        WHERE c.is_published = true AND c.status = 'published' AND c.deleted_at IS NULL
        ORDER BY c.display_order ASC, c.name ASC
      `);
      return res.rows.map((r) => ({
        id: String(r.id),
        slug: String(r.slug),
        code: String(r.code),
        name: String(r.name),
        shortName: String(r.short_name),
        shortDescription: r.short_description ? String(r.short_description) : null,
        overview: r.overview ? String(r.overview) : null,
        collegeType: r.college_type ? String(r.college_type) : null,
        affiliationText: r.affiliation_text ? String(r.affiliation_text) : null,
        establishedYear:
          r.established_year === null || r.established_year === undefined
            ? null
            : toNum(r.established_year),
        city: r.city ? String(r.city) : null,
        district: r.district ? String(r.district) : null,
        state: r.state ? String(r.state) : null,
        logoUrl: r.logo_url ? String(r.logo_url) : null,
        coverImageUrl: r.cover_image_url ? String(r.cover_image_url) : null,
        associatedHospitalName: r.associated_hospital_name ? String(r.associated_hospital_name) : null,
        associatedHospitalDescription: r.associated_hospital_description
          ? String(r.associated_hospital_description)
          : null,
        displayOrder: toNum(r.display_order),
        coursesCount: toNum(r.courses_count),
        imagesCount: toNum(r.images_count),
      }));
    },

    async getPublicCollegeDetail(slug) {
      const colList = await this.listPublicColleges();
      const summary = colList.find((c) => c.slug === slug);
      if (!summary) return null;

      const [colRow] = await db
        .select()
        .from(colleges)
        .where(
          and(
            eq(colleges.id, summary.id),
            eq(colleges.isPublished, true),
            eq(colleges.status, "published"),
            isNull(colleges.deletedAt),
          ),
        )
        .limit(1);
      if (!colRow) return null;

      const imgs = await db
        .select()
        .from(collegeImages)
        .where(eq(collegeImages.collegeId, summary.id))
        .orderBy(asc(collegeImages.displayOrder), desc(collegeImages.createdAt));

      const courseList = await this.listPublicCourses(slug);

      const deptRows = await db
        .select({
          id: departments.id,
          code: departments.code,
          name: departments.name,
          description: departments.description,
        })
        .from(departments)
        .where(and(eq(departments.collegeId, summary.id), eq(departments.isActive, true)))
        .orderBy(asc(departments.name));

      const facRes = await db.execute<{ cnt: number }>(sql`
        SELECT COUNT(*)::int AS cnt FROM public.faculty_profiles
        WHERE college_id = ${summary.id}::uuid AND is_public_profile = true
      `);

      return {
        ...summary,
        address: colRow.address,
        pincode: colRow.pincode,
        contactNumber: colRow.contactNumber,
        email: colRow.email,
        website: colRow.website,
        principalName: colRow.principalName,
        images: imgs.map((im) => ({
          id: im.id,
          imageUrl: im.imageUrl,
          imageTitle: im.imageTitle,
          imageDescription: im.imageDescription,
          imageCategory: im.imageCategory as CollegeImageRecord["imageCategory"],
          altText: im.altText,
          isFeatured: im.isFeatured,
          displayOrder: im.displayOrder,
        })),
        courses: courseList,
        departments: deptRows,
        facultyCount: toNum(facRes.rows[0]?.cnt),
      };
    },

    async listPublicCourses(collegeSlug) {
      const slugCond = collegeSlug ? sql`c.slug = ${collegeSlug}` : sql`true`;
      const res = await db.execute<Record<string, unknown>>(sql`
        SELECT
          cr.id, cr.college_id, c.slug AS college_slug, c.name AS college_name,
          cr.slug, cr.code, cr.title, cr.short_name, cr.level, cr.course_category,
          cr.summary, cr.duration_value, cr.duration_unit, cr.duration_text,
          cr.eligibility_text, cr.total_academic_years, cr.total_semesters,
          cr.internship_duration, cr.course_cover_image_url, cr.verification_status,
          cr.display_order
        FROM public.courses cr
        INNER JOIN public.colleges c ON c.id = cr.college_id
        WHERE cr.is_published = true
          AND cr.status = 'published'
          AND cr.deleted_at IS NULL
          AND c.is_published = true
          AND c.status = 'published'
          AND c.deleted_at IS NULL
          AND ${slugCond}
        ORDER BY c.display_order ASC, cr.display_order ASC, cr.title ASC
      `);
      return res.rows.map((r) => ({
        id: String(r.id),
        collegeId: String(r.college_id),
        collegeSlug: String(r.college_slug),
        collegeName: String(r.college_name),
        slug: String(r.slug),
        code: String(r.code),
        title: String(r.title),
        shortName: r.short_name ? String(r.short_name) : null,
        level: r.level ? String(r.level) : null,
        courseCategory: r.course_category ? String(r.course_category) : null,
        summary: r.summary ? String(r.summary) : null,
        durationValue:
          r.duration_value === null || r.duration_value === undefined
            ? null
            : toNum(r.duration_value),
        durationUnit: (r.duration_unit as PublicDynamicCourseSummary["durationUnit"]) ?? null,
        durationText: r.duration_text ? String(r.duration_text) : null,
        eligibilityText: r.eligibility_text ? String(r.eligibility_text) : null,
        totalAcademicYears:
          r.total_academic_years === null || r.total_academic_years === undefined
            ? null
            : toNum(r.total_academic_years),
        totalSemesters:
          r.total_semesters === null || r.total_semesters === undefined
            ? null
            : toNum(r.total_semesters),
        internshipDuration: r.internship_duration ? String(r.internship_duration) : null,
        courseCoverImageUrl: r.course_cover_image_url ? String(r.course_cover_image_url) : null,
        verificationStatus:
          (r.verification_status as PublicDynamicCourseSummary["verificationStatus"]) ?? "pending",
        displayOrder: toNum(r.display_order),
      }));
    },

    async getPublicCourseDetail(slug) {
      const res = await db.execute<Record<string, unknown>>(sql`
        SELECT cr.*, c.slug AS college_slug, c.name AS college_name
        FROM public.courses cr
        INNER JOIN public.colleges c ON c.id = cr.college_id
        WHERE cr.slug = ${slug}
          AND cr.is_published = true
          AND cr.status = 'published'
          AND cr.deleted_at IS NULL
          AND c.is_published = true
          AND c.status = 'published'
          AND c.deleted_at IS NULL
        LIMIT 1
      `);
      const cr = res.rows[0];
      if (!cr) return null;
      const courseId = String(cr.id);

      const imgs = await db
        .select()
        .from(courseImages)
        .where(eq(courseImages.courseId, courseId))
        .orderBy(asc(courseImages.displayOrder), desc(courseImages.createdAt));

      const years = await db
        .select()
        .from(courseAcademicYears)
        .where(eq(courseAcademicYears.courseId, courseId))
        .orderBy(asc(courseAcademicYears.displayOrder), asc(courseAcademicYears.yearNumber));

      const sems = await db
        .select()
        .from(courseCurriculumSemesters)
        .where(eq(courseCurriculumSemesters.courseId, courseId))
        .orderBy(
          asc(courseCurriculumSemesters.displayOrder),
          asc(courseCurriculumSemesters.semesterNumber),
        );

      const subjRows = await db
        .select()
        .from(subjects)
        .where(and(eq(subjects.courseId, courseId), eq(subjects.status, "published")))
        .orderBy(asc(subjects.displayOrder), asc(subjects.code));

      const resRows =
        subjRows.length > 0
          ? await db.execute<Record<string, unknown>>(sql`
              SELECT sr.*
              FROM public.subject_resources sr
              INNER JOIN public.subjects s ON s.id = sr.subject_id
              WHERE s.course_id = ${courseId}::uuid
                AND s.status = 'published'
                AND sr.is_published = true
              ORDER BY sr.display_order ASC, sr.created_at ASC
            `)
          : { rows: [] as Record<string, unknown>[] };

      const resourcesBySubject = new Map<string, PublicDynamicSubjectNode["resources"]>();
      for (const rr of resRows.rows) {
        const sid = String(rr.subject_id);
        const list = resourcesBySubject.get(sid) ?? [];
        list.push({
          id: String(rr.id),
          resourceTitle: String(rr.resource_title),
          resourceDescription: rr.resource_description ? String(rr.resource_description) : null,
          resourceType: rr.resource_type as SubjectResourceRecord["resourceType"],
          resourceUrl: rr.resource_url ? String(rr.resource_url) : null,
          mimeType: rr.mime_type ? String(rr.mime_type) : null,
          fileSizeBytes:
            rr.file_size_bytes === null || rr.file_size_bytes === undefined
              ? null
              : toNum(rr.file_size_bytes),
          displayOrder: toNum(rr.display_order),
        });
        resourcesBySubject.set(sid, list);
      }

      const toNode = (s: typeof subjRows[number]): PublicDynamicSubjectNode => ({
        id: s.id,
        code: s.code,
        title: s.title,
        description: s.description,
        subjectType: s.subjectType as DynamicSubjectRecord["subjectType"],
        credits: String(s.credits ?? "0"),
        isElective: s.isElective,
        theoryHours: s.theoryHours,
        practicalHours: s.practicalHours,
        clinicalHours: s.clinicalHours,
        syllabusUrl: s.syllabusUrl,
        displayOrder: s.displayOrder,
        resources: resourcesBySubject.get(s.id) ?? [],
      });

      const curriculumYears = years.map((y) => {
        const ySems = sems.filter((sm) => sm.academicYearId === y.id);
        return {
          id: y.id,
          yearNumber: y.yearNumber,
          yearTitle: y.yearTitle,
          description: y.description,
          duration: y.duration,
          displayOrder: y.displayOrder,
          semesters: ySems.map((sm) => ({
            id: sm.id,
            semesterNumber: sm.semesterNumber,
            semesterName: sm.semesterName,
            description: sm.description,
            displayOrder: sm.displayOrder,
            subjects: subjRows.filter((s) => s.curriculumSemesterId === sm.id).map(toNode),
          })),
          subjects: subjRows
            .filter((s) => s.courseAcademicYearId === y.id && !s.curriculumSemesterId)
            .map(toNode),
        };
      });

      const unassignedSubjects = subjRows
        .filter((s) => !s.courseAcademicYearId && !s.curriculumSemesterId)
        .map(toNode);

      const trainingRows = await db
        .select()
        .from(courseTraining)
        .where(eq(courseTraining.courseId, courseId))
        .orderBy(asc(courseTraining.displayOrder), asc(courseTraining.createdAt));

      return {
        id: courseId,
        collegeId: String(cr.college_id),
        collegeSlug: String(cr.college_slug),
        collegeName: String(cr.college_name),
        slug: String(cr.slug),
        code: String(cr.code),
        title: String(cr.title),
        shortName: cr.short_name ? String(cr.short_name) : null,
        level: cr.level ? String(cr.level) : null,
        courseCategory: cr.course_category ? String(cr.course_category) : null,
        summary: cr.summary ? String(cr.summary) : null,
        overview: cr.overview ? String(cr.overview) : null,
        admissionInformation: cr.admission_information ? String(cr.admission_information) : null,
        durationValue:
          cr.duration_value === null || cr.duration_value === undefined
            ? null
            : toNum(cr.duration_value),
        durationUnit: (cr.duration_unit as PublicDynamicCourseDetail["durationUnit"]) ?? null,
        durationText: cr.duration_text ? String(cr.duration_text) : null,
        intakeText: cr.intake_text ? String(cr.intake_text) : null,
        eligibilityText: cr.eligibility_text ? String(cr.eligibility_text) : null,
        totalAcademicYears:
          cr.total_academic_years === null || cr.total_academic_years === undefined
            ? null
            : toNum(cr.total_academic_years),
        totalSemesters:
          cr.total_semesters === null || cr.total_semesters === undefined
            ? null
            : toNum(cr.total_semesters),
        internshipDuration: cr.internship_duration ? String(cr.internship_duration) : null,
        internshipDescription: cr.internship_description ? String(cr.internship_description) : null,
        careerOpportunities: cr.career_opportunities ? String(cr.career_opportunities) : null,
        trainingOverview: cr.training_overview ? String(cr.training_overview) : null,
        syllabusDocumentUrl: cr.syllabus_document_url ? String(cr.syllabus_document_url) : null,
        courseCoverImageUrl: cr.course_cover_image_url ? String(cr.course_cover_image_url) : null,
        syllabusHighlights: Array.isArray(cr.syllabus_highlights)
          ? cr.syllabus_highlights.map((x) => String(x))
          : [],
        verificationStatus:
          (cr.verification_status as PublicDynamicCourseDetail["verificationStatus"]) ?? "pending",
        displayOrder: toNum(cr.display_order),
        images: imgs.map((im) => ({
          id: im.id,
          imageUrl: im.imageUrl,
          imageTitle: im.imageTitle,
          imageDescription: im.imageDescription,
          imageCategory: im.imageCategory as CourseImageRecord["imageCategory"],
          altText: im.altText,
          isFeatured: im.isFeatured,
          displayOrder: im.displayOrder,
        })),
        curriculumYears,
        unassignedSubjects,
        training: trainingRows.map((t) => ({
          id: t.id,
          courseAcademicYearId: t.courseAcademicYearId,
          trainingTitle: t.trainingTitle,
          trainingType: t.trainingType as CourseTrainingRecord["trainingType"],
          trainingDescription: t.trainingDescription,
          learningObjectives: t.learningObjectives,
          trainingLocation: t.trainingLocation,
          duration: t.duration,
          assessmentMethod: t.assessmentMethod,
          displayOrder: t.displayOrder,
        })),
      };
    },

    async isStorageKeyPubliclyAccessible(storageKey) {
      if (!storageKey || !storageKey.startsWith("academic/")) return false;
      const needle = `%${storageKey}`;
      const res = await db.execute<{ ok: boolean }>(sql`
        SELECT EXISTS (
          SELECT 1 FROM public.college_images ci
          INNER JOIN public.colleges c ON c.id = ci.college_id
          WHERE ci.storage_key = ${storageKey}
            AND c.is_published = true AND c.status = 'published' AND c.deleted_at IS NULL
        ) OR EXISTS (
          SELECT 1 FROM public.course_images ci
          INNER JOIN public.courses cr ON cr.id = ci.course_id
          INNER JOIN public.colleges c ON c.id = cr.college_id
          WHERE ci.storage_key = ${storageKey}
            AND cr.is_published = true AND cr.status = 'published' AND cr.deleted_at IS NULL
            AND c.is_published = true AND c.status = 'published' AND c.deleted_at IS NULL
        ) OR EXISTS (
          SELECT 1 FROM public.subject_resources sr
          INNER JOIN public.subjects s ON s.id = sr.subject_id
          INNER JOIN public.courses cr ON cr.id = s.course_id
          INNER JOIN public.colleges c ON c.id = cr.college_id
          WHERE sr.storage_key = ${storageKey}
            AND sr.is_published = true AND s.status = 'published'
            AND cr.is_published = true AND cr.status = 'published' AND cr.deleted_at IS NULL
            AND c.is_published = true AND c.status = 'published' AND c.deleted_at IS NULL
        ) OR EXISTS (
          SELECT 1 FROM public.colleges c
          WHERE (c.logo_url LIKE ${needle} OR c.cover_image_url LIKE ${needle})
            AND c.is_published = true AND c.status = 'published' AND c.deleted_at IS NULL
        ) OR EXISTS (
          SELECT 1 FROM public.courses cr
          INNER JOIN public.colleges c ON c.id = cr.college_id
          WHERE (cr.course_cover_image_url LIKE ${needle} OR cr.syllabus_document_url LIKE ${needle})
            AND cr.is_published = true AND cr.status = 'published' AND cr.deleted_at IS NULL
            AND c.is_published = true AND c.status = 'published' AND c.deleted_at IS NULL
        ) OR EXISTS (
          SELECT 1 FROM public.subjects s
          INNER JOIN public.courses cr ON cr.id = s.course_id
          INNER JOIN public.colleges c ON c.id = cr.college_id
          WHERE s.syllabus_url LIKE ${needle}
            AND s.status = 'published'
            AND cr.is_published = true AND cr.status = 'published' AND cr.deleted_at IS NULL
            AND c.is_published = true AND c.status = 'published' AND c.deleted_at IS NULL
        ) AS ok
      `);
      return Boolean(res.rows[0]?.ok);
    },
  };
}
