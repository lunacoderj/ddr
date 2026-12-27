import { z } from "zod";
import { IndianPhoneSchema } from "./auth.ts";
import { AccountStatusSchema, CollegeSlugSchema, WorkstationStatusSchema } from "./enums.ts";

/**
 * Shared Phase 6 Stage 6 Principal & Accountant Management contracts.
 * Enforces:
 *   - Exactly ONE active Principal across all three constituent colleges.
 *   - Exactly ONE active Accountant per college.
 *   - Explicit replacement workflow (never silent replacement).
 *   - Server-issued opaque workstation token verification (zero browser MAC addresses).
 */

export const LeadershipAccountSummarySchema = z.object({
  userId: z.string().uuid(),
  fullName: z.string(),
  email: z.string().nullable(),
  primaryMobile: z.string().nullable(),
  maskedMobile: z.string().nullable(),
  accountStatus: AccountStatusSchema,
  isProtectedSuperAdmin: z.boolean(),
  roleActive: z.boolean(),
  assignedAtIso: z.string(),
  revokedAtIso: z.string().nullable(),
  activeSessionsCount: z.number().int().nonnegative(),
  collegeSlug: CollegeSlugSchema.nullable(),
  collegeName: z.string().nullable(),
});
export type LeadershipAccountSummary = z.infer<typeof LeadershipAccountSummarySchema>;

export const LeadershipAuditItemSchema = z.object({
  id: z.string().uuid(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().nullable(),
  actorUserId: z.string().uuid().nullable(),
  createdAtIso: z.string(),
});
export type LeadershipAuditItem = z.infer<typeof LeadershipAuditItemSchema>;

export const LeadershipMobileChangeItemSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  oldMobileE164: z.string(),
  newMobileE164: z.string(),
  status: z.enum(["requested", "approved", "rejected", "completed"]),
  reason: z.string(),
  createdAtIso: z.string(),
  completedAtIso: z.string().nullable(),
});
export type LeadershipMobileChangeItem = z.infer<typeof LeadershipMobileChangeItemSchema>;

export const PrincipalOverviewSchema = z.object({
  current: LeadershipAccountSummarySchema.nullable(),
  history: z.array(LeadershipAccountSummarySchema),
  mobileChangeRequests: z.array(LeadershipMobileChangeItemSchema),
  auditHistory: z.array(LeadershipAuditItemSchema),
});
export type PrincipalOverview = z.infer<typeof PrincipalOverviewSchema>;

export const WorkstationRecordSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  collegeSlug: CollegeSlugSchema,
  label: z.string(),
  status: WorkstationStatusSchema,
  hasIssuedToken: z.boolean(),
  approvedByUserId: z.string().uuid().nullable(),
  lastVerifiedAtIso: z.string().nullable(),
  revokedAtIso: z.string().nullable(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type WorkstationRecord = z.infer<typeof WorkstationRecordSchema>;

export const CollegeAccountantSlotSchema = z.object({
  collegeId: z.string().uuid(),
  collegeSlug: CollegeSlugSchema,
  collegeName: z.string(),
  current: LeadershipAccountSummarySchema.nullable(),
  workstations: z.array(WorkstationRecordSchema),
  history: z.array(LeadershipAccountSummarySchema),
  mobileChangeRequests: z.array(LeadershipMobileChangeItemSchema),
  auditHistory: z.array(LeadershipAuditItemSchema),
});
export type CollegeAccountantSlot = z.infer<typeof CollegeAccountantSlotSchema>;

export const LeadershipProvisionPrincipalSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required.").max(160),
  phone: IndianPhoneSchema,
  email: z.string().trim().email("Enter a valid email address.").max(160).nullable().optional(),
  replaceExisting: z.boolean().default(false),
  reason: z.string().trim().max(500).optional(),
});
export type LeadershipProvisionPrincipalInput = z.infer<typeof LeadershipProvisionPrincipalSchema>;

export const LeadershipProvisionAccountantSchema = z.object({
  collegeSlug: CollegeSlugSchema,
  fullName: z.string().trim().min(2, "Full name is required.").max(160),
  phone: IndianPhoneSchema,
  email: z.string().trim().email("Enter a valid email address.").max(160).nullable().optional(),
  replaceExisting: z.boolean().default(false),
  reason: z.string().trim().max(500).optional(),
});
export type LeadershipProvisionAccountantInput = z.infer<typeof LeadershipProvisionAccountantSchema>;

export const UpdateLeadershipProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(160).optional(),
  email: z.string().trim().email().max(160).nullable().optional(),
});
export type UpdateLeadershipProfileInput = z.infer<typeof UpdateLeadershipProfileSchema>;

export const UpdateLeadershipStatusSchema = z.object({
  status: AccountStatusSchema,
  reason: z.string().trim().min(3, "Provide a brief reason.").max(500),
});
export type UpdateLeadershipStatusInput = z.infer<typeof UpdateLeadershipStatusSchema>;

export const RegisterPendingWorkstationSchema = z.object({
  collegeSlug: CollegeSlugSchema,
  label: z.string().trim().min(2, "Enter a descriptive workstation label.").max(120),
  fingerprint: z.string().trim().min(8, "Workstation enrollment key/fingerprint must be at least 8 characters.").max(256),
});
export type RegisterPendingWorkstationInput = z.infer<typeof RegisterPendingWorkstationSchema>;

export const RevokeWorkstationReasonSchema = z.object({
  reason: z.string().trim().min(3, "Provide a revocation reason.").max(500),
});
export type RevokeWorkstationReasonInput = z.infer<typeof RevokeWorkstationReasonSchema>;
