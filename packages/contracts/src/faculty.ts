import { z } from "zod";
import { IndianPhoneSchema } from "./auth.ts";
import { AccountStatusSchema, CollegeSlugSchema } from "./enums.ts";

/**
 * Shared Phase 6 Stage 5 Faculty Management contracts.
 * Strictly reuses existing `faculty_profiles`, `faculty_course_assignments`,
 * `class_teacher_assignments`, `user_profiles`, `account_status_history`,
 * `mobile_number_change_requests`, and `audit_logs` tables and the exact
 * `account_status` enum (`pending`, `active`, `suspended`, `deactivated`).
 *
 * Notice: NO `joiningDate` field is invented because `faculty_profiles` does not
 * have a joining_date column in the current schema (only `created_at`).
 */

export const FacultyAssignmentTypeFilterSchema = z.enum([
  "all",
  "course_teacher",
  "class_teacher",
  "dual",
  "unassigned",
]);
export type FacultyAssignmentTypeFilter = z.infer<typeof FacultyAssignmentTypeFilterSchema>;

export const FacultyListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  collegeSlug: CollegeSlugSchema.optional(),
  departmentId: z.string().uuid().optional(),
  courseId: z.string().uuid().optional(),
  status: AccountStatusSchema.optional(),
  assignmentType: FacultyAssignmentTypeFilterSchema.default("all"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type FacultyListQuery = z.infer<typeof FacultyListQuerySchema>;

export const FacultySummarySchema = z.object({
  total: z.number().int().nonnegative(),
  active: z.number().int().nonnegative(),
  inactive: z.number().int().nonnegative(),
  courseTeachers: z.number().int().nonnegative(),
  classTeachers: z.number().int().nonnegative(),
  byCollege: z.array(
    z.object({
      collegeSlug: CollegeSlugSchema,
      name: z.string(),
      total: z.number().int().nonnegative(),
      active: z.number().int().nonnegative(),
    }),
  ),
});
export type FacultySummary = z.infer<typeof FacultySummarySchema>;

export const FacultyCourseAssignmentDetailSchema = z.object({
  id: z.string().uuid(),
  facultyId: z.string().uuid(),
  courseId: z.string().uuid(),
  courseTitle: z.string(),
  collegeSlug: CollegeSlugSchema,
  subjectId: z.string().uuid().nullable(),
  subjectCode: z.string().nullable(),
  subjectTitle: z.string().nullable(),
  sectionId: z.string().uuid().nullable(),
  sectionLabel: z.string().nullable(),
  className: z.string().nullable(),
  academicYearId: z.string().uuid(),
  academicYearLabel: z.string(),
  isActive: z.boolean(),
  assignedAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type FacultyCourseAssignmentDetail = z.infer<typeof FacultyCourseAssignmentDetailSchema>;

export const ClassTeacherAssignmentDetailSchema = z.object({
  id: z.string().uuid(),
  facultyId: z.string().uuid(),
  facultyName: z.string(),
  employeeCode: z.string(),
  classId: z.string().uuid(),
  className: z.string(),
  classCode: z.string(),
  sectionId: z.string().uuid(),
  sectionLabel: z.string(),
  courseId: z.string().uuid(),
  courseTitle: z.string(),
  collegeSlug: CollegeSlugSchema,
  academicYearId: z.string().uuid(),
  academicYearLabel: z.string(),
  isActive: z.boolean(),
  assignedFrom: z.string(),
  assignedTo: z.string().nullable(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type ClassTeacherAssignmentDetail = z.infer<typeof ClassTeacherAssignmentDetailSchema>;

export const FacultyListItemSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid().nullable(),
  employeeCode: z.string(),
  fullName: z.string(),
  designation: z.string(),
  qualification: z.string().nullable(),
  gender: z.string().nullable(),
  teachingExperienceYears: z.number().int().nonnegative().nullable(),
  experienceSummary: z.string().nullable(),
  collegeSlug: CollegeSlugSchema,
  collegeName: z.string(),
  departmentId: z.string().uuid().nullable(),
  departmentName: z.string().nullable(),
  primaryMobile: z.string().nullable(),
  email: z.string().nullable(),
  isActive: z.boolean(),
  isPublicListed: z.boolean(),
  accountStatus: AccountStatusSchema.nullable(),
  activeCourseAssignments: z.number().int().nonnegative(),
  activeClassTeacherAssignments: z.number().int().nonnegative(),
  createdAtIso: z.string(),
});
export type FacultyListItem = z.infer<typeof FacultyListItemSchema>;

export const FacultyDetailSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid().nullable(),
  employeeCode: z.string(),
  fullName: z.string(),
  designation: z.string(),
  qualification: z.string().nullable(),
  gender: z.string().nullable(),
  teachingExperienceYears: z.number().int().nonnegative().nullable(),
  experienceSummary: z.string().nullable(),
  photoUrl: z.string().nullable(),
  email: z.string().nullable(),
  primaryMobile: z.string().nullable(),
  collegeId: z.string().uuid(),
  collegeSlug: CollegeSlugSchema,
  collegeName: z.string(),
  departmentId: z.string().uuid().nullable(),
  departmentName: z.string().nullable(),
  isActive: z.boolean(),
  isPublicListed: z.boolean(),
  accountStatus: AccountStatusSchema.nullable(),
  courseAssignments: z.array(FacultyCourseAssignmentDetailSchema),
  classTeacherAssignments: z.array(ClassTeacherAssignmentDetailSchema),
  statusHistory: z.array(
    z.object({
      id: z.string().uuid(),
      previousStatus: AccountStatusSchema.nullable(),
      newStatus: AccountStatusSchema,
      reason: z.string(),
      changedByUserId: z.string().uuid().nullable(),
      changedAtIso: z.string(),
    }),
  ),
  mobileChangeRequests: z.array(
    z.object({
      id: z.string().uuid(),
      oldMobileE164: z.string(),
      newMobileE164: z.string(),
      status: z.enum(["requested", "approved", "rejected", "completed"]),
      reason: z.string(),
      createdAtIso: z.string(),
      completedAtIso: z.string().nullable(),
    }),
  ),
  auditHistory: z.array(
    z.object({
      id: z.string().uuid(),
      action: z.string(),
      actorUserId: z.string().uuid().nullable(),
      createdAtIso: z.string(),
    }),
  ),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type FacultyDetail = z.infer<typeof FacultyDetailSchema>;

export const InitialCourseTeacherAssignmentSchema = z.object({
  courseId: z.string().uuid(),
  academicYearId: z.string().uuid(),
  subjectId: z.string().uuid().nullable().optional(),
  sectionId: z.string().uuid().nullable().optional(),
});

export const InitialClassTeacherAssignmentSchema = z.object({
  classId: z.string().uuid(),
  sectionId: z.string().uuid(),
  academicYearId: z.string().uuid(),
  replaceExisting: z.boolean().default(false),
});

export const RegisterFacultySchema = z.object({
  // Step 1: Personal
  fullName: z.string().trim().min(2, "Full name is required.").max(160),
  qualification: z.string().trim().max(200).nullable().optional(),
  gender: z.string().trim().max(32).nullable().optional(),
  teachingExperienceYears: z.coerce.number().int().min(0).max(80).nullable().optional(),
  experienceSummary: z.string().trim().max(1500).nullable().optional(),
  photoUrl: z
    .string()
    .trim()
    .max(500)
    .refine(
      (v) => v === "" || v.startsWith("https://") || v.startsWith("http://") || v.startsWith("/"),
      "Enter a valid http(s) or relative path URL.",
    )
    .nullable()
    .optional(),
  // Step 2: Contact
  phone: IndianPhoneSchema,
  email: z.string().trim().email("Enter a valid email address.").max(160).nullable().optional(),
  // Step 3: Employment
  employeeCode: z.string().trim().min(2, "Employee code is required.").max(40),
  designation: z.string().trim().min(2, "Designation is required.").max(120),
  isPublicListed: z.boolean().default(false),
  initialStatus: AccountStatusSchema.default("active"),
  // Step 4: College & Department
  collegeSlug: CollegeSlugSchema,
  departmentId: z.string().uuid().nullable().optional(),
  // Step 5: Initial Academic Assignments (optional)
  courseAssignments: z.array(InitialCourseTeacherAssignmentSchema).max(20).default([]),
  classTeacherAssignment: InitialClassTeacherAssignmentSchema.nullable().optional(),
});
export type RegisterFacultyInput = z.infer<typeof RegisterFacultySchema>;

export const UpdateFacultyProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(160).optional(),
  designation: z.string().trim().min(2).max(120).optional(),
  qualification: z.string().trim().max(200).nullable().optional(),
  gender: z.string().trim().max(32).nullable().optional(),
  teachingExperienceYears: z.coerce.number().int().min(0).max(80).nullable().optional(),
  experienceSummary: z.string().trim().max(1500).nullable().optional(),
  photoUrl: z
    .string()
    .trim()
    .max(500)
    .refine(
      (v) => v === "" || v.startsWith("https://") || v.startsWith("http://") || v.startsWith("/"),
      "Enter a valid http(s) or relative path URL.",
    )
    .nullable()
    .optional(),
  email: z.string().trim().email().max(160).nullable().optional(),
  isPublicListed: z.boolean().optional(),
});
export type UpdateFacultyProfileInput = z.infer<typeof UpdateFacultyProfileSchema>;

export const UpdateFacultyAffiliationSchema = z.object({
  collegeSlug: CollegeSlugSchema,
  departmentId: z.string().uuid().nullable().optional(),
});
export type UpdateFacultyAffiliationInput = z.infer<typeof UpdateFacultyAffiliationSchema>;

export const AssignCourseTeacherSchema = z.object({
  collegeSlug: CollegeSlugSchema,
  courseId: z.string().uuid(),
  academicYearId: z.string().uuid(),
  subjectId: z.string().uuid().nullable().optional(),
  sectionId: z.string().uuid().nullable().optional(),
});
export type AssignCourseTeacherInput = z.infer<typeof AssignCourseTeacherSchema>;

export const FacultyClassTeacherAssignSchema = z.object({
  collegeSlug: CollegeSlugSchema,
  classId: z.string().uuid(),
  sectionId: z.string().uuid(),
  academicYearId: z.string().uuid(),
  /** Must be explicitly set true to replace an existing active Class Teacher. */
  replaceExisting: z.boolean().default(false),
  reason: z.string().trim().max(500).optional(),
});
export type FacultyClassTeacherAssignInput = z.infer<typeof FacultyClassTeacherAssignSchema>;

export const UpdateFacultyStatusSchema = z.object({
  status: AccountStatusSchema,
  reason: z.string().trim().min(3, "Provide a brief reason for the status change.").max(500),
});
export type UpdateFacultyStatusInput = z.infer<typeof UpdateFacultyStatusSchema>;
