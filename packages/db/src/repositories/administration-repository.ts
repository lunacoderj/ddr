import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  AUDIT_MODULE_LABELS,
  type AccountStatus,
  type AccountStatusHistoryQuery,
  type AccountStatusHistoryRecord,
  type AdminActionHistoryRecord,
  type AdminActionsQuery,
  type AdminCollegeConfigItem,
  type AdminCollegeConfigUpdateInput,
  type AdminDeviceDecisionInput,
  type AdminDeviceRecord,
  type AdminDevicesQuery,
  type AdminMobileChangeRecord,
  type AdminMobileChangesQuery,
  type AdminSessionRecord,
  type AdminSessionsQuery,
  type AdminUserDetail,
  type AdminUserStatusUpdateInput,
  type AdminUserSummary,
  type AdminUsersQuery,
  type AdministrationOverview,
  type AuditEventDetail,
  type AuditEventSummary,
  type AuditEventsQuery,
  type AuditModule,
  type AuditOutcome,
  type AuditOverviewStats,
  type AuthSessionUser,
  type CollegeSlug,
  type ProcessMobileChangeInput,
  type UserRole,
} from "@ddr/contracts";
import type { DdrDatabase } from "../client.ts";
import {
  accountStatusHistory,
  adminActionHistory,
  auditLogs,
  authSessions,
  colleges,
  deviceRegistrations,
  mobileNumberChangeRequests,
  userCollegeAssignments,
  userMobileNumbers,
  userProfiles,
  userRoleAssignments,
} from "../schema/index.ts";
import type { RequestMeta } from "./auth-repository.ts";
import type { PaginatedResult } from "./public-repository.ts";

export class AdministrationDomainError extends Error {
  readonly code: "NOT_FOUND" | "CONFLICT" | "FORBIDDEN" | "VALIDATION_ERROR";

  constructor(code: AdministrationDomainError["code"], message: string) {
    super(message);
    this.name = "AdministrationDomainError";
    this.code = code;
  }
}

export interface RuntimePostureInfo {
  environment: string;
  appVersion: string;
  otpProvider: string;
  storageProvider: string;
  cacheProvider: string;
  rateLimitProvider: string;
  smsProvider: string;
  emailProvider: string;
  paymentProvider: string;
}

export interface AdministrationRepository {
  getOverview(runtime: RuntimePostureInfo): Promise<AdministrationOverview>;
  listUsers(query: AdminUsersQuery): Promise<PaginatedResult<AdminUserSummary>>;
  getUserDetail(userId: string): Promise<AdminUserDetail>;
  updateUserStatus(
    targetUserId: string,
    input: AdminUserStatusUpdateInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ userId: string; status: AccountStatus; revokedSessions: number }>;
  listSessions(query: AdminSessionsQuery): Promise<PaginatedResult<AdminSessionRecord>>;
  revokeSession(
    sessionId: string,
    reason: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ sessionId: string; userId: string }>;
  revokeAllUserSessions(
    targetUserId: string,
    reason: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ userId: string; revokedSessions: number }>;
  listDevices(query: AdminDevicesQuery): Promise<PaginatedResult<AdminDeviceRecord>>;
  updateDeviceStatus(
    deviceId: string,
    input: AdminDeviceDecisionInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ deviceId: string; status: "active" | "revoked"; revokedSessions: number }>;
  listMobileChangeRequests(
    query: AdminMobileChangesQuery,
  ): Promise<PaginatedResult<AdminMobileChangeRecord>>;
  processMobileChangeRequest(
    requestId: string,
    input: ProcessMobileChangeInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ requestId: string; status: "approved" | "rejected" | "completed"; revokedSessions: number }>;
  listCollegeConfigs(): Promise<AdminCollegeConfigItem[]>;
  updateCollegeConfig(
    collegeSlug: CollegeSlug,
    input: AdminCollegeConfigUpdateInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<AdminCollegeConfigItem>;

  // Centralized append-only Audit History (read-only)
  getAuditOverview(): Promise<AuditOverviewStats>;
  listAuditEvents(
    query: AuditEventsQuery,
    viewerRole: "super_admin" | "principal",
  ): Promise<PaginatedResult<AuditEventSummary>>;
  getAuditEventDetail(
    id: string,
    viewerRole: "super_admin" | "principal",
  ): Promise<AuditEventDetail>;
  listAdminActionHistory(
    query: AdminActionsQuery,
    viewerRole: "super_admin" | "principal",
  ): Promise<PaginatedResult<AdminActionHistoryRecord>>;
  listAccountStatusHistory(
    query: AccountStatusHistoryQuery,
  ): Promise<PaginatedResult<AccountStatusHistoryRecord>>;
}

// ============================================================================
// Sensitive-Data Masking & Redaction Helpers (Zero Secrets / Minimal PII)
// ============================================================================

const REDACTED_KEY_RE =
  /(password|passwd|secret|otp|devpreviewcode|codehash|code_hash|accesstoken|access_token|refreshtoken|refresh_token|workstationtoken|workstation_token|tokenhash|token_hash|token|apikey|api_key|servicerole|service_role|authorization|cookie|fingerprinthash|fingerprint_hash|devicefingerprinthash|device_fingerprint_hash|supabaseauthuid|supabase_auth_uid|privatekey|private_key|signature|salt)/i;

const PHONE_KEY_RE = /(phone|mobile|primarymobile|primary_mobile|oldmobile|newmobile)/i;
const EMAIL_KEY_RE = /(email)/i;
const E164_VALUE_RE = /\+91[6-9]\d{9}\b/g;
const EMAIL_VALUE_RE = /\b([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g;

export function maskMobile(mobile: string | null | undefined): string | null {
  if (!mobile) return null;
  const trimmed = mobile.trim();
  if (trimmed.length <= 4) return "••••";
  if (trimmed.startsWith("+91") && trimmed.length >= 13) {
    return `+91••••••${trimmed.slice(-4)}`;
  }
  return `${"•".repeat(Math.max(4, trimmed.length - 4))}${trimmed.slice(-4)}`;
}

export function maskEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const trimmed = email.trim();
  const at = trimmed.indexOf("@");
  if (at <= 0) return "••••";
  return `${trimmed[0]}•••${trimmed.slice(at)}`;
}

export function redactAuditPayload(
  input: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (!input || typeof input !== "object") return null;
  return redactObject(input, 0) as Record<string, unknown>;
}

function redactValue(key: string, value: unknown, depth: number): unknown {
  if (depth > 6) return "[truncated]";
  if (REDACTED_KEY_RE.test(key)) return "[REDACTED]";
  if (value === null || value === undefined) return value;

  if (typeof value === "string") {
    if (PHONE_KEY_RE.test(key)) return maskMobile(value);
    if (EMAIL_KEY_RE.test(key)) return maskEmail(value);
    // Catch exact 6-digit OTP code keys named `code` only inside auth/otp objects
    if (key.toLowerCase() === "code" && /^\d{6}$/.test(value.trim())) return "[REDACTED]";
    return value
      .replace(E164_VALUE_RE, (m) => maskMobile(m) ?? "[REDACTED]")
      .replace(EMAIL_VALUE_RE, (_m, first: string, domain: string) => `${first}•••@${domain}`);
  }

  if (typeof value === "number" || typeof value === "boolean") return value;
  if (Array.isArray(value)) return value.slice(0, 50).map((item) => redactValue(key, item, depth + 1));
  if (typeof value === "object") return redactObject(value as Record<string, unknown>, depth + 1);
  return "[unsupported]";
}

function redactObject(obj: Record<string, unknown>, depth: number): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    out[k] = redactValue(k, v, depth);
  }
  return out;
}

// ============================================================================
// Audit Classification Helpers (Transparently Derived from Real Action Strings)
// ============================================================================

export function classifyAuditModule(action: string, entityType: string): AuditModule {
  const a = action.toLowerCase();
  const e = entityType.toLowerCase();

  if (a.startsWith("workstation.") || a.includes("workstation") || e.includes("workstation")) {
    return "workstations";
  }
  if (
    a.startsWith("administration.") ||
    a.startsWith("admin.device.") ||
    a.startsWith("admin.user.") ||
    a.startsWith("admin.session.") ||
    a.startsWith("admin.mobile_change.") ||
    a.startsWith("admin.college.") ||
    e === "device_registrations" ||
    e === "mobile_number_change_requests"
  ) {
    return "administration";
  }
  if (a.startsWith("auth.") || e === "auth_sessions" || e === "otp_challenges") {
    return "auth";
  }
  if (a.startsWith("academic.") || e.startsWith("academic_") || ["colleges", "departments", "courses", "semesters", "subjects", "classes", "sections", "syllabus_documents"].includes(e)) {
    return "academic";
  }
  if (a.startsWith("student.") || a.startsWith("admin.student.") || e.startsWith("student_")) {
    return "students";
  }
  if (a.startsWith("faculty.") || a.startsWith("admin.faculty.") || e.startsWith("faculty_") || e === "class_teacher_assignments") {
    return "faculty";
  }
  if (a.startsWith("principal.")) return "principal";
  if (a.startsWith("accountant.")) return "accountants";
  if (a.startsWith("fee_") || a.startsWith("fine_") || e.startsWith("fee_") || e === "fine_penalty_policies") {
    return "fees";
  }
  if (a.startsWith("attendance_") || e.startsWith("attendance_")) {
    return "attendance";
  }
  if (a.startsWith("import_job.") || e.startsWith("bulk_import_")) {
    return "imports";
  }
  if (a.startsWith("public.") || e === "admission_enquiries") {
    return "public";
  }
  return "other";
}

