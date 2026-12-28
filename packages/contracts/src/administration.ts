import { z } from "zod";
import { UpdateCollegeSchema } from "./admin.ts";
import { AccountStatusSchema, CollegeSlugSchema, UserRoleSchema } from "./enums.ts";

/**
 * Phase 6 — Stage 9: Administration & Centralized Audit Integration contracts.
 *
 * Strictly preserves:
 *   - Exact 5 approved roles: super_admin, principal, faculty, student, accountant
 *   - Append-only audit logs (read-only API contracts; zero edit/delete schemas)
 *   - Sensitive-data redaction (passwords, OTPs, tokens, secrets, hashes, raw phones)
 *   - Honest documentation of unmodeled platform-level settings (no invented policies)
 */

export const AuditModuleSchema = z.enum([
  "auth",
  "academic",
  "students",
  "faculty",
  "principal",
  "accountants",
  "workstations",
  "fees",
  "attendance",
  "imports",
  "administration",
  "public",
  "other",
]);
export type AuditModule = z.infer<typeof AuditModuleSchema>;

export const AUDIT_MODULE_LABELS: Record<AuditModule, string> = {
  auth: "Authentication & Sessions",
  academic: "Academic Management",
  students: "Student Management",
  faculty: "Faculty Management",
  principal: "Principal Management",
  accountants: "Accountant Management",
  workstations: "Workstations",
  fees: "Fee Configuration",
  attendance: "Attendance Configuration",
  imports: "Bulk Import",
  administration: "Administration",
  public: "Public Website",
  other: "Other",
};

export const AuditOutcomeSchema = z.enum(["success", "failure", "info"]);
export type AuditOutcome = z.infer<typeof AuditOutcomeSchema>;

// ============================================================================
// A. Administration Module
// ============================================================================

export const AdministrationOverviewSchema = z.object({
  users: z.object({
    total: z.number().int().nonnegative(),
    active: z.number().int().nonnegative(),
    pending: z.number().int().nonnegative(),
    suspended: z.number().int().nonnegative(),
    deactivated: z.number().int().nonnegative(),
    protectedSuperAdmins: z.number().int().nonnegative(),
  }),
  roles: z.object({
    super_admin: z.number().int().nonnegative(),
    principal: z.number().int().nonnegative(),
    accountant: z.number().int().nonnegative(),
    attendant: z.number().int().nonnegative(),
    student: z.number().int().nonnegative(),
  }),
  security: z.object({
    activeSessions: z.number().int().nonnegative(),
    pendingDevices: z.number().int().nonnegative(),
    activeDevices: z.number().int().nonnegative(),
    revokedDevices: z.number().int().nonnegative(),
    pendingMobileChanges: z.number().int().nonnegative(),
    pendingWorkstations: z.number().int().nonnegative(),
    activeWorkstations: z.number().int().nonnegative(),
  }),
  colleges: z.object({
    total: z.number().int().nonnegative(),
    published: z.number().int().nonnegative(),
  }),
  audit: z.object({
    totalEvents: z.number().int().nonnegative(),
    eventsLast24h: z.number().int().nonnegative(),
    adminActionsTotal: z.number().int().nonnegative(),
    statusHistoryTotal: z.number().int().nonnegative(),
  }),
  runtime: z.object({
    environment: z.string(),
    appVersion: z.string(),
    otpProvider: z.string(),
    storageProvider: z.string(),
    cacheProvider: z.string(),
    rateLimitProvider: z.string(),
    smsProvider: z.string(),
    emailProvider: z.string(),
    paymentProvider: z.string(),
    databaseMode: z.literal("centralized_postgresql"),
    roleModelCount: z.literal(5),
    appendOnlyAuditEnabled: z.literal(true),
  }),
  deferredConfigGaps: z.array(
    z.object({
      key: z.string(),
      title: z.string(),
      reason: z.string(),
    }),
  ),
  generatedAtIso: z.string(),
});
export type AdministrationOverview = z.infer<typeof AdministrationOverviewSchema>;

export const AdminUsersQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  role: UserRoleSchema.optional(),
  accountStatus: AccountStatusSchema.optional(),
  collegeSlug: CollegeSlugSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type AdminUsersQuery = z.infer<typeof AdminUsersQuerySchema>;

export const AdminUserSummarySchema = z.object({
  id: z.string().uuid(),
  fullName: z.string(),
  maskedEmail: z.string().nullable(),
  maskedMobile: z.string().nullable(),
  accountStatus: AccountStatusSchema,
  isProtectedSuperAdmin: z.boolean(),
  roles: z.array(UserRoleSchema),
  colleges: z.array(CollegeSlugSchema),
  activeSessionsCount: z.number().int().nonnegative(),
  pendingDevicesCount: z.number().int().nonnegative(),
  activatedAtIso: z.string().nullable(),
  deactivatedAtIso: z.string().nullable(),
  createdAtIso: z.string(),
});
export type AdminUserSummary = z.infer<typeof AdminUserSummarySchema>;

