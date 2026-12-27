import { and, asc, desc, eq, gt, isNull, or, sql } from "drizzle-orm";
import {
  ROLE_PORTAL_PATHS,
  type AuthSessionUser,
  type CollegeSlug,
  type MobileChangeRequestInput,
  type ProvisionFacultyInput,
  type ProvisionStudentInput,
  type RegisterWorkstationInput,
  type UpdateAccountStatusInput,
  type UserRole,
} from "@ddr/contracts";
import type { DdrDatabase } from "../client.ts";
import {
  accountStatusHistory,
  accountantWorkstations,
  auditLogs,
  authSessions,
  classTeacherAssignments,
  colleges,
  deviceRegistrations,
  facultyCourseAssignments,
  facultyProfiles,
  mobileNumberChangeRequests,
  otpChallenges,
  studentAdmissions,
  studentEnrollments,
  studentProfiles,
  userCollegeAssignments,
  userMobileNumbers,
  userProfiles,
  userRoleAssignments,
} from "../schema/index.ts";

const ROLE_PRECEDENCE: readonly UserRole[] = [
  "super_admin",
  "principal",
  "accountant",
  "faculty",
  "student",
];

function pickPrimaryRole(roles: UserRole[]): UserRole {
  for (const role of ROLE_PRECEDENCE) {
    if (roles.includes(role)) return role;
  }
  return "student";
}

