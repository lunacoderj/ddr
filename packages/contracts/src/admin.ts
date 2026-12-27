import { z } from "zod";
import { IndianPhoneSchema } from "./auth.ts";
import { AccountStatusSchema, CollegeSlugSchema, UserRoleSchema } from "./enums.ts";

/**
 * Shared Phase 6 Super Admin contracts:
 *   - Dashboard summary
 *   - Academic structure management
 *   - People & provisioning (extends Phase 5 auth.ts without duplicating existing schemas)
 *   - Fee & attendance configuration (EXACT decimal strings for NUMERIC(14,2) INR — NO floats)
 *   - Account administration & audit history
 *
 * Exact five approved roles only: super_admin, principal, faculty, student, accountant.
 */

export const IsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format.");

/** Exact non-negative INR rupee decimal string matching PostgreSQL NUMERIC(14,2). */
export const InrDecimalStringSchema = z
  .string()
  .trim()
  .regex(/^(0|[1-9]\d{0,11})(\.\d{1,2})?$/, "Enter a valid non-negative INR amount with up to 2 decimal places.");

/** Exact non-negative percentage string (0.00 to 100.00). */
export const PercentageDecimalStringSchema = z
  .string()
  .trim()
  .regex(/^(100(\.0{1,2})?|(\d{1,2})(\.\d{1,2})?)$/, "Percentage must be between 0.00 and 100.00.");

/** Exact unit weight string (0.00 to 1.00). */
export const UnitWeightDecimalStringSchema = z
  .string()
  .trim()
  .regex(/^(1(\.0{1,2})?|0(\.\d{1,2})?)$/, "Weight must be between 0.00 and 1.00.");

export const SubjectCreditsStringSchema = z
  .string()
  .trim()
  .regex(/^(0|[1-9]\d{0,2})(\.\d)?$/, "Credits must be a non-negative number with up to 1 decimal place.");

export const AdminListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  collegeSlug: CollegeSlugSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  sortOrder: z.enum(["asc", "desc"]).default("asc"),
});
export type AdminListQuery = z.infer<typeof AdminListQuerySchema>;

// ============================================================================
// A. Dashboard Summary
// ============================================================================

export const AdminDashboardSummarySchema = z.object({
  institutions: z.object({
    total: z.number().int().nonnegative(),
  }),
  academic: z.object({
    courses: z.number().int().nonnegative(),
    academicYears: z.number().int().nonnegative(),
    classes: z.number().int().nonnegative(),
    sections: z.number().int().nonnegative(),
    subjects: z.number().int().nonnegative(),
  }),
  people: z.object({
    students: z.number().int().nonnegative(),
    faculty: z.number().int().nonnegative(),
    principals: z.number().int().nonnegative(),
    accountants: z.number().int().nonnegative(),
  }),
  imports: z.object({
    total: z.number().int().nonnegative(),
    pending: z.number().int().nonnegative(),
    completed: z.number().int().nonnegative(),
    failed: z.number().int().nonnegative(),
  }),
  recentActivity: z.array(
    z.object({
      id: z.string().uuid(),
      actionType: z.string(),
      actorUserId: z.string().uuid().nullable(),
      targetUserId: z.string().uuid().nullable(),
      performedAtIso: z.string(),
    }),
  ),
  generatedAtIso: z.string(),
});
export type AdminDashboardSummary = z.infer<typeof AdminDashboardSummarySchema>;

// ============================================================================
// B. Academic Management
// ============================================================================

export const UpdateCollegeSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  shortName: z.string().trim().min(2).max(64).optional(),
  affiliationText: z.string().trim().max(2000).nullable().optional(),
  overview: z.string().trim().max(4000).nullable().optional(),
  establishedYear: z.number().int().min(1900).max(2100).nullable().optional(),
  isPublished: z.boolean().optional(),
});
export type UpdateCollegeInput = z.infer<typeof UpdateCollegeSchema>;

export const CreateDepartmentSchema = z.object({
  collegeSlug: CollegeSlugSchema,
  code: z.string().trim().min(1).max(32),
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000).optional(),
  isActive: z.boolean().default(true),
});
export type CreateDepartmentInput = z.infer<typeof CreateDepartmentSchema>;

export const UpdateDepartmentSchema = CreateDepartmentSchema.omit({ collegeSlug: true }).partial();
export type UpdateDepartmentInput = z.infer<typeof UpdateDepartmentSchema>;

export const CreateAcademicProgramSchema = z.object({
  collegeSlug: CollegeSlugSchema,
  departmentId: z.string().uuid().nullable().optional(),
  code: z.string().trim().min(1).max(40),
  name: z.string().trim().min(2).max(180),
  level: z.string().trim().max(64).optional(),
  isPublished: z.boolean().default(false),
});
export type CreateAcademicProgramInput = z.infer<typeof CreateAcademicProgramSchema>;

