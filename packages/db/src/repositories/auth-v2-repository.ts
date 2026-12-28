import { and, desc, eq, isNull, or, sql } from "drizzle-orm";
import type {
  AttendantCollegeSlot,
  AuthSessionUser,
  AuthV2ProvisionResult,
  CollegeSlug,
  ProvisionAccountantV2Input,
  ProvisionAttendantV2Input,
  ProvisionFacultyV2Input,
  ProvisionPrincipalV2Input,
  ProvisionStudentV2Input,
  RegisterAccountantDeviceKeyInput,
  SuperAdminBootstrapStatus,
  UserRole,
} from "@ddr/contracts";
import type { DdrDatabase } from "../client.ts";
import {
  academicYears,
  accountActivationCredentials,
  accountantCredentials,
  accountantWorkstationChallenges,
  accountantWorkstations,
  accountStatusHistory,
  adminActionHistory,
  attendantAssignments,
  auditLogs,
  authActivationSessions,
  authSessions,
  classes,
  colleges,
  courses,
  departments,
  emailOtpChallenges,
  facultyProfiles,
  otpChallenges,
  sections,
  studentAdmissions,
  studentEnrollments,
  studentProfiles,
  userCollegeAssignments,
  userMobileNumbers,
  userProfiles,
  userRoleAssignments,
} from "../schema/index.ts";
import type { RequestMeta } from "./auth-repository.ts";

export class AuthV2DomainError extends Error {
  readonly code: "NOT_FOUND" | "CONFLICT" | "FORBIDDEN" | "UNAUTHORIZED" | "VALIDATION_ERROR" | "RATE_LIMITED";

  constructor(code: AuthV2DomainError["code"], message: string) {
    super(message);
    this.name = "AuthV2DomainError";
    this.code = code;
  }
}

function safeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export interface AuthV2UserRecord {
  userId: string;
  username: string | null;
  fullName: string;
  email: string | null;
  emailVerified: boolean;
  firebaseUid: string | null;
  authProvider: string;
  activationStatus: string;
  accountStatus: string;
  isProtectedSuperAdmin: boolean;
  mustChangePassword: boolean;
  roles: UserRole[];
}

export interface AccountantCredentialRow {
  userId: string;
  passwordHash: string;
  passwordSalt: string;
  iterations: number;
  isTemporary: boolean;
}

export interface AuthV2Repository {
  getBootstrapStatus(firebaseAuthMode: string): Promise<SuperAdminBootstrapStatus>;
  findUserByIdentifier(identifier: string): Promise<AuthV2UserRecord | null>;
  findUserByVerifiedEmail(email: string): Promise<AuthV2UserRecord | null>;
  findUserById(userId: string): Promise<AuthV2UserRecord | null>;
  findAccountantCredential(userId: string): Promise<AccountantCredentialRow | null>;
  updateAccountantPassword(
    userId: string,
    hash: string,
    salt: string,
    iterations: number,
    isTemporary: boolean,
    actorUserId: string | null,
    reason: string,
    meta: RequestMeta,
  ): Promise<{ revokedSessions: number }>;

  // One-time activation credential management
  issueActivationCredential(
    userId: string,
    credentialHash: string,
    expiresAt: Date,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ id: string; expiresAtIso: string }>;
  verifyAndGetActivationCandidate(
    username: string,
    credentialHash: string,
  ): Promise<{ credentialId: string; userId: string } | null>;
  findLatestEmailOtpResendAt(email: string): Promise<Date | null>;
  createEmailOtpChallenge(input: {
    userId: string | null;
    email: string;
    purpose: "activation" | "password_reset" | "email_change";
    provider: "console" | "resend" | "smtp";
    codeHash: string;
    resendAvailableAt: Date;
    expiresAt: Date;
    meta: RequestMeta;
  }): Promise<{ id: string }>;
  getEmailOtpChallenge(id: string): Promise<{
    id: string;
    userId: string | null;
    email: string;
    purpose: string;
    codeHash: string;
    attempts: number;
    maxAttempts: number;
    expiresAt: Date;
    consumedAt: Date | null;
    invalidatedAt: Date | null;
  } | null>;
  incrementEmailOtpAttempts(id: string, invalidate: boolean): Promise<void>;
  consumeEmailOtpChallenge(id: string): Promise<boolean>;
  invalidatePendingEmailOtpChallenges(userId: string, purpose: "activation" | "password_reset"): Promise<void>;
  // Durable activation sessions (Migration 0008 — multi-isolate safe)
  createActivationSession(input: {
    tokenHash: string;
    userId: string;
    credentialId: string;
    email: string;
    expiresAt: Date;
  }): Promise<{ id: string }>;
  getActivationSessionByTokenHash(tokenHash: string): Promise<{
    id: string;
    userId: string;
    credentialId: string;
    email: string;
    emailVerified: boolean;
    expiresAt: Date;
    consumedAt: Date | null;
  } | null>;
  markActivationSessionEmailVerified(id: string): Promise<boolean>;
  consumeActivationSession(id: string): Promise<boolean>;
  // Durable independent workstation challenges (Migration 0008 — multi-isolate safe, no overwrite DoS)
  createWorkstationChallenge(input: {
    userId: string | null;
    challengeHash: string;
    expiresAt: Date;
  }): Promise<void>;
  consumeWorkstationChallenge(userId: string, challengeHash: string): Promise<boolean>;
  /**
   * Idempotently removes expired ephemeral auth artifacts older than `retentionMinutes`.
   * NEVER deletes active/pending rows or immutable audit logs (L-3).
   */
  purgeExpiredAuthArtifacts(retentionMinutes?: number): Promise<{
    activationSessions: number;
    workstationChallenges: number;
    emailOtpChallenges: number;
    legacyOtpChallenges: number;
  }>;
  markEmailVerified(userId: string, email: string, meta: RequestMeta): Promise<void>;
  completeUserActivation(input: {
    userId: string;
    credentialId: string;
    email: string;
    firebaseUid: string;
    authProvider: "firebase_email" | "firebase_custom";
    meta: RequestMeta;
  }): Promise<void>;
  markPasswordChanged(userId: string, revokeSessions: boolean, reason: string, meta: RequestMeta): Promise<number>;

  // Accountant device-key binding
  getAccountantWorkstationState(userId: string): Promise<{
    active: Array<{
      id: string;
      collegeId: string;
      label: string;
      workstationTokenHash: string | null;
      publicKeySpki: string | null;
      keyAlgorithm: string | null;
      credentialId: string | null;
      attestationKind: string;
      status: string;
    }>;
    totalHistoricalCount: number;
    revokedCount: number;
    pendingCount: number;
  }>;
  listAccountantActiveWorkstations(userId: string): Promise<
    Array<{
      id: string;
      collegeId: string;
      label: string;
      workstationTokenHash: string | null;
      publicKeySpki: string | null;
      keyAlgorithm: string | null;
      credentialId: string | null;
      attestationKind: string;
      status: string;
    }>
  >;
  registerAccountantDeviceKey(
    accountantUserId: string,
    input: RegisterAccountantDeviceKeyInput,
    fingerprintHash: string,
    meta: RequestMeta,
  ): Promise<{ workstationId: string; status: "active" | "pending_approval" }>;
  replaceAccountantWorkstationWithEcdsaKey(
    accountantUserId: string,
    input: RegisterAccountantDeviceKeyInput & { reason: string },
    fingerprintHash: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ workstationId: string; status: "active"; revokedWorkstations: number; revokedSessions: number }>;
  touchWorkstationVerified(workstationId: string): Promise<void>;

