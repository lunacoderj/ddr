import { z } from "zod";
import { CollegeSlugSchema } from "./enums.ts";

/**
 * Dynamic Academic Management contracts (Migration 0010).
 * Purely additive alongside existing `academics.ts` Phase 6 Stage 3 contracts.
 * All colleges, courses, years, semesters, subjects, training records, images,
 * and resources are strictly database-driven (zero hardcoded academic catalogs).
 */

export const ACADEMIC_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const ACADEMIC_PDF_MIME_TYPES = ["application/pdf"] as const;
export const ACADEMIC_MEDIA_MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ACADEMIC_MEDIA_MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

export const AcademicEntityStatusSchema = z.enum(["draft", "published", "inactive"]);
export type AcademicEntityStatus = z.infer<typeof AcademicEntityStatusSchema>;

export const CourseVerificationStatusSchema = z.enum(["pending", "verified"]);
export type CourseVerificationStatus = z.infer<typeof CourseVerificationStatusSchema>;

export const CourseDurationUnitSchema = z.enum(["months", "years", "semesters"]);
export type CourseDurationUnit = z.infer<typeof CourseDurationUnitSchema>;

export const CollegeImageCategorySchema = z.enum([
  "building",
  "campus",
  "classroom",
  "laboratory",
  "library",
  "facilities",
  "hospital",
  "events",
  "other",
]);
export type CollegeImageCategory = z.infer<typeof CollegeImageCategorySchema>;

export const CourseImageCategorySchema = z.enum([
  "course_overview",
  "classroom",
  "practical",
  "laboratory",
  "equipment",
  "hospital_training",
  "clinical_training",
  "internship",
  "student_activities",
  "other",
]);
export type CourseImageCategory = z.infer<typeof CourseImageCategorySchema>;

export const SubjectTypeSchema = z.enum([
  "Theory",
  "Practical",
  "Clinical",
  "Internship",
  "Other",
]);
export type SubjectType = z.infer<typeof SubjectTypeSchema>;

export const CourseTrainingTypeSchema = z.enum([
  "Laboratory",
  "Clinical",
  "Hospital",
  "Practical",
  "Field Training",
  "Community Training",
  "Industrial Training",
  "Internship",
  "Other",
]);
export type CourseTrainingType = z.infer<typeof CourseTrainingTypeSchema>;

export const SubjectResourceTypeSchema = z.enum([
  "PDF",
  "Document",
  "Image",
  "Video",
  "External Link",
  "Other",
]);
export type SubjectResourceType = z.infer<typeof SubjectResourceTypeSchema>;

export const AcademicMediaPurposeSchema = z.enum([
  "college_logo",
  "college_cover",
  "college_gallery",
  "course_cover",
  "course_gallery",
  "course_syllabus",
  "subject_syllabus",
  "subject_resource",
]);
export type AcademicMediaPurpose = z.infer<typeof AcademicMediaPurposeSchema>;

const SafeUrlOrPathSchema = z
  .string()
  .trim()
  .max(600)
  .refine(
    (v) =>
      v.startsWith("/") ||
      v.startsWith("https://") ||
      v.startsWith("http://"),
    "Must be a relative API path (starting with /) or http(s) URL.",
  );

const NullableSafeUrlOrPathSchema = SafeUrlOrPathSchema.nullable().optional();

const SlugSchema = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .regex(/^[a-z0-9][a-z0-9-]*$/, "Use lowercase letters, digits, and hyphens only.");

export const ReorderAcademicItemsSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().uuid(),
        displayOrder: z.number().int().min(0).max(10000),
      }),
    )
    .min(1)
    .max(200),
});
export type ReorderAcademicItemsInput = z.infer<typeof ReorderAcademicItemsSchema>;

export const AcademicDependencySummarySchema = z.object({
  entityType: z.enum([
    "college",
    "course",
    "course_academic_year",
    "course_curriculum_semester",
    "subject",
  ]),
  entityId: z.string().uuid(),
  canHardDelete: z.boolean(),
  totalDependents: z.number().int().nonnegative(),
  breakdown: z.record(z.string(), z.number().int().nonnegative()),
});
export type AcademicDependencySummary = z.infer<typeof AcademicDependencySummarySchema>;

