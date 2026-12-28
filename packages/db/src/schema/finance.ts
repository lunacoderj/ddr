import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { userProfiles } from "./access.ts";
import { studentProfiles } from "./academics.ts";
import {
  ledgerEntryTypeEnum,
  paymentModeEnum,
  paymentStatusEnum,
  refundKindEnum,
  refundStatusEnum,
  workstationStatusEnum,
} from "./enums.ts";
import { academicYears, colleges, courses, semesters } from "./institution.ts";

/**
 * Financial foundation using exact PostgreSQL NUMERIC(14,2) — never floating-point.
 * All historical foreign keys use ON DELETE RESTRICT so student financial history
 * cannot be silently deleted. No live Razorpay integration exists in Phase 4.
 */
export const finePenaltyPolicies = pgTable(
  "fine_penalty_policies",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    academicYearId: uuid("academic_year_id").references(() => academicYears.id, {
      onDelete: "restrict",
    }),
    name: varchar("name", { length: 140 }).notNull(),
    description: text("description"),
    fineType: varchar("fine_type", { length: 24 }).notNull().default("fixed"),
    flatAmount: numeric("flat_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
    dailyRateAmount: numeric("daily_rate_amount", { precision: 14, scale: 2 })
      .notNull()
      .default("0.00"),
    percentageRate: numeric("percentage_rate", { precision: 5, scale: 2 })
      .notNull()
      .default("0.00"),
    applicationFrequency: varchar("application_frequency", { length: 24 })
      .notNull()
      .default("one_time"),
    graceDays: integer("grace_days").notNull().default(0),
    maxPenaltyAmount: numeric("max_penalty_amount", { precision: 14, scale: 2 }),
    effectiveDate: date("effective_date"),
    defaultDueDate: date("default_due_date"),
    isInstitutionConfirmed: boolean("is_institution_confirmed").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_fine_flat_non_neg", sql`${table.flatAmount} >= 0`),
    check("chk_fine_daily_non_neg", sql`${table.dailyRateAmount} >= 0`),
    check("chk_fine_grace_non_neg", sql`${table.graceDays} >= 0`),
    check(
      "chk_fine_max_non_neg",
      sql`${table.maxPenaltyAmount} IS NULL OR ${table.maxPenaltyAmount} >= 0`,
    ),
    check("chk_fine_type", sql`${table.fineType} IN ('fixed', 'percentage')`),
    check(
      "chk_fine_percentage_bounds",
      sql`${table.percentageRate} >= 0 AND ${table.percentageRate} <= 100`,
    ),
    check(
      "chk_fine_application_frequency",
      sql`${table.applicationFrequency} IN ('one_time', 'daily', 'weekly', 'monthly')`,
    ),
    index("idx_fine_policies_college_year").on(
      table.collegeId,
      table.academicYearId,
      table.isActive,
    ),
  ],
);

