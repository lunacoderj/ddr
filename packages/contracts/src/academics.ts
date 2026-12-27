import { z } from "zod";
import { AdminListQuerySchema } from "./admin.ts";
import { CollegeSlugSchema } from "./enums.ts";

/**
 * Shared Phase 6 Stage 3 Academic Management DTOs, list queries, and
 * Syllabus Document contracts. Reuses all existing Create/Update schemas
 * from `admin.ts` without duplicating them.
 *
 * Strictly uses the exact existing `packages/db/src/schema/institution.ts` schema.
 */

export const AcademicCollegeRecordSchema = z.object({
  id: z.string().uuid(),
  slug: CollegeSlugSchema,
  code: z.string(),
  name: z.string(),
  shortName: z.string(),
  affiliationText: z.string().nullable(),
  overview: z.string().nullable(),
  establishedYear: z.number().int().nullable(),
  isPublished: z.boolean(),
  departmentsCount: z.number().int().nonnegative(),
  coursesCount: z.number().int().nonnegative(),
  updatedAtIso: z.string(),
});
export type AcademicCollegeRecord = z.infer<typeof AcademicCollegeRecordSchema>;

export const DepartmentListQuerySchema = AdminListQuerySchema.extend({
  isActive: z.coerce.boolean().optional(),
});
export type DepartmentListQuery = z.infer<typeof DepartmentListQuerySchema>;