export interface RequestMeta {
  requestId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface StoredOtpChallenge {
  id: string;
  userId: string | null;
  phoneE164: string;
  identifierHint: string | null;
  purpose: "login" | "account_recovery" | "mobile_change";
  provider: "dev_simulator" | "supabase_auth" | "dlt_sms";
  codeHash: string;
  attempts: number;
  maxAttempts: number;
  resendAvailableAt: Date;
  expiresAt: Date;
  consumedAt: Date | null;
  invalidatedAt: Date | null;
}

export interface AuthRepository {
  resolveUserIdentity(
    userId: string,
    sessionMeta?: { workstationVerified: boolean; workstationId: string | null },
  ): Promise<AuthSessionUser | null>;
  findStudentByIdentifierAndPhone(
    identifier: string,
    phoneE164: string,
  ): Promise<{ userId: string; accountStatus: string; studentId: string } | null>;
  findStaffByPhone(
    phoneE164: string,
  ): Promise<{ userId: string; accountStatus: string; roles: UserRole[] } | null>;
  findLatestOtpResendAt(phoneE164: string): Promise<Date | null>;
  createOtpChallenge(input: {
    userId: string | null;
    phoneE164: string;
    identifierHint?: string | null;
    purpose: "login" | "account_recovery" | "mobile_change";
    provider: "dev_simulator" | "supabase_auth" | "dlt_sms";
    codeHash: string;
    maxAttempts: number;
    resendAvailableAt: Date;
    expiresAt: Date;
    meta: RequestMeta;
  }): Promise<StoredOtpChallenge>;
  getOtpChallengeById(challengeId: string): Promise<StoredOtpChallenge | null>;
  incrementOtpAttempts(challengeId: string, invalidate: boolean): Promise<void>;
  consumeOtpChallenge(challengeId: string): Promise<boolean>;
  verifyWorkstationTokenHash(
    userId: string,
    tokenHash: string,
  ): Promise<{ workstationId: string; collegeId: string } | null>;
  upsertDeviceRegistration(input: {
    userId: string;
    fingerprintHash: string;
    deviceLabel?: string | null;
    platform?: string | null;
    roles: UserRole[];
  }): Promise<{ deviceRegistrationId: string; status: "active" | "pending_approval" | "revoked" }>;
  createSession(input: {
    userId: string;
    roleSnapshot: UserRole;
    deviceRegistrationId?: string | null;
    workstationVerified: boolean;
    workstationId?: string | null;
    accessTokenHash: string;
    refreshTokenHash: string;
    expiresAt: Date;
    refreshExpiresAt: Date;
    meta: RequestMeta;
  }): Promise<{ sessionId: string }>;
  findActiveSessionByAccessHash(accessTokenHash: string): Promise<{
    sessionId: string;
    userId: string;
    expiresAt: Date;
    workstationVerified: boolean;
    workstationId: string | null;
  } | null>;
  rotateSessionByRefreshHash(input: {
    currentRefreshHash: string;
    newAccessTokenHash: string;
    newRefreshTokenHash: string;
    newExpiresAt: Date;
    newRefreshExpiresAt: Date;
  }): Promise<{
    sessionId: string;
    userId: string;
    workstationVerified: boolean;
    workstationId: string | null;
  } | null>;
  revokeSessionById(
    sessionId: string,
    revokedByUserId: string | null,
    reason: string,
    meta: RequestMeta,
  ): Promise<void>;
  revokeAllUserSessions(
    targetUserId: string,
    revokedByUserId: string,
    reason: string,
    meta: RequestMeta,
  ): Promise<number>;
  writeAuditLog(entry: {
    requestId: string;
    actorUserId: string | null;
    actorRole: UserRole | null;
    collegeId?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    previousState?: Record<string, unknown> | null;
    newState?: Record<string, unknown> | null;
    ipAddress?: string | null;
    userAgent?: string | null;
  }): Promise<void>;
  provisionStudent(
    input: ProvisionStudentInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ userId: string; studentId: string; enrollmentId: string; admissionNumber: string }>;
  provisionFaculty(
    input: ProvisionFacultyInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ userId: string; facultyId: string; employeeCode: string }>;
  updateAccountStatus(
    targetUserId: string,
    input: UpdateAccountStatusInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ ok: true; status: string } | { ok: false; reason: "NOT_FOUND" | "PROTECTED_SUPER_ADMIN" }>;
  createMobileChangeRequest(
    targetUserId: string,
    input: MobileChangeRequestInput,
    newPhoneE164: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ ok: true; requestId: string } | { ok: false; reason: "NOT_FOUND" | "PROTECTED_SUPER_ADMIN" }>;
  completeMobileChangeRequest(
    changeRequestId: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ ok: true; userId: string; revokedSessions: number } | { ok: false; reason: "NOT_FOUND" | "INVALID_STATUS" }>;
  registerAccountantWorkstation(
    accountantUserId: string,
    input: RegisterWorkstationInput,
    fingerprintHash: string,
    tokenHash: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<
    | { ok: true; workstationId: string }
    | {
        ok: false;
        reason:
          | "FORBIDDEN"
          | "USER_NOT_FOUND"
          | "USER_INACTIVE"
          | "NOT_AN_ACCOUNTANT"
          | "COLLEGE_NOT_FOUND"
          | "COLLEGE_NOT_ASSIGNED";
      }
  >;
  revokeAccountantWorkstation(
    accountantUserId: string,
    workstationId: string,
    reason: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ ok: true; revokedSessions: number } | { ok: false; reason: "NOT_FOUND" }>;
}

export function createDrizzleAuthRepository(rawDb: unknown): AuthRepository {
  const db = rawDb as DdrDatabase;

  return {
    async resolveUserIdentity(userId, sessionMeta) {
      const [profile] = await db
        .select({
          id: userProfiles.id,
          fullName: userProfiles.fullName,
          accountStatus: userProfiles.accountStatus,
        })
        .from(userProfiles)
        .where(eq(userProfiles.id, userId))
        .limit(1);

      if (!profile) return null;

      const roleRows = await db
        .select({ role: userRoleAssignments.role })
        .from(userRoleAssignments)
        .where(and(eq(userRoleAssignments.userId, userId), eq(userRoleAssignments.isActive, true)));

      const roles = roleRows.map((r) => r.role);
      if (roles.length === 0) return null;

      const collegeRows = await db
        .select({ slug: colleges.slug })
        .from(userCollegeAssignments)
        .innerJoin(colleges, eq(userCollegeAssignments.collegeId, colleges.id))
        .where(
          and(
            eq(userCollegeAssignments.userId, userId),
            eq(userCollegeAssignments.isActive, true),
          ),
        )
        .orderBy(asc(colleges.slug));

      const collegeSlugs = collegeRows.map((c) => c.slug);
      const primaryRole = pickPrimaryRole(roles);

      let student: AuthSessionUser["student"] = null;
      if (roles.includes("student")) {
        const [st] = await db
          .select({
            id: studentProfiles.id,
            admissionNumber: studentProfiles.admissionNumber,
            collegeSlug: colleges.slug,
          })
          .from(studentProfiles)
          .innerJoin(colleges, eq(studentProfiles.collegeId, colleges.id))
          .where(eq(studentProfiles.userId, userId))
          .limit(1);

        if (st) {
          const [enr] = await db
            .select({
              id: studentEnrollments.id,
              courseId: studentEnrollments.courseId,
              classId: studentEnrollments.classId,
              sectionId: studentEnrollments.sectionId,
              academicYearId: studentEnrollments.academicYearId,
              rollNumber: studentEnrollments.rollNumber,
              status: studentEnrollments.status,
            })
            .from(studentEnrollments)
            .where(
              and(
                eq(studentEnrollments.studentId, st.id),
                eq(studentEnrollments.status, "enrolled"),
              ),
            )
            .orderBy(desc(studentEnrollments.createdAt))
            .limit(1);

          student = {
            id: st.id,
            collegeSlug: st.collegeSlug,
            admissionNumber: st.admissionNumber,
            activeEnrollment: enr
              ? {
                  enrollmentId: enr.id,
                  courseId: enr.courseId,
                  classId: enr.classId,
                  sectionId: enr.sectionId,
                  academicYearId: enr.academicYearId,
                  rollNumber: enr.rollNumber,
                  status: enr.status,
                }
              : null,
          };
        }
      }

      let faculty: AuthSessionUser["faculty"] = null;
      if (roles.includes("faculty")) {
        const [fp] = await db
          .select({
            id: facultyProfiles.id,
            employeeCode: facultyProfiles.employeeCode,
            designation: facultyProfiles.designation,
            collegeSlug: colleges.slug,
          })
          .from(facultyProfiles)
          .innerJoin(colleges, eq(facultyProfiles.collegeId, colleges.id))
          .where(and(eq(facultyProfiles.userId, userId), eq(facultyProfiles.isActive, true)))
          .limit(1);

        if (fp) {
          const courseRows = await db
            .select({
              courseId: facultyCourseAssignments.courseId,
              subjectId: facultyCourseAssignments.subjectId,
              sectionId: facultyCourseAssignments.sectionId,
              academicYearId: facultyCourseAssignments.academicYearId,
            })
            .from(facultyCourseAssignments)
            .where(
              and(
                eq(facultyCourseAssignments.facultyId, fp.id),
                eq(facultyCourseAssignments.isActive, true),
              ),
            );

          const classRows = await db
            .select({
              classId: classTeacherAssignments.classId,
              sectionId: classTeacherAssignments.sectionId,
              academicYearId: classTeacherAssignments.academicYearId,
            })
            .from(classTeacherAssignments)
            .where(
              and(
                eq(classTeacherAssignments.facultyId, fp.id),
                eq(classTeacherAssignments.isActive, true),
              ),
            );

          faculty = {
            id: fp.id,
            collegeSlug: fp.collegeSlug,
            employeeCode: fp.employeeCode,
            designation: fp.designation,
            courseTeacherAssignments: courseRows,
            classTeacherAssignments: classRows,
          };
        }
      }

      let accountant: AuthSessionUser["accountant"] = null;
      if (roles.includes("accountant")) {
        accountant = {
          assignedCollegeSlugs: collegeSlugs,
          workstationVerified: sessionMeta?.workstationVerified ?? false,
          workstationId: sessionMeta?.workstationId ?? null,
        };
      }

      return {
        userId: profile.id,
        fullName: profile.fullName,
        accountStatus: profile.accountStatus,
        primaryRole,
        roles,
        collegeSlugs,
        portalPath: ROLE_PORTAL_PATHS[primaryRole],
        workstationVerified: sessionMeta?.workstationVerified ?? false,
        student,
        faculty,
        accountant,
      };
    },

    async findStudentByIdentifierAndPhone(identifier, phoneE164) {
      const normalizedId = identifier.trim();
      const rows = await db
        .select({
          userId: userProfiles.id,
          accountStatus: userProfiles.accountStatus,
          studentId: studentProfiles.id,
        })
        .from(studentProfiles)
        .innerJoin(userProfiles, eq(studentProfiles.userId, userProfiles.id))
        .innerJoin(
          userRoleAssignments,
          and(
            eq(userRoleAssignments.userId, userProfiles.id),
            eq(userRoleAssignments.role, "student"),
            eq(userRoleAssignments.isActive, true),
          ),
        )
        .leftJoin(studentEnrollments, eq(studentEnrollments.studentId, studentProfiles.id))
        .leftJoin(userMobileNumbers, eq(userMobileNumbers.userId, userProfiles.id))
        .where(
          and(
            or(
              eq(studentProfiles.admissionNumber, normalizedId),
              eq(studentEnrollments.rollNumber, normalizedId),
            ),
            or(
              eq(userProfiles.primaryMobile, phoneE164),
              eq(userMobileNumbers.mobileE164, phoneE164),
            ),
          ),
        )
        .limit(1);

      return rows[0] ?? null;
    },

    async findStaffByPhone(phoneE164) {
      const userRows = await db
        .select({
          userId: userProfiles.id,
          accountStatus: userProfiles.accountStatus,
        })
        .from(userProfiles)
        .leftJoin(userMobileNumbers, eq(userMobileNumbers.userId, userProfiles.id))
        .where(
          or(
            eq(userProfiles.primaryMobile, phoneE164),
            eq(userMobileNumbers.mobileE164, phoneE164),
          ),
        )
        .limit(1);

      const user = userRows[0];
      if (!user) return null;

      const roleRows = await db
        .select({ role: userRoleAssignments.role })
        .from(userRoleAssignments)
        .where(
          and(
            eq(userRoleAssignments.userId, user.userId),
            eq(userRoleAssignments.isActive, true),
          ),
        );

      const staffRoles = roleRows.map((r) => r.role).filter((r) => r !== "student");
      if (staffRoles.length === 0) return null;

      return {
        userId: user.userId,
        accountStatus: user.accountStatus,
        roles: staffRoles,
      };
    },

    async findLatestOtpResendAt(phoneE164) {
      const rows = await db
        .select({ resendAvailableAt: otpChallenges.resendAvailableAt })
        .from(otpChallenges)
        .where(and(eq(otpChallenges.phoneE164, phoneE164), isNull(otpChallenges.invalidatedAt)))
        .orderBy(desc(otpChallenges.createdAt))
        .limit(1);
      return rows[0]?.resendAvailableAt ?? null;
    },

    async createOtpChallenge(input) {
      const [row] = await db
        .insert(otpChallenges)
        .values({
          userId: input.userId,
          phoneE164: input.phoneE164,
          identifierHint: input.identifierHint ?? null,
          purpose: input.purpose,
          provider: input.provider,
          codeHash: input.codeHash,
          maxAttempts: input.maxAttempts,
          resendAvailableAt: input.resendAvailableAt,
          expiresAt: input.expiresAt,
          requestId: input.meta.requestId,
          ipAddress: input.meta.ipAddress ?? null,
        })
        .returning({
          id: otpChallenges.id,
          userId: otpChallenges.userId,
          phoneE164: otpChallenges.phoneE164,
          identifierHint: otpChallenges.identifierHint,
          purpose: otpChallenges.purpose,
          provider: otpChallenges.provider,
          codeHash: otpChallenges.codeHash,
          attempts: otpChallenges.attempts,
          maxAttempts: otpChallenges.maxAttempts,
          resendAvailableAt: otpChallenges.resendAvailableAt,
          expiresAt: otpChallenges.expiresAt,
          consumedAt: otpChallenges.consumedAt,
          invalidatedAt: otpChallenges.invalidatedAt,
        });
      if (!row) throw new Error("Failed to create OTP challenge.");
      return row;
    },

    async getOtpChallengeById(challengeId) {
      const rows = await db
        .select({
          id: otpChallenges.id,
          userId: otpChallenges.userId,
          phoneE164: otpChallenges.phoneE164,
          identifierHint: otpChallenges.identifierHint,
          purpose: otpChallenges.purpose,
          provider: otpChallenges.provider,
          codeHash: otpChallenges.codeHash,
          attempts: otpChallenges.attempts,
          maxAttempts: otpChallenges.maxAttempts,
          resendAvailableAt: otpChallenges.resendAvailableAt,
          expiresAt: otpChallenges.expiresAt,
          consumedAt: otpChallenges.consumedAt,
          invalidatedAt: otpChallenges.invalidatedAt,
        })
        .from(otpChallenges)
        .where(eq(otpChallenges.id, challengeId))
        .limit(1);
      return rows[0] ?? null;
    },

    async incrementOtpAttempts(challengeId, invalidate) {
      await db
        .update(otpChallenges)
        .set({
          attempts: sql`${otpChallenges.attempts} + 1`,
          ...(invalidate ? { invalidatedAt: new Date() } : {}),
        })
        .where(eq(otpChallenges.id, challengeId));
    },

    async consumeOtpChallenge(challengeId) {
      const updated = await db
        .update(otpChallenges)
        .set({ consumedAt: new Date() })
        .where(
          and(
            eq(otpChallenges.id, challengeId),
            isNull(otpChallenges.consumedAt),
            isNull(otpChallenges.invalidatedAt),
          ),
        )
        .returning({ id: otpChallenges.id });
      return updated.length === 1;
    },

    async verifyWorkstationTokenHash(userId, tokenHash) {
      const rows = await db
        .select({
          id: accountantWorkstations.id,
          collegeId: accountantWorkstations.collegeId,
        })
        .from(accountantWorkstations)
        .where(
          and(
            eq(accountantWorkstations.userId, userId),
            eq(accountantWorkstations.workstationTokenHash, tokenHash),
            eq(accountantWorkstations.status, "active"),
            isNull(accountantWorkstations.revokedAt),
          ),
        )
        .limit(1);
      const ws = rows[0];
      return ws ? { workstationId: ws.id, collegeId: ws.collegeId } : null;
    },

    async upsertDeviceRegistration(input) {
      const PRIVILEGED_ROLES: readonly UserRole[] = ["super_admin", "principal", "accountant"];
      const isPrivileged = input.roles.some((r) => PRIVILEGED_ROLES.includes(r));

      const existing = await db
        .select({ id: deviceRegistrations.id, status: deviceRegistrations.status })
        .from(deviceRegistrations)
        .where(
          and(
            eq(deviceRegistrations.userId, input.userId),
            eq(deviceRegistrations.deviceFingerprintHash, input.fingerprintHash),
          ),
        )
        .limit(1);
      if (existing[0]) {
        // Never silently promote pending_approval or revoked devices back to active.
        await db
          .update(deviceRegistrations)
          .set({ lastSeenAt: new Date() })
          .where(eq(deviceRegistrations.id, existing[0].id));
        return { deviceRegistrationId: existing[0].id, status: existing[0].status };
      }

      // Role-aware device policy:
      //   - Privileged roles (super_admin, principal, accountant) enter pending_approval.
      //   - Students & faculty remain auto-active on OTP-verified first login.
      const initialStatus = isPrivileged ? "pending_approval" : "active";
      const [inserted] = await db
        .insert(deviceRegistrations)
        .values({
          userId: input.userId,
          deviceFingerprintHash: input.fingerprintHash,
          deviceLabel: input.deviceLabel ?? null,
          platform: input.platform ?? null,
          status: initialStatus,
          lastSeenAt: new Date(),
        })
        .returning({ id: deviceRegistrations.id, status: deviceRegistrations.status });
      return { deviceRegistrationId: inserted!.id, status: inserted!.status };
    },

    async createSession(input) {
      const [row] = await db
        .insert(authSessions)
        .values({
          userId: input.userId,
          roleSnapshot: input.roleSnapshot,
          deviceRegistrationId: input.deviceRegistrationId ?? null,
          workstationVerified: input.workstationVerified,
          workstationId: input.workstationId ?? null,
          accessTokenHash: input.accessTokenHash,
          refreshTokenHash: input.refreshTokenHash,
          expiresAt: input.expiresAt,
          refreshExpiresAt: input.refreshExpiresAt,
          ipAddress: input.meta.ipAddress ?? null,
          userAgent: input.meta.userAgent ? input.meta.userAgent.slice(0, 300) : null,
        })
        .returning({ id: authSessions.id });
      if (!row) throw new Error("Failed to create session.");
      return { sessionId: row.id };
    },

    async findActiveSessionByAccessHash(accessTokenHash) {
      const rows = await db
        .select({
          sessionId: authSessions.id,
          userId: authSessions.userId,
          expiresAt: authSessions.expiresAt,
          workstationVerified: authSessions.workstationVerified,
          workstationId: authSessions.workstationId,
        })
        .from(authSessions)
        .where(
          and(
            eq(authSessions.accessTokenHash, accessTokenHash),
            isNull(authSessions.revokedAt),
            gt(authSessions.expiresAt, sql`now()`),
          ),
        )
        .limit(1);
      return rows[0] ?? null;
    },

    async rotateSessionByRefreshHash(input) {
      const updated = await db
        .update(authSessions)
        .set({
          accessTokenHash: input.newAccessTokenHash,
          refreshTokenHash: input.newRefreshTokenHash,
          expiresAt: input.newExpiresAt,
          refreshExpiresAt: input.newRefreshExpiresAt,
          lastSeenAt: new Date(),
        })
        .where(
          and(
            eq(authSessions.refreshTokenHash, input.currentRefreshHash),
            isNull(authSessions.revokedAt),
            gt(authSessions.refreshExpiresAt, sql`now()`),
          ),
        )
        .returning({
          sessionId: authSessions.id,
          userId: authSessions.userId,
          workstationVerified: authSessions.workstationVerified,
          workstationId: authSessions.workstationId,
        });
      return updated[0] ?? null;
    },

    async revokeSessionById(sessionId, revokedByUserId, reason, meta) {
      const updated = await db
        .update(authSessions)
        .set({
          revokedAt: new Date(),
          revokedByUserId,
          revokeReason: reason,
        })
        .where(and(eq(authSessions.id, sessionId), isNull(authSessions.revokedAt)))
        .returning({ userId: authSessions.userId });

      if (updated[0]) {
        await db.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: revokedByUserId,
          action: "auth.session.revoked",
          entityType: "auth_sessions",
          entityId: sessionId,
          newState: { reason },
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ? meta.userAgent.slice(0, 300) : null,
        });
      }
    },