export function classifyAuditOutcome(action: string): AuditOutcome {
  const a = action.toLowerCase();
  if (/(failed|rejected|blocked|denied|error|invalid)/.test(a)) {
    return "failure";
  }
  if (
    /(succeeded|created|updated|deleted|registered|provisioned|replaced|approved|completed|revoked|changed|assigned|deactivated|validated|mapped|cancelled|retry_requested|uploaded|archived|activated|restored)/.test(
      a,
    )
  ) {
    return "success";
  }
  return "info";
}

/** SQL expression matching classifyAuditModule() so pagination totals are exact. */
function moduleSqlCondition(module: AuditModule) {
  switch (module) {
    case "workstations":
      return sql`(lower(al.action) LIKE 'workstation.%' OR lower(al.action) LIKE '%workstation%' OR lower(al.entity_type) LIKE '%workstation%')`;
    case "administration":
      return sql`(lower(al.action) LIKE 'administration.%' OR lower(al.action) LIKE 'admin.device.%' OR lower(al.action) LIKE 'admin.user.%' OR lower(al.action) LIKE 'admin.session.%' OR lower(al.action) LIKE 'admin.mobile_change.%' OR lower(al.action) LIKE 'admin.college.%' OR lower(al.entity_type) IN ('device_registrations','mobile_number_change_requests'))`;
    case "auth":
      return sql`(lower(al.action) LIKE 'auth.%' OR lower(al.entity_type) IN ('auth_sessions','otp_challenges'))`;
    case "academic":
      return sql`(lower(al.action) LIKE 'academic.%' OR (lower(al.entity_type) IN ('colleges','departments','academic_programs','courses','academic_years','semesters','subjects','classes','sections','syllabus_documents') AND lower(al.action) NOT LIKE 'admin.college.%'))`;
    case "students":
      return sql`(lower(al.action) LIKE 'student.%' OR lower(al.action) LIKE 'admin.student.%' OR lower(al.entity_type) LIKE 'student_%')`;
    case "faculty":
      return sql`(lower(al.action) LIKE 'faculty.%' OR lower(al.action) LIKE 'admin.faculty.%' OR lower(al.entity_type) LIKE 'faculty_%' OR lower(al.entity_type) = 'class_teacher_assignments')`;
    case "principal":
      return sql`(lower(al.action) LIKE 'principal.%')`;
    case "accountants":
      return sql`(lower(al.action) LIKE 'accountant.%' AND lower(al.action) NOT LIKE '%workstation%')`;
    case "fees":
      return sql`(lower(al.action) LIKE 'fee_%' OR lower(al.action) LIKE 'fine_%' OR lower(al.entity_type) LIKE 'fee_%' OR lower(al.entity_type) = 'fine_penalty_policies')`;
    case "attendance":
      return sql`(lower(al.action) LIKE 'attendance_%' OR lower(al.entity_type) LIKE 'attendance_%')`;
    case "imports":
      return sql`(lower(al.action) LIKE 'import_job.%' OR lower(al.entity_type) LIKE 'bulk_import_%')`;
    case "public":
      return sql`(lower(al.action) LIKE 'public.%' OR lower(al.entity_type) = 'admission_enquiries')`;
    case "other":
      return sql`true`;
  }
}

function outcomeSqlCondition(outcome: AuditOutcome) {
  const failRegex = "(failed|rejected|blocked|denied|error|invalid)";
  const successRegex =
    "(succeeded|created|updated|deleted|registered|provisioned|replaced|approved|completed|revoked|changed|assigned|deactivated|validated|mapped|cancelled|retry_requested|uploaded|archived|activated|restored)";
  if (outcome === "failure") {
    return sql`lower(al.action) ~ ${failRegex}`;
  }
  if (outcome === "success") {
    return sql`(lower(al.action) !~ ${failRegex} AND lower(al.action) ~ ${successRegex})`;
  }
  return sql`(lower(al.action) !~ ${failRegex} AND lower(al.action) !~ ${successRegex})`;
}

const DEFERRED_CONFIG_GAPS: AdministrationOverview["deferredConfigGaps"] = [
  {
    key: "system_settings_table",
    title: "Dynamic Platform Settings Store",
    reason:
      "No approved system_settings table exists in the current schema. Runtime parameters (OTP TTL, session lifetime, rate limits) remain environment-managed rather than invented in DB tables.",
  },
  {
    key: "dlt_sms_gateway",
    title: "TRAI DLT SMS Gateway Configuration",
    reason:
      "Pending production SMS provider onboarding and DLT template registration (currently using isolated dev_simulator outside production).",
  },
  {
    key: "live_payments_gateway",
    title: "Razorpay Live Payment Credentials",
    reason:
      "Deferred to Phase 8 live onboarding. No live keys or payment webhooks are configured in local development.",
  },
  {
    key: "notification_dispatch_rules",
    title: "Notification & Email Templates",
    reason:
      "Scheduled for Phase 9 (Notifications and Reporting) using existing notifications and notification_delivery_logs tables.",
  },
];

function paginate(page: number, limit: number) {
  const safePage = Math.max(1, Math.floor(page));
  const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)));
  return { page: safePage, limit: safeLimit, offset: (safePage - 1) * safeLimit };
}

function assertTargetNotProtectedSuperAdmin(
  targetUserId: string,
  targetIsProtected: boolean,
  targetRoles: readonly UserRole[],
  actor: AuthSessionUser,
  allowSelf = false,
) {
  if (targetIsProtected) {
    throw new AdministrationDomainError(
      "FORBIDDEN",
      "Protected Super Admin accounts cannot be modified, suspended, deactivated, or revoked through administration controls.",
    );
  }
  if (targetRoles.includes("super_admin") && targetUserId !== actor.userId) {
    throw new AdministrationDomainError(
      "FORBIDDEN",
      "Another Super Admin account cannot be silently modified or revoked through administration controls.",
    );
  }
  if (!allowSelf && targetUserId === actor.userId) {
    throw new AdministrationDomainError(
      "FORBIDDEN",
      "You cannot suspend, deactivate, or revoke your own active Super Admin session from this control.",
    );
  }
}

