import { z } from "zod";
import { IsoDateSchema } from "./admin.ts";
import { AttendanceStatusSchema, CollegeSlugSchema } from "./enums.ts";
import { ImmutableUsernameSchema, StrongPasswordSchema } from "./auth-v2.ts";

/**
 * Phase 2–10 Shared Contracts:
 *   - Attendant provisioning (1 active Attendant per college)
 *   - 3 Principal-controlled Attendance Modes (Option 1/2/3)
 *   - Independent Morning & Afternoon sessions (10 workflow states)
 *   - No-OTP Correction Approval & Relock workflow
 *   - In-app Notifications with deduplication
 */

export const TIMEZONE_DEFAULT = "Asia/Kolkata";

export const TimeHHMMSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:mm format (e.g. 12:00 or 16:00).");

export const AttendanceModeSchema = z.enum([
  "flexible",
  "fixed_deadlines",
  "custom_deadlines",
]);
export type AttendanceMode = z.infer<typeof AttendanceModeSchema>;

export const ATTENDANCE_MODE_LABELS: Record<AttendanceMode, string> = {
  flexible: "Flexible Attendance",
  fixed_deadlines: "Fixed Deadlines (12:00 PM / 4:00 PM)",
  custom_deadlines: "Principal-Defined Deadlines",
};

export const AttendanceSessionSlotSchema = z.enum(["morning", "afternoon"]);
export type AttendanceSessionSlot = z.infer<typeof AttendanceSessionSlotSchema>;

export const ATTENDANCE_SESSION_SLOT_LABELS: Record<AttendanceSessionSlot, string> = {
  morning: "Morning",
  afternoon: "Afternoon",
};

export const AttendanceSessionStatusSchema = z.enum([
  "not_submitted",
  "draft",
  "submitted",
  "locked",
  "correction_requested",
  "correction_approved",
  "correction_rejected",
  "reopened_for_correction",
  "locked_after_correction",
  "attendance_not_given",
]);
export type AttendanceSessionStatus = z.infer<typeof AttendanceSessionStatusSchema>;

export const ATTENDANCE_SESSION_STATUS_LABELS: Record<AttendanceSessionStatus, string> = {
  not_submitted: "Not Submitted",
  draft: "Draft",
  submitted: "Submitted",
  locked: "Locked",
  correction_requested: "Correction Requested",
  correction_approved: "Correction Approved",
  correction_rejected: "Correction Rejected",
  reopened_for_correction: "Reopened for Correction",
  locked_after_correction: "Locked After Correction",
  attendance_not_given: "Attendance Not Given",
};

export const AttendanceCorrectionStatusSchema = z.enum([
  "pending",
  "approved",
  "rejected",
  "completed",
]);
export type AttendanceCorrectionStatus = z.infer<typeof AttendanceCorrectionStatusSchema>;

// ============================================================================
// Attendant Provisioning (Super Admin ONLY — 1 active Attendant per college)
// ============================================================================

export const ProvisionAttendantV2Schema = z.object({
  username: ImmutableUsernameSchema,
  fullName: z.string().trim().min(2, "Full name is required.").max(160),
  email: z.string().trim().toLowerCase().email("Enter a valid verified email address.").max(160),
  phone: z.string().trim().max(20).optional(),
  collegeSlug: CollegeSlugSchema,
  initialPassword: StrongPasswordSchema,
  replaceExisting: z.boolean().default(false),
  reason: z.string().trim().max(500).optional(),
});
export type ProvisionAttendantV2Input = z.infer<typeof ProvisionAttendantV2Schema>;

export const AttendantCollegeSlotSchema = z.object({
  collegeId: z.string().uuid(),
  collegeSlug: CollegeSlugSchema,
  collegeName: z.string(),
  current: z
    .object({
      userId: z.string().uuid(),
      username: z.string().nullable(),
      fullName: z.string(),
      email: z.string().nullable(),
      accountStatus: z.string(),
      assignedAtIso: z.string(),
    })
    .nullable(),
  history: z.array(
    z.object({
      userId: z.string().uuid(),
      username: z.string().nullable(),
      fullName: z.string(),
      email: z.string().nullable(),
      accountStatus: z.string(),
      assignedAtIso: z.string(),
      revokedAtIso: z.string().nullable(),
    }),
  ),
});
export type AttendantCollegeSlot = z.infer<typeof AttendantCollegeSlotSchema>;

