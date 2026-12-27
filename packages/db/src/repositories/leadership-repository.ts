import { and, desc, eq, isNull, sql } from "drizzle-orm";
import {
  normalizeIndianPhoneE164,
  type AccountStatus,
  type AuthSessionUser,
  type CollegeAccountantSlot,
  type CollegeSlug,
  type LeadershipAccountSummary,
  type LeadershipProvisionAccountantInput,
  type LeadershipProvisionPrincipalInput,
  type MobileChangeRequestInput,
  type PrincipalOverview,
  type UpdateLeadershipProfileInput,
  type UpdateLeadershipStatusInput,
  type WorkstationRecord,
} from "@ddr/contracts";
import type { DdrDatabase } from "../client.ts";
import {
  accountStatusHistory,
  accountantWorkstations,
  auditLogs,
  authSessions,
  colleges,
  mobileNumberChangeRequests,
  userCollegeAssignments,
  userMobileNumbers,
  userProfiles,
  userRoleAssignments,
} from "../schema/index.ts";
import type { RequestMeta } from "./auth-repository.ts";

export class LeadershipDomainError extends Error {
  readonly code: "NOT_FOUND" | "CONFLICT" | "FORBIDDEN" | "VALIDATION_ERROR";

  constructor(code: LeadershipDomainError["code"], message: string) {
    super(message);
    this.name = "LeadershipDomainError";
    this.code = code;
  }
}