export const UpdateAcademicProgramSchema = CreateAcademicProgramSchema.omit({
  collegeSlug: true,
}).partial();
export type UpdateAcademicProgramInput = z.infer<typeof UpdateAcademicProgramSchema>;

export const CreateCourseSchema = z.object({
  collegeSlug: CollegeSlugSchema,
  programId: z.string().uuid().nullable().optional(),
  departmentId: z.string().uuid().nullable().optional(),
  slug: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{0,119}$/, "Use lowercase letters, digits, and hyphens."),
  code: z.string().trim().min(1).max(40),
  title: z.string().trim().min(2).max(200),
  level: z.string().trim().max(64).optional(),
  durationText: z.string().trim().max(80).optional(),
  intakeText: z.string().trim().max(80).optional(),
  eligibilityText: z.string().trim().max(2000).optional(),
  summary: z.string().trim().max(4000).optional(),
  syllabusHighlights: z.array(z.string().trim().min(1).max(300)).default([]),
  isPublished: z.boolean().default(false),
});
export type CreateCourseInput = z.infer<typeof CreateCourseSchema>;

export const UpdateCourseSchema = CreateCourseSchema.omit({ collegeSlug: true }).partial();
export type UpdateCourseInput = z.infer<typeof UpdateCourseSchema>;

export const CreateAcademicYearSchema = z
  .object({
    label: z.string().trim().min(4).max(32),
    startsOn: IsoDateSchema,
    endsOn: IsoDateSchema,
    isCurrent: z.boolean().default(false),
  })
  .refine((v) => v.endsOn > v.startsOn, {
    message: "End date must be after start date.",
    path: ["endsOn"],
  });
export type CreateAcademicYearInput = z.infer<typeof CreateAcademicYearSchema>;

export const UpdateAcademicYearSchema = z
  .object({
    label: z.string().trim().min(4).max(32).optional(),
    startsOn: IsoDateSchema.optional(),
    endsOn: IsoDateSchema.optional(),
    isCurrent: z.boolean().optional(),
  })
  .refine((v) => !(v.startsOn && v.endsOn) || v.endsOn > v.startsOn, {
    message: "End date must be after start date.",
    path: ["endsOn"],
  });
export type UpdateAcademicYearInput = z.infer<typeof UpdateAcademicYearSchema>;

export const CreateSemesterSchema = z
  .object({
    academicYearId: z.string().uuid(),
    courseId: z.string().uuid(),
    semesterNumber: z.number().int().min(1).max(20),
    label: z.string().trim().min(1).max(64),
    startsOn: IsoDateSchema.nullable().optional(),
    endsOn: IsoDateSchema.nullable().optional(),
  })
  .refine((v) => !(v.startsOn && v.endsOn) || v.endsOn > v.startsOn, {
    message: "End date must be after start date.",
    path: ["endsOn"],
  });
export type CreateSemesterInput = z.infer<typeof CreateSemesterSchema>;

export const UpdateSemesterSchema = z.object({
  label: z.string().trim().min(1).max(64).optional(),
  startsOn: IsoDateSchema.nullable().optional(),
  endsOn: IsoDateSchema.nullable().optional(),
});
export type UpdateSemesterInput = z.infer<typeof UpdateSemesterSchema>;

export const CreateSubjectSchema = z.object({
  courseId: z.string().uuid(),
  semesterNumber: z.number().int().min(1).max(20),
  code: z.string().trim().min(1).max(40),
  title: z.string().trim().min(2).max(180),
  credits: SubjectCreditsStringSchema.default("0"),
  isElective: z.boolean().default(false),
});
export type CreateSubjectInput = z.infer<typeof CreateSubjectSchema>;

export const UpdateSubjectSchema = CreateSubjectSchema.omit({ courseId: true }).partial();
export type UpdateSubjectInput = z.infer<typeof UpdateSubjectSchema>;

export const CreateClassSchema = z.object({
  collegeSlug: CollegeSlugSchema,
  courseId: z.string().uuid(),
  academicYearId: z.string().uuid(),
  semesterId: z.string().uuid().nullable().optional(),
  code: z.string().trim().min(1).max(40),
  name: z.string().trim().min(2).max(120),
});
export type CreateClassInput = z.infer<typeof CreateClassSchema>;

export const UpdateClassSchema = z.object({
  semesterId: z.string().uuid().nullable().optional(),
  code: z.string().trim().min(1).max(40).optional(),
  name: z.string().trim().min(2).max(120).optional(),
});
export type UpdateClassInput = z.infer<typeof UpdateClassSchema>;

export const CreateSectionSchema = z.object({
  classId: z.string().uuid(),
  label: z.string().trim().min(1).max(32),
  capacity: z.number().int().positive().max(1000).nullable().optional(),
});
export type CreateSectionInput = z.infer<typeof CreateSectionSchema>;