export const AcademicMediaUploadResponseSchema = z.object({
  storageKey: z.string(),
  publicPath: z.string(),
  adminPreviewPath: z.string(),
  mimeType: z.string(),
  fileSizeBytes: z.number().int().nonnegative(),
  storageMode: z.enum(["local", "r2"]),
  originalFilename: z.string(),
});
export type AcademicMediaUploadResponse = z.infer<typeof AcademicMediaUploadResponseSchema>;

// ============================================================================
// Colleges (Extended)
// ============================================================================

export const DynamicCollegeRecordSchema = z.object({
  id: z.string().uuid(),
  slug: CollegeSlugSchema,
  code: z.string(),
  name: z.string(),
  shortName: z.string(),
  shortDescription: z.string().nullable(),
  overview: z.string().nullable(),
  collegeType: z.string().nullable(),
  affiliationText: z.string().nullable(),
  establishedYear: z.number().int().nullable(),
  address: z.string().nullable(),
  city: z.string().nullable(),
  district: z.string().nullable(),
  state: z.string().nullable(),
  pincode: z.string().nullable(),
  contactNumber: z.string().nullable(),
  email: z.string().nullable(),
  website: z.string().nullable(),
  principalName: z.string().nullable(),
  logoUrl: z.string().nullable(),
  coverImageUrl: z.string().nullable(),
  status: AcademicEntityStatusSchema,
  isPublished: z.boolean(),
  displayOrder: z.number().int(),
  associatedHospitalName: z.string().nullable(),
  associatedHospitalDescription: z.string().nullable(),
  deletedAtIso: z.string().nullable(),
  coursesCount: z.number().int().nonnegative(),
  imagesCount: z.number().int().nonnegative(),
  departmentsCount: z.number().int().nonnegative(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type DynamicCollegeRecord = z.infer<typeof DynamicCollegeRecordSchema>;

export const UpdateDynamicCollegeSchema = z.object({
  code: z.string().trim().min(2).max(32).optional(),
  name: z.string().trim().min(2).max(160).optional(),
  shortName: z.string().trim().min(2).max(64).optional(),
  shortDescription: z.string().trim().max(500).nullable().optional(),
  overview: z.string().trim().max(8000).nullable().optional(),
  collegeType: z.string().trim().max(80).nullable().optional(),
  affiliationText: z.string().trim().max(1000).nullable().optional(),
  establishedYear: z.number().int().min(1900).max(2100).nullable().optional(),
  address: z.string().trim().max(1000).nullable().optional(),
  city: z.string().trim().max(100).nullable().optional(),
  district: z.string().trim().max(100).nullable().optional(),
  state: z.string().trim().max(100).nullable().optional(),
  pincode: z.string().trim().max(16).nullable().optional(),
  contactNumber: z.string().trim().max(32).nullable().optional(),
  email: z.string().trim().email().max(160).nullable().optional(),
  website: NullableSafeUrlOrPathSchema,
  principalName: z.string().trim().max(160).nullable().optional(),
  logoUrl: NullableSafeUrlOrPathSchema,
  coverImageUrl: NullableSafeUrlOrPathSchema,
  status: AcademicEntityStatusSchema.optional(),
  displayOrder: z.number().int().min(0).max(10000).optional(),
  associatedHospitalName: z.string().trim().max(200).nullable().optional(),
  associatedHospitalDescription: z.string().trim().max(4000).nullable().optional(),
});
export type UpdateDynamicCollegeInput = z.infer<typeof UpdateDynamicCollegeSchema>;

// ============================================================================
// College Images
// ============================================================================

export const CollegeImageRecordSchema = z.object({
  id: z.string().uuid(),
  collegeId: z.string().uuid(),
  collegeName: z.string().optional(),
  collegeSlug: CollegeSlugSchema.optional(),
  storageKey: z.string().nullable(),
  imageUrl: z.string(),
  imageTitle: z.string(),
  imageDescription: z.string().nullable(),
  imageCategory: CollegeImageCategorySchema,
  altText: z.string().nullable(),
  mimeType: z.string().nullable(),
  fileSizeBytes: z.number().int().nonnegative().nullable(),
  displayOrder: z.number().int(),
  isFeatured: z.boolean(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type CollegeImageRecord = z.infer<typeof CollegeImageRecordSchema>;

export const CreateCollegeImageSchema = z.object({
  collegeId: z.string().uuid(),
  storageKey: z.string().trim().max(500).nullable().optional(),
  imageUrl: SafeUrlOrPathSchema,
  imageTitle: z.string().trim().min(2).max(200),
  imageDescription: z.string().trim().max(2000).nullable().optional(),
  imageCategory: CollegeImageCategorySchema.default("other"),
  altText: z.string().trim().max(240).nullable().optional(),
  mimeType: z.string().trim().max(120).nullable().optional(),
  fileSizeBytes: z.number().int().min(0).max(ACADEMIC_MEDIA_MAX_IMAGE_BYTES).nullable().optional(),
  displayOrder: z.number().int().min(0).max(10000).default(0),
  isFeatured: z.boolean().default(false),
});
export type CreateCollegeImageInput = z.infer<typeof CreateCollegeImageSchema>;

export const UpdateCollegeImageSchema = CreateCollegeImageSchema.omit({
  collegeId: true,
}).partial();
export type UpdateCollegeImageInput = z.infer<typeof UpdateCollegeImageSchema>;

// ============================================================================
// Courses (Extended)
// ============================================================================

export const DynamicCourseRecordSchema = z.object({
  id: z.string().uuid(),
  collegeId: z.string().uuid(),
  collegeSlug: CollegeSlugSchema,
  collegeName: z.string(),
  departmentId: z.string().uuid().nullable(),
  departmentName: z.string().nullable(),
  programId: z.string().uuid().nullable(),
  programName: z.string().nullable(),
  slug: z.string(),
  code: z.string(),
  title: z.string(),
  shortName: z.string().nullable(),
  level: z.string().nullable(),
  courseCategory: z.string().nullable(),
  summary: z.string().nullable(),
  overview: z.string().nullable(),
  eligibilityText: z.string().nullable(),
  admissionInformation: z.string().nullable(),
  durationValue: z.number().int().positive().nullable(),
  durationUnit: CourseDurationUnitSchema.nullable(),
  durationText: z.string().nullable(),
  intakeText: z.string().nullable(),
  totalAcademicYears: z.number().int().positive().nullable(),
  totalSemesters: z.number().int().positive().nullable(),
  internshipDuration: z.string().nullable(),
  internshipDescription: z.string().nullable(),
  careerOpportunities: z.string().nullable(),
  trainingOverview: z.string().nullable(),
  syllabusDocumentUrl: z.string().nullable(),
  courseCoverImageUrl: z.string().nullable(),
  syllabusHighlights: z.array(z.string()),
  status: AcademicEntityStatusSchema,
  verificationStatus: CourseVerificationStatusSchema,
  isPublished: z.boolean(),
  displayOrder: z.number().int(),
  deletedAtIso: z.string().nullable(),
  yearsCount: z.number().int().nonnegative(),
  subjectsCount: z.number().int().nonnegative(),
  imagesCount: z.number().int().nonnegative(),
  trainingCount: z.number().int().nonnegative(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type DynamicCourseRecord = z.infer<typeof DynamicCourseRecordSchema>;

export const CreateDynamicCourseSchema = z.object({
  collegeId: z.string().uuid(),
  departmentId: z.string().uuid().nullable().optional(),
  programId: z.string().uuid().nullable().optional(),
  slug: SlugSchema,
  code: z.string().trim().min(2).max(40),
  title: z.string().trim().min(2).max(200),
  shortName: z.string().trim().max(80).nullable().optional(),
  level: z.string().trim().max(64).nullable().optional(),
  courseCategory: z.string().trim().max(80).nullable().optional(),
  summary: z.string().trim().max(2000).nullable().optional(),
  overview: z.string().trim().max(12000).nullable().optional(),
  eligibilityText: z.string().trim().max(4000).nullable().optional(),
  admissionInformation: z.string().trim().max(4000).nullable().optional(),
  durationValue: z.number().int().positive().max(120).nullable().optional(),
  durationUnit: CourseDurationUnitSchema.nullable().optional(),
  durationText: z.string().trim().max(80).nullable().optional(),
  intakeText: z.string().trim().max(80).nullable().optional(),
  totalAcademicYears: z.number().int().positive().max(12).nullable().optional(),
  totalSemesters: z.number().int().positive().max(24).nullable().optional(),
  internshipDuration: z.string().trim().max(120).nullable().optional(),
  internshipDescription: z.string().trim().max(4000).nullable().optional(),
  careerOpportunities: z.string().trim().max(4000).nullable().optional(),
  trainingOverview: z.string().trim().max(6000).nullable().optional(),
  syllabusDocumentUrl: NullableSafeUrlOrPathSchema,
  courseCoverImageUrl: NullableSafeUrlOrPathSchema,
  syllabusHighlights: z.array(z.string().trim().min(1).max(300)).max(30).default([]),
  status: AcademicEntityStatusSchema.default("draft"),
  verificationStatus: CourseVerificationStatusSchema.default("pending"),
  displayOrder: z.number().int().min(0).max(10000).default(0),
});
export type CreateDynamicCourseInput = z.infer<typeof CreateDynamicCourseSchema>;

export const UpdateDynamicCourseSchema = CreateDynamicCourseSchema.omit({
  collegeId: true,
}).partial();
export type UpdateDynamicCourseInput = z.infer<typeof UpdateDynamicCourseSchema>;

// ============================================================================
// Course Images
// ============================================================================

export const CourseImageRecordSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  courseTitle: z.string().optional(),
  storageKey: z.string().nullable(),
  imageUrl: z.string(),
  imageTitle: z.string(),
  imageDescription: z.string().nullable(),
  imageCategory: CourseImageCategorySchema,
  altText: z.string().nullable(),
  mimeType: z.string().nullable(),
  fileSizeBytes: z.number().int().nonnegative().nullable(),
  displayOrder: z.number().int(),
  isFeatured: z.boolean(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type CourseImageRecord = z.infer<typeof CourseImageRecordSchema>;

export const CreateCourseImageSchema = z.object({
  courseId: z.string().uuid(),
  storageKey: z.string().trim().max(500).nullable().optional(),
  imageUrl: SafeUrlOrPathSchema,
  imageTitle: z.string().trim().min(2).max(200),
  imageDescription: z.string().trim().max(2000).nullable().optional(),
  imageCategory: CourseImageCategorySchema.default("other"),
  altText: z.string().trim().max(240).nullable().optional(),
  mimeType: z.string().trim().max(120).nullable().optional(),
  fileSizeBytes: z.number().int().min(0).max(ACADEMIC_MEDIA_MAX_IMAGE_BYTES).nullable().optional(),
  displayOrder: z.number().int().min(0).max(10000).default(0),
  isFeatured: z.boolean().default(false),
});
export type CreateCourseImageInput = z.infer<typeof CreateCourseImageSchema>;

export const UpdateCourseImageSchema = CreateCourseImageSchema.omit({
  courseId: true,
}).partial();
export type UpdateCourseImageInput = z.infer<typeof UpdateCourseImageSchema>;

// ============================================================================
// Course Academic Years (Curriculum Years)
// ============================================================================

export const CourseAcademicYearRecordSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  courseTitle: z.string(),
  collegeSlug: CollegeSlugSchema,
  yearNumber: z.number().int().positive(),
  yearTitle: z.string(),
  description: z.string().nullable(),
  duration: z.string().nullable(),
  displayOrder: z.number().int(),
  semestersCount: z.number().int().nonnegative(),
  subjectsCount: z.number().int().nonnegative(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type CourseAcademicYearRecord = z.infer<typeof CourseAcademicYearRecordSchema>;

export const CreateCourseAcademicYearSchema = z.object({
  courseId: z.string().uuid(),
  yearNumber: z.number().int().positive().max(20),
  yearTitle: z.string().trim().min(2).max(120),
  description: z.string().trim().max(3000).nullable().optional(),
  duration: z.string().trim().max(80).nullable().optional(),
  displayOrder: z.number().int().min(0).max(10000).default(0),
});
export type CreateCourseAcademicYearInput = z.infer<typeof CreateCourseAcademicYearSchema>;

export const UpdateCourseAcademicYearSchema = CreateCourseAcademicYearSchema.omit({
  courseId: true,
}).partial();
export type UpdateCourseAcademicYearInput = z.infer<typeof UpdateCourseAcademicYearSchema>;

// ============================================================================
// Course Curriculum Semesters (Optional per-year subdivisions)
// ============================================================================

export const CourseCurriculumSemesterRecordSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  courseTitle: z.string(),
  academicYearId: z.string().uuid(),
  yearTitle: z.string(),
  yearNumber: z.number().int().positive(),
  semesterNumber: z.number().int().positive(),
  semesterName: z.string(),
  description: z.string().nullable(),
  displayOrder: z.number().int(),
  subjectsCount: z.number().int().nonnegative(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type CourseCurriculumSemesterRecord = z.infer<
  typeof CourseCurriculumSemesterRecordSchema
>;

export const CreateCourseCurriculumSemesterSchema = z.object({
  courseId: z.string().uuid(),
  academicYearId: z.string().uuid(),
  semesterNumber: z.number().int().positive().max(30),
  semesterName: z.string().trim().min(2).max(120),
  description: z.string().trim().max(3000).nullable().optional(),
  displayOrder: z.number().int().min(0).max(10000).default(0),
});
export type CreateCourseCurriculumSemesterInput = z.infer<
  typeof CreateCourseCurriculumSemesterSchema
>;

export const UpdateCourseCurriculumSemesterSchema = CreateCourseCurriculumSemesterSchema.omit({
  courseId: true,
  academicYearId: true,
}).partial();
export type UpdateCourseCurriculumSemesterInput = z.infer<
  typeof UpdateCourseCurriculumSemesterSchema
>;

// ============================================================================
// Subjects (Extended)
// ============================================================================

export const DynamicSubjectRecordSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  courseTitle: z.string(),
  collegeSlug: CollegeSlugSchema,
  courseAcademicYearId: z.string().uuid().nullable(),
  yearTitle: z.string().nullable(),
  curriculumSemesterId: z.string().uuid().nullable(),
  semesterName: z.string().nullable(),
  semesterNumber: z.number().int().positive(),
  code: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  subjectType: SubjectTypeSchema,
  credits: z.string(),
  isElective: z.boolean(),
  theoryHours: z.number().int().nonnegative().nullable(),
  practicalHours: z.number().int().nonnegative().nullable(),
  clinicalHours: z.number().int().nonnegative().nullable(),
  syllabusUrl: z.string().nullable(),
  status: AcademicEntityStatusSchema,
  displayOrder: z.number().int(),
  resourcesCount: z.number().int().nonnegative(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type DynamicSubjectRecord = z.infer<typeof DynamicSubjectRecordSchema>;

export const CreateDynamicSubjectSchema = z.object({
  courseId: z.string().uuid(),
  courseAcademicYearId: z.string().uuid().nullable().optional(),
  curriculumSemesterId: z.string().uuid().nullable().optional(),
  semesterNumber: z.number().int().positive().max(30).default(1),
  code: z.string().trim().min(2).max(40),
  title: z.string().trim().min(2).max(180),
  description: z.string().trim().max(5000).nullable().optional(),
  subjectType: SubjectTypeSchema.default("Theory"),
  credits: z.number().min(0).max(50).default(0),
  isElective: z.boolean().default(false),
  theoryHours: z.number().int().min(0).max(2000).nullable().optional(),
  practicalHours: z.number().int().min(0).max(2000).nullable().optional(),
  clinicalHours: z.number().int().min(0).max(5000).nullable().optional(),
  syllabusUrl: NullableSafeUrlOrPathSchema,
  status: AcademicEntityStatusSchema.default("draft"),
  displayOrder: z.number().int().min(0).max(10000).default(0),
});
export type CreateDynamicSubjectInput = z.infer<typeof CreateDynamicSubjectSchema>;

export const UpdateDynamicSubjectSchema = CreateDynamicSubjectSchema.omit({
  courseId: true,
}).partial();
export type UpdateDynamicSubjectInput = z.infer<typeof UpdateDynamicSubjectSchema>;

// ============================================================================
// Course Training & Internship
// ============================================================================

export const CourseTrainingRecordSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  courseTitle: z.string(),
  courseAcademicYearId: z.string().uuid().nullable(),
  yearTitle: z.string().nullable(),
  trainingTitle: z.string(),
  trainingType: CourseTrainingTypeSchema,
  trainingDescription: z.string().nullable(),
  learningObjectives: z.string().nullable(),
  trainingLocation: z.string().nullable(),
  duration: z.string().nullable(),
  assessmentMethod: z.string().nullable(),
  displayOrder: z.number().int(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type CourseTrainingRecord = z.infer<typeof CourseTrainingRecordSchema>;

export const CreateCourseTrainingSchema = z.object({
  courseId: z.string().uuid(),
  courseAcademicYearId: z.string().uuid().nullable().optional(),
  trainingTitle: z.string().trim().min(2).max(200),
  trainingType: CourseTrainingTypeSchema,
  trainingDescription: z.string().trim().max(5000).nullable().optional(),
  learningObjectives: z.string().trim().max(4000).nullable().optional(),
  trainingLocation: z.string().trim().max(200).nullable().optional(),
  duration: z.string().trim().max(80).nullable().optional(),
  assessmentMethod: z.string().trim().max(2000).nullable().optional(),
  displayOrder: z.number().int().min(0).max(10000).default(0),
});
export type CreateCourseTrainingInput = z.infer<typeof CreateCourseTrainingSchema>;

export const UpdateCourseTrainingSchema = CreateCourseTrainingSchema.omit({
  courseId: true,
}).partial();
export type UpdateCourseTrainingInput = z.infer<typeof UpdateCourseTrainingSchema>;

// ============================================================================
// Subject Resources
// ============================================================================

export const SubjectResourceRecordSchema = z.object({
  id: z.string().uuid(),
  subjectId: z.string().uuid(),
  subjectTitle: z.string(),
  courseId: z.string().uuid(),
  resourceTitle: z.string(),
  resourceDescription: z.string().nullable(),
  resourceType: SubjectResourceTypeSchema,
  storageKey: z.string().nullable(),
  resourceUrl: z.string().nullable(),
  mimeType: z.string().nullable(),
  fileSizeBytes: z.number().int().nonnegative().nullable(),
  isPublished: z.boolean(),
  displayOrder: z.number().int(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type SubjectResourceRecord = z.infer<typeof SubjectResourceRecordSchema>;

export const CreateSubjectResourceSchema = z.object({
  subjectId: z.string().uuid(),
  resourceTitle: z.string().trim().min(2).max(200),
  resourceDescription: z.string().trim().max(2000).nullable().optional(),
  resourceType: SubjectResourceTypeSchema,
  storageKey: z.string().trim().max(500).nullable().optional(),
  resourceUrl: NullableSafeUrlOrPathSchema,
  mimeType: z.string().trim().max(120).nullable().optional(),
  fileSizeBytes: z.number().int().min(0).max(ACADEMIC_MEDIA_MAX_PDF_BYTES).nullable().optional(),
  isPublished: z.boolean().default(false),
  displayOrder: z.number().int().min(0).max(10000).default(0),
});
export type CreateSubjectResourceInput = z.infer<typeof CreateSubjectResourceSchema>;

export const UpdateSubjectResourceSchema = CreateSubjectResourceSchema.omit({
  subjectId: true,
}).partial();
export type UpdateSubjectResourceInput = z.infer<typeof UpdateSubjectResourceSchema>;

// ============================================================================
// Public Dynamic Academic DTOs (published-only, read-only)
// ============================================================================

export interface PublicDynamicCollegeSummary {
  id: string;
  slug: string;
  code: string;
  name: string;
  shortName: string;
  shortDescription: string | null;
  overview: string | null;
  collegeType: string | null;
  affiliationText: string | null;
  establishedYear: number | null;
  city: string | null;
  district: string | null;
  state: string | null;
  logoUrl: string | null;
  coverImageUrl: string | null;
  associatedHospitalName: string | null;
  associatedHospitalDescription: string | null;
  displayOrder: number;
  coursesCount: number;
  imagesCount: number;
}

export interface PublicDynamicCourseSummary {
  id: string;
  collegeId: string;
  collegeSlug: string;
  collegeName: string;
  slug: string;
  code: string;
  title: string;
  shortName: string | null;
  level: string | null;
  courseCategory: string | null;
  summary: string | null;
  durationValue: number | null;
  durationUnit: CourseDurationUnit | null;
  durationText: string | null;
  eligibilityText: string | null;
  totalAcademicYears: number | null;
  totalSemesters: number | null;
  internshipDuration: string | null;
  courseCoverImageUrl: string | null;
  verificationStatus: CourseVerificationStatus;
  displayOrder: number;
}

export interface PublicDynamicCollegeDetail extends PublicDynamicCollegeSummary {
  address: string | null;
  pincode: string | null;
  contactNumber: string | null;
  email: string | null;
  website: string | null;
  principalName: string | null;
  images: Array<{
    id: string;
    imageUrl: string;
    imageTitle: string;
    imageDescription: string | null;
    imageCategory: CollegeImageCategory;
    altText: string | null;
    isFeatured: boolean;
    displayOrder: number;
  }>;
  courses: PublicDynamicCourseSummary[];
  departments: Array<{
    id: string;
    code: string;
    name: string;
    description: string | null;
  }>;
  facultyCount: number;
}

export interface PublicDynamicSubjectNode {
  id: string;
  code: string;
  title: string;
  description: string | null;
  subjectType: SubjectType;
  credits: string;
  isElective: boolean;
  theoryHours: number | null;
  practicalHours: number | null;
  clinicalHours: number | null;
  syllabusUrl: string | null;
  displayOrder: number;
  resources: Array<{
    id: string;
    resourceTitle: string;
    resourceDescription: string | null;
    resourceType: SubjectResourceType;
    resourceUrl: string | null;
    mimeType: string | null;
    fileSizeBytes: number | null;
    displayOrder: number;
  }>;
}

export interface PublicDynamicCourseDetail extends PublicDynamicCourseSummary {
  overview: string | null;
  admissionInformation: string | null;
  intakeText: string | null;
  internshipDescription: string | null;
  careerOpportunities: string | null;
  trainingOverview: string | null;
  syllabusDocumentUrl: string | null;
  syllabusHighlights: string[];
  images: Array<{
    id: string;
    imageUrl: string;
    imageTitle: string;
    imageDescription: string | null;
    imageCategory: CourseImageCategory;
    altText: string | null;
    isFeatured: boolean;
    displayOrder: number;
  }>;
  curriculumYears: Array<{
    id: string;
    yearNumber: number;
    yearTitle: string;
    description: string | null;
    duration: string | null;
    displayOrder: number;
    semesters: Array<{
      id: string;
      semesterNumber: number;
      semesterName: string;
      description: string | null;
      displayOrder: number;
      subjects: PublicDynamicSubjectNode[];
    }>;
    subjects: PublicDynamicSubjectNode[];
  }>;
  unassignedSubjects: PublicDynamicSubjectNode[];
  training: Array<{
    id: string;
    courseAcademicYearId: string | null;
    trainingTitle: string;
    trainingType: CourseTrainingType;
    trainingDescription: string | null;
    learningObjectives: string | null;
    trainingLocation: string | null;
    duration: string | null;
    assessmentMethod: string | null;
    displayOrder: number;
  }>;
}