export interface LeadershipRepository {
  getPrincipalOverview(): Promise<PrincipalOverview>;
  provisionPrincipal(
    input: LeadershipProvisionPrincipalInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<PrincipalOverview>;
  updatePrincipalProfile(
    userId: string,
    input: UpdateLeadershipProfileInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<PrincipalOverview>;
  updatePrincipalStatus(
    userId: string,
    input: UpdateLeadershipStatusInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<PrincipalOverview>;
  revokePrincipalSessions(
    userId: string,
    reason: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ revokedSessions: number }>;
  createLeadershipMobileChangeRequest(
    roleScope: "principal" | "accountant",
    userId: string,
    input: MobileChangeRequestInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ requestId: string; status: "requested" }>;
  completeLeadershipMobileChangeRequest(
    roleScope: "principal" | "accountant",
    userId: string,
    requestId: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ userId: string; revokedSessions: number }>;

  getAccountantsOverview(): Promise<CollegeAccountantSlot[]>;
  provisionAccountant(
    input: LeadershipProvisionAccountantInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<CollegeAccountantSlot[]>;
  updateAccountantProfile(
    userId: string,
    input: UpdateLeadershipProfileInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<CollegeAccountantSlot[]>;
  updateAccountantStatus(
    userId: string,
    input: UpdateLeadershipStatusInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<CollegeAccountantSlot[]>;
  revokeAccountantSessions(
    userId: string,
    reason: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ revokedSessions: number }>;
  registerPendingWorkstation(
    accountantUserId: string,
    input: { collegeSlug: CollegeSlug; label: string },
    fingerprintHash: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ workstationId: string; status: "pending_approval" }>;
  approveWorkstation(
    accountantUserId: string,
    workstationId: string,
    tokenHash: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ workstationId: string; status: "active" }>;
  revokeWorkstation(
    accountantUserId: string,
    workstationId: string,
    reason: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ workstationId: string; revokedSessions: number }>;
}

function maskMobile(phone: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\s+/g, "");
  if (digits.length < 4) return "****";
  return `${digits.slice(0, 3)}••••${digits.slice(-4)}`;
}

async function assertNotProtectedSuperAdmin(
  tx: Parameters<Parameters<DdrDatabase["transaction"]>[0]>[0] | DdrDatabase,
  userId: string,
) {
  const [u] = await tx
    .select({ id: userProfiles.id, isProtected: userProfiles.isProtectedSuperAdmin })
    .from(userProfiles)
    .where(eq(userProfiles.id, userId))
    .limit(1);
  if (!u) throw new LeadershipDomainError("NOT_FOUND", "User account not found.");
  if (u.isProtected) {
    throw new LeadershipDomainError("FORBIDDEN", "Protected Super Admin accounts cannot be modified here.");
  }
  const saRole = await tx
    .select({ id: userRoleAssignments.id })
    .from(userRoleAssignments)
    .where(
      and(
        eq(userRoleAssignments.userId, userId),
        eq(userRoleAssignments.role, "super_admin"),
        eq(userRoleAssignments.isActive, true),
      ),
    )
    .limit(1);
  if (saRole.length > 0) {
    throw new LeadershipDomainError("FORBIDDEN", "Super Admin accounts cannot be modified through Principal or Accountant workflows.");
  }
}

async function loadPrincipalOverview(db: DdrDatabase): Promise<PrincipalOverview> {
  const rows = await db.execute<{
    user_id: string;
    full_name: string;
    email: string | null;
    primary_mobile: string | null;
    account_status: AccountStatus;
    is_protected_super_admin: boolean;
    role_active: boolean;
    assigned_at: Date | string;
    revoked_at: Date | string | null;
    active_sessions: number;
  }>(sql`
    SELECT
      up.id AS user_id,
      up.full_name,
      up.email,
      up.primary_mobile,
      up.account_status,
      up.is_protected_super_admin,
      ura.is_active AS role_active,
      ura.assigned_at,
      ura.revoked_at,
      COALESCE(sc.cnt, 0)::int AS active_sessions
    FROM public.user_role_assignments ura
    INNER JOIN public.user_profiles up ON up.id = ura.user_id
    LEFT JOIN LATERAL (
      SELECT COUNT(*)::int AS cnt FROM public.auth_sessions s
      WHERE s.user_id = up.id AND s.revoked_at IS NULL AND s.expires_at > NOW()
    ) sc ON true
    WHERE ura.role = 'principal'::public.user_role
    ORDER BY ura.is_active DESC, ura.assigned_at DESC
  `);

  const mapped: LeadershipAccountSummary[] = rows.rows.map((r) => ({
    userId: r.user_id,
    fullName: r.full_name,
    email: r.email,
    primaryMobile: r.primary_mobile,
    maskedMobile: maskMobile(r.primary_mobile),
    accountStatus: r.account_status,
    isProtectedSuperAdmin: r.is_protected_super_admin,
    roleActive: r.role_active,
    assignedAtIso: new Date(r.assigned_at).toISOString(),
    revokedAtIso: r.revoked_at ? new Date(r.revoked_at).toISOString() : null,
    activeSessionsCount: Number(r.active_sessions),
    collegeSlug: null,
    collegeName: "All 3 Constituent Colleges",
  }));

  const current = mapped.find((m) => m.roleActive) ?? null;
  const userIds = mapped.map((m) => m.userId);

  const mobileReqs =
    userIds.length > 0
      ? await db
          .select()
          .from(mobileNumberChangeRequests)
          .where(sql`${mobileNumberChangeRequests.userId} = ANY(${sql.raw(`ARRAY[${userIds.map((id) => `'${id}'::uuid`).join(",")}]`)})`)
          .orderBy(desc(mobileNumberChangeRequests.createdAt))
          .limit(20)
      : [];

  const auditRows = await db
    .select({
      id: auditLogs.id,
      action: auditLogs.action,
      entityType: auditLogs.entityType,
      entityId: auditLogs.entityId,
      actorUserId: auditLogs.actorUserId,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .where(sql`${auditLogs.action} LIKE 'principal.%'`)
    .orderBy(desc(auditLogs.createdAt))
    .limit(50);

  return {
    current,
    history: mapped,
    mobileChangeRequests: mobileReqs.map((m) => ({
      id: m.id,
      userId: m.userId,
      oldMobileE164: m.oldMobileE164,
      newMobileE164: m.newMobileE164,
      status: m.status,
      reason: m.reason,
      createdAtIso: m.createdAt.toISOString(),
      completedAtIso: m.completedAt ? m.completedAt.toISOString() : null,
    })),
    auditHistory: auditRows.map((a) => ({
      id: a.id,
      action: a.action,
      entityType: a.entityType,
      entityId: a.entityId,
      actorUserId: a.actorUserId,
      createdAtIso: a.createdAt.toISOString(),
    })),
  };
}

async function loadAccountantsOverview(db: DdrDatabase): Promise<CollegeAccountantSlot[]> {
  const collegeRows = await db
    .select()
    .from(colleges)
    .orderBy(colleges.name);

  const accRows = await db.execute<{
    college_id: string;
    college_slug: CollegeSlug;
    college_name: string;
    user_id: string;
    full_name: string;
    email: string | null;
    primary_mobile: string | null;
    account_status: AccountStatus;
    is_protected_super_admin: boolean;
    role_active: boolean;
    college_active: boolean;
    assigned_at: Date | string;
    revoked_at: Date | string | null;
    active_sessions: number;
  }>(sql`
    SELECT
      col.id AS college_id,
      col.slug AS college_slug,
      col.name AS college_name,
      up.id AS user_id,
      up.full_name,
      up.email,
      up.primary_mobile,
      up.account_status,
      up.is_protected_super_admin,
      ura.is_active AS role_active,
      uca.is_active AS college_active,
      ura.assigned_at,
      ura.revoked_at,
      COALESCE(sc.cnt, 0)::int AS active_sessions
    FROM public.user_role_assignments ura
    INNER JOIN public.user_profiles up ON up.id = ura.user_id
    INNER JOIN public.user_college_assignments uca ON uca.user_id = up.id
    INNER JOIN public.colleges col ON col.id = uca.college_id
    LEFT JOIN LATERAL (
      SELECT COUNT(*)::int AS cnt FROM public.auth_sessions s
      WHERE s.user_id = up.id AND s.revoked_at IS NULL AND s.expires_at > NOW()
    ) sc ON true
    WHERE ura.role = 'accountant'::public.user_role
    ORDER BY (ura.is_active AND uca.is_active) DESC, ura.assigned_at DESC
  `);

  const wsRows = await db.execute<{
    id: string;
    user_id: string;
    college_id: string;
    college_slug: CollegeSlug;
    label: string;
    status: "active" | "pending_approval" | "revoked";
    has_token: boolean;
    approved_by_user_id: string | null;
    last_verified_at: Date | string | null;
    revoked_at: Date | string | null;
    created_at: Date | string;
    updated_at: Date | string;
  }>(sql`
    SELECT
      w.id,
      w.user_id,
      w.college_id,
      col.slug AS college_slug,
      w.label,
      w.status,
      (w.workstation_token_hash IS NOT NULL) AS has_token,
      w.approved_by_user_id,
      (
        SELECT MAX(s.last_seen_at)
        FROM public.auth_sessions s
        WHERE s.workstation_id = w.id AND s.workstation_verified = true
      ) AS last_verified_at,
      w.revoked_at,
      w.created_at,
      w.updated_at
    FROM public.accountant_workstations w
    INNER JOIN public.colleges col ON col.id = w.college_id
    ORDER BY w.created_at DESC
  `);

  const auditRows = await db
    .select({
      id: auditLogs.id,
      collegeId: auditLogs.collegeId,
      action: auditLogs.action,
      entityType: auditLogs.entityType,
      entityId: auditLogs.entityId,
      actorUserId: auditLogs.actorUserId,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .where(sql`(${auditLogs.action} LIKE 'accountant.%' OR ${auditLogs.action} LIKE 'workstation.%')`)
    .orderBy(desc(auditLogs.createdAt))
    .limit(120);

  const slots: CollegeAccountantSlot[] = [];
  for (const col of collegeRows) {
    const colAcc = accRows.rows
      .filter((r) => r.college_id === col.id)
      .map<LeadershipAccountSummary>((r) => ({
        userId: r.user_id,
        fullName: r.full_name,
        email: r.email,
        primaryMobile: r.primary_mobile,
        maskedMobile: maskMobile(r.primary_mobile),
        accountStatus: r.account_status,
        isProtectedSuperAdmin: r.is_protected_super_admin,
        roleActive: r.role_active && r.college_active,
        assignedAtIso: new Date(r.assigned_at).toISOString(),
        revokedAtIso: r.revoked_at ? new Date(r.revoked_at).toISOString() : null,
        activeSessionsCount: Number(r.active_sessions),
        collegeSlug: r.college_slug,
        collegeName: r.college_name,
      }));

    const current = colAcc.find((a) => a.roleActive) ?? null;
    const colUserIds = colAcc.map((a) => a.userId);
    const mobileReqs =
      colUserIds.length > 0
        ? await db
            .select()
            .from(mobileNumberChangeRequests)
            .where(sql`${mobileNumberChangeRequests.userId} = ANY(${sql.raw(`ARRAY[${colUserIds.map((id) => `'${id}'::uuid`).join(",")}]`)})`)
            .orderBy(desc(mobileNumberChangeRequests.createdAt))
            .limit(20)
        : [];

    const workstations: WorkstationRecord[] = wsRows.rows
      .filter((w) => w.college_id === col.id)
      .map((w) => ({
        id: w.id,
        userId: w.user_id,
        collegeSlug: w.college_slug,
        label: w.label,
        status: w.status,
        hasIssuedToken: Boolean(w.has_token),
        approvedByUserId: w.approved_by_user_id,
        lastVerifiedAtIso: w.last_verified_at ? new Date(w.last_verified_at).toISOString() : null,
        revokedAtIso: w.revoked_at ? new Date(w.revoked_at).toISOString() : null,
        createdAtIso: new Date(w.created_at).toISOString(),
        updatedAtIso: new Date(w.updated_at).toISOString(),
      }));

    const colAudit = auditRows
      .filter((a) => a.collegeId === col.id)
      .slice(0, 40)
      .map((a) => ({
        id: a.id,
        action: a.action,
        entityType: a.entityType,
        entityId: a.entityId,
        actorUserId: a.actorUserId,
        createdAtIso: a.createdAt.toISOString(),
      }));

    slots.push({
      collegeId: col.id,
      collegeSlug: col.slug,
      collegeName: col.name,
      current,
      workstations,
      history: colAcc,
      mobileChangeRequests: mobileReqs.map((m) => ({
        id: m.id,
        userId: m.userId,
        oldMobileE164: m.oldMobileE164,
        newMobileE164: m.newMobileE164,
        status: m.status,
        reason: m.reason,
        createdAtIso: m.createdAt.toISOString(),
        completedAtIso: m.completedAt ? m.completedAt.toISOString() : null,
      })),
      auditHistory: colAudit,
    });
  }
  return slots;
}

export function createDrizzleLeadershipRepository(rawDb: unknown): LeadershipRepository {
  const db = rawDb as DdrDatabase;

  return {
    getPrincipalOverview: () => loadPrincipalOverview(db),

    async provisionPrincipal(input, actor, meta) {
      const phoneE164 = normalizeIndianPhoneE164(input.phone);
      if (!phoneE164) throw new LeadershipDomainError("VALIDATION_ERROR", "Invalid 10-digit Indian mobile number.");

      await db.transaction(async (tx) => {
        // Serialize group-wide Principal provisioning across all 3 colleges
        await tx.execute(sql`SELECT id FROM public.colleges ORDER BY id FOR UPDATE`);

        const activePrincipals = await tx.execute<{ user_id: string; full_name: string }>(sql`
          SELECT ura.user_id, up.full_name
          FROM public.user_role_assignments ura
          INNER JOIN public.user_profiles up ON up.id = ura.user_id
          WHERE ura.role = 'principal'::public.user_role AND ura.is_active = true
        `);

        if (activePrincipals.rows.length > 0) {
          if (!input.replaceExisting) {
            throw new LeadershipDomainError(
              "CONFLICT",
              `An active Principal (${activePrincipals.rows[0]!.full_name}) already exists. Explicit replacement confirmation is required.`,
            );
          }

          for (const prev of activePrincipals.rows) {
            await tx
              .update(userRoleAssignments)
              .set({ isActive: false, revokedAt: new Date() })
              .where(
                and(
                  eq(userRoleAssignments.userId, prev.user_id),
                  eq(userRoleAssignments.role, "principal"),
                  eq(userRoleAssignments.isActive, true),
                ),
              );
            await tx
              .update(authSessions)
              .set({
                revokedAt: new Date(),
                revokedByUserId: actor.userId,
                revokeReason: input.reason?.trim() || "Principal access replaced by Super Admin",
              })
              .where(and(eq(authSessions.userId, prev.user_id), isNull(authSessions.revokedAt)));
            await tx
              .update(userProfiles)
              .set({ accountStatus: "deactivated", deactivatedAt: new Date() })
              .where(eq(userProfiles.id, prev.user_id));
            await tx.insert(accountStatusHistory).values({
              userId: prev.user_id,
              previousStatus: "active",
              newStatus: "deactivated",
              reason: input.reason?.trim() || "Replaced by newly provisioned Principal",
              changedByUserId: actor.userId,
            });
            await tx.insert(auditLogs).values({
              requestId: meta.requestId,
              actorUserId: actor.userId,
              actorRole: actor.primaryRole,
              action: "principal.replaced",
              entityType: "user_profiles",
              entityId: prev.user_id,
              previousState: { role: "principal", isActive: true },
              newState: { role: "principal", isActive: false, reason: input.reason?.trim() || "Explicit replacement" },
              ipAddress: meta.ipAddress ?? null,
            });
          }
        }

        const [dupMobile] = await tx
          .select({ id: userProfiles.id })
          .from(userProfiles)
          .where(eq(userProfiles.primaryMobile, phoneE164))
          .limit(1);
        if (dupMobile) {
          throw new LeadershipDomainError("CONFLICT", "This mobile number is already registered to another account.");
        }

        const [created] = await tx
          .insert(userProfiles)
          .values({
            fullName: input.fullName,
            email: input.email ?? null,
            primaryMobile: phoneE164,
            accountStatus: "active",
            activatedAt: new Date(),
          })
          .returning({ id: userProfiles.id });
        const userId = created!.id;

        await tx.insert(userRoleAssignments).values({
          userId,
          role: "principal",
          isActive: true,
          assignedByUserId: actor.userId,
        });
        await tx.insert(userMobileNumbers).values({
          userId,
          mobileE164: phoneE164,
          isPrimary: true,
          isVerified: true,
          verifiedAt: new Date(),
        });

        // Grant oversight assignment rows across all 3 constituent colleges
        const allCols = await tx.select({ id: colleges.id }).from(colleges);
        for (const col of allCols) {
          await tx.insert(userCollegeAssignments).values({
            userId,
            collegeId: col.id,
            isPrimary: false,
            isActive: true,
          });
        }

        await tx.insert(accountStatusHistory).values({
          userId,
          previousStatus: null,
          newStatus: "active",
          reason: input.replaceExisting ? "Provisioned as replacement Principal" : "Initial Principal provisioning",
          changedByUserId: actor.userId,
        });
        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          action: "principal.provisioned",
          entityType: "user_profiles",
          entityId: userId,
          newState: { replacedPrevious: activePrincipals.rows.length > 0, collegesCovered: allCols.length },
          ipAddress: meta.ipAddress ?? null,
        });
      });

      return loadPrincipalOverview(db);
    },

    async updatePrincipalProfile(userId, input, actor, meta) {
      await db.transaction(async (tx) => {
        await assertNotProtectedSuperAdmin(tx, userId);
        await tx
          .update(userProfiles)
          .set({
            ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
            ...(input.email !== undefined ? { email: input.email } : {}),
          })
          .where(eq(userProfiles.id, userId));
        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          action: "principal.profile_updated",
          entityType: "user_profiles",
          entityId: userId,
          newState: { fields: Object.keys(input) },
          ipAddress: meta.ipAddress ?? null,
        });
      });
      return loadPrincipalOverview(db);
    },

    async updatePrincipalStatus(userId, input, actor, meta) {
      await db.transaction(async (tx) => {
        await assertNotProtectedSuperAdmin(tx, userId);
        const [u] = await tx.select().from(userProfiles).where(eq(userProfiles.id, userId)).limit(1);
        if (!u) throw new LeadershipDomainError("NOT_FOUND", "Principal account not found.");

        await tx
          .update(userProfiles)
          .set({
            accountStatus: input.status,
            ...(input.status === "deactivated" ? { deactivatedAt: new Date() } : {}),
            ...(input.status === "active" && !u.activatedAt ? { activatedAt: new Date() } : {}),
          })
          .where(eq(userProfiles.id, userId));
        await tx.insert(accountStatusHistory).values({
          userId,
          previousStatus: u.accountStatus,
          newStatus: input.status,
          reason: input.reason,
          changedByUserId: actor.userId,
        });
        if (input.status === "suspended" || input.status === "deactivated") {
          await tx
            .update(authSessions)
            .set({ revokedAt: new Date(), revokedByUserId: actor.userId, revokeReason: `principal_${input.status}` })
            .where(and(eq(authSessions.userId, userId), isNull(authSessions.revokedAt)));
        }
        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          action: "principal.status_updated",
          entityType: "user_profiles",
          entityId: userId,
          previousState: { accountStatus: u.accountStatus },
          newState: { accountStatus: input.status, reason: input.reason },
          ipAddress: meta.ipAddress ?? null,
        });
      });
      return loadPrincipalOverview(db);
    },

    async revokePrincipalSessions(userId, reason, actor, meta) {
      return db.transaction(async (tx) => {
        await assertNotProtectedSuperAdmin(tx, userId);
        const revoked = await tx
          .update(authSessions)
          .set({ revokedAt: new Date(), revokedByUserId: actor.userId, revokeReason: reason })
          .where(and(eq(authSessions.userId, userId), isNull(authSessions.revokedAt)))
          .returning({ id: authSessions.id });
        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          action: "principal.sessions_revoked",
          entityType: "user_profiles",
          entityId: userId,
          newState: { revokedSessions: revoked.length, reason },
          ipAddress: meta.ipAddress ?? null,
        });
        return { revokedSessions: revoked.length };
      });
    },

    async createLeadershipMobileChangeRequest(roleScope, userId, input, actor, meta) {
      const newMobileE164 = normalizeIndianPhoneE164(input.newPhone);
      if (!newMobileE164) throw new LeadershipDomainError("VALIDATION_ERROR", "Invalid 10-digit Indian mobile number.");
      return db.transaction(async (tx) => {
        await assertNotProtectedSuperAdmin(tx, userId);
        const [u] = await tx.select().from(userProfiles).where(eq(userProfiles.id, userId)).limit(1);
        if (!u || !u.primaryMobile) throw new LeadershipDomainError("NOT_FOUND", "Account not found.");
        if (u.primaryMobile === newMobileE164) throw new LeadershipDomainError("CONFLICT", "New mobile matches current registered mobile.");
        const [taken] = await tx.select({ id: userProfiles.id }).from(userProfiles).where(eq(userProfiles.primaryMobile, newMobileE164)).limit(1);
        if (taken) throw new LeadershipDomainError("CONFLICT", "Mobile number already registered to another account.");

        const [reqRow] = await tx
          .insert(mobileNumberChangeRequests)
          .values({
            userId,
            oldMobileE164: u.primaryMobile,
            newMobileE164,
            status: "requested",
            reason: input.reason,
            requestedByUserId: actor.userId,
          })
          .returning({ id: mobileNumberChangeRequests.id });

        let collegeId: string | null = null;
        if (roleScope === "accountant") {
          const [uca] = await tx.select({ collegeId: userCollegeAssignments.collegeId }).from(userCollegeAssignments).where(eq(userCollegeAssignments.userId, userId)).limit(1);
          collegeId = uca?.collegeId ?? null;
        }
        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId,
          action: `${roleScope}.mobile_change_requested`,
          entityType: "user_profiles",
          entityId: userId,
          newState: { requestId: reqRow!.id },
          ipAddress: meta.ipAddress ?? null,
        });
        return { requestId: reqRow!.id, status: "requested" as const };
      });
    },

