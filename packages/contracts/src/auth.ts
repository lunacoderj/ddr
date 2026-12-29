import { z } from "zod";
import {
  AccountStatusSchema,
  CollegeSlugSchema,
  UserRoleSchema,
  type CollegeSlug,
  type UserRole,
} from "./enums.ts";

/**
 * Shared Phase 5–10 authentication, session, RBAC, attendance-visibility,
 * fee-visibility, and provisioning contracts.
 *
 * Exact five approved login roles ONLY: super_admin, principal, accountant, attendant, student.
 * Faculty is a non-login academic profile entity ONLY.
 */

export const ROLE_PORTAL_PATHS: Record<UserRole, string> = {
  super_admin: "/portal/super-admin",
  principal: "/portal/principal",
  accountant: "/portal/accountant",
  attendant: "/portal/attendant",
  student: "/portal/student",
};

/**
 * Normalizes an Indian mobile number into strict E.164 format (`+91XXXXXXXXXX`).
 * Returns `null` if invalid.
 */
export function normalizeIndianPhoneE164(raw: string): string | null {
  const digitsOnly = raw.replace(/[^\d+]/g, "").trim();
  if (/^\+91[6-9]\d{9}$/.test(digitsOnly)) {
    return digitsOnly;
  }
  if (/^91[6-9]\d{9}$/.test(digitsOnly)) {
    return `+${digitsOnly}`;
  }
  if (/^[6-9]\d{9}$/.test(digitsOnly)) {
    return `+91${digitsOnly}`;
  }
  return null;
}

export const IndianPhoneSchema = z
  .string()
  .trim()
  .refine((val) => normalizeIndianPhoneE164(val) !== null, {
    message: "Please enter a valid 10-digit Indian mobile number.",
  });

export const OtpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Please enter the 6-digit verification code.");

export const RequestOtpSchema = z.discriminatedUnion("loginType", [
  z.object({
    loginType: z.literal("student"),
    /** Admission number or roll number identifies the account (NOT a password). */
    identifier: z.string().trim().min(2, "Enter your admission or roll number.").max(48),
    phone: IndianPhoneSchema,
  }),
  z.object({
    loginType: z.literal("staff"),
    phone: IndianPhoneSchema,
  }),
]);
export type RequestOtpInput = z.infer<typeof RequestOtpSchema>;

export const RequestOtpResponseSchema = z.object({
  challengeId: z.string().uuid(),
  expiresAtIso: z.string(),
  resendAvailableAtIso: z.string(),
  provider: z.enum(["dev_simulator", "supabase_auth", "dlt_sms"]),
  message: z.string(),
  /** Populated ONLY by isolated dev simulator outside production. Never set in prod. */
  devPreviewCode: z.string().optional(),
});
export type RequestOtpResponse = z.infer<typeof RequestOtpResponseSchema>;

export const VerifyOtpSchema = z.object({
  challengeId: z.string().uuid(),
  code: OtpCodeSchema,
  deviceFingerprint: z.string().trim().max(128).optional(),
  deviceLabel: z.string().trim().max(120).optional(),
  platform: z.enum(["web", "android", "ios", "api"]).optional(),
  /** Server-issued enrolled workstation credential (never browser MAC address). */
  workstationToken: z.string().trim().min(16).max(256).optional(),
});
export type VerifyOtpInput = z.infer<typeof VerifyOtpSchema>;

export const RefreshSessionSchema = z.object({
  refreshToken: z.string().trim().min(16).max(256),
});
export type RefreshSessionInput = z.infer<typeof RefreshSessionSchema>;

export const AccountRecoveryRequestSchema = z.object({
  phone: IndianPhoneSchema,
  identifier: z.string().trim().max(48).optional(),
});
export type AccountRecoveryRequestInput = z.infer<typeof AccountRecoveryRequestSchema>;

export interface ResolvedStudentContext {
  id: string;
  collegeSlug: z.infer<typeof CollegeSlugSchema>;
  admissionNumber: string;
  activeEnrollment: {
    enrollmentId: string;
    courseId: string;
    classId: string;
    sectionId: string;
    academicYearId: string;
    rollNumber: string | null;
    status: string;
  } | null;
}