// ============================================================================
// Principal Attendance Rules (1, 2, or 3 colleges independently)
// ============================================================================

export const CollegeAttendanceRuleSchema = z.object({
  collegeId: z.string().uuid(),
  collegeSlug: CollegeSlugSchema,
  collegeName: z.string(),
  mode: AttendanceModeSchema,
  timezone: z.string(),
  morningDeadlineTime: TimeHHMMSchema,
  afternoonDeadlineTime: TimeHHMMSchema,
  effectiveFromIso: z.string(),
  updatedByUserId: z.string().uuid().nullable(),
  updatedByName: z.string().nullable(),
  notes: z.string().nullable(),
  hasActiveRule: z.boolean(),
});
export type CollegeAttendanceRule = z.infer<typeof CollegeAttendanceRuleSchema>;

export const UpdateCollegeAttendanceRulesSchema = z
  .object({
    collegeSlugs: z
      .array(CollegeSlugSchema)
      .min(1, "Select at least one college.")
      .max(3, "Select at most three colleges.")
      .transform((arr) => Array.from(new Set(arr))),
    mode: AttendanceModeSchema,
    timezone: z.string().trim().min(2).max(64).default(TIMEZONE_DEFAULT),
    morningDeadlineTime: TimeHHMMSchema.optional(),
    afternoonDeadlineTime: TimeHHMMSchema.optional(),
    reason: z.string().trim().max(500).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.mode === "custom_deadlines") {
      if (!val.morningDeadlineTime) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["morningDeadlineTime"],
          message: "Morning deadline time is required for custom deadlines.",
        });
      }
      if (!val.afternoonDeadlineTime) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["afternoonDeadlineTime"],
          message: "Afternoon deadline time is required for custom deadlines.",
        });
      }
      if (
        val.morningDeadlineTime &&
        val.afternoonDeadlineTime &&
        val.morningDeadlineTime >= val.afternoonDeadlineTime
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["afternoonDeadlineTime"],
          message: "Afternoon deadline must be later than morning deadline.",
        });
      }
    }
  });
export type UpdateCollegeAttendanceRulesInput = z.infer<typeof UpdateCollegeAttendanceRulesSchema>;

export const AttendanceRuleHistoryItemSchema = z.object({
  id: z.string().uuid(),
  batchId: z.string().uuid(),
  collegeSlug: CollegeSlugSchema,
  collegeName: z.string(),
  selectedColleges: z.array(z.string()),
  previousMode: AttendanceModeSchema.nullable(),
  newMode: AttendanceModeSchema,
  previousMorningTime: z.string().nullable(),
  newMorningTime: z.string(),
  previousAfternoonTime: z.string().nullable(),
  newAfternoonTime: z.string(),
  timezone: z.string(),
  changedByUserId: z.string().uuid(),
  changedByName: z.string().nullable(),
  reason: z.string().nullable(),
  effectiveFromIso: z.string(),
  createdAtIso: z.string(),
});
export type AttendanceRuleHistoryItem = z.infer<typeof AttendanceRuleHistoryItemSchema>;

// ============================================================================
// Attendant Morning / Afternoon Session Workflow
// ============================================================================

export const AttendanceEntryInputSchema = z.object({
  studentId: z.string().uuid(),
  status: AttendanceStatusSchema,
  remarks: z.string().trim().max(300).optional(),
});
export type AttendanceEntryInput = z.infer<typeof AttendanceEntryInputSchema>;

export const SaveAttendanceSessionSchema = z.object({
  sectionId: z.string().uuid(),
  courseId: z.string().uuid(),
  classId: z.string().uuid(),
  subjectId: z.string().uuid().nullable().optional(),
  sessionDate: IsoDateSchema,
  sessionSlot: AttendanceSessionSlotSchema,
  /** "draft" keeps session editable; "submit" confirms & locks immediately (or submits under deadline). */
  action: z.enum(["draft", "submit"]),
  records: z.array(AttendanceEntryInputSchema).min(1, "Include at least one student record.").max(500),
});
export type SaveAttendanceSessionInput = z.infer<typeof SaveAttendanceSessionSchema>;