    async completeLeadershipMobileChangeRequest(roleScope, userId, requestId, actor, meta) {
      return db.transaction(async (tx) => {
        await assertNotProtectedSuperAdmin(tx, userId);
        const [reqRow] = await tx
          .select()
          .from(mobileNumberChangeRequests)
          .where(and(eq(mobileNumberChangeRequests.id, requestId), eq(mobileNumberChangeRequests.userId, userId)))
          .limit(1);
        if (!reqRow) throw new LeadershipDomainError("NOT_FOUND", "Mobile change request not found.");
        if (reqRow.status === "completed" || reqRow.status === "rejected") {
          throw new LeadershipDomainError("CONFLICT", "Mobile change request is already closed.");
        }
        const [taken] = await tx.select({ id: userProfiles.id }).from(userProfiles).where(eq(userProfiles.primaryMobile, reqRow.newMobileE164)).limit(1);
        if (taken && taken.id !== userId) throw new LeadershipDomainError("CONFLICT", "Target mobile number is already assigned.");

        await tx.update(userProfiles).set({ primaryMobile: reqRow.newMobileE164 }).where(eq(userProfiles.id, userId));
        await tx.update(userMobileNumbers).set({ isPrimary: false }).where(eq(userMobileNumbers.userId, userId));
        await tx.insert(userMobileNumbers).values({ userId, mobileE164: reqRow.newMobileE164, isPrimary: true, isVerified: true, verifiedAt: new Date() });
        await tx.update(mobileNumberChangeRequests).set({ status: "completed", approvedByUserId: actor.userId, completedAt: new Date() }).where(eq(mobileNumberChangeRequests.id, requestId));
        const revoked = await tx.update(authSessions).set({ revokedAt: new Date(), revokedByUserId: actor.userId, revokeReason: "mobile_number_changed" }).where(and(eq(authSessions.userId, userId), isNull(authSessions.revokedAt))).returning({ id: authSessions.id });

        let collegeId: string | null = null;
        if (roleScope === "accountant") {
          const [uca] = await tx.select({ collegeId: userCollegeAssignments.collegeId }).from(userCollegeAssignments).where(eq(userCollegeAssignments.userId, userId)).limit(1);
          collegeId = uca?.collegeId ?? null;
        }
        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId,
          action: `${roleScope}.mobile_change_completed`,
          entityType: "user_profiles",
          entityId: userId,
          newState: { requestId, revokedSessions: revoked.length },
          ipAddress: meta.ipAddress ?? null,
        });
        return { userId, revokedSessions: revoked.length };
      });
    },

    getAccountantsOverview: () => loadAccountantsOverview(db),

    async provisionAccountant(input, actor, meta) {
      const phoneE164 = normalizeIndianPhoneE164(input.phone);
      if (!phoneE164) throw new LeadershipDomainError("VALIDATION_ERROR", "Invalid 10-digit Indian mobile number.");

      await db.transaction(async (tx) => {
        const [col] = await tx.select().from(colleges).where(eq(colleges.slug, input.collegeSlug)).limit(1);
        if (!col) throw new LeadershipDomainError("NOT_FOUND", "Selected college was not found.");

        // Serialize per-college Accountant provisioning
        await tx.execute(sql`SELECT id FROM public.colleges WHERE id = ${col.id} FOR UPDATE`);

        const activeAcc = await tx.execute<{ user_id: string; full_name: string }>(sql`
          SELECT ura.user_id, up.full_name
          FROM public.user_role_assignments ura
          INNER JOIN public.user_college_assignments uca ON uca.user_id = ura.user_id
          INNER JOIN public.user_profiles up ON up.id = ura.user_id
          WHERE ura.role = 'accountant'::public.user_role
            AND ura.is_active = true
            AND uca.college_id = ${col.id}
            AND uca.is_active = true
        `);

        if (activeAcc.rows.length > 0) {
          if (!input.replaceExisting) {
            throw new LeadershipDomainError(
              "CONFLICT",
              `${col.name} already has an active Accountant (${activeAcc.rows[0]!.full_name}). Explicit replacement confirmation is required.`,
            );
          }

          for (const prev of activeAcc.rows) {
            await tx.update(userRoleAssignments).set({ isActive: false, revokedAt: new Date() }).where(and(eq(userRoleAssignments.userId, prev.user_id), eq(userRoleAssignments.role, "accountant"), eq(userRoleAssignments.isActive, true)));
            await tx.update(userCollegeAssignments).set({ isActive: false, isPrimary: false }).where(and(eq(userCollegeAssignments.userId, prev.user_id), eq(userCollegeAssignments.collegeId, col.id)));
            await tx.update(authSessions).set({ revokedAt: new Date(), revokedByUserId: actor.userId, revokeReason: input.reason?.trim() || "Accountant replaced by Super Admin" }).where(and(eq(authSessions.userId, prev.user_id), isNull(authSessions.revokedAt)));
            // Revoke all non-revoked workstations belonging to the replaced accountant in this college
            await tx.update(accountantWorkstations).set({ status: "revoked", revokedAt: new Date() }).where(and(eq(accountantWorkstations.userId, prev.user_id), eq(accountantWorkstations.collegeId, col.id), isNull(accountantWorkstations.revokedAt)));
            await tx.update(userProfiles).set({ accountStatus: "deactivated", deactivatedAt: new Date() }).where(eq(userProfiles.id, prev.user_id));
            await tx.insert(accountStatusHistory).values({ userId: prev.user_id, previousStatus: "active", newStatus: "deactivated", reason: input.reason?.trim() || `Replaced as ${col.name} Accountant`, changedByUserId: actor.userId });
            await tx.insert(auditLogs).values({
              requestId: meta.requestId,
              actorUserId: actor.userId,
              actorRole: actor.primaryRole,
              collegeId: col.id,
              action: "accountant.replaced",
              entityType: "user_profiles",
              entityId: prev.user_id,
              previousState: { role: "accountant", isActive: true },
              newState: { role: "accountant", isActive: false, workstationsRevoked: true, reason: input.reason?.trim() || "Explicit replacement" },
              ipAddress: meta.ipAddress ?? null,
            });
          }
        }

        const [dupMobile] = await tx.select({ id: userProfiles.id }).from(userProfiles).where(eq(userProfiles.primaryMobile, phoneE164)).limit(1);
        if (dupMobile) throw new LeadershipDomainError("CONFLICT", "This mobile number is already registered to another account.");

        const [created] = await tx
          .insert(userProfiles)
          .values({ fullName: input.fullName, email: input.email ?? null, primaryMobile: phoneE164, accountStatus: "active", activatedAt: new Date() })
          .returning({ id: userProfiles.id });
        const userId = created!.id;

        await tx.insert(userRoleAssignments).values({ userId, role: "accountant", isActive: true, assignedByUserId: actor.userId });
        await tx.insert(userCollegeAssignments).values({ userId, collegeId: col.id, isPrimary: true, isActive: true });
        await tx.insert(userMobileNumbers).values({ userId, mobileE164: phoneE164, isPrimary: true, isVerified: true, verifiedAt: new Date() });
        await tx.insert(accountStatusHistory).values({ userId, previousStatus: null, newStatus: "active", reason: input.replaceExisting ? `Provisioned as replacement Accountant for ${col.name}` : `Initial Accountant provisioning for ${col.name}`, changedByUserId: actor.userId });
        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: col.id,
          action: "accountant.provisioned",
          entityType: "user_profiles",
          entityId: userId,
          newState: { collegeSlug: col.slug, replacedPrevious: activeAcc.rows.length > 0 },
          ipAddress: meta.ipAddress ?? null,
        });
      });

      return loadAccountantsOverview(db);
    },

    async updateAccountantProfile(userId, input, actor, meta) {
      await db.transaction(async (tx) => {
        await assertNotProtectedSuperAdmin(tx, userId);
        await tx.update(userProfiles).set({ ...(input.fullName !== undefined ? { fullName: input.fullName } : {}), ...(input.email !== undefined ? { email: input.email } : {}) }).where(eq(userProfiles.id, userId));
        const [uca] = await tx.select({ collegeId: userCollegeAssignments.collegeId }).from(userCollegeAssignments).where(eq(userCollegeAssignments.userId, userId)).limit(1);
        await tx.insert(auditLogs).values({ requestId: meta.requestId, actorUserId: actor.userId, actorRole: actor.primaryRole, collegeId: uca?.collegeId ?? null, action: "accountant.profile_updated", entityType: "user_profiles", entityId: userId, newState: { fields: Object.keys(input) }, ipAddress: meta.ipAddress ?? null });
      });
      return loadAccountantsOverview(db);
    },

    async updateAccountantStatus(userId, input, actor, meta) {
      await db.transaction(async (tx) => {
        await assertNotProtectedSuperAdmin(tx, userId);
        const [u] = await tx.select().from(userProfiles).where(eq(userProfiles.id, userId)).limit(1);
        if (!u) throw new LeadershipDomainError("NOT_FOUND", "Accountant account not found.");
        const [uca] = await tx.select({ collegeId: userCollegeAssignments.collegeId }).from(userCollegeAssignments).where(eq(userCollegeAssignments.userId, userId)).limit(1);

        await tx.update(userProfiles).set({ accountStatus: input.status, ...(input.status === "deactivated" ? { deactivatedAt: new Date() } : {}), ...(input.status === "active" && !u.activatedAt ? { activatedAt: new Date() } : {}) }).where(eq(userProfiles.id, userId));
        await tx.insert(accountStatusHistory).values({ userId, previousStatus: u.accountStatus, newStatus: input.status, reason: input.reason, changedByUserId: actor.userId });
        if (input.status === "suspended" || input.status === "deactivated") {
          await tx.update(authSessions).set({ revokedAt: new Date(), revokedByUserId: actor.userId, revokeReason: `accountant_${input.status}` }).where(and(eq(authSessions.userId, userId), isNull(authSessions.revokedAt)));
        }
        await tx.insert(auditLogs).values({ requestId: meta.requestId, actorUserId: actor.userId, actorRole: actor.primaryRole, collegeId: uca?.collegeId ?? null, action: "accountant.status_updated", entityType: "user_profiles", entityId: userId, previousState: { accountStatus: u.accountStatus }, newState: { accountStatus: input.status, reason: input.reason }, ipAddress: meta.ipAddress ?? null });
      });
      return loadAccountantsOverview(db);
    },

    async revokeAccountantSessions(userId, reason, actor, meta) {
      return db.transaction(async (tx) => {
        await assertNotProtectedSuperAdmin(tx, userId);
        const [uca] = await tx.select({ collegeId: userCollegeAssignments.collegeId }).from(userCollegeAssignments).where(eq(userCollegeAssignments.userId, userId)).limit(1);
        const revoked = await tx.update(authSessions).set({ revokedAt: new Date(), revokedByUserId: actor.userId, revokeReason: reason }).where(and(eq(authSessions.userId, userId), isNull(authSessions.revokedAt))).returning({ id: authSessions.id });
        await tx.insert(auditLogs).values({ requestId: meta.requestId, actorUserId: actor.userId, actorRole: actor.primaryRole, collegeId: uca?.collegeId ?? null, action: "accountant.sessions_revoked", entityType: "user_profiles", entityId: userId, newState: { revokedSessions: revoked.length, reason }, ipAddress: meta.ipAddress ?? null });
        return { revokedSessions: revoked.length };
      });
    },

    async registerPendingWorkstation(accountantUserId, input, fingerprintHash, actor, meta) {
      return db.transaction(async (tx) => {
        const [u] = await tx.select().from(userProfiles).where(eq(userProfiles.id, accountantUserId)).limit(1);
        if (!u) throw new LeadershipDomainError("NOT_FOUND", "Accountant account not found.");
        if (u.accountStatus !== "active") throw new LeadershipDomainError("CONFLICT", "Accountant account must be active before registering a workstation.");

        const [col] = await tx.select().from(colleges).where(eq(colleges.slug, input.collegeSlug)).limit(1);
        if (!col) throw new LeadershipDomainError("NOT_FOUND", "Selected college not found.");

        const roleCheck = await tx.select({ id: userRoleAssignments.id }).from(userRoleAssignments).where(and(eq(userRoleAssignments.userId, accountantUserId), eq(userRoleAssignments.role, "accountant"), eq(userRoleAssignments.isActive, true))).limit(1);
        if (roleCheck.length === 0) throw new LeadershipDomainError("FORBIDDEN", "Target user does not hold an active accountant role.");

        const colCheck = await tx.select({ id: userCollegeAssignments.id }).from(userCollegeAssignments).where(and(eq(userCollegeAssignments.userId, accountantUserId), eq(userCollegeAssignments.collegeId, col.id), eq(userCollegeAssignments.isActive, true))).limit(1);
        if (colCheck.length === 0) throw new LeadershipDomainError("FORBIDDEN", "Target accountant is not assigned to the specified college.");

        const [ws] = await tx
          .insert(accountantWorkstations)
          .values({
            userId: accountantUserId,
            collegeId: col.id,
            workstationFingerprintHash: fingerprintHash,
            workstationTokenHash: null,
            label: input.label,
            status: "pending_approval",
          })
          .returning({ id: accountantWorkstations.id });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: col.id,
          action: "workstation.registered",
          entityType: "accountant_workstations",
          entityId: ws!.id,
          newState: { accountantUserId, label: input.label, status: "pending_approval" },
          ipAddress: meta.ipAddress ?? null,
        });

        return { workstationId: ws!.id, status: "pending_approval" as const };
      });
    },

    async approveWorkstation(accountantUserId, workstationId, tokenHash, actor, meta) {
      return db.transaction(async (tx) => {
        const [ws] = await tx.select().from(accountantWorkstations).where(and(eq(accountantWorkstations.id, workstationId), eq(accountantWorkstations.userId, accountantUserId))).limit(1);
        if (!ws) throw new LeadershipDomainError("NOT_FOUND", "Workstation not found.");
        if (ws.status === "revoked" || ws.revokedAt) throw new LeadershipDomainError("CONFLICT", "Revoked workstations cannot be re-approved. Register a new workstation instead.");
        if (ws.status === "active") throw new LeadershipDomainError("CONFLICT", "Workstation is already active.");

        await tx
          .update(accountantWorkstations)
          .set({ status: "active", workstationTokenHash: tokenHash, approvedByUserId: actor.userId })
          .where(eq(accountantWorkstations.id, workstationId));

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: ws.collegeId,
          action: "workstation.approved",
          entityType: "accountant_workstations",
          entityId: workstationId,
          previousState: { status: "pending_approval" },
          newState: { status: "active", tokenIssued: true },
          ipAddress: meta.ipAddress ?? null,
        });

        return { workstationId, status: "active" as const };
      });
    },

    async revokeWorkstation(accountantUserId, workstationId, reason, actor, meta) {
      return db.transaction(async (tx) => {
        const [ws] = await tx.select().from(accountantWorkstations).where(and(eq(accountantWorkstations.id, workstationId), eq(accountantWorkstations.userId, accountantUserId))).limit(1);
        if (!ws) throw new LeadershipDomainError("NOT_FOUND", "Workstation not found.");
        if (ws.status === "revoked") throw new LeadershipDomainError("CONFLICT", "Workstation is already revoked.");

        await tx
          .update(accountantWorkstations)
          .set({ status: "revoked", revokedAt: new Date() })
          .where(eq(accountantWorkstations.id, workstationId));

        const revoked = await tx
          .update(authSessions)
          .set({
            revokedAt: new Date(),
            revokedByUserId: actor.userId,
            revokeReason: `workstation_revoked: ${reason}`,
            workstationVerified: false,
          })
          .where(and(eq(authSessions.workstationId, workstationId), isNull(authSessions.revokedAt)))
          .returning({ id: authSessions.id });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: ws.collegeId,
          action: "workstation.revoked",
          entityType: "accountant_workstations",
          entityId: workstationId,
          previousState: { status: ws.status },
          newState: { status: "revoked", reason, revokedSessions: revoked.length },
          ipAddress: meta.ipAddress ?? null,
        });

        return { workstationId, revokedSessions: revoked.length };
      });
    },
  };
}