export const feeStructures = pgTable(
  "fee_structures",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    academicYearId: uuid("academic_year_id")
      .notNull()
      .references(() => academicYears.id, { onDelete: "restrict" }),
    semesterId: uuid("semester_id").references(() => semesters.id, {
      onDelete: "restrict",
    }),
    name: varchar("name", { length: 160 }).notNull(),
    description: text("description"),
    effectiveDate: date("effective_date"),
    totalAmount: numeric("total_amount", { precision: 14, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("INR"),
    status: varchar("status", { length: 24 }).notNull().default("active"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_fee_struct_total_non_neg", sql`${table.totalAmount} >= 0`),
    check("chk_fee_struct_currency_inr", sql`${table.currency} = 'INR'`),
    check(
      "chk_fee_struct_status",
      sql`${table.status} IN ('draft', 'active', 'inactive', 'archived')`,
    ),
    uniqueIndex("uq_fee_structures_scope_name").on(
      table.collegeId,
      table.courseId,
      table.academicYearId,
      table.name,
    ),
    index("idx_fee_structures_college_status").on(table.collegeId, table.status),
    index("idx_fee_structures_course_year").on(table.courseId, table.academicYearId),
  ],
);

export const feeComponents = pgTable(
  "fee_components",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    feeStructureId: uuid("fee_structure_id")
      .notNull()
      .references(() => feeStructures.id, { onDelete: "restrict" }),
    code: varchar("code", { length: 40 }).notNull(),
    label: varchar("label", { length: 140 }).notNull(),
    description: text("description"),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    isMandatory: boolean("is_mandatory").notNull().default(true),
    isActive: boolean("is_active").notNull().default(true),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_fee_component_amount_non_neg", sql`${table.amount} >= 0`),
    check("chk_fee_component_display_order_non_neg", sql`${table.displayOrder} >= 0`),
    uniqueIndex("uq_fee_components_struct_code").on(table.feeStructureId, table.code),
    uniqueIndex("uq_fee_components_struct_label").on(
      table.feeStructureId,
      sql`lower(${table.label})`,
    ),
    index("idx_fee_components_struct_order").on(
      table.feeStructureId,
      table.displayOrder,
      table.code,
    ),
  ],
);

/**
 * Reusable installment schedule templates linked to a fee structure (Phase 6 Stage 7).
 * Distinct from per-student `fee_installments`, which require `assignment_id` NOT NULL.
 */
export const feeStructureInstallments = pgTable(
  "fee_structure_installments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    feeStructureId: uuid("fee_structure_id")
      .notNull()
      .references(() => feeStructures.id, { onDelete: "restrict" }),
    installmentNumber: integer("installment_number").notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    dueDate: date("due_date"),
    sequenceOrder: integer("sequence_order").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_fsi_installment_num_pos", sql`${table.installmentNumber} > 0`),
    check("chk_fsi_sequence_order_pos", sql`${table.sequenceOrder} > 0`),
    check("chk_fsi_amount_pos", sql`${table.amount} > 0`),
    uniqueIndex("uq_fsi_struct_installment_num").on(
      table.feeStructureId,
      table.installmentNumber,
    ),
    uniqueIndex("uq_fsi_struct_sequence_order").on(
      table.feeStructureId,
      table.sequenceOrder,
    ),
    index("idx_fsi_struct_active").on(
      table.feeStructureId,
      table.isActive,
      table.sequenceOrder,
    ),
  ],
);

export const studentFeeAssignments = pgTable(
  "student_fee_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    studentId: uuid("student_id")
      .notNull()
      .references(() => studentProfiles.id, { onDelete: "restrict" }),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    feeStructureId: uuid("fee_structure_id")
      .notNull()
      .references(() => feeStructures.id, { onDelete: "restrict" }),
    finePolicyId: uuid("fine_policy_id").references(() => finePenaltyPolicies.id, {
      onDelete: "set null",
    }),
    grossAmount: numeric("gross_amount", { precision: 14, scale: 2 }).notNull(),
    concessionAmount: numeric("concession_amount", { precision: 14, scale: 2 })
      .notNull()
      .default("0.00"),
    netAmount: numeric("net_amount", { precision: 14, scale: 2 }).notNull(),
    status: varchar("status", { length: 32 }).notNull().default("assigned"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_sfa_gross_non_neg", sql`${table.grossAmount} >= 0`),
    check("chk_sfa_concession_non_neg", sql`${table.concessionAmount} >= 0`),
    check(
      "chk_sfa_net_exact",
      sql`${table.netAmount} >= 0 AND ${table.netAmount} = ${table.grossAmount} - ${table.concessionAmount}`,
    ),
    uniqueIndex("uq_sfa_student_structure").on(table.studentId, table.feeStructureId),
    index("idx_sfa_college_status").on(table.collegeId, table.status),
  ],
);

