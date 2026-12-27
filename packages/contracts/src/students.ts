import { z } from "zod";
import { IsoDateSchema } from "./admin.ts";
import { IndianPhoneSchema } from "./auth.ts";
import { AccountStatusSchema, CollegeSlugSchema } from "./enums.ts";

/**
 * Shared Phase 6 Stage 4 Student Management contracts.
 * Strictly uses existing `student_profiles`, `student_admissions`,
 * `student_enrollments`, `user_profiles`, `account_status_history`,
 * and `mobile_number_change_requests` schema fields and the existing
 * `account_status` enum (`pending`, `active`, `suspended`, `deactivated`).
 */

export const StudentListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  collegeSlug: CollegeSlugSchema.optional(),
  courseId: z.string().uuid().optional(),
  academicYearId: z.string().uuid().optional(),
  classId: z.string().uuid().optional(),
  sectionId: z.string().uuid().optional(),
  status: AccountStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type StudentListQuery = z.infer<typeof StudentListQuerySchema>;

export const StudentSummarySchema = z.object({
  total: z.number().int().nonnegative(),
  active: z.number().int().nonnegative(),
  inactive: z.number().int().nonnegative(),
  byCollege: z.array(
    z.object({
      collegeSlug: CollegeSlugSchema,
      name: z.string(),
      total: z.number().int().nonnegative(),
      active: z.number().int().nonnegative(),
    }),
  ),
});
export type StudentSummary = z.infer<typeof StudentSummarySchema>;

export const StudentListItemSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid().nullable(),
  admissionNumber: z.string(),
  fullName: z.string(),
  collegeSlug: CollegeSlugSchema,
  collegeName: z.string(),
  primaryMobile: z.string().nullable(),
  status: z.string(),
  accountStatus: AccountStatusSchema.nullable(),
  courseId: z.string().uuid().nullable(),
  courseTitle: z.string().nullable(),
  academicYearLabel: z.string().nullable(),
  className: z.string().nullable(),
  sectionLabel: z.string().nullable(),
  rollNumber: z.string().nullable(),
  createdAtIso: z.string(),
});
export type StudentListItem = z.infer<typeof StudentListItemSchema>;

export const StudentEnrollmentDetailSchema = z.object({
  id: z.string().uuid(),
  collegeSlug: CollegeSlugSchema,
  courseId: z.string().uuid(),
  courseTitle: z.string(),
  classId: z.string().uuid(),
  className: z.string(),
  classCode: z.string(),
  sectionId: z.string().uuid(),
  sectionLabel: z.string(),
  academicYearId: z.string().uuid(),
  academicYearLabel: z.string(),
  rollNumber: z.string().nullable(),
  status: z.string(),
  createdAtIso: z.string(),
});
export type StudentEnrollmentDetail = z.infer<typeof StudentEnrollmentDetailSchema>;

export const StudentDetailSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid().nullable(),
  admissionNumber: z.string(),
  fullName: z.string(),
  dateOfBirth: z.string().nullable(),
  gender: z.string().nullable(),
  guardianName: z.string().nullable(),
  email: z.string().nullable(),
  primaryMobile: z.string().nullable(),
  collegeId: z.string().uuid(),
  collegeSlug: CollegeSlugSchema,
  collegeName: z.string(),
  status: z.string(),
  accountStatus: AccountStatusSchema.nullable(),
  admission: z
    .object({
      id: z.string().uuid(),
      courseId: z.string().uuid(),
      courseTitle: z.string(),
      academicYearId: z.string().uuid(),
      academicYearLabel: z.string(),
      admittedOn: z.string(),
      quotaCategory: z.string().nullable(),
      notes: z.string().nullable(),
    })
    .nullable(),
  currentEnrollment: StudentEnrollmentDetailSchema.nullable(),
  enrollmentHistory: z.array(StudentEnrollmentDetailSchema),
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
export type StudentDetail = z.infer<typeof StudentDetailSchema>;

export const RegisterStudentSchema = z.object({
  // Step 1: Personal
  fullName: z.string().trim().min(2, "Full name is required.").max(160),
  dateOfBirth: IsoDateSchema.nullable().optional(),
  gender: z.string().trim().max(32).nullable().optional(),
  guardianName: z.string().trim().max(160).nullable().optional(),
  // Step 2: Contact
  phone: IndianPhoneSchema,
  email: z.string().trim().email("Enter a valid email address.").max(160).nullable().optional(),
  // Step 3: Admission
  collegeSlug: CollegeSlugSchema,
  admissionNumber: z.string().trim().min(2, "Admission number is required.").max(48),
  admittedOn: IsoDateSchema,
  quotaCategory: z.string().trim().max(64).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  // Step 4: Academic Assignment
  courseId: z.string().uuid(),
  academicYearId: z.string().uuid(),
  classId: z.string().uuid(),
  sectionId: z.string().uuid(),
  rollNumber: z.string().trim().max(32).nullable().optional(),
  // Initial status (existing account_status enum)
  initialStatus: AccountStatusSchema.default("active"),
});
export type RegisterStudentInput = z.infer<typeof RegisterStudentSchema>;

export const UpdateStudentProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(160).optional(),
  dateOfBirth: IsoDateSchema.nullable().optional(),
  gender: z.string().trim().max(32).nullable().optional(),
  guardianName: z.string().trim().max(160).nullable().optional(),
  email: z.string().trim().email().max(160).nullable().optional(),
});
export type UpdateStudentProfileInput = z.infer<typeof UpdateStudentProfileSchema>;

export const AssignStudentEnrollmentSchema = z.object({
  collegeSlug: CollegeSlugSchema,
  courseId: z.string().uuid(),
  academicYearId: z.string().uuid(),
  classId: z.string().uuid(),
  sectionId: z.string().uuid(),
  rollNumber: z.string().trim().max(32).nullable().optional(),
  status: z.string().trim().min(2).max(32).default("enrolled"),
});
export type AssignStudentEnrollmentInput = z.infer<typeof AssignStudentEnrollmentSchema>;

export const UpdateStudentStatusSchema = z.object({
  status: AccountStatusSchema,
  reason: z.string().trim().min(3, "Provide a brief reason for the status change.").max(500),
});
export type UpdateStudentStatusInput = z.infer<typeof UpdateStudentStatusSchema>;

/** Expected CSV/XLSX import template headers (preparation only — execution in Stage 8). */
export const STUDENT_IMPORT_TEMPLATE_HEADERS = [
  "fullName",
  "dateOfBirth",
  "gender",
  "guardianName",
  "phone",
  "email",
  "collegeSlug",
  "admissionNumber",
  "admittedOn",
  "quotaCategory",
  "courseCode",
  "academicYearLabel",
  "classCode",
  "sectionLabel",
  "rollNumber",
] as const;