export const AdminUserDetailSchema = AdminUserSummarySchema.extend({
  activeSessions: z.array(
    z.object({
      id: z.string().uuid(),
      roleSnapshot: UserRoleSchema,
      workstationVerified: z.boolean(),
      lastSeenAtIso: z.string(),
      expiresAtIso: z.string(),
      createdAtIso: z.string(),
    }),
  ),
  devices: z.array(
    z.object({
      id: z.string().uuid(),
      deviceLabel: z.string().nullable(),
      platform: z.string().nullable(),
      status: z.enum(["active", "pending_approval", "revoked"]),
      lastSeenAtIso: z.string().nullable(),
      revokedAtIso: z.string().nullable(),
      createdAtIso: z.string(),
    }),
  ),
  statusHistory: z.array(
    z.object({
      id: z.string().uuid(),
      previousStatus: AccountStatusSchema.nullable(),
      newStatus: AccountStatusSchema,
      reason: z.string(),
      changedByName: z.string().nullable(),
      changedAtIso: z.string(),
    }),
  ),
});
export type AdminUserDetail = z.infer<typeof AdminUserDetailSchema>;

export const AdminUserStatusUpdateSchema = z.object({
  status: z.enum(["active", "suspended", "deactivated"]),
  reason: z.string().trim().min(3, "Provide a clear reason (at least 3 characters).").max(400),
});
export type AdminUserStatusUpdateInput = z.infer<typeof AdminUserStatusUpdateSchema>;

export const AdminSessionsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  role: UserRoleSchema.optional(),
  status: z.enum(["active", "revoked", "expired", "all"]).default("active"),
  userId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type AdminSessionsQuery = z.infer<typeof AdminSessionsQuerySchema>;

export const AdminSessionRecordSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  userName: z.string(),
  userAccountStatus: AccountStatusSchema,
  isProtectedSuperAdmin: z.boolean(),
  roleSnapshot: UserRoleSchema,
  workstationVerified: z.boolean(),
  deviceLabel: z.string().nullable(),
  platform: z.string().nullable(),
  status: z.enum(["active", "revoked", "expired"]),
  lastSeenAtIso: z.string(),
  expiresAtIso: z.string(),
  revokedAtIso: z.string().nullable(),
  revokeReason: z.string().nullable(),
  createdAtIso: z.string(),
});
export type AdminSessionRecord = z.infer<typeof AdminSessionRecordSchema>;

export const AdminRevokeReasonSchema = z.object({
  reason: z.string().trim().min(3, "Provide a revocation reason (at least 3 characters).").max(400),
});
export type AdminRevokeReasonInput = z.infer<typeof AdminRevokeReasonSchema>;

export const AdminDevicesQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(["active", "pending_approval", "revoked", "all"]).default("all"),
  role: UserRoleSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type AdminDevicesQuery = z.infer<typeof AdminDevicesQuerySchema>;

export const AdminDeviceRecordSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  userName: z.string(),
  isProtectedSuperAdmin: z.boolean(),
  roles: z.array(UserRoleSchema),
  deviceLabel: z.string().nullable(),
  platform: z.string().nullable(),
  status: z.enum(["active", "pending_approval", "revoked"]),
  approvedByName: z.string().nullable(),
  lastSeenAtIso: z.string().nullable(),
  revokedAtIso: z.string().nullable(),
  createdAtIso: z.string(),
});
export type AdminDeviceRecord = z.infer<typeof AdminDeviceRecordSchema>;

export const AdminDeviceDecisionSchema = z.object({
  decision: z.enum(["approve", "revoke"]),
  reason: z.string().trim().min(3, "Provide a reason (at least 3 characters).").max(400),
});
export type AdminDeviceDecisionInput = z.infer<typeof AdminDeviceDecisionSchema>;

export const AdminMobileChangesQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(["requested", "approved", "rejected", "completed", "all"]).default("all"),
  userId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type AdminMobileChangesQuery = z.infer<typeof AdminMobileChangesQuerySchema>;

export const AdminMobileChangeRecordSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  userName: z.string(),
  isProtectedSuperAdmin: z.boolean(),
  roles: z.array(UserRoleSchema),
  maskedOldMobile: z.string(),
  maskedNewMobile: z.string(),
  status: z.enum(["requested", "approved", "rejected", "completed"]),
  reason: z.string(),
  requestedByName: z.string().nullable(),
  approvedByName: z.string().nullable(),
  completedAtIso: z.string().nullable(),
  createdAtIso: z.string(),
});
export type AdminMobileChangeRecord = z.infer<typeof AdminMobileChangeRecordSchema>;