  // Role-specific provisioning (V2)
  provisionStudentV2(
    input: ProvisionStudentV2Input,
    credentialHash: string,
    expiresAt: Date,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<AuthV2ProvisionResult>;
  provisionFacultyV2(
    input: ProvisionFacultyV2Input,
    credentialHash: string,
    expiresAt: Date,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<AuthV2ProvisionResult>;
  provisionPrincipalV2(
    input: ProvisionPrincipalV2Input,
    firebaseUid: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<AuthV2ProvisionResult>;
  provisionAccountantV2(
    input: ProvisionAccountantV2Input,
    passwordHash: string,
    passwordSalt: string,
    iterations: number,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<AuthV2ProvisionResult>;
  provisionAttendantV2(
    input: ProvisionAttendantV2Input,
    firebaseUid: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<AuthV2ProvisionResult>;
  listAttendantCollegeSlots(): Promise<AttendantCollegeSlot[]>;
  reissueActivationCredentialForProfile(
    kind: "student" | "faculty",
    profileId: string,
    credentialHash: string,
    expiresAt: Date,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ userId: string; username: string | null; expiresAtIso: string }>;
}

async function loadUserRecord(db: DdrDatabase, userId: string): Promise<AuthV2UserRecord | null> {
  const [u] = await db
    .select({
      id: userProfiles.id,
      username: userProfiles.username,
      fullName: userProfiles.fullName,
      email: userProfiles.email,
      emailVerified: userProfiles.emailVerified,
      firebaseUid: userProfiles.firebaseUid,
      authProvider: userProfiles.authProvider,
      activationStatus: userProfiles.activationStatus,
      accountStatus: userProfiles.accountStatus,
      isProtectedSuperAdmin: userProfiles.isProtectedSuperAdmin,
      mustChangePassword: userProfiles.mustChangePassword,
    })
    .from(userProfiles)
    .where(eq(userProfiles.id, userId))
    .limit(1);
  if (!u) return null;

  const roleRows = await db
    .select({ role: userRoleAssignments.role })
    .from(userRoleAssignments)
    .where(and(eq(userRoleAssignments.userId, u.id), eq(userRoleAssignments.isActive, true)));

  return {
    userId: u.id,
    username: u.username,
    fullName: u.fullName,
    email: u.email,
    emailVerified: u.emailVerified,
    firebaseUid: u.firebaseUid,
    authProvider: u.authProvider,
    activationStatus: u.activationStatus,
    accountStatus: u.accountStatus,
    isProtectedSuperAdmin: u.isProtectedSuperAdmin,
    mustChangePassword: u.mustChangePassword,
    roles: roleRows.map((r) => r.role),
  };
}

export function createDrizzleAuthV2Repository(rawDb: unknown): AuthV2Repository {
  const db = rawDb as DdrDatabase;

  return {
    async getBootstrapStatus(firebaseAuthMode) {
      const res = await db.execute<{ cnt: number }>(sql`
        SELECT count(*)::int AS cnt
        FROM public.user_profiles up
        INNER JOIN public.user_role_assignments ura ON ura.user_id = up.id
        WHERE ura.role = 'super_admin'::public.user_role
          AND ura.is_active = true
          AND up.account_status = 'active'
          AND up.is_protected_super_admin = true
      `);
      const cnt = Number(res.rows[0]?.cnt ?? 0);
      return {
        configured: cnt > 0,
        protectedSuperAdminCount: cnt,
        firebaseAuthMode,
        googleSignInEnabled: false,
        publicRegistrationEnabled: false,
        mobileSmsOtpDeprecated: true,
      };
    },

    async findUserByIdentifier(identifier) {
      const norm = identifier.trim().toLowerCase();
      if (!norm) return null;
      const [row] = await db
        .select({ id: userProfiles.id })
        .from(userProfiles)
        .where(
          or(
            sql`lower(${userProfiles.username}) = ${norm}`,
            and(sql`lower(${userProfiles.email}) = ${norm}`, eq(userProfiles.emailVerified, true)),
          ),
        )
        .limit(1);
      return row ? loadUserRecord(db, row.id) : null;
    },

    async findUserByVerifiedEmail(email) {
      const norm = email.trim().toLowerCase();
      const [row] = await db
        .select({ id: userProfiles.id })
        .from(userProfiles)
        .where(and(sql`lower(${userProfiles.email}) = ${norm}`, eq(userProfiles.emailVerified, true)))
        .limit(1);
      return row ? loadUserRecord(db, row.id) : null;
    },

    async findUserById(userId) {
      return loadUserRecord(db, userId);
    },

    async findAccountantCredential(userId) {
      const [row] = await db
        .select({
          userId: accountantCredentials.userId,
          passwordHash: accountantCredentials.passwordHash,
          passwordSalt: accountantCredentials.passwordSalt,
          iterations: accountantCredentials.iterations,
          isTemporary: accountantCredentials.isTemporary,
        })
        .from(accountantCredentials)
        .where(eq(accountantCredentials.userId, userId))
        .limit(1);
      return row ?? null;
    },

    async updateAccountantPassword(userId, hash, salt, iterations, isTemporary, actorUserId, reason, meta) {
      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select({ id: accountantCredentials.id })
          .from(accountantCredentials)
          .where(eq(accountantCredentials.userId, userId))
          .limit(1);
        const now = new Date();
        if (existing) {
          await tx
            .update(accountantCredentials)
            .set({
              passwordHash: hash,
              passwordSalt: salt,
              iterations,
              isTemporary,
              lastResetByUserId: actorUserId,
            })
            .where(eq(accountantCredentials.userId, userId));
        } else {
          await tx.insert(accountantCredentials).values({
            userId,
            passwordHash: hash,
            passwordSalt: salt,
            iterations,
            isTemporary,
            lastResetByUserId: actorUserId,
          });
        }

        await tx
          .update(userProfiles)
          .set({ passwordChangedAt: now, mustChangePassword: isTemporary })
          .where(eq(userProfiles.id, userId));

        // Revoke active sessions on password reset (does NOT clear workstation lock!)
        const revoked = await tx
          .update(authSessions)
          .set({ revokedAt: now, revokedByUserId: actorUserId, revokeReason: reason })
          .where(and(eq(authSessions.userId, userId), isNull(authSessions.revokedAt)))
          .returning({ id: authSessions.id });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId,
          action: "accountant.password_reset",
          entityType: "accountant_credentials",
          entityId: userId,
          newState: { isTemporary, revokedSessions: revoked.length, reason },
          ipAddress: meta.ipAddress ?? null,
        });

        return { revokedSessions: revoked.length };
      });
    },

    async issueActivationCredential(userId, credentialHash, expiresAt, actor, meta) {
      return db.transaction(async (tx) => {
        const now = new Date();
        await tx
          .update(accountActivationCredentials)
          .set({ revokedAt: now })
          .where(
            and(
              eq(accountActivationCredentials.userId, userId),
              isNull(accountActivationCredentials.consumedAt),
              isNull(accountActivationCredentials.revokedAt),
            ),
          );

        const [created] = await tx
          .insert(accountActivationCredentials)
          .values({
            userId,
            credentialHash,
            expiresAt,
            issuedByUserId: actor.userId,
          })
          .returning({ id: accountActivationCredentials.id, expiresAt: accountActivationCredentials.expiresAt });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          action: "auth.activation_credential.issued",
          entityType: "account_activation_credentials",
          entityId: created!.id,
          newState: { targetUserId: userId, expiresAtIso: created!.expiresAt.toISOString() },
          ipAddress: meta.ipAddress ?? null,
        });

        return { id: created!.id, expiresAtIso: created!.expiresAt.toISOString() };
      });
    },