export const AttendanceSessionDetailSchema = z.object({
  id: z.string().uuid(),
  collegeId: z.string().uuid(),
  collegeSlug: CollegeSlugSchema,
  courseId: z.string().uuid(),
  courseTitle: z.string(),
  classId: z.string().uuid(),
  className: z.string(),
  sectionId: z.string().uuid(),
  sectionLabel: z.string(),
  sessionDate: z.string(),
  sessionSlot: AttendanceSessionSlotSchema.nullable(),
  sessionStatus: AttendanceSessionStatusSchema,
  ruleModeSnapshot: AttendanceModeSchema.nullable(),
  timezone: z.string(),
  deadlineAtIso: z.string().nullable(),
  submittedAtIso: z.string().nullable(),
  confirmedAtIso: z.string().nullable(),
  lockedAtIso: z.string().nullable(),
  relockedAtIso: z.string().nullable(),
  autoLocked: z.boolean(),
  attendantUserId: z.string().uuid().nullable(),
  activeCorrectionRequestId: z.string().uuid().nullable(),
  presentCount: z.number().int().nonnegative(),
  absentCount: z.number().int().nonnegative(),
  lateCount: z.number().int().nonnegative(),
  excusedCount: z.number().int().nonnegative(),
  totalRecords: z.number().int().nonnegative(),
});
export type AttendanceSessionDetail = z.infer<typeof AttendanceSessionDetailSchema>;

export const AttendanceCorrectionRequestCreateSchema = z.object({
  sessionId: z.string().uuid(),
  reason: z.string().trim().min(5, "Explain why this session needs correction (min 5 characters).").max(1000),
});
export type AttendanceCorrectionRequestCreateInput = z.infer<typeof AttendanceCorrectionRequestCreateSchema>;

export const AttendanceCorrectionDecisionSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  decisionReason: z.string().trim().max(1000).optional(),
});
export type AttendanceCorrectionDecisionInput = z.infer<typeof AttendanceCorrectionDecisionSchema>;

export const ApplyCorrectionEditSchema = z.object({
  records: z.array(AttendanceEntryInputSchema).min(1).max(500),
  reason: z.string().trim().min(5, "Provide a brief correction reason.").max(1000),
  /** Relocks the session immediately when true (default true so unlock is strictly single-use). */
  relockAfterSave: z.boolean().default(true),
});
export type ApplyCorrectionEditInput = z.infer<typeof ApplyCorrectionEditSchema>;

export const AttendanceCorrectionRequestItemSchema = z.object({
  id: z.string().uuid(),
  collegeId: z.string().uuid(),
  collegeSlug: CollegeSlugSchema,
  collegeName: z.string(),
  sessionId: z.string().uuid(),
  sectionLabel: z.string(),
  className: z.string(),
  courseTitle: z.string(),
  sessionDate: z.string(),
  sessionSlot: AttendanceSessionSlotSchema,
  requestedByUserId: z.string().uuid(),
  requestedByName: z.string(),
  reason: z.string(),
  status: AttendanceCorrectionStatusSchema,
  decidedByUserId: z.string().uuid().nullable(),
  decidedByName: z.string().nullable(),
  decidedAtIso: z.string().nullable(),
  decisionReason: z.string().nullable(),
  unlockedAtIso: z.string().nullable(),
  relockedAtIso: z.string().nullable(),
  createdAtIso: z.string(),
});
export type AttendanceCorrectionRequestItem = z.infer<typeof AttendanceCorrectionRequestItemSchema>;

// ============================================================================
// Notifications
// ============================================================================

export const NotificationItemSchema = z.object({
  id: z.string().uuid(),
  collegeSlug: CollegeSlugSchema.nullable(),
  notificationType: z.string(),
  title: z.string(),
  body: z.string(),
  metadata: z.record(z.unknown()),
  isRead: z.boolean(),
  readAtIso: z.string().nullable(),
  createdAtIso: z.string(),
});
export type NotificationItem = z.infer<typeof NotificationItemSchema>;

export const NotificationListResponseSchema = z.object({
  items: z.array(NotificationItemSchema),
  unreadCount: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
  hasMore: z.boolean(),
});
export type NotificationListResponse = z.infer<typeof NotificationListResponseSchema>;

// ============================================================================
// Expanded Public Faculty Directory Filters (NO login required)
// ============================================================================

export const PublicFacultyFilterQuerySchema = z.object({
  collegeSlug: CollegeSlugSchema.optional(),
  courseId: z.string().uuid().optional(),
  academicYearId: z.string().uuid().optional(),
  subjectId: z.string().uuid().optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
});
export type PublicFacultyFilterQuery = z.infer<typeof PublicFacultyFilterQuerySchema>;