export interface ResolvedFacultyContext {
  id: string;
  collegeSlug: z.infer<typeof CollegeSlugSchema>;
  employeeCode: string;
  designation: string;
  courseTeacherAssignments: Array<{
    courseId: string;
    subjectId: string | null;
    sectionId: string | null;
    academicYearId: string;
  }>;
  classTeacherAssignments: Array<{
    classId: string;
    sectionId: string;
    academicYearId: string;
  }>;
}

export interface ResolvedAccountantContext {
  assignedCollegeSlugs: Array<z.infer<typeof CollegeSlugSchema>>;
  workstationVerified: boolean;
  workstationId: string | null;
}

export interface ResolvedAttendantContext {
  assignmentId: string;
  collegeId: string;
  collegeSlug: z.infer<typeof CollegeSlugSchema>;
  collegeName: string;
}

export interface AuthSessionUser {
  userId: string;
  fullName: string;
  accountStatus: z.infer<typeof AccountStatusSchema>;
  primaryRole: UserRole;
  roles: UserRole[];
  collegeSlugs: Array<z.infer<typeof CollegeSlugSchema>>;
  portalPath: string;
  workstationVerified: boolean;
  /** Authoritative DB flag — blocks normal protected routes until temporary password is changed. */
  mustChangePassword?: boolean;
  student: ResolvedStudentContext | null;
  attendant: ResolvedAttendantContext | null;
  /** @deprecated Faculty is non-login; kept optional null strictly for legacy read type safety. */
  faculty: ResolvedFacultyContext | null;
  accountant: ResolvedAccountantContext | null;
}

export interface AuthTokenResponse {
  accessToken: string;
  refreshToken: string;
  expiresAtIso: string;
  refreshExpiresAtIso: string;
  user: AuthSessionUser;
}

// ============================================================================
// Attendance Visibility Contracts (STRICT privacy rules)
// ============================================================================

export interface SubjectAttendanceStat {
  courseId: string;
  courseTitle: string;
  subjectId: string | null;
  subjectName: string | null;
  totalSessions: number;
  presentCount: number;
  lateCount: number;
  excusedCount: number;
  absentCount: number;
  attendancePct: number;
  /** Secure aggregate class average — contains ZERO peer student details. */
  classAveragePct: number;
}

export interface StudentAttendanceSummary {
  studentId: string;
  sectionId: string | null;
  overall: {
    totalSessions: number;
    presentEquivalent: number;
    attendancePct: number;
    classOverallAveragePct: number;
  };
  subjects: SubjectAttendanceStat[];
}

export interface StudentFeeAssignmentItem {
  id: string;
  grossAmount: string;
  concessionAmount: string;
  netAmount: string;
  status: string;
}

export interface StudentPaymentRecordItem {
  id: string;
  paymentReference: string;
  amount: string;
  status: string;
  mode: string;
  paidAt: string | null;
}

export interface StudentReceiptItem {
  id: string;
  receiptNumber: string;
  amount: string;
  issuedAt: string;
  isVoided: boolean;
}

export interface StudentLedgerEntryItem {
  id: string;
  entryType: string;
  amount: string;
  description: string;
  occurredAt: string;
}

export interface StudentFeesResponse {
  studentId: string;
  assignments: StudentFeeAssignmentItem[];
  payments: StudentPaymentRecordItem[];
  receipts: StudentReceiptItem[];
  ledger: StudentLedgerEntryItem[];
}

export interface FacultyStudentAttendanceRow {
  studentId: string;
  admissionNumber: string;
  fullName: string;
  rollNumber: string | null;
  courseId: string;
  subjectId: string | null;
  totalSessions: number;
  presentEquivalent: number;
  attendancePct: number;
  overallClassPct?: number;
}

export interface FacultyAttendanceSummary {
  scope: "course_teacher" | "class_teacher" | "combined";
  sectionId: string;
  courseId: string | null;
  courseAveragePct: number | null;
  classOverallAveragePct: number;
  students: FacultyStudentAttendanceRow[];
}

