import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  accountStatusEnum,
  deviceStatusEnum,
  mobileChangeStatusEnum,
  otpProviderEnum,
  otpPurposeEnum,
  userRoleEnum,
} from "./enums.ts";
import { colleges } from "./institution.ts";

/**
 * Users and access foundation for the five approved roles.
 * Authorization ALWAYS resolves from `user_role_assignments`, never from `user_metadata`.
 */
export const userProfiles = pgTable(
  "user_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    /** Optional link to Supabase Auth `auth.users(id)` when live Supabase Auth is connected. */
    supabaseAuthUid: uuid("supabase_auth_uid").unique(),
    /** Immutable institutional username (DB trigger blocks updates once set). */
    username: varchar("username", { length: 64 }),
    /** Firebase Authentication UID (unique when mapped). */
    firebaseUid: varchar("firebase_uid", { length: 128 }),
    emailVerified: boolean("email_verified").notNull().default(false),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    authProvider: varchar("auth_provider", { length: 32 }).notNull().default("legacy_otp"),
    activationStatus: varchar("activation_status", { length: 32 })
      .notNull()
      .default("pending_activation"),
    passwordChangedAt: timestamp("password_changed_at", { withTimezone: true }),
    mustChangePassword: boolean("must_change_password").notNull().default(false),
    fullName: varchar("full_name", { length: 160 }).notNull(),
    email: varchar("email", { length: 160 }),
    primaryMobile: varchar("primary_mobile", { length: 20 }).unique(),
    accountStatus: accountStatusEnum("account_status").notNull().default("pending"),
    isProtectedSuperAdmin: boolean("is_protected_super_admin").notNull().default(false),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    deactivatedAt: timestamp("deactivated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_user_profiles_status").on(table.accountStatus),
  ],
);

export const userRoleAssignments = pgTable(
  "user_role_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "restrict" }),
    role: userRoleEnum("role").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    assignedByUserId: uuid("assigned_by_user_id").references(() => userProfiles.id, {
      onDelete: "set null",
    }),
    assignedAt: timestamp("assigned_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_user_active_role")
      .on(table.userId, table.role)
      .where(sql`${table.isActive} = true`),
    index("idx_user_roles_role_active").on(table.role, table.isActive),
  ],
);

export const userCollegeAssignments = pgTable(
  "user_college_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "restrict" }),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    isPrimary: boolean("is_primary").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    assignedAt: timestamp("assigned_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_user_college").on(table.userId, table.collegeId),
    index("idx_user_colleges_college").on(table.collegeId, table.isActive),
  ],
);

export const userMobileNumbers = pgTable(
  "user_mobile_numbers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "restrict" }),
    mobileE164: varchar("mobile_e164", { length: 20 }).notNull().unique(),
    isPrimary: boolean("is_primary").notNull().default(false),
    isVerified: boolean("is_verified").notNull().default(false),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_user_mobiles_user").on(table.userId),
  ],
);

export const deviceRegistrations = pgTable(
  "device_registrations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "restrict" }),
    deviceFingerprintHash: varchar("device_fingerprint_hash", { length: 128 }).notNull(),
    deviceLabel: varchar("device_label", { length: 120 }),
    platform: varchar("platform", { length: 32 }),
    status: deviceStatusEnum("status").notNull().default("pending_approval"),
    approvedByUserId: uuid("approved_by_user_id").references(() => userProfiles.id, {
      onDelete: "set null",
    }),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_device_user_fingerprint").on(table.userId, table.deviceFingerprintHash),
    index("idx_device_status").on(table.userId, table.status),
  ],
);

export const accountStatusHistory = pgTable(
  "account_status_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "restrict" }),
    previousStatus: accountStatusEnum("previous_status"),
    newStatus: accountStatusEnum("new_status").notNull(),
    reason: text("reason").notNull(),
    changedByUserId: uuid("changed_by_user_id").references(() => userProfiles.id, {
      onDelete: "set null",
    }),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_account_status_history_user").on(table.userId, table.changedAt),
  ],
);

/**
 * Hashed OTP challenge records (never stores plaintext OTP codes).
 * Enforces expiry, max attempts, single-use consumption, and resend cooldown.
 */