export function createDrizzleAdministrationRepository(rawDb: unknown): AdministrationRepository {
  const db = rawDb as DdrDatabase;

  return {
    async getOverview(runtime) {
      const res = await db.execute<{
        users_total: number;
        users_active: number;
        users_pending: number;
        users_suspended: number;
        users_deactivated: number;
        users_protected_sa: number;
        role_super_admin: number;
        role_principal: number;
        role_attendant: number;
        role_student: number;
        role_accountant: number;
        active_sessions: number;
        pending_devices: number;
        active_devices: number;
        revoked_devices: number;
        pending_mobile_changes: number;
        pending_workstations: number;
        active_workstations: number;
        colleges_total: number;
        colleges_published: number;
        audit_total: number;
        audit_24h: number;
        admin_actions_total: number;
        status_history_total: number;
      }>(sql`
        SELECT
          (SELECT count(*)::int FROM public.user_profiles) AS users_total,
          (SELECT count(*)::int FROM public.user_profiles WHERE account_status = 'active') AS users_active,
          (SELECT count(*)::int FROM public.user_profiles WHERE account_status = 'pending') AS users_pending,
          (SELECT count(*)::int FROM public.user_profiles WHERE account_status = 'suspended') AS users_suspended,
          (SELECT count(*)::int FROM public.user_profiles WHERE account_status = 'deactivated') AS users_deactivated,
          (SELECT count(*)::int FROM public.user_profiles WHERE is_protected_super_admin = true) AS users_protected_sa,
          (SELECT count(DISTINCT user_id)::int FROM public.user_role_assignments WHERE role = 'super_admin' AND is_active = true) AS role_super_admin,
          (SELECT count(DISTINCT user_id)::int FROM public.user_role_assignments WHERE role = 'principal' AND is_active = true) AS role_principal,
          (SELECT count(DISTINCT user_id)::int FROM public.user_role_assignments WHERE role::text = 'attendant' AND is_active = true) AS role_attendant,
          (SELECT count(DISTINCT user_id)::int FROM public.user_role_assignments WHERE role = 'student' AND is_active = true) AS role_student,
          (SELECT count(DISTINCT user_id)::int FROM public.user_role_assignments WHERE role = 'accountant' AND is_active = true) AS role_accountant,
          (SELECT count(*)::int FROM public.auth_sessions WHERE revoked_at IS NULL AND expires_at > now()) AS active_sessions,
          (SELECT count(*)::int FROM public.device_registrations WHERE status = 'pending_approval') AS pending_devices,
          (SELECT count(*)::int FROM public.device_registrations WHERE status = 'active') AS active_devices,
          (SELECT count(*)::int FROM public.device_registrations WHERE status = 'revoked') AS revoked_devices,
          (SELECT count(*)::int FROM public.mobile_number_change_requests WHERE status IN ('requested', 'approved')) AS pending_mobile_changes,
          (SELECT count(*)::int FROM public.accountant_workstations WHERE status = 'pending_approval' AND revoked_at IS NULL) AS pending_workstations,
          (SELECT count(*)::int FROM public.accountant_workstations WHERE status = 'active' AND revoked_at IS NULL) AS active_workstations,
          (SELECT count(*)::int FROM public.colleges) AS colleges_total,
          (SELECT count(*)::int FROM public.colleges WHERE is_published = true) AS colleges_published,
          (SELECT count(*)::int FROM public.audit_logs) AS audit_total,
          (SELECT count(*)::int FROM public.audit_logs WHERE created_at >= now() - interval '24 hours') AS audit_24h,
          (SELECT count(*)::int FROM public.admin_action_history) AS admin_actions_total,
          (SELECT count(*)::int FROM public.account_status_history) AS status_history_total
      `);

      const r = res.rows[0];
      if (!r) throw new Error("Administration overview query returned no row.");

      return {
        users: {
          total: Number(r.users_total ?? 0),
          active: Number(r.users_active ?? 0),
          pending: Number(r.users_pending ?? 0),
          suspended: Number(r.users_suspended ?? 0),
          deactivated: Number(r.users_deactivated ?? 0),
          protectedSuperAdmins: Number(r.users_protected_sa ?? 0),
        },
        roles: {
          super_admin: Number(r.role_super_admin ?? 0),
          principal: Number(r.role_principal ?? 0),
          accountant: Number(r.role_accountant ?? 0),
          attendant: Number(r.role_attendant ?? 0),
          student: Number(r.role_student ?? 0),
        },
        security: {
          activeSessions: Number(r.active_sessions ?? 0),
          pendingDevices: Number(r.pending_devices ?? 0),
          activeDevices: Number(r.active_devices ?? 0),
          revokedDevices: Number(r.revoked_devices ?? 0),
          pendingMobileChanges: Number(r.pending_mobile_changes ?? 0),
          pendingWorkstations: Number(r.pending_workstations ?? 0),
          activeWorkstations: Number(r.active_workstations ?? 0),
        },
        colleges: {
          total: Number(r.colleges_total ?? 0),
          published: Number(r.colleges_published ?? 0),
        },
        audit: {
          totalEvents: Number(r.audit_total ?? 0),
          eventsLast24h: Number(r.audit_24h ?? 0),
          adminActionsTotal: Number(r.admin_actions_total ?? 0),
          statusHistoryTotal: Number(r.status_history_total ?? 0),
        },
        runtime: {
          ...runtime,
          databaseMode: "centralized_postgresql",
          roleModelCount: 5,
          appendOnlyAuditEnabled: true,
        },
        deferredConfigGaps: DEFERRED_CONFIG_GAPS,
        generatedAtIso: new Date().toISOString(),
      };
    },

    async listUsers(query) {
      const { page, limit, offset } = paginate(query.page, query.limit);
      const conditions = [sql`true`];

      if (query.accountStatus) {
        conditions.push(sql`up.account_status = ${query.accountStatus}::public.account_status`);
      }
      if (query.search) {
        const pattern = `%${query.search.trim().toLowerCase()}%`;
        conditions.push(sql`(lower(up.full_name) LIKE ${pattern} OR lower(coalesce(up.email, '')) LIKE ${pattern})`);
      }
      if (query.role) {
        conditions.push(
          sql`EXISTS (SELECT 1 FROM public.user_role_assignments ura WHERE ura.user_id = up.id AND ura.role = ${query.role}::public.user_role AND ura.is_active = true)`,
        );
      }
      if (query.collegeSlug) {
        conditions.push(
          sql`EXISTS (SELECT 1 FROM public.user_college_assignments uca INNER JOIN public.colleges c ON c.id = uca.college_id WHERE uca.user_id = up.id AND uca.is_active = true AND c.slug = ${query.collegeSlug}::public.college_slug)`,
        );
      }

      const whereSql = sql.join(conditions, sql` AND `);

      const countRes = await db.execute<{ total: number }>(
        sql`SELECT count(*)::int AS total FROM public.user_profiles up WHERE ${whereSql}`,
      );
      const total = Number(countRes.rows[0]?.total ?? 0);

      const rowsRes = await db.execute<{
        id: string;
        full_name: string;
        email: string | null;
        primary_mobile: string | null;
        account_status: AccountStatus;
        is_protected_super_admin: boolean;
        activated_at: string | Date | null;
        deactivated_at: string | Date | null;
        created_at: string | Date;
        active_sessions_count: number;
        pending_devices_count: number;
      }>(sql`
        SELECT
          up.id,
          up.full_name,
          up.email,
          up.primary_mobile,
          up.account_status,
          up.is_protected_super_admin,
          up.activated_at,
          up.deactivated_at,
          up.created_at,
          (SELECT count(*)::int FROM public.auth_sessions s WHERE s.user_id = up.id AND s.revoked_at IS NULL AND s.expires_at > now()) AS active_sessions_count,
          (SELECT count(*)::int FROM public.device_registrations d WHERE d.user_id = up.id AND d.status = 'pending_approval') AS pending_devices_count
        FROM public.user_profiles up
        WHERE ${whereSql}
        ORDER BY up.created_at DESC, up.full_name ASC
        LIMIT ${limit} OFFSET ${offset}
      `);

      const userIds = rowsRes.rows.map((r) => r.id);
      const rolesMap = new Map<string, UserRole[]>();
      const collegesMap = new Map<string, CollegeSlug[]>();

      if (userIds.length > 0) {
        const [roleRows, collegeRows] = await Promise.all([
          db
            .select({ userId: userRoleAssignments.userId, role: userRoleAssignments.role })
            .from(userRoleAssignments)
            .where(and(inArray(userRoleAssignments.userId, userIds), eq(userRoleAssignments.isActive, true))),
          db
            .select({ userId: userCollegeAssignments.userId, slug: colleges.slug })
            .from(userCollegeAssignments)
            .innerJoin(colleges, eq(userCollegeAssignments.collegeId, colleges.id))
            .where(and(inArray(userCollegeAssignments.userId, userIds), eq(userCollegeAssignments.isActive, true)))
            .orderBy(asc(colleges.slug)),
        ]);

        for (const rr of roleRows) {
          const list = rolesMap.get(rr.userId) ?? [];
          list.push(rr.role);
          rolesMap.set(rr.userId, list);
        }
        for (const cr of collegeRows) {
          const list = collegesMap.get(cr.userId) ?? [];
          list.push(cr.slug);
          collegesMap.set(cr.userId, list);
        }
      }

      const items: AdminUserSummary[] = rowsRes.rows.map((r) => ({
        id: r.id,
        fullName: r.full_name,
        maskedEmail: maskEmail(r.email),
        maskedMobile: maskMobile(r.primary_mobile),
        accountStatus: r.account_status,
        isProtectedSuperAdmin: Boolean(r.is_protected_super_admin),
        roles: rolesMap.get(r.id) ?? [],
        colleges: collegesMap.get(r.id) ?? [],
        activeSessionsCount: Number(r.active_sessions_count ?? 0),
        pendingDevicesCount: Number(r.pending_devices_count ?? 0),
        activatedAtIso: r.activated_at ? new Date(r.activated_at).toISOString() : null,
        deactivatedAtIso: r.deactivated_at ? new Date(r.deactivated_at).toISOString() : null,
        createdAtIso: new Date(r.created_at).toISOString(),
      }));

      return { items, total, page, limit, hasMore: offset + items.length < total };
    },

    async getUserDetail(userId) {
      const [profile] = await db
        .select()
        .from(userProfiles)
        .where(eq(userProfiles.id, userId))
        .limit(1);
      if (!profile) {
        throw new AdministrationDomainError("NOT_FOUND", "User account not found.");
      }

      const [roleRows, collegeRows, sessionRows, deviceRows, historyRows] = await Promise.all([
        db
          .select({ role: userRoleAssignments.role })
          .from(userRoleAssignments)
          .where(and(eq(userRoleAssignments.userId, userId), eq(userRoleAssignments.isActive, true))),
        db
          .select({ slug: colleges.slug })
          .from(userCollegeAssignments)
          .innerJoin(colleges, eq(userCollegeAssignments.collegeId, colleges.id))
          .where(and(eq(userCollegeAssignments.userId, userId), eq(userCollegeAssignments.isActive, true)))
          .orderBy(asc(colleges.slug)),
        db
          .select({
            id: authSessions.id,
            roleSnapshot: authSessions.roleSnapshot,
            workstationVerified: authSessions.workstationVerified,
            lastSeenAt: authSessions.lastSeenAt,
            expiresAt: authSessions.expiresAt,
            createdAt: authSessions.createdAt,
          })
          .from(authSessions)
          .where(
            and(
              eq(authSessions.userId, userId),
              isNull(authSessions.revokedAt),
              sql`${authSessions.expiresAt} > now()`,
            ),
          )
          .orderBy(desc(authSessions.lastSeenAt))
          .limit(20),
        db
          .select({
            id: deviceRegistrations.id,
            deviceLabel: deviceRegistrations.deviceLabel,
            platform: deviceRegistrations.platform,
            status: deviceRegistrations.status,
            lastSeenAt: deviceRegistrations.lastSeenAt,
            revokedAt: deviceRegistrations.revokedAt,
            createdAt: deviceRegistrations.createdAt,
          })
          .from(deviceRegistrations)
          .where(eq(deviceRegistrations.userId, userId))
          .orderBy(desc(deviceRegistrations.createdAt))
          .limit(20),
        db.execute<{
          id: string;
          previous_status: AccountStatus | null;
          new_status: AccountStatus;
          reason: string;
          changed_by_name: string | null;
          changed_at: string | Date;
        }>(sql`
          SELECT h.id, h.previous_status, h.new_status, h.reason, cb.full_name AS changed_by_name, h.changed_at
          FROM public.account_status_history h
          LEFT JOIN public.user_profiles cb ON cb.id = h.changed_by_user_id
          WHERE h.user_id = ${userId}::uuid
          ORDER BY h.changed_at DESC
          LIMIT 25
        `),
      ]);

      return {
        id: profile.id,
        fullName: profile.fullName,
        maskedEmail: maskEmail(profile.email),
        maskedMobile: maskMobile(profile.primaryMobile),
        accountStatus: profile.accountStatus,
        isProtectedSuperAdmin: profile.isProtectedSuperAdmin,
        roles: roleRows.map((r) => r.role),
        colleges: collegeRows.map((c) => c.slug),
        activeSessionsCount: sessionRows.length,
        pendingDevicesCount: deviceRows.filter((d) => d.status === "pending_approval").length,
        activatedAtIso: profile.activatedAt ? profile.activatedAt.toISOString() : null,
        deactivatedAtIso: profile.deactivatedAt ? profile.deactivatedAt.toISOString() : null,
        createdAtIso: profile.createdAt.toISOString(),
        activeSessions: sessionRows.map((s) => ({
          id: s.id,
          roleSnapshot: s.roleSnapshot,
          workstationVerified: s.workstationVerified,
          lastSeenAtIso: s.lastSeenAt.toISOString(),
          expiresAtIso: s.expiresAt.toISOString(),
          createdAtIso: s.createdAt.toISOString(),
        })),
        devices: deviceRows.map((d) => ({
          id: d.id,
          deviceLabel: d.deviceLabel,
          platform: d.platform,
          status: d.status,
          lastSeenAtIso: d.lastSeenAt ? d.lastSeenAt.toISOString() : null,
          revokedAtIso: d.revokedAt ? d.revokedAt.toISOString() : null,
          createdAtIso: d.createdAt.toISOString(),
        })),
        statusHistory: historyRows.rows.map((h) => ({
          id: h.id,
          previousStatus: h.previous_status,
          newStatus: h.new_status,
          reason: h.reason,
          changedByName: h.changed_by_name,
          changedAtIso: new Date(h.changed_at).toISOString(),
        })),
      };
    },

    async updateUserStatus(targetUserId, input, actor, meta) {
      return db.transaction(async (tx) => {
        const [target] = await tx
          .select()
          .from(userProfiles)
          .where(eq(userProfiles.id, targetUserId))
          .limit(1);
        if (!target) {
          throw new AdministrationDomainError("NOT_FOUND", "User account not found.");
        }

        const roleRows = await tx
          .select({ role: userRoleAssignments.role })
          .from(userRoleAssignments)
          .where(and(eq(userRoleAssignments.userId, targetUserId), eq(userRoleAssignments.isActive, true)));
        const targetRoles = roleRows.map((r) => r.role);

        assertTargetNotProtectedSuperAdmin(targetUserId, target.isProtectedSuperAdmin, targetRoles, actor);

        if (target.accountStatus === input.status) {
          throw new AdministrationDomainError("CONFLICT", `Account is already ${input.status}.`);
        }

        const now = new Date();
        await tx
          .update(userProfiles)
          .set({
            accountStatus: input.status,
            ...(input.status === "active" ? { activatedAt: now, deactivatedAt: null } : {}),
            ...(input.status === "deactivated" ? { deactivatedAt: now } : {}),
          })
          .where(eq(userProfiles.id, targetUserId));

        let revokedSessions = 0;
        if (input.status === "suspended" || input.status === "deactivated") {
          const revoked = await tx
            .update(authSessions)
            .set({
              revokedAt: now,
              revokedByUserId: actor.userId,
              revokeReason: `Account ${input.status}: ${input.reason}`,
            })
            .where(and(eq(authSessions.userId, targetUserId), isNull(authSessions.revokedAt)))
            .returning({ id: authSessions.id });
          revokedSessions = revoked.length;
        }

        await tx.insert(accountStatusHistory).values({
          userId: targetUserId,
          previousStatus: target.accountStatus,
          newStatus: input.status,
          reason: input.reason,
          changedByUserId: actor.userId,
        });

        await tx.insert(adminActionHistory).values({
          actorUserId: actor.userId,
          targetUserId,
          actionType: "admin.user.status_changed",
          reason: input.reason,
          requestId: meta.requestId,
          payload: { previousStatus: target.accountStatus, newStatus: input.status, revokedSessions },
        });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          action: "admin.user.status_changed",
          entityType: "user_profiles",
          entityId: targetUserId,
          previousState: { accountStatus: target.accountStatus },
          newState: { accountStatus: input.status, reason: input.reason, revokedSessions },
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ? meta.userAgent.slice(0, 300) : null,
        });

        return { userId: targetUserId, status: input.status, revokedSessions };
      });
    },

    async listSessions(query) {
      const { page, limit, offset } = paginate(query.page, query.limit);
      const conditions = [sql`true`];

      if (query.status === "active") {
        conditions.push(sql`s.revoked_at IS NULL AND s.expires_at > now()`);
      } else if (query.status === "revoked") {
        conditions.push(sql`s.revoked_at IS NOT NULL`);
      } else if (query.status === "expired") {
        conditions.push(sql`s.revoked_at IS NULL AND s.expires_at <= now()`);
      }

      if (query.role) {
        conditions.push(sql`s.role_snapshot = ${query.role}::public.user_role`);
      }
      if (query.userId) {
        conditions.push(sql`s.user_id = ${query.userId}::uuid`);
      }
      if (query.search) {
        const pattern = `%${query.search.trim().toLowerCase()}%`;
        conditions.push(sql`(lower(up.full_name) LIKE ${pattern} OR lower(coalesce(d.device_label, '')) LIKE ${pattern})`);
      }

      const whereSql = sql.join(conditions, sql` AND `);

      const countRes = await db.execute<{ total: number }>(sql`
        SELECT count(*)::int AS total
        FROM public.auth_sessions s
        INNER JOIN public.user_profiles up ON up.id = s.user_id
        LEFT JOIN public.device_registrations d ON d.id = s.device_registration_id
        WHERE ${whereSql}
      `);
      const total = Number(countRes.rows[0]?.total ?? 0);

      const rowsRes = await db.execute<{
        id: string;
        user_id: string;
        user_name: string;
        user_account_status: AccountStatus;
        is_protected_super_admin: boolean;
        role_snapshot: UserRole;
        workstation_verified: boolean;
        device_label: string | null;
        platform: string | null;
        derived_status: "active" | "revoked" | "expired";
        last_seen_at: string | Date;
        expires_at: string | Date;
        revoked_at: string | Date | null;
        revoke_reason: string | null;
        created_at: string | Date;
      }>(sql`
        SELECT
          s.id,
          s.user_id,
          up.full_name AS user_name,
          up.account_status AS user_account_status,
          up.is_protected_super_admin,
          s.role_snapshot,
          s.workstation_verified,
          d.device_label,
          d.platform,
          CASE
            WHEN s.revoked_at IS NOT NULL THEN 'revoked'
            WHEN s.expires_at <= now() THEN 'expired'
            ELSE 'active'
          END AS derived_status,
          s.last_seen_at,
          s.expires_at,
          s.revoked_at,
          s.revoke_reason,
          s.created_at
        FROM public.auth_sessions s
        INNER JOIN public.user_profiles up ON up.id = s.user_id
        LEFT JOIN public.device_registrations d ON d.id = s.device_registration_id
        WHERE ${whereSql}
        ORDER BY s.last_seen_at DESC
        LIMIT ${limit} OFFSET ${offset}
      `);

      const items: AdminSessionRecord[] = rowsRes.rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        userName: r.user_name,
        userAccountStatus: r.user_account_status,
        isProtectedSuperAdmin: Boolean(r.is_protected_super_admin),
        roleSnapshot: r.role_snapshot,
        workstationVerified: Boolean(r.workstation_verified),
        deviceLabel: r.device_label,
        platform: r.platform,
        status: r.derived_status,
        lastSeenAtIso: new Date(r.last_seen_at).toISOString(),
        expiresAtIso: new Date(r.expires_at).toISOString(),
        revokedAtIso: r.revoked_at ? new Date(r.revoked_at).toISOString() : null,
        revokeReason: r.revoke_reason,
        createdAtIso: new Date(r.created_at).toISOString(),
      }));

      return { items, total, page, limit, hasMore: offset + items.length < total };
    },

    async revokeSession(sessionId, reason, actor, meta) {
      return db.transaction(async (tx) => {
        const [session] = await tx
          .select({
            id: authSessions.id,
            userId: authSessions.userId,
            revokedAt: authSessions.revokedAt,
            roleSnapshot: authSessions.roleSnapshot,
          })
          .from(authSessions)
          .where(eq(authSessions.id, sessionId))
          .limit(1);
        if (!session) {
          throw new AdministrationDomainError("NOT_FOUND", "Session not found.");
        }
        if (session.revokedAt) {
          throw new AdministrationDomainError("CONFLICT", "Session is already revoked.");
        }

        const [target] = await tx
          .select({ isProtectedSuperAdmin: userProfiles.isProtectedSuperAdmin })
          .from(userProfiles)
          .where(eq(userProfiles.id, session.userId))
          .limit(1);
        const roleRows = await tx
          .select({ role: userRoleAssignments.role })
          .from(userRoleAssignments)
          .where(and(eq(userRoleAssignments.userId, session.userId), eq(userRoleAssignments.isActive, true)));

        assertTargetNotProtectedSuperAdmin(
          session.userId,
          Boolean(target?.isProtectedSuperAdmin),
          roleRows.map((r) => r.role),
          actor,
        );

        await tx
          .update(authSessions)
          .set({
            revokedAt: new Date(),
            revokedByUserId: actor.userId,
            revokeReason: reason,
          })
          .where(eq(authSessions.id, sessionId));

        await tx.insert(adminActionHistory).values({
          actorUserId: actor.userId,
          targetUserId: session.userId,
          actionType: "admin.session.revoked",
          reason,
          requestId: meta.requestId,
          payload: { sessionId, roleSnapshot: session.roleSnapshot },
        });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          action: "admin.session.revoked",
          entityType: "auth_sessions",
          entityId: sessionId,
          previousState: { revoked: false },
          newState: { revoked: true, reason, targetUserId: session.userId },
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ? meta.userAgent.slice(0, 300) : null,
        });

        return { sessionId, userId: session.userId };
      });
    },

    async revokeAllUserSessions(targetUserId, reason, actor, meta) {
      return db.transaction(async (tx) => {
        const [target] = await tx
          .select({ id: userProfiles.id, isProtectedSuperAdmin: userProfiles.isProtectedSuperAdmin })
          .from(userProfiles)
          .where(eq(userProfiles.id, targetUserId))
          .limit(1);
        if (!target) {
          throw new AdministrationDomainError("NOT_FOUND", "User account not found.");
        }
        const roleRows = await tx
          .select({ role: userRoleAssignments.role })
          .from(userRoleAssignments)
          .where(and(eq(userRoleAssignments.userId, targetUserId), eq(userRoleAssignments.isActive, true)));

        assertTargetNotProtectedSuperAdmin(
          targetUserId,
          target.isProtectedSuperAdmin,
          roleRows.map((r) => r.role),
          actor,
        );

        const updated = await tx
          .update(authSessions)
          .set({
            revokedAt: new Date(),
            revokedByUserId: actor.userId,
            revokeReason: reason,
          })
          .where(and(eq(authSessions.userId, targetUserId), isNull(authSessions.revokedAt)))
          .returning({ id: authSessions.id });

        await tx.insert(adminActionHistory).values({
          actorUserId: actor.userId,
          targetUserId,
          actionType: "admin.session.revoked_all",
          reason,
          requestId: meta.requestId,
          payload: { revokedSessions: updated.length },
        });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          action: "admin.session.revoked_all",
          entityType: "user_profiles",
          entityId: targetUserId,
          newState: { revokedSessions: updated.length, reason },
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ? meta.userAgent.slice(0, 300) : null,
        });

        return { userId: targetUserId, revokedSessions: updated.length };
      });
    },

    async listDevices(query) {
      const { page, limit, offset } = paginate(query.page, query.limit);
      const conditions = [sql`true`];

      if (query.status !== "all") {
        conditions.push(sql`d.status = ${query.status}::public.device_status`);
      }
      if (query.role) {
        conditions.push(
          sql`EXISTS (SELECT 1 FROM public.user_role_assignments ura WHERE ura.user_id = d.user_id AND ura.role = ${query.role}::public.user_role AND ura.is_active = true)`,
        );
      }
      if (query.search) {
        const pattern = `%${query.search.trim().toLowerCase()}%`;
        conditions.push(
          sql`(lower(up.full_name) LIKE ${pattern} OR lower(coalesce(d.device_label, '')) LIKE ${pattern} OR lower(coalesce(d.platform, '')) LIKE ${pattern})`,
        );
      }

      const whereSql = sql.join(conditions, sql` AND `);

      const countRes = await db.execute<{ total: number }>(sql`
        SELECT count(*)::int AS total
        FROM public.device_registrations d
        INNER JOIN public.user_profiles up ON up.id = d.user_id
        WHERE ${whereSql}
      `);
      const total = Number(countRes.rows[0]?.total ?? 0);

      const rowsRes = await db.execute<{
        id: string;
        user_id: string;
        user_name: string;
        is_protected_super_admin: boolean;
        device_label: string | null;
        platform: string | null;
        status: "active" | "pending_approval" | "revoked";
        approved_by_name: string | null;
        last_seen_at: string | Date | null;
        revoked_at: string | Date | null;
        created_at: string | Date;
      }>(sql`
        SELECT
          d.id,
          d.user_id,
          up.full_name AS user_name,
          up.is_protected_super_admin,
          d.device_label,
          d.platform,
          d.status,
          ap.full_name AS approved_by_name,
          d.last_seen_at,
          d.revoked_at,
          d.created_at
        FROM public.device_registrations d
        INNER JOIN public.user_profiles up ON up.id = d.user_id
        LEFT JOIN public.user_profiles ap ON ap.id = d.approved_by_user_id
        WHERE ${whereSql}
        ORDER BY
          CASE d.status WHEN 'pending_approval' THEN 0 WHEN 'active' THEN 1 ELSE 2 END,
          d.created_at DESC
        LIMIT ${limit} OFFSET ${offset}
      `);

      const userIds = Array.from(new Set(rowsRes.rows.map((r) => r.user_id)));
      const rolesMap = new Map<string, UserRole[]>();
      if (userIds.length > 0) {
        const roleRows = await db
          .select({ userId: userRoleAssignments.userId, role: userRoleAssignments.role })
          .from(userRoleAssignments)
          .where(and(inArray(userRoleAssignments.userId, userIds), eq(userRoleAssignments.isActive, true)));
        for (const rr of roleRows) {
          const list = rolesMap.get(rr.userId) ?? [];
          list.push(rr.role);
          rolesMap.set(rr.userId, list);
        }
      }

      const items: AdminDeviceRecord[] = rowsRes.rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        userName: r.user_name,
        isProtectedSuperAdmin: Boolean(r.is_protected_super_admin),
        roles: rolesMap.get(r.user_id) ?? [],
        deviceLabel: r.device_label,
        platform: r.platform,
        status: r.status,
        approvedByName: r.approved_by_name,
        lastSeenAtIso: r.last_seen_at ? new Date(r.last_seen_at).toISOString() : null,
        revokedAtIso: r.revoked_at ? new Date(r.revoked_at).toISOString() : null,
        createdAtIso: new Date(r.created_at).toISOString(),
      }));

      return { items, total, page, limit, hasMore: offset + items.length < total };
    },

    async updateDeviceStatus(deviceId, input, actor, meta) {
      return db.transaction(async (tx) => {
        const [device] = await tx
          .select()
          .from(deviceRegistrations)
          .where(eq(deviceRegistrations.id, deviceId))
          .limit(1);
        if (!device) {
          throw new AdministrationDomainError("NOT_FOUND", "Device registration not found.");
        }

        const [target] = await tx
          .select({ isProtectedSuperAdmin: userProfiles.isProtectedSuperAdmin })
          .from(userProfiles)
          .where(eq(userProfiles.id, device.userId))
          .limit(1);
        const roleRows = await tx
          .select({ role: userRoleAssignments.role })
          .from(userRoleAssignments)
          .where(and(eq(userRoleAssignments.userId, device.userId), eq(userRoleAssignments.isActive, true)));

        assertTargetNotProtectedSuperAdmin(
          device.userId,
          Boolean(target?.isProtectedSuperAdmin),
          roleRows.map((r) => r.role),
          actor,
        );

        const nextStatus: "active" | "revoked" = input.decision === "approve" ? "active" : "revoked";
        if (device.status === nextStatus) {
          throw new AdministrationDomainError("CONFLICT", `Device is already ${nextStatus}.`);
        }

        const now = new Date();
        await tx
          .update(deviceRegistrations)
          .set({
            status: nextStatus,
            approvedByUserId: input.decision === "approve" ? actor.userId : device.approvedByUserId,
            revokedAt: input.decision === "revoke" ? now : null,
          })
          .where(eq(deviceRegistrations.id, deviceId));

        let revokedSessions = 0;
        if (input.decision === "revoke") {
          const revoked = await tx
            .update(authSessions)
            .set({
              revokedAt: now,
              revokedByUserId: actor.userId,
              revokeReason: `Device revoked: ${input.reason}`,
            })
            .where(and(eq(authSessions.deviceRegistrationId, deviceId), isNull(authSessions.revokedAt)))
            .returning({ id: authSessions.id });
          revokedSessions = revoked.length;
        }

        const action = input.decision === "approve" ? "admin.device.approved" : "admin.device.revoked";

        await tx.insert(adminActionHistory).values({
          actorUserId: actor.userId,
          targetUserId: device.userId,
          actionType: action,
          reason: input.reason,
          requestId: meta.requestId,
          payload: { deviceId, platform: device.platform, previousStatus: device.status, newStatus: nextStatus, revokedSessions },
        });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          action,
          entityType: "device_registrations",
          entityId: deviceId,
          previousState: { status: device.status },
          newState: { status: nextStatus, reason: input.reason, revokedSessions },
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ? meta.userAgent.slice(0, 300) : null,
        });

        return { deviceId, status: nextStatus, revokedSessions };
      });
    },

    async listMobileChangeRequests(query) {
      const { page, limit, offset } = paginate(query.page, query.limit);
      const conditions = [sql`true`];

      if (query.status !== "all") {
        conditions.push(sql`m.status = ${query.status}::public.mobile_change_status`);
      }
      if (query.userId) {
        conditions.push(sql`m.user_id = ${query.userId}::uuid`);
      }
      if (query.search) {
        const pattern = `%${query.search.trim().toLowerCase()}%`;
        conditions.push(sql`(lower(up.full_name) LIKE ${pattern} OR lower(m.reason) LIKE ${pattern})`);
      }

      const whereSql = sql.join(conditions, sql` AND `);

      const countRes = await db.execute<{ total: number }>(sql`
        SELECT count(*)::int AS total
        FROM public.mobile_number_change_requests m
        INNER JOIN public.user_profiles up ON up.id = m.user_id
        WHERE ${whereSql}
      `);
      const total = Number(countRes.rows[0]?.total ?? 0);

      const rowsRes = await db.execute<{
        id: string;
        user_id: string;
        user_name: string;
        is_protected_super_admin: boolean;
        old_mobile_e164: string;
        new_mobile_e164: string;
        status: "requested" | "approved" | "rejected" | "completed";
        reason: string;
        requested_by_name: string | null;
        approved_by_name: string | null;
        completed_at: string | Date | null;
        created_at: string | Date;
      }>(sql`
        SELECT
          m.id,
          m.user_id,
          up.full_name AS user_name,
          up.is_protected_super_admin,
          m.old_mobile_e164,
          m.new_mobile_e164,
          m.status,
          m.reason,
          rq.full_name AS requested_by_name,
          ap.full_name AS approved_by_name,
          m.completed_at,
          m.created_at
        FROM public.mobile_number_change_requests m
        INNER JOIN public.user_profiles up ON up.id = m.user_id
        LEFT JOIN public.user_profiles rq ON rq.id = m.requested_by_user_id
        LEFT JOIN public.user_profiles ap ON ap.id = m.approved_by_user_id
        WHERE ${whereSql}
        ORDER BY
          CASE m.status WHEN 'requested' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,
          m.created_at DESC
        LIMIT ${limit} OFFSET ${offset}
      `);

      const userIds = Array.from(new Set(rowsRes.rows.map((r) => r.user_id)));
      const rolesMap = new Map<string, UserRole[]>();
      if (userIds.length > 0) {
        const roleRows = await db
          .select({ userId: userRoleAssignments.userId, role: userRoleAssignments.role })
          .from(userRoleAssignments)
          .where(and(inArray(userRoleAssignments.userId, userIds), eq(userRoleAssignments.isActive, true)));
        for (const rr of roleRows) {
          const list = rolesMap.get(rr.userId) ?? [];
          list.push(rr.role);
          rolesMap.set(rr.userId, list);
        }
      }

      const items: AdminMobileChangeRecord[] = rowsRes.rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        userName: r.user_name,
        isProtectedSuperAdmin: Boolean(r.is_protected_super_admin),
        roles: rolesMap.get(r.user_id) ?? [],
        maskedOldMobile: maskMobile(r.old_mobile_e164) ?? "••••",
        maskedNewMobile: maskMobile(r.new_mobile_e164) ?? "••••",
        status: r.status,
        reason: r.reason,
        requestedByName: r.requested_by_name,
        approvedByName: r.approved_by_name,
        completedAtIso: r.completed_at ? new Date(r.completed_at).toISOString() : null,
        createdAtIso: new Date(r.created_at).toISOString(),
      }));

      return { items, total, page, limit, hasMore: offset + items.length < total };
    },

    async processMobileChangeRequest(requestId, input, actor, meta) {
      return db.transaction(async (tx) => {
        const [reqRow] = await tx
          .select()
          .from(mobileNumberChangeRequests)
          .where(eq(mobileNumberChangeRequests.id, requestId))
          .limit(1);
        if (!reqRow) {
          throw new AdministrationDomainError("NOT_FOUND", "Mobile change request not found.");
        }
        if (reqRow.status === "completed" || reqRow.status === "rejected") {
          throw new AdministrationDomainError("CONFLICT", `Request is already ${reqRow.status}.`);
        }

        const [target] = await tx
          .select({ isProtectedSuperAdmin: userProfiles.isProtectedSuperAdmin })
          .from(userProfiles)
          .where(eq(userProfiles.id, reqRow.userId))
          .limit(1);
        const roleRows = await tx
          .select({ role: userRoleAssignments.role })
          .from(userRoleAssignments)
          .where(and(eq(userRoleAssignments.userId, reqRow.userId), eq(userRoleAssignments.isActive, true)));

        assertTargetNotProtectedSuperAdmin(
          reqRow.userId,
          Boolean(target?.isProtectedSuperAdmin),
          roleRows.map((r) => r.role),
          actor,
        );

        let revokedSessions = 0;
        const now = new Date();
        let nextStatus: "approved" | "rejected" | "completed" = "approved";

        if (input.decision === "approve") {
          if (reqRow.status !== "requested") {
            throw new AdministrationDomainError("CONFLICT", "Only requested items can be approved.");
          }
          nextStatus = "approved";
          await tx
            .update(mobileNumberChangeRequests)
            .set({ status: "approved", approvedByUserId: actor.userId })
            .where(eq(mobileNumberChangeRequests.id, requestId));
        } else if (input.decision === "reject") {
          nextStatus = "rejected";
          await tx
            .update(mobileNumberChangeRequests)
            .set({ status: "rejected", approvedByUserId: actor.userId })
            .where(eq(mobileNumberChangeRequests.id, requestId));
        } else {
          // complete: swap mobile number atomically and revoke all active sessions
          nextStatus = "completed";
          await tx
            .update(userProfiles)
            .set({ primaryMobile: reqRow.newMobileE164 })
            .where(eq(userProfiles.id, reqRow.userId));
          await tx
            .update(userMobileNumbers)
            .set({ isPrimary: false })
            .where(eq(userMobileNumbers.userId, reqRow.userId));
          await tx
            .insert(userMobileNumbers)
            .values({
              userId: reqRow.userId,
              mobileE164: reqRow.newMobileE164,
              isPrimary: true,
              isVerified: true,
              verifiedAt: now,
            })
            .onConflictDoUpdate({
              target: userMobileNumbers.mobileE164,
              set: { isPrimary: true, isVerified: true, verifiedAt: now },
            });
          await tx
            .update(mobileNumberChangeRequests)
            .set({ status: "completed", approvedByUserId: actor.userId, completedAt: now })
            .where(eq(mobileNumberChangeRequests.id, requestId));
          const revoked = await tx
            .update(authSessions)
            .set({
              revokedAt: now,
              revokedByUserId: actor.userId,
              revokeReason: `Mobile number changed: ${input.reason}`,
            })
            .where(and(eq(authSessions.userId, reqRow.userId), isNull(authSessions.revokedAt)))
            .returning({ id: authSessions.id });
          revokedSessions = revoked.length;
        }

        const action =
          nextStatus === "approved"
            ? "admin.mobile_change.approved"
            : nextStatus === "rejected"
              ? "admin.mobile_change.rejected"
              : "admin.mobile_change.completed";

        await tx.insert(adminActionHistory).values({
          actorUserId: actor.userId,
          targetUserId: reqRow.userId,
          actionType: action,
          reason: input.reason,
          requestId: meta.requestId,
          payload: {
            mobileChangeRequestId: requestId,
            previousMobile: maskMobile(reqRow.oldMobileE164),
            newMobile: maskMobile(reqRow.newMobileE164),
            revokedSessions,
          },
        });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          action,
          entityType: "mobile_number_change_requests",
          entityId: requestId,
          previousState: { status: reqRow.status, oldMobile: maskMobile(reqRow.oldMobileE164) },
          newState: {
            status: nextStatus,
            newMobile: maskMobile(reqRow.newMobileE164),
            reason: input.reason,
            revokedSessions,
          },
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ? meta.userAgent.slice(0, 300) : null,
        });

        return { requestId, status: nextStatus, revokedSessions };
      });
    },

    async listCollegeConfigs() {
      const res = await db.execute<{
        id: string;
        slug: CollegeSlug;
        code: string;
        name: string;
        short_name: string;
        affiliation_text: string | null;
        overview: string | null;
        established_year: number | null;
        is_published: boolean;
        departments_count: number;
        courses_count: number;
        updated_at: string | Date;
      }>(sql`
        SELECT
          c.id,
          c.slug,
          c.code,
          c.name,
          c.short_name,
          c.affiliation_text,
          c.overview,
          c.established_year,
          c.is_published,
          (SELECT count(*)::int FROM public.departments d WHERE d.college_id = c.id) AS departments_count,
          (SELECT count(*)::int FROM public.courses cr WHERE cr.college_id = c.id) AS courses_count,
          c.updated_at
        FROM public.colleges c
        ORDER BY c.slug ASC
      `);

      return res.rows.map((r) => ({
        id: r.id,
        slug: r.slug,
        code: r.code,
        name: r.name,
        shortName: r.short_name,
        affiliationText: r.affiliation_text,
        overview: r.overview,
        establishedYear: r.established_year,
        isPublished: Boolean(r.is_published),
        departmentsCount: Number(r.departments_count ?? 0),
        coursesCount: Number(r.courses_count ?? 0),
        updatedAtIso: new Date(r.updated_at).toISOString(),
      }));
    },

    async updateCollegeConfig(collegeSlug, input, actor, meta) {
      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(colleges)
          .where(eq(colleges.slug, collegeSlug))
          .limit(1);
        if (!existing) {
          throw new AdministrationDomainError("NOT_FOUND", "College not found.");
        }

        const updates: Partial<typeof colleges.$inferInsert> = {};
        if (input.name !== undefined) updates.name = input.name;
        if (input.shortName !== undefined) updates.shortName = input.shortName;
        if (input.affiliationText !== undefined) updates.affiliationText = input.affiliationText;
        if (input.overview !== undefined) updates.overview = input.overview;
        if (input.establishedYear !== undefined) updates.establishedYear = input.establishedYear;
        if (input.isPublished !== undefined) updates.isPublished = input.isPublished;

        if (Object.keys(updates).length === 0) {
          throw new AdministrationDomainError("VALIDATION_ERROR", "No configuration changes provided.");
        }

        const [updated] = await tx
          .update(colleges)
          .set(updates)
          .where(eq(colleges.id, existing.id))
          .returning();

        await tx.insert(adminActionHistory).values({
          actorUserId: actor.userId,
          collegeId: existing.id,
          actionType: "admin.college.config_updated",
          reason: `Updated college configuration for ${existing.shortName}`,
          requestId: meta.requestId,
          payload: { fields: Object.keys(updates), collegeSlug },
        });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: existing.id,
          action: "admin.college.config_updated",
          entityType: "colleges",
          entityId: existing.id,
          previousState: {
            name: existing.name,
            shortName: existing.shortName,
            affiliationText: existing.affiliationText,
            overview: existing.overview,
            establishedYear: existing.establishedYear,
            isPublished: existing.isPublished,
          },
          newState: updates as Record<string, unknown>,
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ? meta.userAgent.slice(0, 300) : null,
        });

        const countsRes = await tx.execute<{ departments_count: number; courses_count: number }>(sql`
          SELECT
            (SELECT count(*)::int FROM public.departments d WHERE d.college_id = ${existing.id}::uuid) AS departments_count,
            (SELECT count(*)::int FROM public.courses cr WHERE cr.college_id = ${existing.id}::uuid) AS courses_count
        `);
        const counts = countsRes.rows[0];

        return {
          id: updated!.id,
          slug: updated!.slug,
          code: updated!.code,
          name: updated!.name,
          shortName: updated!.shortName,
          affiliationText: updated!.affiliationText,
          overview: updated!.overview,
          establishedYear: updated!.establishedYear,
          isPublished: updated!.isPublished,
          departmentsCount: Number(counts?.departments_count ?? 0),
          coursesCount: Number(counts?.courses_count ?? 0),
          updatedAtIso: updated!.updatedAt.toISOString(),
        };
      });
    },

    // ========================================================================
    // Centralized Append-Only Audit History (Read-Only)
    // ========================================================================

    async getAuditOverview() {
      const summaryRes = await db.execute<{
        total_events: number;
        events_24h: number;
        failures_7d: number;
        distinct_actors_30d: number;
        admin_actions_total: number;
        status_history_total: number;
      }>(sql`
        SELECT
          (SELECT count(*)::int FROM public.audit_logs) AS total_events,
          (SELECT count(*)::int FROM public.audit_logs WHERE created_at >= now() - interval '24 hours') AS events_24h,
          (SELECT count(*)::int FROM public.audit_logs WHERE created_at >= now() - interval '7 days' AND lower(action) ~ '(failed|rejected|blocked|denied|error|invalid)') AS failures_7d,
          (SELECT count(DISTINCT actor_user_id)::int FROM public.audit_logs WHERE created_at >= now() - interval '30 days' AND actor_user_id IS NOT NULL) AS distinct_actors_30d,
          (SELECT count(*)::int FROM public.admin_action_history) AS admin_actions_total,
          (SELECT count(*)::int FROM public.account_status_history) AS status_history_total
      `);

      const groupsRes = await db.execute<{ action: string; entity_type: string; cnt: number }>(sql`
        SELECT action, entity_type, count(*)::int AS cnt
        FROM public.audit_logs
        GROUP BY action, entity_type
      `);

      const buckets = new Map<AuditModule, number>();
      for (const row of groupsRes.rows) {
        const mod = classifyAuditModule(row.action, row.entity_type);
        buckets.set(mod, (buckets.get(mod) ?? 0) + Number(row.cnt ?? 0));
      }

      const byModule = (Object.keys(AUDIT_MODULE_LABELS) as AuditModule[])
        .map((mod) => ({
          module: mod,
          label: AUDIT_MODULE_LABELS[mod],
          count: buckets.get(mod) ?? 0,
        }))
        .filter((item) => item.count > 0 || ["auth", "academic", "students", "faculty", "principal", "accountants", "workstations", "fees", "attendance", "imports", "administration"].includes(item.module));

      const s = summaryRes.rows[0];
      return {
        totalEvents: Number(s?.total_events ?? 0),
        eventsLast24h: Number(s?.events_24h ?? 0),
        failureEventsLast7d: Number(s?.failures_7d ?? 0),
        distinctActorsLast30d: Number(s?.distinct_actors_30d ?? 0),
        adminActionsTotal: Number(s?.admin_actions_total ?? 0),
        statusHistoryTotal: Number(s?.status_history_total ?? 0),
        byModule,
        generatedAtIso: new Date().toISOString(),
      };
    },

    async listAuditEvents(query, _viewerRole) {
      const { page, limit, offset } = paginate(query.page, query.limit);
      const conditions = [sql`true`];

      if (query.module && query.module !== "other") {
        conditions.push(moduleSqlCondition(query.module));
      }
      if (query.action) {
        conditions.push(sql`lower(al.action) LIKE ${`%${query.action.trim().toLowerCase()}%`}`);
      }
      if (query.entityType) {
        conditions.push(sql`lower(al.entity_type) = ${query.entityType.trim().toLowerCase()}`);
      }
      if (query.actorUserId) {
        conditions.push(sql`al.actor_user_id = ${query.actorUserId}::uuid`);
      }
      if (query.actorRole) {
        conditions.push(sql`al.actor_role = ${query.actorRole}::public.user_role`);
      }
      if (query.collegeSlug) {
        conditions.push(sql`c.slug = ${query.collegeSlug}::public.college_slug`);
      }
      if (query.outcome) {
        conditions.push(outcomeSqlCondition(query.outcome));
      }
      if (query.fromDate) {
        conditions.push(sql`al.created_at >= (${query.fromDate}::date)::timestamptz`);
      }
      if (query.toDate) {
        conditions.push(sql`al.created_at < ((${query.toDate}::date) + 1)::timestamptz`);
      }
      if (query.search) {
        const pattern = `%${query.search.trim().toLowerCase()}%`;
        conditions.push(
          sql`(lower(al.action) LIKE ${pattern} OR lower(al.entity_type) LIKE ${pattern} OR lower(coalesce(al.entity_id, '')) LIKE ${pattern} OR lower(coalesce(al.request_id, '')) LIKE ${pattern} OR lower(coalesce(up.full_name, '')) LIKE ${pattern})`,
        );
      }

      const whereSql = sql.join(conditions, sql` AND `);

      const countRes = await db.execute<{ total: number }>(sql`
        SELECT count(*)::int AS total
        FROM public.audit_logs al
        LEFT JOIN public.user_profiles up ON up.id = al.actor_user_id
        LEFT JOIN public.colleges c ON c.id = al.college_id
        WHERE ${whereSql}
      `);
      const total = Number(countRes.rows[0]?.total ?? 0);

      const rowsRes = await db.execute<{
        id: string;
        request_id: string | null;
        actor_user_id: string | null;
        actor_name: string | null;
        actor_role: UserRole | null;
        college_id: string | null;
        college_slug: CollegeSlug | null;
        college_name: string | null;
        action: string;
        entity_type: string;
        entity_id: string | null;
        has_previous_state: boolean;
        has_new_state: boolean;
        created_at: string | Date;
      }>(sql`
        SELECT
          al.id,
          al.request_id,
          al.actor_user_id,
          up.full_name AS actor_name,
          al.actor_role,
          al.college_id,
          c.slug AS college_slug,
          c.name AS college_name,
          al.action,
          al.entity_type,
          al.entity_id,
          (al.previous_state IS NOT NULL) AS has_previous_state,
          (al.new_state IS NOT NULL) AS has_new_state,
          al.created_at
        FROM public.audit_logs al
        LEFT JOIN public.user_profiles up ON up.id = al.actor_user_id
        LEFT JOIN public.colleges c ON c.id = al.college_id
        WHERE ${whereSql}
        ORDER BY al.created_at DESC
        LIMIT ${limit} OFFSET ${offset}
      `);

      const items: AuditEventSummary[] = rowsRes.rows.map((r) => ({
        id: r.id,
        requestId: r.request_id,
        actorUserId: r.actor_user_id,
        actorName: r.actor_name,
        actorRole: r.actor_role,
        collegeId: r.college_id,
        collegeSlug: r.college_slug,
        collegeName: r.college_name,
        module: classifyAuditModule(r.action, r.entity_type),
        action: r.action,
        outcome: classifyAuditOutcome(r.action),
        entityType: r.entity_type,
        entityId: r.entity_id,
        hasPreviousState: Boolean(r.has_previous_state),
        hasNewState: Boolean(r.has_new_state),
        createdAtIso: new Date(r.created_at).toISOString(),
      }));

      return { items, total, page, limit, hasMore: offset + items.length < total };
    },

    async getAuditEventDetail(id, viewerRole) {
      const res = await db.execute<{
        id: string;
        request_id: string | null;
        actor_user_id: string | null;
        actor_name: string | null;
        actor_role: UserRole | null;
        college_id: string | null;
        college_slug: CollegeSlug | null;
        college_name: string | null;
        action: string;
        entity_type: string;
        entity_id: string | null;
        previous_state: Record<string, unknown> | null;
        new_state: Record<string, unknown> | null;
        ip_address: string | null;
        user_agent: string | null;
        created_at: string | Date;
      }>(sql`
        SELECT
          al.id,
          al.request_id,
          al.actor_user_id,
          up.full_name AS actor_name,
          al.actor_role,
          al.college_id,
          c.slug AS college_slug,
          c.name AS college_name,
          al.action,
          al.entity_type,
          al.entity_id,
          al.previous_state,
          al.new_state,
          al.ip_address,
          al.user_agent,
          al.created_at
        FROM public.audit_logs al
        LEFT JOIN public.user_profiles up ON up.id = al.actor_user_id
        LEFT JOIN public.colleges c ON c.id = al.college_id
        WHERE al.id = ${id}::uuid
        LIMIT 1
      `);

      const r = res.rows[0];
      if (!r) {
        throw new AdministrationDomainError("NOT_FOUND", "Audit event not found.");
      }

      let relatedAdminActions: AuditEventDetail["relatedAdminActions"] = [];
      if (r.request_id) {
        const rel = await db.execute<{
          id: string;
          action_type: string;
          reason: string;
          actor_name: string | null;
          target_name: string | null;
          performed_at: string | Date;
        }>(sql`
          SELECT a.id, a.action_type, a.reason, act.full_name AS actor_name, tgt.full_name AS target_name, a.performed_at
          FROM public.admin_action_history a
          LEFT JOIN public.user_profiles act ON act.id = a.actor_user_id
          LEFT JOIN public.user_profiles tgt ON tgt.id = a.target_user_id
          WHERE a.request_id = ${r.request_id}
          ORDER BY a.performed_at DESC
          LIMIT 10
        `);
        relatedAdminActions = rel.rows.map((a) => ({
          id: a.id,
          actionType: a.action_type,
          reason: a.reason,
          actorName: a.actor_name,
          targetName: a.target_name,
          performedAtIso: new Date(a.performed_at).toISOString(),
        }));
      }

      return {
        id: r.id,
        requestId: r.request_id,
        actorUserId: r.actor_user_id,
        actorName: r.actor_name,
        actorRole: r.actor_role,
        collegeId: r.college_id,
        collegeSlug: r.college_slug,
        collegeName: r.college_name,
        module: classifyAuditModule(r.action, r.entity_type),
        action: r.action,
        outcome: classifyAuditOutcome(r.action),
        entityType: r.entity_type,
        entityId: r.entity_id,
        hasPreviousState: r.previous_state !== null,
        hasNewState: r.new_state !== null,
        previousState: redactAuditPayload(r.previous_state),
        newState: redactAuditPayload(r.new_state),
        ipAddress: viewerRole === "super_admin" ? r.ip_address : null,
        userAgent: viewerRole === "super_admin" ? r.user_agent : null,
        relatedAdminActions,
        createdAtIso: new Date(r.created_at).toISOString(),
      };
    },

    async listAdminActionHistory(query, _viewerRole) {
      const { page, limit, offset } = paginate(query.page, query.limit);
      const conditions = [sql`true`];

      if (query.actionType) {
        conditions.push(sql`lower(a.action_type) LIKE ${`%${query.actionType.trim().toLowerCase()}%`}`);
      }
      if (query.collegeSlug) {
        conditions.push(sql`c.slug = ${query.collegeSlug}::public.college_slug`);
      }
      if (query.fromDate) {
        conditions.push(sql`a.performed_at >= (${query.fromDate}::date)::timestamptz`);
      }
      if (query.toDate) {
        conditions.push(sql`a.performed_at < ((${query.toDate}::date) + 1)::timestamptz`);
      }
      if (query.search) {
        const pattern = `%${query.search.trim().toLowerCase()}%`;
        conditions.push(
          sql`(lower(a.action_type) LIKE ${pattern} OR lower(a.reason) LIKE ${pattern} OR lower(coalesce(act.full_name, '')) LIKE ${pattern} OR lower(coalesce(tgt.full_name, '')) LIKE ${pattern})`,
        );
      }

      const whereSql = sql.join(conditions, sql` AND `);

      const countRes = await db.execute<{ total: number }>(sql`
        SELECT count(*)::int AS total
        FROM public.admin_action_history a
        LEFT JOIN public.user_profiles act ON act.id = a.actor_user_id
        LEFT JOIN public.user_profiles tgt ON tgt.id = a.target_user_id
        LEFT JOIN public.colleges c ON c.id = a.college_id
        WHERE ${whereSql}
      `);
      const total = Number(countRes.rows[0]?.total ?? 0);

      const rowsRes = await db.execute<{
        id: string;
        actor_user_id: string | null;
        actor_name: string | null;
        target_user_id: string | null;
        target_name: string | null;
        college_slug: CollegeSlug | null;
        college_name: string | null;
        action_type: string;
        reason: string;
        request_id: string | null;
        payload: Record<string, unknown>;
        performed_at: string | Date;
      }>(sql`
        SELECT
          a.id,
          a.actor_user_id,
          act.full_name AS actor_name,
          a.target_user_id,
          tgt.full_name AS target_name,
          c.slug AS college_slug,
          c.name AS college_name,
          a.action_type,
          a.reason,
          a.request_id,
          a.payload,
          a.performed_at
        FROM public.admin_action_history a
        LEFT JOIN public.user_profiles act ON act.id = a.actor_user_id
        LEFT JOIN public.user_profiles tgt ON tgt.id = a.target_user_id
        LEFT JOIN public.colleges c ON c.id = a.college_id
        WHERE ${whereSql}
        ORDER BY a.performed_at DESC
        LIMIT ${limit} OFFSET ${offset}
      `);

      const items: AdminActionHistoryRecord[] = rowsRes.rows.map((r) => ({
        id: r.id,
        actorUserId: r.actor_user_id,
        actorName: r.actor_name,
        targetUserId: r.target_user_id,
        targetName: r.target_name,
        collegeSlug: r.college_slug,
        collegeName: r.college_name,
        actionType: r.action_type,
        reason: r.reason,
        requestId: r.request_id,
        payload: redactAuditPayload(r.payload) ?? {},
        performedAtIso: new Date(r.performed_at).toISOString(),
      }));

      return { items, total, page, limit, hasMore: offset + items.length < total };
    },

    async listAccountStatusHistory(query) {
      const { page, limit, offset } = paginate(query.page, query.limit);
      const conditions = [sql`true`];

      if (query.newStatus) {
        conditions.push(sql`h.new_status = ${query.newStatus}::public.account_status`);
      }
      if (query.fromDate) {
        conditions.push(sql`h.changed_at >= (${query.fromDate}::date)::timestamptz`);
      }
      if (query.toDate) {
        conditions.push(sql`h.changed_at < ((${query.toDate}::date) + 1)::timestamptz`);
      }
      if (query.search) {
        const pattern = `%${query.search.trim().toLowerCase()}%`;
        conditions.push(
          sql`(lower(u.full_name) LIKE ${pattern} OR lower(h.reason) LIKE ${pattern} OR lower(coalesce(cb.full_name, '')) LIKE ${pattern})`,
        );
      }

      const whereSql = sql.join(conditions, sql` AND `);

      const countRes = await db.execute<{ total: number }>(sql`
        SELECT count(*)::int AS total
        FROM public.account_status_history h
        INNER JOIN public.user_profiles u ON u.id = h.user_id
        LEFT JOIN public.user_profiles cb ON cb.id = h.changed_by_user_id
        WHERE ${whereSql}
      `);
      const total = Number(countRes.rows[0]?.total ?? 0);

      const rowsRes = await db.execute<{
        id: string;
        user_id: string;
        user_name: string;
        previous_status: AccountStatus | null;
        new_status: AccountStatus;
        reason: string;
        changed_by_user_id: string | null;
        changed_by_name: string | null;
        changed_at: string | Date;
      }>(sql`
        SELECT
          h.id,
          h.user_id,
          u.full_name AS user_name,
          h.previous_status,
          h.new_status,
          h.reason,
          h.changed_by_user_id,
          cb.full_name AS changed_by_name,
          h.changed_at
        FROM public.account_status_history h
        INNER JOIN public.user_profiles u ON u.id = h.user_id
        LEFT JOIN public.user_profiles cb ON cb.id = h.changed_by_user_id
        WHERE ${whereSql}
        ORDER BY h.changed_at DESC
        LIMIT ${limit} OFFSET ${offset}
      `);

      const items: AccountStatusHistoryRecord[] = rowsRes.rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        userName: r.user_name,
        previousStatus: r.previous_status,
        newStatus: r.new_status,
        reason: r.reason,
        changedByUserId: r.changed_by_user_id,
        changedByName: r.changed_by_name,
        changedAtIso: new Date(r.changed_at).toISOString(),
      }));

      return { items, total, page, limit, hasMore: offset + items.length < total };
    },
  };
}