export const ProcessMobileChangeSchema = z.object({
  decision: z.enum(["approve", "reject", "complete"]),
  reason: z.string().trim().min(3, "Provide a reason (at least 3 characters).").max(400),
});
export type ProcessMobileChangeInput = z.infer<typeof ProcessMobileChangeSchema>;

export const AdminCollegeConfigItemSchema = z.object({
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
export type AdminCollegeConfigItem = z.infer<typeof AdminCollegeConfigItemSchema>;

export const AdminCollegeConfigUpdateSchema = UpdateCollegeSchema;
export type AdminCollegeConfigUpdateInput = z.infer<typeof AdminCollegeConfigUpdateSchema>;

// ============================================================================
// B. Centralized Audit History (Append-Only Read Models)
// ============================================================================

export const AuditOverviewStatsSchema = z.object({
  totalEvents: z.number().int().nonnegative(),
  eventsLast24h: z.number().int().nonnegative(),
  failureEventsLast7d: z.number().int().nonnegative(),
  distinctActorsLast30d: z.number().int().nonnegative(),
  adminActionsTotal: z.number().int().nonnegative(),
  statusHistoryTotal: z.number().int().nonnegative(),
  byModule: z.array(
    z.object({
      module: AuditModuleSchema,
      label: z.string(),
      count: z.number().int().nonnegative(),
    }),
  ),
  generatedAtIso: z.string(),
});
export type AuditOverviewStats = z.infer<typeof AuditOverviewStatsSchema>;

export const AuditEventsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  module: AuditModuleSchema.optional(),
  action: z.string().trim().max(120).optional(),
  entityType: z.string().trim().max(80).optional(),
  actorUserId: z.string().uuid().optional(),
  actorRole: UserRoleSchema.optional(),
  collegeSlug: CollegeSlugSchema.optional(),
  outcome: AuditOutcomeSchema.optional(),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format.").optional(),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format.").optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type AuditEventsQuery = z.infer<typeof AuditEventsQuerySchema>;

export const AuditEventSummarySchema = z.object({
  id: z.string().uuid(),
  requestId: z.string().nullable(),
  actorUserId: z.string().uuid().nullable(),
  actorName: z.string().nullable(),
  actorRole: UserRoleSchema.nullable(),
  collegeId: z.string().uuid().nullable(),
  collegeSlug: CollegeSlugSchema.nullable(),
  collegeName: z.string().nullable(),
  module: AuditModuleSchema,
  action: z.string(),
  outcome: AuditOutcomeSchema,
  entityType: z.string(),
  entityId: z.string().nullable(),
  hasPreviousState: z.boolean(),
  hasNewState: z.boolean(),
  createdAtIso: z.string(),
});
export type AuditEventSummary = z.infer<typeof AuditEventSummarySchema>;

export const AuditEventDetailSchema = AuditEventSummarySchema.extend({
  previousState: z.record(z.unknown()).nullable(),
  newState: z.record(z.unknown()).nullable(),
  ipAddress: z.string().nullable(),
  userAgent: z.string().nullable(),
  relatedAdminActions: z.array(
    z.object({
      id: z.string().uuid(),
      actionType: z.string(),
      reason: z.string(),
      actorName: z.string().nullable(),
      targetName: z.string().nullable(),
      performedAtIso: z.string(),
    }),
  ),
});
export type AuditEventDetail = z.infer<typeof AuditEventDetailSchema>;

export const AdminActionsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  actionType: z.string().trim().max(80).optional(),
  collegeSlug: CollegeSlugSchema.optional(),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format.").optional(),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format.").optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type AdminActionsQuery = z.infer<typeof AdminActionsQuerySchema>;

export const AdminActionHistoryRecordSchema = z.object({
  id: z.string().uuid(),
  actorUserId: z.string().uuid().nullable(),
  actorName: z.string().nullable(),
  targetUserId: z.string().uuid().nullable(),
  targetName: z.string().nullable(),
  collegeSlug: CollegeSlugSchema.nullable(),
  collegeName: z.string().nullable(),
  actionType: z.string(),
  reason: z.string(),
  requestId: z.string().nullable(),
  payload: z.record(z.unknown()),
  performedAtIso: z.string(),
});
export type AdminActionHistoryRecord = z.infer<typeof AdminActionHistoryRecordSchema>;

export const AccountStatusHistoryQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  newStatus: AccountStatusSchema.optional(),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format.").optional(),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format.").optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type AccountStatusHistoryQuery = z.infer<typeof AccountStatusHistoryQuerySchema>;

export const AccountStatusHistoryRecordSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  userName: z.string(),
  previousStatus: AccountStatusSchema.nullable(),
  newStatus: AccountStatusSchema,
  reason: z.string(),
  changedByUserId: z.string().uuid().nullable(),
  changedByName: z.string().nullable(),
  changedAtIso: z.string(),
});
export type AccountStatusHistoryRecord = z.infer<typeof AccountStatusHistoryRecordSchema>;