export interface PrincipalAttendanceCollegeRow {
  collegeSlug: CollegeSlug;
  collegeName: string;
  totalRecords: number;
  avgAttendancePct: number;
}

export interface PrincipalAttendanceSectionRow {
  collegeSlug: CollegeSlug;
  courseId: string;
  courseTitle: string;
  academicYearId: string;
  sectionId: string;
  sectionLabel: string;
  subjectId: string | null;
  totalRecords: number;
  avgAttendancePct: number;
}

export interface PrincipalAttendanceStudentRow {
  studentId: string;
  admissionNumber: string;
  fullName: string;
  sectionId: string;
  courseId: string;
  subjectId: string | null;
  totalSessions: number;
  presentEquivalent: number;
  attendancePct: number;
}

export interface PrincipalAttendanceSummary {
  colleges: PrincipalAttendanceCollegeRow[];
  sections: PrincipalAttendanceSectionRow[];
  students: PrincipalAttendanceStudentRow[];
}

export interface CollegeFeeOverview {
  collegeSlug: CollegeSlug;
  totalAssignedNet: string;
  totalCapturedPayments: string;
  assignmentCount: number;
  paymentCount: number;
  receiptCount: number;
}

// ============================================================================
// Administrative Provisioning Contracts (Super Admin / Principal foundations)
// ============================================================================

export const ProvisionStudentSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  phone: IndianPhoneSchema,
  email: z.string().trim().email().max(160).optional(),
  collegeSlug: CollegeSlugSchema,
  admissionNumber: z.string().trim().min(2).max(48),
  courseId: z.string().uuid(),
  academicYearId: z.string().uuid(),
  classId: z.string().uuid(),
  sectionId: z.string().uuid(),
  rollNumber: z.string().trim().max(32).optional(),
  admittedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  activateImmediately: z.boolean().default(true),
});
export type ProvisionStudentInput = z.infer<typeof ProvisionStudentSchema>;

export const ProvisionFacultySchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  phone: IndianPhoneSchema,
  email: z.string().trim().email().max(160).optional(),
  collegeSlug: CollegeSlugSchema,
  employeeCode: z.string().trim().min(2).max(40),
  designation: z.string().trim().min(2).max(120),
  departmentId: z.string().uuid().optional(),
  qualification: z.string().trim().max(200).optional(),
  isPublicListed: z.boolean().default(false),
  activateImmediately: z.boolean().default(true),
  courseAssignments: z
    .array(
      z.object({
        courseId: z.string().uuid(),
        subjectId: z.string().uuid().optional(),
        sectionId: z.string().uuid().optional(),
        academicYearId: z.string().uuid(),
      }),
    )
    .default([]),
  classTeacherAssignment: z
    .object({
      classId: z.string().uuid(),
      sectionId: z.string().uuid(),
      academicYearId: z.string().uuid(),
    })
    .optional(),
});
export type ProvisionFacultyInput = z.infer<typeof ProvisionFacultySchema>;

export const UpdateAccountStatusSchema = z.object({
  accountStatus: AccountStatusSchema,
  reason: z.string().trim().min(3).max(500),
});
export type UpdateAccountStatusInput = z.infer<typeof UpdateAccountStatusSchema>;

export const MobileChangeRequestSchema = z.object({
  newPhone: IndianPhoneSchema,
  reason: z.string().trim().min(5).max(500),
});
export type MobileChangeRequestInput = z.infer<typeof MobileChangeRequestSchema>;

export const RevokeSessionsSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});
export type RevokeSessionsInput = z.infer<typeof RevokeSessionsSchema>;

export const RegisterWorkstationSchema = z.object({
  collegeSlug: CollegeSlugSchema,
  label: z.string().trim().min(2).max(120),
  fingerprint: z.string().trim().min(8).max(256),
});
export type RegisterWorkstationInput = z.infer<typeof RegisterWorkstationSchema>;

export { UserRoleSchema };