export const UpdateSectionSchema = CreateSectionSchema.omit({ classId: true }).partial();
export type UpdateSectionInput = z.infer<typeof UpdateSectionSchema>;

// ============================================================================
// C. People Management (extends Phase 5 provisioning schemas in auth.ts)
// ============================================================================

export const AdminStudentListQuerySchema = AdminListQuerySchema.extend({
  courseId: z.string().uuid().optional(),
  academicYearId: z.string().uuid().optional(),
  sectionId: z.string().uuid().optional(),
  status: z.string().trim().max(32).optional(),
});
export type AdminStudentListQuery = z.infer<typeof AdminStudentListQuerySchema>;

export const UpdateStudentSchema = z.object({
  fullName: z.string().trim().min(2).max(160).optional(),
  dateOfBirth: IsoDateSchema.nullable().optional(),
  gender: z.string().trim().max(32).nullable().optional(),
  guardianName: z.string().trim().max(160).nullable().optional(),
  status: z.string().trim().min(2).max(32).optional(),
});
export type UpdateStudentInput = z.infer<typeof UpdateStudentSchema>;

export const CreateEnrollmentSchema = z.object({
  studentId: z.string().uuid(),
  collegeSlug: CollegeSlugSchema,
  courseId: z.string().uuid(),
  classId: z.string().uuid(),
  sectionId: z.string().uuid(),
  academicYearId: z.string().uuid(),
  rollNumber: z.string().trim().max(32).nullable().optional(),
  status: z.string().trim().min(2).max(32).default("enrolled"),
});
export type CreateEnrollmentInput = z.infer<typeof CreateEnrollmentSchema>;

export const UpdateEnrollmentSchema = z.object({
  classId: z.string().uuid().optional(),
  sectionId: z.string().uuid().optional(),
  rollNumber: z.string().trim().max(32).nullable().optional(),
  status: z.string().trim().min(2).max(32).optional(),
});
export type UpdateEnrollmentInput = z.infer<typeof UpdateEnrollmentSchema>;

export const AdminFacultyListQuerySchema = AdminListQuerySchema.extend({
  departmentId: z.string().uuid().optional(),
  isActive: z.coerce.boolean().optional(),
  isPublicListed: z.coerce.boolean().optional(),
});
export type AdminFacultyListQuery = z.infer<typeof AdminFacultyListQuerySchema>;

export const UpdateFacultySchema = z.object({
  fullName: z.string().trim().min(2).max(160).optional(),
  departmentId: z.string().uuid().nullable().optional(),
  designation: z.string().trim().min(2).max(120).optional(),
  qualification: z.string().trim().max(200).nullable().optional(),
  photoUrl: z.string().trim().url().max(500).nullable().optional(),
  isActive: z.boolean().optional(),
  isPublicListed: z.boolean().optional(),
});
export type UpdateFacultyInput = z.infer<typeof UpdateFacultySchema>;

export const CreateFacultyCourseAssignmentSchema = z.object({
  facultyId: z.string().uuid(),
  courseId: z.string().uuid(),
  subjectId: z.string().uuid().nullable().optional(),
  sectionId: z.string().uuid().nullable().optional(),
  academicYearId: z.string().uuid(),
});
export type CreateFacultyCourseAssignmentInput = z.infer<typeof CreateFacultyCourseAssignmentSchema>;

export const AssignClassTeacherSchema = z.object({
  facultyId: z.string().uuid(),
  classId: z.string().uuid(),
  sectionId: z.string().uuid(),
  academicYearId: z.string().uuid(),
  replaceExistingActive: z.boolean().default(false),
});
export type AssignClassTeacherInput = z.infer<typeof AssignClassTeacherSchema>;

export const ProvisionPrincipalSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  phone: IndianPhoneSchema,
  email: z.string().trim().email().max(160).optional(),
  activateImmediately: z.boolean().default(true),
});
export type ProvisionPrincipalInput = z.infer<typeof ProvisionPrincipalSchema>;

export const ProvisionAccountantSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  phone: IndianPhoneSchema,
  email: z.string().trim().email().max(160).optional(),
  assignedColleges: z.array(CollegeSlugSchema).min(1, "Assign at least one college."),
  primaryCollege: CollegeSlugSchema,
  activateImmediately: z.boolean().default(true),
});
export type ProvisionAccountantInput = z.infer<typeof ProvisionAccountantSchema>;

export const UpdateUserCollegesSchema = z.object({
  assignedColleges: z.array(CollegeSlugSchema).min(1),
  primaryCollege: CollegeSlugSchema,
});
export type UpdateUserCollegesInput = z.infer<typeof UpdateUserCollegesSchema>;