export const otpChallenges = pgTable(
  "otp_challenges",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").references(() => userProfiles.id, { onDelete: "restrict" }),
    phoneE164: varchar("phone_e164", { length: 20 }).notNull(),
    identifierHint: varchar("identifier_hint", { length: 48 }),
    purpose: otpPurposeEnum("purpose").notNull().default("login"),
    provider: otpProviderEnum("provider").notNull(),
    codeHash: varchar("code_hash", { length: 128 }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    resendAvailableAt: timestamp("resend_available_at", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    invalidatedAt: timestamp("invalidated_at", { withTimezone: true }),
    requestId: varchar("request_id", { length: 64 }),
    ipAddress: varchar("ip_address", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_otp_attempts_non_neg", sql`${table.attempts} >= 0`),
    check("chk_otp_max_attempts_pos", sql`${table.maxAttempts} > 0`),
    check("chk_otp_expires_after_created", sql`${table.expiresAt} > ${table.createdAt}`),
    index("idx_otp_phone_created").on(table.phoneE164, table.createdAt),
    index("idx_otp_user_purpose").on(table.userId, table.purpose),
  ],
);

/**
 * Server-revokable opaque sessions (stores SHA-256 token hashes only).
 * Role snapshots are informational only; authorization ALWAYS re-resolves
 * live role & college assignments from the database.
 */
export const authSessions = pgTable(
  "auth_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "restrict" }),
    roleSnapshot: userRoleEnum("role_snapshot").notNull(),
    deviceRegistrationId: uuid("device_registration_id").references(
      () => deviceRegistrations.id,
      { onDelete: "set null" },
    ),
    workstationVerified: boolean("workstation_verified").notNull().default(false),
    workstationId: uuid("workstation_id"),
    accessTokenHash: varchar("access_token_hash", { length: 128 }).notNull().unique(),
    refreshTokenHash: varchar("refresh_token_hash", { length: 128 }).notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    refreshExpiresAt: timestamp("refresh_expires_at", { withTimezone: true }).notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedByUserId: uuid("revoked_by_user_id").references(() => userProfiles.id, {
      onDelete: "set null",
    }),
    revokeReason: text("revoke_reason"),
    ipAddress: varchar("ip_address", { length: 64 }),
    userAgent: varchar("user_agent", { length: 300 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_auth_sessions_user_active").on(table.userId, table.revokedAt, table.expiresAt),
  ],
);

/**
 * Auditable administrative mobile number change requests.
 * Students cannot self-modify their registered mobile number.
 */
export const mobileNumberChangeRequests = pgTable(
  "mobile_number_change_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "restrict" }),
    oldMobileE164: varchar("old_mobile_e164", { length: 20 }).notNull(),
    newMobileE164: varchar("new_mobile_e164", { length: 20 }).notNull(),
    status: mobileChangeStatusEnum("status").notNull().default("requested"),
    reason: text("reason").notNull(),
    requestedByUserId: uuid("requested_by_user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "restrict" }),
    approvedByUserId: uuid("approved_by_user_id").references(() => userProfiles.id, {
      onDelete: "set null",
    }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_mobile_change_distinct", sql`${table.oldMobileE164} <> ${table.newMobileE164}`),
    index("idx_mobile_change_user_status").on(table.userId, table.status),
  ],
);

/**
 * One-time hashed activation credentials for provisioned Student & Faculty accounts.
 * Plaintext credentials are NEVER stored in the database.
 */
export const accountActivationCredentials = pgTable(
  "account_activation_credentials",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "restrict" }),
    credentialHash: varchar("credential_hash", { length: 128 }).notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    issuedByUserId: uuid("issued_by_user_id").references(() => userProfiles.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_activation_cred_user_active").on(table.userId, table.consumedAt, table.revokedAt),
  ],
);

/**
 * Hashed email OTP challenges for Student/Faculty first-time activation and password recovery.
 */
export const emailOtpChallenges = pgTable(
  "email_otp_challenges",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").references(() => userProfiles.id, { onDelete: "restrict" }),
    email: varchar("email", { length: 160 }).notNull(),
    purpose: varchar("purpose", { length: 32 }).notNull(),
    provider: varchar("provider", { length: 32 }).notNull(),
    codeHash: varchar("code_hash", { length: 128 }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    resendAvailableAt: timestamp("resend_available_at", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    invalidatedAt: timestamp("invalidated_at", { withTimezone: true }),
    requestId: varchar("request_id", { length: 64 }),
    ipAddress: varchar("ip_address", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_email_otp_user_purpose").on(table.userId, table.purpose),
  ],
);

/**
 * Accountant server-side salted PBKDF2-SHA256 credential verifier (NO email, NO plaintext passwords).
 */
export const accountantCredentials = pgTable("accountant_credentials", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .unique()
    .references(() => userProfiles.id, { onDelete: "restrict" }),
  passwordHash: varchar("password_hash", { length: 256 }).notNull(),
  passwordSalt: varchar("password_salt", { length: 128 }).notNull(),
  iterations: integer("iterations").notNull().default(100000),
  algorithm: varchar("algorithm", { length: 32 }).notNull().default("pbkdf2_sha256"),
  isTemporary: boolean("is_temporary").notNull().default(true),
  lastResetByUserId: uuid("last_reset_by_user_id").references(() => userProfiles.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Durable server-only activation handoff sessions (Migration 0008 — F4-1).
 * Replaces isolate-local in-memory Maps for multi-isolate Cloudflare Workers safety.
 */
export const authActivationSessions = pgTable(
  "auth_activation_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tokenHash: varchar("token_hash", { length: 128 }).notNull().unique(),
    userId: uuid("user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "restrict" }),
    credentialId: uuid("credential_id")
      .notNull()
      .references(() => accountActivationCredentials.id, { onDelete: "restrict" }),
    email: varchar("email", { length: 160 }).notNull(),
    emailVerified: boolean("email_verified").notNull().default(false),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_activation_sessions_user_active").on(table.userId, table.consumedAt, table.expiresAt),
  ],
);

/**
 * Durable server-only independent accountant workstation ECDSA challenges (Migration 0008 — F3-2/F4-1).
 */
export const accountantWorkstationChallenges = pgTable(
  "accountant_workstation_challenges",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").references(() => userProfiles.id, { onDelete: "restrict" }),
    challengeHash: varchar("challenge_hash", { length: 128 }).notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_ws_challenges_user_expiry").on(table.userId, table.expiresAt),
  ],
);