    async verifyAndGetActivationCandidate(username, credentialHash) {
      const norm = username.trim().toLowerCase();
      const [user] = await db
        .select({
          id: userProfiles.id,
          activationStatus: userProfiles.activationStatus,
          accountStatus: userProfiles.accountStatus,
        })
        .from(userProfiles)
        .where(sql`lower(${userProfiles.username}) = ${norm}`)
        .limit(1);
      if (!user) return null;
      if (user.activationStatus === "active") return null;
      // Block suspended/deactivated users from completing activation (F2-2)
      if (user.accountStatus === "suspended" || user.accountStatus === "deactivated") return null;

      const [cred] = await db
        .select({
          id: accountActivationCredentials.id,
          credentialHash: accountActivationCredentials.credentialHash,
          expiresAt: accountActivationCredentials.expiresAt,
          attempts: accountActivationCredentials.attempts,
          maxAttempts: accountActivationCredentials.maxAttempts,
        })
        .from(accountActivationCredentials)
        .where(
          and(
            eq(accountActivationCredentials.userId, user.id),
            isNull(accountActivationCredentials.consumedAt),
            isNull(accountActivationCredentials.revokedAt),
          ),
        )
        .orderBy(desc(accountActivationCredentials.createdAt))
        .limit(1);

      if (!cred) return null;
      if (cred.expiresAt.getTime() <= Date.now() || cred.attempts >= cred.maxAttempts) {
        return null;
      }

      if (!safeEqualStr(cred.credentialHash, credentialHash)) {
        await db
          .update(accountActivationCredentials)
          .set({
            attempts: sql`${accountActivationCredentials.attempts} + 1`,
            ...(cred.attempts + 1 >= cred.maxAttempts ? { revokedAt: new Date() } : {}),
          })
          .where(eq(accountActivationCredentials.id, cred.id));
        return null;
      }

      return { credentialId: cred.id, userId: user.id };
    },

    async findLatestEmailOtpResendAt(email) {
      const norm = email.trim().toLowerCase();
      const rows = await db
        .select({ resendAvailableAt: emailOtpChallenges.resendAvailableAt })
        .from(emailOtpChallenges)
        .where(and(sql`lower(${emailOtpChallenges.email}) = ${norm}`, isNull(emailOtpChallenges.invalidatedAt)))
        .orderBy(desc(emailOtpChallenges.createdAt))
        .limit(1);
      return rows[0]?.resendAvailableAt ?? null;
    },

    async createEmailOtpChallenge(input) {
      const [row] = await db
        .insert(emailOtpChallenges)
        .values({
          userId: input.userId,
          email: input.email.trim().toLowerCase(),
          purpose: input.purpose,
          provider: input.provider,
          codeHash: input.codeHash,
          resendAvailableAt: input.resendAvailableAt,
          expiresAt: input.expiresAt,
          requestId: input.meta.requestId,
          ipAddress: input.meta.ipAddress ?? null,
        })
        .returning({ id: emailOtpChallenges.id });
      return { id: row!.id };
    },

    async getEmailOtpChallenge(id) {
      const [row] = await db
        .select()
        .from(emailOtpChallenges)
        .where(eq(emailOtpChallenges.id, id))
        .limit(1);
      return row ?? null;
    },

    async incrementEmailOtpAttempts(id, invalidate) {
      await db
        .update(emailOtpChallenges)
        .set({
          attempts: sql`${emailOtpChallenges.attempts} + 1`,
          ...(invalidate ? { invalidatedAt: new Date() } : {}),
        })
        .where(eq(emailOtpChallenges.id, id));
    },

    async consumeEmailOtpChallenge(id) {
      const updated = await db
        .update(emailOtpChallenges)
        .set({ consumedAt: new Date() })
        .where(
          and(
            eq(emailOtpChallenges.id, id),
            isNull(emailOtpChallenges.consumedAt),
            isNull(emailOtpChallenges.invalidatedAt),
          ),
        )
        .returning({ id: emailOtpChallenges.id });
      return updated.length === 1;
    },

    async invalidatePendingEmailOtpChallenges(userId, purpose) {
      await db
        .update(emailOtpChallenges)
        .set({ invalidatedAt: new Date() })
        .where(
          and(
            eq(emailOtpChallenges.userId, userId),
            eq(emailOtpChallenges.purpose, purpose),
            isNull(emailOtpChallenges.consumedAt),
            isNull(emailOtpChallenges.invalidatedAt),
          ),
        );
    },

    async createActivationSession(input) {
      const [row] = await db
        .insert(authActivationSessions)
        .values({
          tokenHash: input.tokenHash,
          userId: input.userId,
          credentialId: input.credentialId,
          email: input.email.trim().toLowerCase(),
          expiresAt: input.expiresAt,
        })
        .returning({ id: authActivationSessions.id });
      return { id: row!.id };
    },

    async getActivationSessionByTokenHash(tokenHash) {
      const [row] = await db
        .select({
          id: authActivationSessions.id,
          userId: authActivationSessions.userId,
          credentialId: authActivationSessions.credentialId,
          email: authActivationSessions.email,
          emailVerified: authActivationSessions.emailVerified,
          expiresAt: authActivationSessions.expiresAt,
          consumedAt: authActivationSessions.consumedAt,
        })
        .from(authActivationSessions)
        .where(eq(authActivationSessions.tokenHash, tokenHash))
        .limit(1);
      return row ?? null;
    },

    async markActivationSessionEmailVerified(id) {
      const nowIso = new Date().toISOString();
      const updated = await db
        .update(authActivationSessions)
        .set({ emailVerified: true })
        .where(
          and(
            eq(authActivationSessions.id, id),
            isNull(authActivationSessions.consumedAt),
            sql`${authActivationSessions.expiresAt} > ${nowIso}::timestamptz`,
          ),
        )
        .returning({ id: authActivationSessions.id });
      return updated.length === 1;
    },

    async consumeActivationSession(id) {
      const now = new Date();
      const updated = await db
        .update(authActivationSessions)
        .set({ consumedAt: now })
        .where(
          and(
            eq(authActivationSessions.id, id),
            eq(authActivationSessions.emailVerified, true),
            isNull(authActivationSessions.consumedAt),
            sql`${authActivationSessions.expiresAt} > ${now.toISOString()}::timestamptz`,
          ),
        )
        .returning({ id: authActivationSessions.id });
      return updated.length === 1;
    },