export const feeInstallments = pgTable(
  "fee_installments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => studentFeeAssignments.id, { onDelete: "restrict" }),
    installmentNumber: integer("installment_number").notNull(),
    dueDate: date("due_date").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    paidAmount: numeric("paid_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
    status: varchar("status", { length: 32 }).notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_installment_number_pos", sql`${table.installmentNumber} > 0`),
    check("chk_installment_amount_pos", sql`${table.amount} > 0`),
    check(
      "chk_installment_paid_bounds",
      sql`${table.paidAmount} >= 0 AND ${table.paidAmount} <= ${table.amount}`,
    ),
    uniqueIndex("uq_installment_assignment_num").on(
      table.assignmentId,
      table.installmentNumber,
    ),
  ],
);

export const accountantWorkstations = pgTable(
  "accountant_workstations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "restrict" }),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    workstationFingerprintHash: varchar("workstation_fingerprint_hash", { length: 128 })
      .notNull()
      .unique(),
    /** Server-issued enrolled credential hash (never relies on browser MAC address). */
    workstationTokenHash: varchar("workstation_token_hash", { length: 128 }).unique(),
    publicKeySpki: text("public_key_spki"),
    keyAlgorithm: varchar("key_algorithm", { length: 32 }),
    credentialId: varchar("credential_id", { length: 256 }),
    attestationKind: varchar("attestation_kind", { length: 32 }).notNull().default("server_token"),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    label: varchar("label", { length: 120 }).notNull(),
    status: workstationStatusEnum("status").notNull().default("pending_approval"),
    approvedByUserId: uuid("approved_by_user_id").references(() => userProfiles.id, {
      onDelete: "set null",
    }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_workstations_college_status").on(table.collegeId, table.status),
  ],
);

export const paymentRecords = pgTable(
  "payment_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => studentProfiles.id, { onDelete: "restrict" }),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => studentFeeAssignments.id, { onDelete: "restrict" }),
    installmentId: uuid("installment_id").references(() => feeInstallments.id, {
      onDelete: "restrict",
    }),
    /** Payment reference — distinct from internal `id` and receipt number. */
    paymentReference: varchar("payment_reference", { length: 64 }).notNull().unique(),
    /** Prevents duplicate payment submissions. */
    idempotencyKey: varchar("idempotency_key", { length: 96 }).notNull().unique(),
    mode: paymentModeEnum("mode").notNull(),
    status: paymentStatusEnum("status").notNull().default("initiated"),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("INR"),
    recordedByUserId: uuid("recorded_by_user_id").references(() => userProfiles.id, {
      onDelete: "set null",
    }),
    workstationId: uuid("workstation_id").references(() => accountantWorkstations.id, {
      onDelete: "set null",
    }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_payment_amount_pos", sql`${table.amount} > 0`),
    check("chk_payment_currency_inr", sql`${table.currency} = 'INR'`),
    index("idx_payments_student_created").on(table.studentId, table.createdAt),
    index("idx_payments_college_status").on(table.collegeId, table.status),
  ],
);