    async revokeAllUserSessions(targetUserId, revokedByUserId, reason, meta) {
      const updated = await db
        .update(authSessions)
        .set({
          revokedAt: new Date(),
          revokedByUserId,
          revokeReason: reason,
        })
        .where(and(eq(authSessions.userId, targetUserId), isNull(authSessions.revokedAt)))
        .returning({ id: authSessions.id });

      await db.insert(auditLogs).values({
        requestId: meta.requestId,
        actorUserId: revokedByUserId,
        action: "auth.sessions.revoked_all",
        entityType: "user_profiles",
        entityId: targetUserId,
        newState: { revokedCount: updated.length, reason },
        ipAddress: meta.ipAddress ?? null,
      });

      return updated.length;
    },

    async writeAuditLog(entry) {
      await db.insert(auditLogs).values({
        requestId: entry.requestId,
        actorUserId: entry.actorUserId,
        actorRole: entry.actorRole,
        collegeId: entry.collegeId ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        previousState: entry.previousState ?? null,
        newState: entry.newState ?? null,
        ipAddress: entry.ipAddress ?? null,
        userAgent: entry.userAgent ? entry.userAgent.slice(0, 300) : null,
      });
    },

    async provisionStudent(input, actor, meta) {
      const [college] = await db
        .select({ id: colleges.id })
        .from(colleges)
        .where(eq(colleges.slug, input.collegeSlug))
        .limit(1);
      if (!college) throw new Error("COLLEGE_NOT_FOUND");

      return db.transaction(async (tx) => {
        const [user] = await tx
          .insert(userProfiles)
          .values({
            fullName: input.fullName,
            email: input.email ?? null,
            primaryMobile: input.phone,
            accountStatus: input.activateImmediately ? "active" : "pending",
            activatedAt: input.activateImmediately ? new Date() : null,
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
            status: input.activateImmediately ? "active" : "pending",
          })
          .returning({ id: studentProfiles.id });
        const studentId = student!.id;

        await tx.insert(studentAdmissions).values({
          studentId,
          collegeId: college.id,
          courseId: input.courseId,
          academicYearId: input.academicYearId,
          admissionNumber: input.admissionNumber,
          admittedOn: input.admittedOn,
        });

        const [enrollment] = await tx
          .insert(studentEnrollments)
          .values({
            studentId,
            collegeId: college.id,
            courseId: input.courseId,
            classId: input.classId,
            sectionId: input.sectionId,
            academicYearId: input.academicYearId,
            rollNumber: input.rollNumber ?? null,
            status: "enrolled",
          })
          .returning({ id: studentEnrollments.id });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: college.id,
          action: "admin.student.provisioned",
          entityType: "student_profiles",
          entityId: studentId,
          newState: {
            admissionNumber: input.admissionNumber,
            collegeSlug: input.collegeSlug,
            activated: input.activateImmediately,
          },
          ipAddress: meta.ipAddress ?? null,
        });

        return {
          userId,
          studentId,
          enrollmentId: enrollment!.id,
          admissionNumber: input.admissionNumber,
        };
      });
    },

    async provisionFaculty(input, actor, meta) {
      const [college] = await db
        .select({ id: colleges.id })
        .from(colleges)
        .where(eq(colleges.slug, input.collegeSlug))
        .limit(1);
      if (!college) throw new Error("COLLEGE_NOT_FOUND");

      return db.transaction(async (tx) => {
        const [user] = await tx
          .insert(userProfiles)
          .values({
            fullName: input.fullName,
            email: input.email ?? null,
            primaryMobile: input.phone,
            accountStatus: input.activateImmediately ? "active" : "pending",
            activatedAt: input.activateImmediately ? new Date() : null,
          })
          .returning({ id: userProfiles.id });
        const userId = user!.id;

        await tx.insert(userRoleAssignments).values({
          userId,
          role: "faculty",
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

        const [fp] = await tx
          .insert(facultyProfiles)
          .values({
            userId,
            collegeId: college.id,
            departmentId: input.departmentId ?? null,
            employeeCode: input.employeeCode,
            fullName: input.fullName,
            designation: input.designation,
            qualification: input.qualification ?? null,
            isActive: input.activateImmediately,
            isPublicListed: input.isPublicListed,
          })
          .returning({ id: facultyProfiles.id });
        const facultyId = fp!.id;

        for (const ca of input.courseAssignments) {
          await tx.insert(facultyCourseAssignments).values({
            facultyId,
            courseId: ca.courseId,
            subjectId: ca.subjectId ?? null,
            sectionId: ca.sectionId ?? null,
            academicYearId: ca.academicYearId,
            isActive: true,
          });
        }

        if (input.classTeacherAssignment) {
          await tx.insert(classTeacherAssignments).values({
            facultyId,
            classId: input.classTeacherAssignment.classId,
            sectionId: input.classTeacherAssignment.sectionId,
            academicYearId: input.classTeacherAssignment.academicYearId,
            isActive: true,
          });
        }

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: college.id,
          action: "admin.faculty.provisioned",
          entityType: "faculty_profiles",
          entityId: facultyId,
          newState: {
            employeeCode: input.employeeCode,
            collegeSlug: input.collegeSlug,
            courseAssignmentCount: input.courseAssignments.length,
            hasClassTeacherAssignment: Boolean(input.classTeacherAssignment),
          },
          ipAddress: meta.ipAddress ?? null,
        });

        return { userId, facultyId, employeeCode: input.employeeCode };
      });
    },

    async updateAccountStatus(targetUserId, input, actor, meta) {
      const [target] = await db
        .select({
          id: userProfiles.id,
          accountStatus: userProfiles.accountStatus,
          isProtectedSuperAdmin: userProfiles.isProtectedSuperAdmin,
        })
        .from(userProfiles)
        .where(eq(userProfiles.id, targetUserId))
        .limit(1);

      if (!target) return { ok: false, reason: "NOT_FOUND" };

      if (target.isProtectedSuperAdmin && !actor.roles.includes("super_admin")) {
        return { ok: false, reason: "PROTECTED_SUPER_ADMIN" };
      }
      if (target.isProtectedSuperAdmin && (input.accountStatus === "deactivated" || input.accountStatus === "suspended")) {
        return { ok: false, reason: "PROTECTED_SUPER_ADMIN" };
      }

      await db.transaction(async (tx) => {
        if (actor.roles.includes("super_admin")) {
          await tx.execute(sql`SELECT set_config('app.current_actor_is_super_admin', 'true', true)`);
        }

        await tx
          .update(userProfiles)
          .set({
            accountStatus: input.accountStatus,
            ...(input.accountStatus === "active" ? { activatedAt: new Date() } : {}),
            ...(input.accountStatus === "deactivated" ? { deactivatedAt: new Date() } : {}),
          })
          .where(eq(userProfiles.id, targetUserId));

        await tx.insert(accountStatusHistory).values({
          userId: targetUserId,
          previousStatus: target.accountStatus,
          newStatus: input.accountStatus,
          reason: input.reason,
          changedByUserId: actor.userId,
        });

        if (input.accountStatus === "deactivated" || input.accountStatus === "suspended") {
          await tx
            .update(authSessions)
            .set({
              revokedAt: new Date(),
              revokedByUserId: actor.userId,
              revokeReason: `Account ${input.accountStatus}: ${input.reason}`,
            })
            .where(and(eq(authSessions.userId, targetUserId), isNull(authSessions.revokedAt)));
        }

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          action: "admin.user.status_changed",
          entityType: "user_profiles",
          entityId: targetUserId,
          previousState: { accountStatus: target.accountStatus },
          newState: { accountStatus: input.accountStatus, reason: input.reason },
          ipAddress: meta.ipAddress ?? null,
        });
      });

      return { ok: true, status: input.accountStatus };
    },

    async createMobileChangeRequest(targetUserId, input, newPhoneE164, actor, meta) {
      const [target] = await db
        .select({
          id: userProfiles.id,
          primaryMobile: userProfiles.primaryMobile,
          isProtectedSuperAdmin: userProfiles.isProtectedSuperAdmin,
        })
        .from(userProfiles)
        .where(eq(userProfiles.id, targetUserId))
        .limit(1);

      if (!target) return { ok: false, reason: "NOT_FOUND" };
      if (target.isProtectedSuperAdmin && !actor.roles.includes("super_admin")) {
        return { ok: false, reason: "PROTECTED_SUPER_ADMIN" };
      }

      const [req] = await db
        .insert(mobileNumberChangeRequests)
        .values({
          userId: targetUserId,
          oldMobileE164: target.primaryMobile ?? "UNKNOWN",
          newMobileE164: newPhoneE164,
          status: "requested",
          reason: input.reason,
          requestedByUserId: actor.userId,
        })
        .returning({ id: mobileNumberChangeRequests.id });

      await db.insert(auditLogs).values({
        requestId: meta.requestId,
        actorUserId: actor.userId,
        actorRole: actor.primaryRole,
        action: "admin.mobile_change.requested",
        entityType: "mobile_number_change_requests",
        entityId: req!.id,
        newState: { targetUserId, reason: input.reason },
        ipAddress: meta.ipAddress ?? null,
      });

      return { ok: true, requestId: req!.id };
    },

    async completeMobileChangeRequest(changeRequestId, actor, meta) {
      const [req] = await db
        .select()
        .from(mobileNumberChangeRequests)
        .where(eq(mobileNumberChangeRequests.id, changeRequestId))
        .limit(1);
      if (!req) return { ok: false, reason: "NOT_FOUND" };
      if (req.status !== "requested" && req.status !== "approved") {
        return { ok: false, reason: "INVALID_STATUS" };
      }

      const revokedCount = await db.transaction(async (tx) => {
        if (actor.roles.includes("super_admin")) {
          await tx.execute(sql`SELECT set_config('app.current_actor_is_super_admin', 'true', true)`);
        }
        await tx
          .update(userProfiles)
          .set({ primaryMobile: req.newMobileE164 })
          .where(eq(userProfiles.id, req.userId));

        await tx
          .update(userMobileNumbers)
          .set({ isPrimary: false })
          .where(eq(userMobileNumbers.userId, req.userId));

        await tx.insert(userMobileNumbers).values({
          userId: req.userId,
          mobileE164: req.newMobileE164,
          isPrimary: true,
          isVerified: true,
          verifiedAt: new Date(),
        });

        await tx
          .update(mobileNumberChangeRequests)
          .set({
            status: "completed",
            approvedByUserId: actor.userId,
            completedAt: new Date(),
          })
          .where(eq(mobileNumberChangeRequests.id, changeRequestId));

        const revoked = await tx
          .update(authSessions)
          .set({
            revokedAt: new Date(),
            revokedByUserId: actor.userId,
            revokeReason: "Mobile number changed administratively",
          })
          .where(and(eq(authSessions.userId, req.userId), isNull(authSessions.revokedAt)))
          .returning({ id: authSessions.id });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          action: "admin.mobile_change.completed",
          entityType: "mobile_number_change_requests",
          entityId: changeRequestId,
          newState: { targetUserId: req.userId, revokedSessions: revoked.length },
          ipAddress: meta.ipAddress ?? null,
        });

        return revoked.length;
      });

      return { ok: true, userId: req.userId, revokedSessions: revokedCount };
    },

    async registerAccountantWorkstation(accountantUserId, input, fingerprintHash, tokenHash, actor, meta) {
      if (!actor.roles.includes("super_admin") && !actor.roles.includes("principal")) {
        return { ok: false, reason: "FORBIDDEN" };
      }

      return db.transaction(async (tx) => {
        const [college] = await tx
          .select({ id: colleges.id })
          .from(colleges)
          .where(eq(colleges.slug, input.collegeSlug))
          .limit(1);
        if (!college) return { ok: false as const, reason: "COLLEGE_NOT_FOUND" as const };

        const [user] = await tx
          .select({ id: userProfiles.id, accountStatus: userProfiles.accountStatus })
          .from(userProfiles)
          .where(eq(userProfiles.id, accountantUserId))
          .limit(1);
        if (!user) return { ok: false as const, reason: "USER_NOT_FOUND" as const };
        if (user.accountStatus !== "active") {
          return { ok: false as const, reason: "USER_INACTIVE" as const };
        }

        const [accountantRole] = await tx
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
        if (!accountantRole) {
          return { ok: false as const, reason: "NOT_AN_ACCOUNTANT" as const };
        }

        const [collegeAssignment] = await tx
          .select({ id: userCollegeAssignments.id })
          .from(userCollegeAssignments)
          .where(
            and(
              eq(userCollegeAssignments.userId, accountantUserId),
              eq(userCollegeAssignments.collegeId, college.id),
              eq(userCollegeAssignments.isActive, true),
            ),
          )
          .limit(1);
        if (!collegeAssignment) {
          return { ok: false as const, reason: "COLLEGE_NOT_ASSIGNED" as const };
        }

        const [ws] = await tx
          .insert(accountantWorkstations)
          .values({
            userId: accountantUserId,
            collegeId: college.id,
            workstationFingerprintHash: fingerprintHash,
            workstationTokenHash: tokenHash,
            label: input.label,
            status: "active",
            approvedByUserId: actor.userId,
          })
          .returning({ id: accountantWorkstations.id });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: college.id,
          action: "admin.accountant.workstation_registered",
          entityType: "accountant_workstations",
          entityId: ws!.id,
          newState: { accountantUserId, label: input.label, collegeSlug: input.collegeSlug },
          ipAddress: meta.ipAddress ?? null,
        });

        return { ok: true as const, workstationId: ws!.id };
      });
    },

    async revokeAccountantWorkstation(accountantUserId, workstationId, reason, actor, meta) {
      const updated = await db
        .update(accountantWorkstations)
        .set({ status: "revoked", revokedAt: new Date() })
        .where(
          and(
            eq(accountantWorkstations.id, workstationId),
            eq(accountantWorkstations.userId, accountantUserId),
            isNull(accountantWorkstations.revokedAt),
          ),
        )
        .returning({ id: accountantWorkstations.id, collegeId: accountantWorkstations.collegeId });
      if (!updated[0]) return { ok: false, reason: "NOT_FOUND" };

      const revokedSessions = await db
        .update(authSessions)
        .set({
          revokedAt: new Date(),
          revokedByUserId: actor.userId,
          revokeReason: `Workstation revoked: ${reason}`,
        })
        .where(
          and(
            eq(authSessions.userId, accountantUserId),
            eq(authSessions.workstationId, workstationId),
            isNull(authSessions.revokedAt),
          ),
        )
        .returning({ id: authSessions.id });

      await db.insert(auditLogs).values({
        requestId: meta.requestId,
        actorUserId: actor.userId,
        actorRole: actor.primaryRole,
        collegeId: updated[0].collegeId,
        action: "admin.accountant.workstation_revoked",
        entityType: "accountant_workstations",
        entityId: workstationId,
        newState: { accountantUserId, reason, revokedSessions: revokedSessions.length },
        ipAddress: meta.ipAddress ?? null,
      });

      return { ok: true, revokedSessions: revokedSessions.length };
    },
  };
}