    async createWorkstationChallenge(input) {
      await db.insert(accountantWorkstationChallenges).values({
        userId: input.userId,
        challengeHash: input.challengeHash,
        expiresAt: input.expiresAt,
      });
    },

    async consumeWorkstationChallenge(userId, challengeHash) {
      const now = new Date();
      const updated = await db
        .update(accountantWorkstationChallenges)
        .set({ consumedAt: now })
        .where(
          and(
            eq(accountantWorkstationChallenges.challengeHash, challengeHash),
            eq(accountantWorkstationChallenges.userId, userId),
            isNull(accountantWorkstationChallenges.consumedAt),
            sql`${accountantWorkstationChallenges.expiresAt} > ${now.toISOString()}::timestamptz`,
          ),
        )
        .returning({ id: accountantWorkstationChallenges.id });
      return updated.length === 1;
    },

    async purgeExpiredAuthArtifacts(retentionMinutes = 60) {
      const safeRetention = Math.max(15, Math.floor(retentionMinutes));
      const cutoffIso = new Date(Date.now() - safeRetention * 60_000).toISOString();

      const delAct = await db
        .delete(authActivationSessions)
        .where(sql`${authActivationSessions.expiresAt} < ${cutoffIso}::timestamptz`)
        .returning({ id: authActivationSessions.id });
      const delWs = await db
        .delete(accountantWorkstationChallenges)
        .where(sql`${accountantWorkstationChallenges.expiresAt} < ${cutoffIso}::timestamptz`)
        .returning({ id: accountantWorkstationChallenges.id });
      const delEotp = await db
        .delete(emailOtpChallenges)
        .where(sql`${emailOtpChallenges.expiresAt} < ${cutoffIso}::timestamptz`)
        .returning({ id: emailOtpChallenges.id });
      const delOtp = await db
        .delete(otpChallenges)
        .where(sql`${otpChallenges.expiresAt} < ${cutoffIso}::timestamptz`)
        .returning({ id: otpChallenges.id });

      return {
        activationSessions: delAct.length,
        workstationChallenges: delWs.length,
        emailOtpChallenges: delEotp.length,
        legacyOtpChallenges: delOtp.length,
      };
    },