export const DepartmentRecordSchema = z.object({
  id: z.string().uuid(),
  collegeId: z.string().uuid(),
  collegeSlug: CollegeSlugSchema,
  collegeName: z.string(),
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  isActive: z.boolean(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type DepartmentRecord = z.infer<typeof DepartmentRecordSchema>;

export const ProgramListQuerySchema = AdminListQuerySchema.extend({
  departmentId: z.string().uuid().optional(),
  isPublished: z.coerce.boolean().optional(),
});
export type ProgramListQuery = z.infer<typeof ProgramListQuerySchema>;

export const AcademicProgramRecordSchema = z.object({
  id: z.string().uuid(),
  collegeId: z.string().uuid(),
  collegeSlug: CollegeSlugSchema,
  departmentId: z.string().uuid().nullable(),
  departmentName: z.string().nullable(),
  code: z.string(),
  name: z.string(),
  level: z.string().nullable(),
  isPublished: z.boolean(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type AcademicProgramRecord = z.infer<typeof AcademicProgramRecordSchema>;

export const CourseListQuerySchema = AdminListQuerySchema.extend({
  departmentId: z.string().uuid().optional(),
  programId: z.string().uuid().optional(),
  isPublished: z.coerce.boolean().optional(),
});
export type CourseListQuery = z.infer<typeof CourseListQuerySchema>;

export const CourseRecordSchema = z.object({
  id: z.string().uuid(),
  collegeId: z.string().uuid(),
  collegeSlug: CollegeSlugSchema,
  programId: z.string().uuid().nullable(),
  programName: z.string().nullable(),
  departmentId: z.string().uuid().nullable(),
  departmentName: z.string().nullable(),
  slug: z.string(),
  code: z.string(),
  title: z.string(),
  level: z.string().nullable(),
  durationText: z.string().nullable(),
  intakeText: z.string().nullable(),
  eligibilityText: z.string().nullable(),
  summary: z.string().nullable(),
  syllabusHighlights: z.array(z.string()),
  isPublished: z.boolean(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type CourseRecord = z.infer<typeof CourseRecordSchema>;

export const AcademicYearListQuerySchema = z.object({
  search: z.string().trim().max(64).optional(),
  isCurrent: z.coerce.boolean().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type AcademicYearListQuery = z.infer<typeof AcademicYearListQuerySchema>;

export const AcademicYearRecordSchema = z.object({
  id: z.string().uuid(),
  label: z.string(),
  startsOn: z.string(),
  endsOn: z.string(),
  isCurrent: z.boolean(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type AcademicYearRecord = z.infer<typeof AcademicYearRecordSchema>;

export const SemesterListQuerySchema = AdminListQuerySchema.extend({
  academicYearId: z.string().uuid().optional(),
  courseId: z.string().uuid().optional(),
});
export type SemesterListQuery = z.infer<typeof SemesterListQuerySchema>;

export const SemesterRecordSchema = z.object({
  id: z.string().uuid(),
  academicYearId: z.string().uuid(),
  academicYearLabel: z.string(),
  courseId: z.string().uuid(),
  courseTitle: z.string(),
  collegeSlug: CollegeSlugSchema,
  semesterNumber: z.number().int().positive(),
  label: z.string(),
  startsOn: z.string().nullable(),
  endsOn: z.string().nullable(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type SemesterRecord = z.infer<typeof SemesterRecordSchema>;

export const SubjectListQuerySchema = AdminListQuerySchema.extend({
  courseId: z.string().uuid().optional(),
  semesterNumber: z.coerce.number().int().min(1).max(20).optional(),
  isElective: z.coerce.boolean().optional(),
});
export type SubjectListQuery = z.infer<typeof SubjectListQuerySchema>;

export const SubjectRecordSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  courseTitle: z.string(),
  collegeSlug: CollegeSlugSchema,
  semesterNumber: z.number().int().positive(),
  code: z.string(),
  title: z.string(),
  credits: z.string(),
  isElective: z.boolean(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type SubjectRecord = z.infer<typeof SubjectRecordSchema>;

export const ClassListQuerySchema = AdminListQuerySchema.extend({
  courseId: z.string().uuid().optional(),
  academicYearId: z.string().uuid().optional(),
  semesterId: z.string().uuid().optional(),
});
export type ClassListQuery = z.infer<typeof ClassListQuerySchema>;

export const ClassRecordSchema = z.object({
  id: z.string().uuid(),
  collegeId: z.string().uuid(),
  collegeSlug: CollegeSlugSchema,
  courseId: z.string().uuid(),
  courseTitle: z.string(),
  academicYearId: z.string().uuid(),
  academicYearLabel: z.string(),
  semesterId: z.string().uuid().nullable(),
  semesterLabel: z.string().nullable(),
  code: z.string(),
  name: z.string(),
  sectionsCount: z.number().int().nonnegative(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type ClassRecord = z.infer<typeof ClassRecordSchema>;

export const SectionListQuerySchema = AdminListQuerySchema.extend({
  classId: z.string().uuid().optional(),
  courseId: z.string().uuid().optional(),
  academicYearId: z.string().uuid().optional(),
});
export type SectionListQuery = z.infer<typeof SectionListQuerySchema>;

export const SectionRecordSchema = z.object({
  id: z.string().uuid(),
  classId: z.string().uuid(),
  className: z.string(),
  classCode: z.string(),
  collegeSlug: CollegeSlugSchema,
  academicYearLabel: z.string(),
  label: z.string(),
  capacity: z.number().int().positive().nullable(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type SectionRecord = z.infer<typeof SectionRecordSchema>;

export const SyllabusListQuerySchema = AdminListQuerySchema.extend({
  courseId: z.string().uuid().optional(),
  semesterId: z.string().uuid().optional(),
  subjectId: z.string().uuid().optional(),
  isPublished: z.coerce.boolean().optional(),
});
export type SyllabusListQuery = z.infer<typeof SyllabusListQuerySchema>;

/**
 * Syllabus document metadata contract.
 * NOTE: Storage upload is an explicit future integration boundary (R2/local).
 * Never fabricate uploaded documents or claim binary persistence without real storage.
 */
export const CreateSyllabusDocumentSchema = z.object({
  courseId: z.string().uuid(),
  semesterId: z.string().uuid().nullable().optional(),
  subjectId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(2).max(200),
  storageKey: z.string().trim().min(1).max(500),
  mimeType: z.string().trim().min(3).max(120),
  fileSizeBytes: z.number().int().min(0).max(100 * 1024 * 1024).default(0),
  isPublished: z.boolean().default(false),
});
export type CreateSyllabusDocumentInput = z.infer<typeof CreateSyllabusDocumentSchema>;

export const UpdateSyllabusDocumentSchema = CreateSyllabusDocumentSchema.omit({
  courseId: true,
}).partial();
export type UpdateSyllabusDocumentInput = z.infer<typeof UpdateSyllabusDocumentSchema>;

export const SyllabusDocumentRecordSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  courseTitle: z.string(),
  collegeSlug: CollegeSlugSchema,
  semesterId: z.string().uuid().nullable(),
  semesterLabel: z.string().nullable(),
  subjectId: z.string().uuid().nullable(),
  subjectTitle: z.string().nullable(),
  title: z.string(),
  storageKey: z.string(),
  mimeType: z.string(),
  fileSizeBytes: z.number().int().nonnegative(),
  isPublished: z.boolean(),
  storageLinked: z.literal(false),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type SyllabusDocumentRecord = z.infer<typeof SyllabusDocumentRecordSchema>;