// ============================================================================
// D. Configuration (Fees & Attendance Policies — EXACT decimal strings only)
// ============================================================================

export const CreateFinePenaltyPolicySchema = z.object({
  collegeSlug: CollegeSlugSchema,
  name: z.string().trim().min(2).max(140),
  flatAmount: InrDecimalStringSchema.default("0.00"),
  dailyRateAmount: InrDecimalStringSchema.default("0.00"),
  graceDays: z.number().int().min(0).max(365).default(0),
  maxPenaltyAmount: InrDecimalStringSchema.nullable().optional(),
  isActive: z.boolean().default(true),
});
export type CreateFinePenaltyPolicyInput = z.infer<typeof CreateFinePenaltyPolicySchema>;

export const UpdateFinePenaltyPolicySchema = CreateFinePenaltyPolicySchema.omit({
  collegeSlug: true,
}).partial();
export type UpdateFinePenaltyPolicyInput = z.infer<typeof UpdateFinePenaltyPolicySchema>;

export const CreateFeeComponentSchema = z.object({
  code: z.string().trim().min(1).max(40),
  label: z.string().trim().min(2).max(140),
  amount: InrDecimalStringSchema,
  isMandatory: z.boolean().default(true),
});
export type CreateFeeComponentInput = z.infer<typeof CreateFeeComponentSchema>;

export const UpdateFeeComponentSchema = CreateFeeComponentSchema.partial();
export type UpdateFeeComponentInput = z.infer<typeof UpdateFeeComponentSchema>;

export const CreateFeeStructureSchema = z.object({
  collegeSlug: CollegeSlugSchema,
  courseId: z.string().uuid(),
  academicYearId: z.string().uuid(),
  name: z.string().trim().min(2).max(160),
  totalAmount: InrDecimalStringSchema,
  currency: z.literal("INR").default("INR"),
  isActive: z.boolean().default(true),
  components: z.array(CreateFeeComponentSchema).default([]),
});
export type CreateFeeStructureInput = z.infer<typeof CreateFeeStructureSchema>;

export const UpdateFeeStructureSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  totalAmount: InrDecimalStringSchema.optional(),
  isActive: z.boolean().optional(),
});
export type UpdateFeeStructureInput = z.infer<typeof UpdateFeeStructureSchema>;

export const CreateAttendancePolicySchema = z.object({
  collegeSlug: CollegeSlugSchema,
  courseId: z.string().uuid().nullable().optional(),
  academicYearId: z.string().uuid(),
  minimumAttendancePct: PercentageDecimalStringSchema.default("75.00"),
  lateAttendanceWeight: UnitWeightDecimalStringSchema.default("1.00"),
  excusedCountsAsPresent: z.boolean().default(true),
  editWindowHours: z.number().int().min(0).max(720).default(24),
  isActive: z.boolean().default(true),
});
export type CreateAttendancePolicyInput = z.infer<typeof CreateAttendancePolicySchema>;

export const UpdateAttendancePolicySchema = CreateAttendancePolicySchema.omit({
  collegeSlug: true,
  courseId: true,
  academicYearId: true,
}).partial();
export type UpdateAttendancePolicyInput = z.infer<typeof UpdateAttendancePolicySchema>;

// ============================================================================
// F. Administration & Audit History
// ============================================================================

export const AdminUserListQuerySchema = AdminListQuerySchema.extend({
  role: UserRoleSchema.optional(),
  accountStatus: AccountStatusSchema.optional(),
});
export type AdminUserListQuery = z.infer<typeof AdminUserListQuerySchema>;

export const AdminMobileChangeListQuerySchema = AdminListQuerySchema.extend({
  status: z.enum(["requested", "approved", "rejected", "completed"]).optional(),
  userId: z.string().uuid().optional(),
});
export type AdminMobileChangeListQuery = z.infer<typeof AdminMobileChangeListQuerySchema>;

export const AdminAuditListQuerySchema = z.object({
  action: z.string().trim().max(120).optional(),
  entityType: z.string().trim().max(80).optional(),
  actorUserId: z.string().uuid().optional(),
  collegeSlug: CollegeSlugSchema.optional(),
  fromIso: z.string().datetime().optional(),
  toIso: z.string().datetime().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type AdminAuditListQuery = z.infer<typeof AdminAuditListQuerySchema>;

export const AdminAuditLogItemSchema = z.object({
  id: z.string().uuid(),
  requestId: z.string().nullable(),
  actorUserId: z.string().uuid().nullable(),
  actorRole: UserRoleSchema.nullable(),
  collegeId: z.string().uuid().nullable(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().nullable(),
  previousState: z.record(z.unknown()).nullable(),
  newState: z.record(z.unknown()).nullable(),
  createdAtIso: z.string(),
});
export type AdminAuditLogItem = z.infer<typeof AdminAuditLogItemSchema>;