export const offlinePaymentRecords = pgTable("offline_payment_records", {
  id: uuid("id").defaultRandom().primaryKey(),
  paymentId: uuid("payment_id")
    .notNull()
    .unique()
    .references(() => paymentRecords.id, { onDelete: "restrict" }),
  instrumentNumber: varchar("instrument_number", { length: 80 }),
  bankName: varchar("bank_name", { length: 120 }),
  branchName: varchar("branch_name", { length: 120 }),
  instrumentDate: date("instrument_date"),
  receivedByUserId: uuid("received_by_user_id")
    .notNull()
    .references(() => userProfiles.id, { onDelete: "restrict" }),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const onlinePaymentReferences = pgTable(
  "online_payment_references",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    paymentId: uuid("payment_id")
      .notNull()
      .unique()
      .references(() => paymentRecords.id, { onDelete: "restrict" }),
    provider: varchar("provider", { length: 32 }).notNull(),
    providerOrderId: varchar("provider_order_id", { length: 96 }).notNull().unique(),
    providerPaymentId: varchar("provider_payment_id", { length: 96 }).unique(),
    webhookEventId: varchar("webhook_event_id", { length: 96 }).unique(),
    signatureVerified: boolean("signature_verified").notNull().default(false),
    rawStatus: varchar("raw_status", { length: 48 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "chk_online_provider_allowed",
      sql`${table.provider} IN ('razorpay_test', 'razorpay_live')`,
    ),
  ],
);

export const receipts = pgTable(
  "receipts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    paymentId: uuid("payment_id")
      .notNull()
      .unique()
      .references(() => paymentRecords.id, { onDelete: "restrict" }),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => studentProfiles.id, { onDelete: "restrict" }),
    /** Human-readable unique receipt number — distinct from internal UUID & payment ref. */
    receiptNumber: varchar("receipt_number", { length: 48 }).notNull().unique(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("INR"),
    issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
    issuedByUserId: uuid("issued_by_user_id").references(() => userProfiles.id, {
      onDelete: "set null",
    }),
    isVoided: boolean("is_voided").notNull().default(false),
    voidReason: text("void_reason"),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_receipt_amount_pos", sql`${table.amount} > 0`),
    check("chk_receipt_currency_inr", sql`${table.currency} = 'INR'`),
    check(
      "chk_receipt_void_reason",
      sql`${table.isVoided} = false OR (${table.voidReason} IS NOT NULL AND length(trim(${table.voidReason})) > 0)`,
    ),
    index("idx_receipts_student").on(table.studentId, table.issuedAt),
  ],
);

/**
 * SINGLE CENTRAL FINANCIAL LEDGER (append-only via PostgreSQL trigger).
 */
export const feeLedgerEntries = pgTable(
  "fee_ledger_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => studentProfiles.id, { onDelete: "restrict" }),
    assignmentId: uuid("assignment_id").references(() => studentFeeAssignments.id, {
      onDelete: "restrict",
    }),
    paymentId: uuid("payment_id").references(() => paymentRecords.id, {
      onDelete: "restrict",
    }),
    receiptId: uuid("receipt_id").references(() => receipts.id, {
      onDelete: "restrict",
    }),
    entryType: ledgerEntryTypeEnum("entry_type").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("INR"),
    idempotencyKey: varchar("idempotency_key", { length: 96 }).notNull().unique(),
    description: text("description").notNull(),
    createdByUserId: uuid("created_by_user_id").references(() => userProfiles.id, {
      onDelete: "set null",
    }),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_ledger_amount_pos", sql`${table.amount} > 0`),
    check("chk_ledger_currency_inr", sql`${table.currency} = 'INR'`),
    index("idx_ledger_student_occurred").on(table.studentId, table.occurredAt),
    index("idx_ledger_college_occurred").on(table.collegeId, table.occurredAt),
  ],
);

export const refundsAndAdjustments = pgTable(
  "refunds_and_adjustments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => studentProfiles.id, { onDelete: "restrict" }),
    paymentId: uuid("payment_id").references(() => paymentRecords.id, {
      onDelete: "restrict",
    }),
    ledgerEntryId: uuid("ledger_entry_id").references(() => feeLedgerEntries.id, {
      onDelete: "restrict",
    }),
    kind: refundKindEnum("kind").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    reason: text("reason").notNull(),
    status: refundStatusEnum("status").notNull().default("requested"),
    requestedByUserId: uuid("requested_by_user_id").references(() => userProfiles.id, {
      onDelete: "set null",
    }),
    approvedByUserId: uuid("approved_by_user_id").references(() => userProfiles.id, {
      onDelete: "set null",
    }),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_refund_amount_pos", sql`${table.amount} > 0`),
    index("idx_refunds_college_status").on(table.collegeId, table.status),
  ],
);