    async markEmailVerified(userId, email, meta) {
      const norm = email.trim().toLowerCase();
      await db.transaction(async (tx) => {
        // Ensure email is not already bound to a different user
        const [conflict] = await tx
          .select({ id: userProfiles.id })
          .from(userProfiles)
          .where(sql`lower(${userProfiles.email}) = ${norm} AND ${userProfiles.id} <> ${userId}::uuid`)
          .limit(1);
        if (conflict) {
          throw new AuthV2DomainError("CONFLICT", "This email address is already linked to another account.");
        }
        await tx
          .update(userProfiles)
          .set({
            email: norm,
            emailVerified: true,
            emailVerifiedAt: new Date(),
            activationStatus: "email_verified",
          })
          .where(eq(userProfiles.id, userId));

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: userId,
          action: "auth.email.verified",
          entityType: "user_profiles",
          entityId: userId,
          newState: { verified: true },
          ipAddress: meta.ipAddress ?? null,
        });
      });
    },

    async completeUserActivation({ userId, credentialId, email, firebaseUid, authProvider, meta }) {
      await db.transaction(async (tx) => {
        const now = new Date();
        // Single-use atomic consumption of activation credential (enforces expires_at > now() — L-4)
        const consumed = await tx
          .update(accountActivationCredentials)
          .set({ consumedAt: now })
          .where(
            and(
              eq(accountActivationCredentials.id, credentialId),
              isNull(accountActivationCredentials.consumedAt),
              isNull(accountActivationCredentials.revokedAt),
              sql`${accountActivationCredentials.expiresAt} > ${now.toISOString()}::timestamptz`,
            ),
          )
          .returning({ id: accountActivationCredentials.id });
        if (consumed.length !== 1) {
          throw new AuthV2DomainError("UNAUTHORIZED", "Activation credential has expired or already been used.");
        }

        await tx
          .update(userProfiles)
          .set({
            email: email.trim().toLowerCase(),
            emailVerified: true,
            emailVerifiedAt: now,
            firebaseUid,
            authProvider,
            activationStatus: "active",
            accountStatus: "active",
            activatedAt: now,
            passwordChangedAt: now,
            mustChangePassword: false,
          })
          .where(eq(userProfiles.id, userId));

        await tx.insert(accountStatusHistory).values({
          userId,
          previousStatus: "pending",
          newStatus: "active",
          reason: "Account activated via one-time credential and verified email OTP.",
          changedByUserId: userId,
        });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: userId,
          action: "auth.account.activated",
          entityType: "user_profiles",
          entityId: userId,
          newState: { authProvider, activationStatus: "active" },
          ipAddress: meta.ipAddress ?? null,
        });
      });
    },

    async markPasswordChanged(userId, revokeSessions, reason, meta) {
      return db.transaction(async (tx) => {
        const now = new Date();
        await tx
          .update(userProfiles)
          .set({ passwordChangedAt: now, mustChangePassword: false })
          .where(eq(userProfiles.id, userId));

        let revokedCount = 0;
        if (revokeSessions) {
          const r = await tx
            .update(authSessions)
            .set({ revokedAt: now, revokedByUserId: userId, revokeReason: reason })
            .where(and(eq(authSessions.userId, userId), isNull(authSessions.revokedAt)))
            .returning({ id: authSessions.id });
          revokedCount = r.length;
        }

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: userId,
          action: "auth.password.reset_completed",
          entityType: "user_profiles",
          entityId: userId,
          newState: { revokedSessions: revokedCount, reason },
          ipAddress: meta.ipAddress ?? null,
        });

        return revokedCount;
      });
    },

    async getAccountantWorkstationState(userId) {
      const rows = await db
        .select({
          id: accountantWorkstations.id,
          collegeId: accountantWorkstations.collegeId,
          label: accountantWorkstations.label,
          workstationTokenHash: accountantWorkstations.workstationTokenHash,
          publicKeySpki: accountantWorkstations.publicKeySpki,
          keyAlgorithm: accountantWorkstations.keyAlgorithm,
          credentialId: accountantWorkstations.credentialId,
          attestationKind: accountantWorkstations.attestationKind,
          status: accountantWorkstations.status,
          revokedAt: accountantWorkstations.revokedAt,
        })
        .from(accountantWorkstations)
        .where(eq(accountantWorkstations.userId, userId));

      const active = rows
        .filter((r) => r.status === "active" && !r.revokedAt)
        .map(({ revokedAt: _revoked, ...rest }) => rest);
      const revokedCount = rows.filter((r) => r.status === "revoked" || Boolean(r.revokedAt)).length;
      const pendingCount = rows.filter((r) => r.status === "pending_approval" && !r.revokedAt).length;
      return {
        active,
        totalHistoricalCount: rows.length,
        revokedCount,
        pendingCount,
      };
    },

    async listAccountantActiveWorkstations(userId) {
      return db
        .select({
          id: accountantWorkstations.id,
          collegeId: accountantWorkstations.collegeId,
          label: accountantWorkstations.label,
          workstationTokenHash: accountantWorkstations.workstationTokenHash,
          publicKeySpki: accountantWorkstations.publicKeySpki,
          keyAlgorithm: accountantWorkstations.keyAlgorithm,
          credentialId: accountantWorkstations.credentialId,
          attestationKind: accountantWorkstations.attestationKind,
          status: accountantWorkstations.status,
        })
        .from(accountantWorkstations)
        .where(
          and(
            eq(accountantWorkstations.userId, userId),
            eq(accountantWorkstations.status, "active"),
            isNull(accountantWorkstations.revokedAt),
          ),
        );
    },

    async registerAccountantDeviceKey(accountantUserId, input, fingerprintHash, meta) {
      return db.transaction(async (tx) => {
        // Serialize concurrent device-enrollment attempts per accountant account (F3-1)
        await tx.execute(sql`SELECT id FROM public.user_profiles WHERE id = ${accountantUserId}::uuid FOR UPDATE`);

        const [colRow] = await tx
          .select({ collegeId: userCollegeAssignments.collegeId })
          .from(userCollegeAssignments)
          .where(
            and(
              eq(userCollegeAssignments.userId, accountantUserId),
              eq(userCollegeAssignments.isActive, true),
            ),
          )
          .limit(1);
        if (!colRow) {
          throw new AuthV2DomainError("FORBIDDEN", "Accountant is not assigned to any college.");
        }

        // Check ALL historical workstation rows (active, pending, OR revoked!).
        // A revoked workstation must NEVER allow self-re-enrollment without Super Admin approval (F3-1).
        const existingAll = await tx
          .select({ id: accountantWorkstations.id, status: accountantWorkstations.status })
          .from(accountantWorkstations)
          .where(eq(accountantWorkstations.userId, accountantUserId))
          .limit(1);

        if (existingAll.length > 0) {
          throw new AuthV2DomainError(
            "CONFLICT",
            "A workstation has already been registered or revoked for this accountant. Ask Super Admin to authorize a replacement workstation.",
          );
        }

        const [ws] = await tx
          .insert(accountantWorkstations)
          .values({
            userId: accountantUserId,
            collegeId: colRow.collegeId,
            workstationFingerprintHash: fingerprintHash,
            label: input.label,
            publicKeySpki: input.publicKeySpki,
            keyAlgorithm: input.keyAlgorithm,
            credentialId: input.credentialId,
            attestationKind: input.attestationKind,
            status: "active",
            lastVerifiedAt: new Date(),
          })
          .returning({ id: accountantWorkstations.id, status: accountantWorkstations.status });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: accountantUserId,
          actorRole: "accountant",
          collegeId: colRow.collegeId,
          action: "workstation.device_key_registered",
          entityType: "accountant_workstations",
          entityId: ws!.id,
          newState: { label: input.label, attestationKind: input.attestationKind },
          ipAddress: meta.ipAddress ?? null,
        });

        return { workstationId: ws!.id, status: ws!.status as "active" | "pending_approval" };
      });
    },

    async replaceAccountantWorkstationWithEcdsaKey(
      accountantUserId,
      input,
      fingerprintHash,
      actor,
      meta,
    ) {
      if (!actor.roles.includes("super_admin")) {
        throw new AuthV2DomainError(
          "FORBIDDEN",
          "Only Super Admin may authorize a replacement ECDSA P-256 workstation.",
        );
      }

      return db.transaction(async (tx) => {
        await tx.execute(sql`SELECT id FROM public.user_profiles WHERE id = ${accountantUserId}::uuid FOR UPDATE`);

        const [roleRow] = await tx
          .select({ id: userRoleAssignments.id })
          .from(userRoleAssignments)
          .where(
            and(
              eq(userRoleAssignments.userId, accountantUserId),
              eq(userRoleAssignments.role, "accountant"),
              eq(userRoleAssignments.isActive, true),
            ),
          )
          .limit(1);
        if (!roleRow) {
          throw new AuthV2DomainError("FORBIDDEN", "Target user does not hold an active accountant role.");
        }

        const [colRow] = await tx
          .select({ collegeId: userCollegeAssignments.collegeId })
          .from(userCollegeAssignments)
          .where(
            and(
              eq(userCollegeAssignments.userId, accountantUserId),
              eq(userCollegeAssignments.isActive, true),
            ),
          )
          .limit(1);
        if (!colRow) {
          throw new AuthV2DomainError("FORBIDDEN", "Accountant is not assigned to any college.");
        }

        const now = new Date();
        // Revoke all previously active/pending workstations atomically
        const revokedWs = await tx
          .update(accountantWorkstations)
          .set({ status: "revoked", revokedAt: now })
          .where(
            and(
              eq(accountantWorkstations.userId, accountantUserId),
              isNull(accountantWorkstations.revokedAt),
            ),
          )
          .returning({ id: accountantWorkstations.id });

        // Revoke all active sessions so old device tokens cannot continue
        const revokedSessions = await tx
          .update(authSessions)
          .set({
            revokedAt: now,
            revokedByUserId: actor.userId,
            revokeReason: `workstation_replaced_ecdsa: ${input.reason}`,
            workstationVerified: false,
          })
          .where(and(eq(authSessions.userId, accountantUserId), isNull(authSessions.revokedAt)))
          .returning({ id: authSessions.id });

        const [ws] = await tx
          .insert(accountantWorkstations)
          .values({
            userId: accountantUserId,
            collegeId: colRow.collegeId,
            workstationFingerprintHash: fingerprintHash,
            label: input.label,
            publicKeySpki: input.publicKeySpki,
            keyAlgorithm: input.keyAlgorithm,
            credentialId: input.credentialId,
            attestationKind: input.attestationKind,
            status: "active",
            approvedByUserId: actor.userId,
            lastVerifiedAt: now,
          })
          .returning({ id: accountantWorkstations.id });

        await tx.insert(adminActionHistory).values({
          actorUserId: actor.userId,
          targetUserId: accountantUserId,
          collegeId: colRow.collegeId,
          actionType: "workstation.replaced_ecdsa",
          reason: input.reason,
          requestId: meta.requestId,
          payload: {
            newWorkstationId: ws!.id,
            credentialId: input.credentialId,
            revokedWorkstations: revokedWs.length,
            revokedSessions: revokedSessions.length,
          },
        });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: "super_admin",
          collegeId: colRow.collegeId,
          action: "workstation.replaced_ecdsa",
          entityType: "accountant_workstations",
          entityId: ws!.id,
          newState: {
            accountantUserId,
            attestationKind: input.attestationKind,
            revokedWorkstations: revokedWs.length,
            revokedSessions: revokedSessions.length,
          },
          ipAddress: meta.ipAddress ?? null,
        });

        return {
          workstationId: ws!.id,
          status: "active" as const,
          revokedWorkstations: revokedWs.length,
          revokedSessions: revokedSessions.length,
        };
      });
    },

    async touchWorkstationVerified(workstationId) {
      await db
        .update(accountantWorkstations)
        .set({ lastVerifiedAt: new Date() })
        .where(eq(accountantWorkstations.id, workstationId));
    },

    async provisionStudentV2(input, credentialHash, expiresAt, actor, meta) {
      const [college] = await db
        .select({ id: colleges.id })
        .from(colleges)
        .where(eq(colleges.slug, input.collegeSlug))
        .limit(1);
      if (!college) throw new AuthV2DomainError("NOT_FOUND", "Selected college not found.");

      return db.transaction(async (tx) => {
        // Strict cross-college & parent-child academic hierarchy validation (M-4)
        const [yearRow] = await tx
          .select({ id: academicYears.id })
          .from(academicYears)
          .where(eq(academicYears.id, input.academicYearId))
          .limit(1);
        if (!yearRow) {
          throw new AuthV2DomainError("VALIDATION_ERROR", "Selected academic year was not found.");
        }

        const [courseRow] = await tx
          .select({ id: courses.id, collegeId: courses.collegeId })
          .from(courses)
          .where(eq(courses.id, input.courseId))
          .limit(1);
        if (!courseRow || courseRow.collegeId !== college.id) {
          throw new AuthV2DomainError(
            "VALIDATION_ERROR",
            "Selected course does not belong to the specified college.",
          );
        }

        const [classRow] = await tx
          .select({
            id: classes.id,
            collegeId: classes.collegeId,
            courseId: classes.courseId,
            academicYearId: classes.academicYearId,
          })
          .from(classes)
          .where(eq(classes.id, input.classId))
          .limit(1);
        if (
          !classRow ||
          classRow.collegeId !== college.id ||
          classRow.courseId !== input.courseId ||
          classRow.academicYearId !== input.academicYearId
        ) {
          throw new AuthV2DomainError(
            "VALIDATION_ERROR",
            "Selected class does not match the specified college, course, or academic year.",
          );
        }

        const [sectionRow] = await tx
          .select({ id: sections.id, classId: sections.classId })
          .from(sections)
          .where(eq(sections.id, input.sectionId))
          .limit(1);
        if (!sectionRow || sectionRow.classId !== input.classId) {
          throw new AuthV2DomainError(
            "VALIDATION_ERROR",
            "Selected section does not belong to the specified class.",
          );
        }

        const [dupUser] = await tx
          .select({ id: userProfiles.id })
          .from(userProfiles)
          .where(sql`lower(${userProfiles.username}) = ${input.username}`)
          .limit(1);
        if (dupUser) {
          throw new AuthV2DomainError("CONFLICT", "This username is already assigned.");
        }

        const [user] = await tx
          .insert(userProfiles)
          .values({
            username: input.username,
            fullName: input.fullName,
            primaryMobile: input.phone,
            accountStatus: "pending",
            authProvider: "firebase_email",
            activationStatus: "pending_activation",
          })
          .returning({ id: userProfiles.id });
        const userId = user!.id;

        await tx.insert(userRoleAssignments).values({
          userId,
          role: "student",
          isActive: true,
          assignedByUserId: actor.userId,
        });
        await tx.insert(userCollegeAssignments).values({
          userId,
          collegeId: college.id,
          isPrimary: true,
          isActive: true,
        });
        await tx.insert(userMobileNumbers).values({
          userId,
          mobileE164: input.phone,
          isPrimary: true,
          isVerified: true,
          verifiedAt: new Date(),
        });

        const [student] = await tx
          .insert(studentProfiles)
          .values({
            userId,
            collegeId: college.id,
            admissionNumber: input.admissionNumber,
            fullName: input.fullName,
            status: "active",
          })
          .returning({ id: studentProfiles.id });

        await tx.insert(studentAdmissions).values({
          studentId: student!.id,
          collegeId: college.id,
          courseId: input.courseId,
          academicYearId: input.academicYearId,
          admissionNumber: input.admissionNumber,
          admittedOn: input.admittedOn,
        });

        await tx.insert(studentEnrollments).values({
          studentId: student!.id,
          collegeId: college.id,
          courseId: input.courseId,
          classId: input.classId,
          sectionId: input.sectionId,
          academicYearId: input.academicYearId,
          rollNumber: input.rollNumber ?? null,
          status: "enrolled",
        });

        await tx.insert(accountActivationCredentials).values({
          userId,
          credentialHash,
          expiresAt,
          issuedByUserId: actor.userId,
        });

        await tx.insert(adminActionHistory).values({
          actorUserId: actor.userId,
          targetUserId: userId,
          collegeId: college.id,
          actionType: "auth_v2.student.provisioned",
          reason: "Provisioned student account with immutable username and one-time activation credential.",
          requestId: meta.requestId,
          payload: { username: input.username, admissionNumber: input.admissionNumber },
        });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: college.id,
          action: "auth_v2.student.provisioned",
          entityType: "user_profiles",
          entityId: userId,
          newState: { username: input.username, activationStatus: "pending_activation" },
          ipAddress: meta.ipAddress ?? null,
        });

        return {
          userId,
          username: input.username,
          role: "student",
          accountStatus: "pending",
          activationStatus: "pending_activation",
          activationExpiresAtIso: expiresAt.toISOString(),
          collegeSlug: input.collegeSlug,
          message: "Student account provisioned. Share the one-time activation credential securely (shown once).",
        };
      });
    },

    async provisionFacultyV2() {
      throw new AuthV2DomainError(
        "FORBIDDEN",
        "Faculty is a non-login academic profile ONLY and cannot be provisioned with login credentials. Use academic faculty profile management instead.",
      );
    },

    async provisionPrincipalV2(input, firebaseUid, actor, meta) {
      return db.transaction(async (tx) => {
        // Serialize group-wide single Principal rule
        await tx.execute(sql`SELECT id FROM public.colleges ORDER BY slug FOR UPDATE`);

        const activePrins = await tx.execute<{ user_id: string }>(sql`
          SELECT ura.user_id
          FROM public.user_role_assignments ura
          INNER JOIN public.user_profiles up ON up.id = ura.user_id
          WHERE ura.role = 'principal'::public.user_role
            AND ura.is_active = true
            AND up.account_status = 'active'
        `);

        if (activePrins.rows.length > 0 && !input.replaceExisting) {
          throw new AuthV2DomainError(
            "CONFLICT",
            "An active Principal already exists across the institution group. Enable replaceExisting explicitly.",
          );
        }

        const now = new Date();
        for (const prev of activePrins.rows) {
          await tx
            .update(userRoleAssignments)
            .set({ isActive: false, revokedAt: now })
            .where(and(eq(userRoleAssignments.userId, prev.user_id), eq(userRoleAssignments.role, "principal")));
          await tx
            .update(userProfiles)
            .set({ accountStatus: "deactivated", deactivatedAt: now })
            .where(eq(userProfiles.id, prev.user_id));
          await tx
            .update(authSessions)
            .set({ revokedAt: now, revokedByUserId: actor.userId, revokeReason: input.reason ?? "Replaced as Principal" })
            .where(and(eq(authSessions.userId, prev.user_id), isNull(authSessions.revokedAt)));
        }

        const [user] = await tx
          .insert(userProfiles)
          .values({
            username: input.username,
            fullName: input.fullName,
            email: input.email.trim().toLowerCase(),
            emailVerified: true,
            emailVerifiedAt: now,
            firebaseUid,
            authProvider: "firebase_email",
            activationStatus: "active",
            accountStatus: "active",
            activatedAt: now,
            passwordChangedAt: now,
          })
          .returning({ id: userProfiles.id });
        const userId = user!.id;

        await tx.insert(userRoleAssignments).values({
          userId,
          role: "principal",
          isActive: true,
          assignedByUserId: actor.userId,
        });

        await tx.insert(adminActionHistory).values({
          actorUserId: actor.userId,
          targetUserId: userId,
          actionType: input.replaceExisting ? "auth_v2.principal.replaced" : "auth_v2.principal.provisioned",
          reason: input.reason ?? "Provisioned Principal account with verified email.",
          requestId: meta.requestId,
          payload: { username: input.username, emailVerified: true },
        });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          action: input.replaceExisting ? "principal.replaced" : "principal.provisioned",
          entityType: "user_profiles",
          entityId: userId,
          newState: { username: input.username, emailVerified: true, authProvider: "firebase_email" },
          ipAddress: meta.ipAddress ?? null,
        });

        return {
          userId,
          username: input.username,
          role: "principal",
          accountStatus: "active",
          activationStatus: "active",
          emailVerified: true,
          collegeSlug: null,
          message: "Principal provisioned with verified email (no OTP activation required).",
        };
      });
    },

    async provisionAccountantV2(input, passwordHash, passwordSalt, iterations, actor, meta) {
      return db.transaction(async (tx) => {
        const [col] = await tx
          .select({ id: colleges.id, name: colleges.name })
          .from(colleges)
          .where(eq(colleges.slug, input.collegeSlug))
          .limit(1);
        if (!col) throw new AuthV2DomainError("NOT_FOUND", "College not found.");

        await tx.execute(sql`SELECT id FROM public.colleges WHERE id = ${col.id}::uuid FOR UPDATE`);

        const activeAcc = await tx.execute<{ user_id: string }>(sql`
          SELECT ura.user_id
          FROM public.user_role_assignments ura
          INNER JOIN public.user_college_assignments uca ON uca.user_id = ura.user_id
          INNER JOIN public.user_profiles up ON up.id = ura.user_id
          WHERE ura.role = 'accountant'::public.user_role
            AND ura.is_active = true
            AND uca.college_id = ${col.id}::uuid
            AND uca.is_active = true
            AND up.account_status = 'active'
        `);

        if (activeAcc.rows.length > 0 && !input.replaceExisting) {
          throw new AuthV2DomainError(
            "CONFLICT",
            `An active Accountant already exists for ${col.name}. Enable replaceExisting explicitly.`,
          );
        }

        const now = new Date();
        for (const prev of activeAcc.rows) {
          await tx
            .update(userRoleAssignments)
            .set({ isActive: false, revokedAt: now })
            .where(and(eq(userRoleAssignments.userId, prev.user_id), eq(userRoleAssignments.role, "accountant")));
          await tx
            .update(userProfiles)
            .set({ accountStatus: "deactivated", deactivatedAt: now })
            .where(eq(userProfiles.id, prev.user_id));
          await tx
            .update(accountantWorkstations)
            .set({ status: "revoked", revokedAt: now })
            .where(and(eq(accountantWorkstations.userId, prev.user_id), isNull(accountantWorkstations.revokedAt)));
          await tx
            .update(authSessions)
            .set({ revokedAt: now, revokedByUserId: actor.userId, revokeReason: input.reason ?? "Replaced as Accountant" })
            .where(and(eq(authSessions.userId, prev.user_id), isNull(authSessions.revokedAt)));
        }

        const [user] = await tx
          .insert(userProfiles)
          .values({
            username: input.username,
            fullName: input.fullName,
            email: null, // Accountant accounts intentionally have NO email and NO fake email!
            emailVerified: false,
            authProvider: "accountant_local",
            activationStatus: "active",
            accountStatus: "active",
            activatedAt: now,
            passwordChangedAt: now,
            mustChangePassword: input.isTemporaryPassword,
          })
          .returning({ id: userProfiles.id });
        const userId = user!.id;

        await tx.insert(userRoleAssignments).values({
          userId,
          role: "accountant",
          isActive: true,
          assignedByUserId: actor.userId,
        });
        await tx.insert(userCollegeAssignments).values({
          userId,
          collegeId: col.id,
          isPrimary: true,
          isActive: true,
        });
        await tx.insert(accountantCredentials).values({
          userId,
          passwordHash,
          passwordSalt,
          iterations,
          isTemporary: input.isTemporaryPassword,
          lastResetByUserId: actor.userId,
        });

        await tx.insert(adminActionHistory).values({
          actorUserId: actor.userId,
          targetUserId: userId,
          collegeId: col.id,
          actionType: input.replaceExisting ? "auth_v2.accountant.replaced" : "auth_v2.accountant.provisioned",
          reason: input.reason ?? "Provisioned email-free accountant account with PBKDF2-SHA256 verifier.",
          requestId: meta.requestId,
          payload: { username: input.username, collegeSlug: input.collegeSlug, mustChangePassword: input.isTemporaryPassword },
        });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: col.id,
          action: input.replaceExisting ? "accountant.replaced" : "accountant.provisioned",
          entityType: "user_profiles",
          entityId: userId,
          newState: { username: input.username, authProvider: "accountant_local", mustChangePassword: input.isTemporaryPassword },
          ipAddress: meta.ipAddress ?? null,
        });

        return {
          userId,
          username: input.username,
          role: "accountant",
          accountStatus: "active",
          activationStatus: "active",
          collegeSlug: input.collegeSlug,
          mustChangePassword: input.isTemporaryPassword,
          message: "Accountant provisioned (username + password only, no email). Workstation binding required on first login.",
        };
      });
    },

    async provisionAttendantV2(input, firebaseUid, actor, meta) {
      return db.transaction(async (tx) => {
        const [col] = await tx
          .select({ id: colleges.id, name: colleges.name, slug: colleges.slug })
          .from(colleges)
          .where(eq(colleges.slug, input.collegeSlug))
          .limit(1);
        if (!col) throw new AuthV2DomainError("NOT_FOUND", "College not found.");

        await tx.execute(sql`SELECT id FROM public.colleges WHERE id = ${col.id}::uuid FOR UPDATE`);

        const [dupUser] = await tx
          .select({ id: userProfiles.id })
          .from(userProfiles)
          .where(
            or(
              sql`lower(${userProfiles.username}) = ${input.username}`,
              sql`lower(${userProfiles.email}) = ${input.email.trim().toLowerCase()}`,
            ),
          )
          .limit(1);
        if (dupUser) {
          throw new AuthV2DomainError("CONFLICT", "A user with this username or email already exists.");
        }

        const existingActive = await tx
          .select({ id: attendantAssignments.id, userId: attendantAssignments.userId })
          .from(attendantAssignments)
          .where(
            and(
              eq(attendantAssignments.collegeId, col.id),
              eq(attendantAssignments.isActive, true),
            ),
          );

        if (existingActive.length > 0 && !input.replaceExisting) {
          throw new AuthV2DomainError(
            "CONFLICT",
            `An active Attendant already exists for ${col.name}. Enable replaceExisting explicitly.`,
          );
        }

        const now = new Date();
        for (const prev of existingActive) {
          await tx
            .update(attendantAssignments)
            .set({ isActive: false, revokedAt: now })
            .where(eq(attendantAssignments.id, prev.id));
          await tx
            .update(userRoleAssignments)
            .set({ isActive: false, revokedAt: now })
            .where(
              and(
                eq(userRoleAssignments.userId, prev.userId),
                sql`${userRoleAssignments.role}::text = 'attendant'`,
              ),
            );
          await tx
            .update(userCollegeAssignments)
            .set({ isActive: false })
            .where(
              and(
                eq(userCollegeAssignments.userId, prev.userId),
                eq(userCollegeAssignments.collegeId, col.id),
              ),
            );
          await tx
            .update(userProfiles)
            .set({ accountStatus: "deactivated", deactivatedAt: now })
            .where(eq(userProfiles.id, prev.userId));
          await tx
            .update(authSessions)
            .set({
              revokedAt: now,
              revokedByUserId: actor.userId,
              revokeReason: input.reason ?? "Replaced as college Attendant",
            })
            .where(and(eq(authSessions.userId, prev.userId), isNull(authSessions.revokedAt)));
        }

        const [user] = await tx
          .insert(userProfiles)
          .values({
            username: input.username,
            fullName: input.fullName,
            email: input.email.trim().toLowerCase(),
            emailVerified: true,
            emailVerifiedAt: now,
            primaryMobile: input.phone?.trim() || null,
            firebaseUid,
            authProvider: "firebase_email",
            activationStatus: "active",
            accountStatus: "active",
            activatedAt: now,
            passwordChangedAt: now,
          })
          .returning({ id: userProfiles.id });
        const userId = user!.id;

        await tx.insert(userRoleAssignments).values({
          userId,
          role: "attendant",
          isActive: true,
          assignedByUserId: actor.userId,
        });
        await tx.insert(userCollegeAssignments).values({
          userId,
          collegeId: col.id,
          isPrimary: true,
          isActive: true,
        });
        await tx.insert(attendantAssignments).values({
          userId,
          collegeId: col.id,
          isActive: true,
          assignedByUserId: actor.userId,
        });

        await tx.insert(adminActionHistory).values({
          actorUserId: actor.userId,
          targetUserId: userId,
          collegeId: col.id,
          actionType: input.replaceExisting
            ? "auth_v2.attendant.replaced"
            : "auth_v2.attendant.provisioned",
          reason: input.reason ?? `Provisioned Attendant for ${col.name}.`,
          requestId: meta.requestId,
          payload: { username: input.username, collegeSlug: col.slug },
        });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: col.id,
          action: input.replaceExisting ? "attendant.replaced" : "attendant.provisioned",
          entityType: "attendant_assignments",
          entityId: userId,
          newState: { username: input.username, collegeSlug: col.slug, emailVerified: true },
          ipAddress: meta.ipAddress ?? null,
        });

        return {
          userId,
          username: input.username,
          role: "attendant",
          accountStatus: "active",
          activationStatus: "active",
          emailVerified: true,
          collegeSlug: col.slug,
          message: `Attendant provisioned for ${col.name}. Only one active Attendant is permitted per college.`,
        };
      });
    },

    async listAttendantCollegeSlots(): Promise<AttendantCollegeSlot[]> {
      const colRows = await db
        .select({ id: colleges.id, slug: colleges.slug, name: colleges.name })
        .from(colleges)
        .orderBy(colleges.slug);

      const assignRows = await db.execute<{
        college_id: string;
        user_id: string;
        username: string | null;
        full_name: string;
        email: string | null;
        account_status: string;
        is_active: boolean;
        assigned_at: Date | string;
        revoked_at: Date | string | null;
      }>(sql`
        SELECT
          aa.college_id,
          aa.user_id,
          up.username,
          up.full_name,
          up.email,
          up.account_status::text AS account_status,
          aa.is_active,
          aa.assigned_at,
          aa.revoked_at
        FROM public.attendant_assignments aa
        INNER JOIN public.user_profiles up ON up.id = aa.user_id
        ORDER BY aa.is_active DESC, aa.assigned_at DESC
      `);

      return colRows.map((col) => {
        const rows = assignRows.rows.filter((r) => r.college_id === col.id);
        const cur = rows.find((r) => r.is_active);
        return {
          collegeId: col.id,
          collegeSlug: col.slug as CollegeSlug,
          collegeName: col.name,
          current: cur
            ? {
                userId: cur.user_id,
                username: cur.username,
                fullName: cur.full_name,
                email: cur.email,
                accountStatus: cur.account_status,
                assignedAtIso: new Date(cur.assigned_at).toISOString(),
              }
            : null,
          history: rows
            .filter((r) => !r.is_active)
            .map((r) => ({
              userId: r.user_id,
              username: r.username,
              fullName: r.full_name,
              email: r.email,
              accountStatus: r.account_status,
              assignedAtIso: new Date(r.assigned_at).toISOString(),
              revokedAtIso: r.revoked_at ? new Date(r.revoked_at).toISOString() : null,
            })),
        };
      });
    },

    async reissueActivationCredentialForProfile(kind, profileId, credentialHash, expiresAt, actor, meta) {
      if (kind === "faculty") {
        throw new AuthV2DomainError(
          "FORBIDDEN",
          "Faculty is a non-login academic profile ONLY and cannot receive activation credentials.",
        );
      }
      const [st] = await db
        .select({ userId: studentProfiles.userId })
        .from(studentProfiles)
        .where(eq(studentProfiles.id, profileId))
        .limit(1);
      const userId = st?.userId ?? null;
      if (!userId) {
        throw new AuthV2DomainError("NOT_FOUND", `${kind} profile or linked user account not found.`);
      }
      const u = await loadUserRecord(db, userId);
      if (!u) throw new AuthV2DomainError("NOT_FOUND", "Linked user account not found.");
      // Never reset activation_status or revoke sessions on an already-active account (F2-4)
      if (u.activationStatus === "active" || u.accountStatus === "active") {
        throw new AuthV2DomainError(
          "CONFLICT",
          "This account is already activated. Use the email OTP password-reset flow instead.",
        );
      }

      await db.transaction(async (tx) => {
        const now = new Date();
        await tx
          .update(accountActivationCredentials)
          .set({ revokedAt: now })
          .where(
            and(
              eq(accountActivationCredentials.userId, userId!),
              isNull(accountActivationCredentials.consumedAt),
              isNull(accountActivationCredentials.revokedAt),
            ),
          );
        await tx.insert(accountActivationCredentials).values({
          userId: userId!,
          credentialHash,
          expiresAt,
          issuedByUserId: actor.userId,
        });
        await tx
          .update(userProfiles)
          .set({ activationStatus: "pending_activation" })
          .where(eq(userProfiles.id, userId!));
        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          action: "auth.activation_credential.reissued",
          entityType: "user_profiles",
          entityId: userId!,
          newState: { kind, expiresAtIso: expiresAt.toISOString() },
          ipAddress: meta.ipAddress ?? null,
        });
      });

      return { userId, username: u.username, expiresAtIso: expiresAt.toISOString() };
    },
  };
}
