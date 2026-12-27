import { z } from "zod";
import {
  InrDecimalStringSchema,
  IsoDateSchema,
  PercentageDecimalStringSchema,
  UnitWeightDecimalStringSchema,
} from "./admin.ts";
import { CollegeSlugSchema, UserRoleSchema } from "./enums.ts";

/**
 * Phase 6 — Stage 7 Shared Contracts:
 *   - Fee Structures, Fee Components, Installment Schedule Templates & Fine Penalty Policies
 *   - Attendance Policies (reusing Migration 0004 `attendance_policies`)
 *   - Exact BigInt integer-paise helpers — ZERO JavaScript floating-point arithmetic.
 */

// ============================================================================
// Exact INR Decimal / BigInt Paise Helpers (NO floats)
// ============================================================================

const INR_RE = /^(0|[1-9]\d{0,11})(\.(\d{1,2}))?$/;

/** Parses a validated INR decimal string (e.g. "12500.50") to exact integer paise (BigInt). */
export function parseInrToPaise(value: string): bigint {
  const trimmed = value.trim();
  const match = INR_RE.exec(trimmed);
  if (!match) {
    throw new Error(`Invalid INR decimal string: "${value}"`);
  }
  const rupees = BigInt(match[1]!);
  const frac = (match[3] ?? "").padEnd(2, "0");
  return rupees * 100n + BigInt(frac);
}

/** Formats exact integer paise (BigInt) back to canonical INR decimal string ("0.00"). */
export function formatPaiseToInr(paise: bigint): string {
  const negative = paise < 0n;
  const abs = negative ? -paise : paise;
  const rupees = abs / 100n;
  const rem = abs % 100n;
  return `${negative ? "-" : ""}${rupees.toString()}.${rem.toString().padStart(2, "0")}`;
}

/** Normalizes any valid INR decimal string to 2-decimal canonical form (e.g. "500" -> "500.00"). */
export function normalizeInrString(value: string): string {
  return formatPaiseToInr(parseInrToPaise(value));
}

/** Sums an array of INR decimal strings exactly using BigInt paise. */
export function sumInrStrings(values: readonly string[]): string {
  let total = 0n;
  for (const v of values) {
    total += parseInrToPaise(v);
  }
  return formatPaiseToInr(total);
}

/** Strictly positive INR decimal string (> 0.00). */
export const PositiveInrDecimalStringSchema = InrDecimalStringSchema.refine(
  (v) => parseInrToPaise(v) > 0n,
  { message: "Amount must be greater than 0.00." },
);

// ============================================================================
// Fee Configuration Enums & Shared Shapes
// ============================================================================

export const FeeStructureStatusSchema = z.enum(["draft", "active", "inactive", "archived"]);
export type FeeStructureStatus = z.infer<typeof FeeStructureStatusSchema>;

export const FineTypeSchema = z.enum(["fixed", "percentage"]);
export type FineType = z.infer<typeof FineTypeSchema>;

export const FineFrequencySchema = z.enum(["one_time", "daily", "weekly", "monthly"]);
export type FineFrequency = z.infer<typeof FineFrequencySchema>;

export const ConfigAuditHistoryItemSchema = z.object({
  id: z.string().uuid(),
  actorUserId: z.string().uuid().nullable(),
  actorName: z.string().nullable(),
  actorRole: UserRoleSchema.nullable(),
  collegeSlug: CollegeSlugSchema.nullable(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().nullable(),
  previousState: z.record(z.unknown()).nullable(),
  newState: z.record(z.unknown()).nullable(),
  createdAtIso: z.string(),
});
export type ConfigAuditHistoryItem = z.infer<typeof ConfigAuditHistoryItemSchema>;

export const ConfigHistoryQuerySchema = z.object({
  entityType: z.string().trim().max(80).optional(),
  entityId: z.string().trim().max(120).optional(),
  collegeSlug: CollegeSlugSchema.optional(),
  action: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type ConfigHistoryQuery = z.infer<typeof ConfigHistoryQuerySchema>;

// ============================================================================
// Fee Structures
// ============================================================================

export const FeeStructureListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  collegeSlug: CollegeSlugSchema.optional(),
  courseId: z.string().uuid().optional(),
  academicYearId: z.string().uuid().optional(),
  semesterId: z.string().uuid().optional(),
  status: FeeStructureStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type FeeStructureListQuery = z.infer<typeof FeeStructureListQuerySchema>;

export const FeeComponentRecordSchema = z.object({
  id: z.string().uuid(),
  feeStructureId: z.string().uuid(),
  code: z.string(),
  label: z.string(),
  description: z.string().nullable(),
  amount: z.string(),
  isMandatory: z.boolean(),
  isActive: z.boolean(),
  displayOrder: z.number().int(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type FeeComponentRecord = z.infer<typeof FeeComponentRecordSchema>;

export const FeeInstallmentTemplateRecordSchema = z.object({
  id: z.string().uuid(),
  feeStructureId: z.string().uuid(),
  installmentNumber: z.number().int(),
  name: z.string(),
  amount: z.string(),
  dueDate: z.string().nullable(),
  sequenceOrder: z.number().int(),
  isActive: z.boolean(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type FeeInstallmentTemplateRecord = z.infer<typeof FeeInstallmentTemplateRecordSchema>;

export const FeeStructureListItemSchema = z.object({
  id: z.string().uuid(),
  collegeId: z.string().uuid(),
  collegeSlug: CollegeSlugSchema,
  collegeName: z.string(),
  courseId: z.string().uuid(),
  courseCode: z.string(),
  courseTitle: z.string(),
  academicYearId: z.string().uuid(),
  academicYearLabel: z.string(),
  semesterId: z.string().uuid().nullable(),
  semesterLabel: z.string().nullable(),
  name: z.string(),
  description: z.string().nullable(),
  effectiveDate: z.string().nullable(),
  totalAmount: z.string(),
  currency: z.literal("INR"),
  status: FeeStructureStatusSchema,
  isActive: z.boolean(),
  componentCount: z.number().int().nonnegative(),
  activeComponentsTotal: z.string(),
  installmentCount: z.number().int().nonnegative(),
  activeInstallmentsTotal: z.string(),
  installmentsMatched: z.boolean(),
  assignmentCount: z.number().int().nonnegative(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type FeeStructureListItem = z.infer<typeof FeeStructureListItemSchema>;

export const FeeStructureDetailSchema = FeeStructureListItemSchema.extend({
  components: z.array(FeeComponentRecordSchema),
  installments: z.array(FeeInstallmentTemplateRecordSchema),
  componentVariance: z.string(),
  installmentVariance: z.string(),
  auditHistory: z.array(ConfigAuditHistoryItemSchema),
});
export type FeeStructureDetail = z.infer<typeof FeeStructureDetailSchema>;

export const FeeConfigComponentInputSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Component code is required.")
    .max(40)
    .regex(/^[A-Za-z0-9_-]+$/, "Use letters, numbers, hyphens, or underscores."),
  label: z.string().trim().min(2, "Component name is required.").max(140),
  description: z.string().trim().max(1000).nullable().optional(),
  amount: InrDecimalStringSchema,
  isMandatory: z.boolean().default(true),
  isActive: z.boolean().default(true),
  displayOrder: z.number().int().min(0).max(9999).default(0),
});
export type FeeConfigComponentInput = z.infer<typeof FeeConfigComponentInputSchema>;

export const FeeConfigComponentUpdateSchema = FeeConfigComponentInputSchema.partial();
export type FeeConfigComponentUpdateInput = z.infer<typeof FeeConfigComponentUpdateSchema>;

export const FeeConfigInstallmentItemInputSchema = z.object({
  installmentNumber: z.number().int().min(1).max(60),
  name: z.string().trim().min(1, "Installment name is required.").max(120),
  amount: PositiveInrDecimalStringSchema,
  dueDate: IsoDateSchema.nullable().optional(),
  sequenceOrder: z.number().int().min(1).max(60),
  isActive: z.boolean().default(true),
});
export type FeeConfigInstallmentItemInput = z.infer<typeof FeeConfigInstallmentItemInputSchema>;

export const ReplaceFeeInstallmentsSchema = z.object({
  feeStructureId: z.string().uuid(),
  installments: z.array(FeeConfigInstallmentItemInputSchema).min(1, "Provide at least one installment."),
});
export type ReplaceFeeInstallmentsInput = z.infer<typeof ReplaceFeeInstallmentsSchema>;

export const CreateFeeConfigStructureSchema = z.object({
  collegeSlug: CollegeSlugSchema,
  courseId: z.string().uuid("Select a course."),
  academicYearId: z.string().uuid("Select an academic year."),
  semesterId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(2, "Structure name is required.").max(160),
  description: z.string().trim().max(2000).nullable().optional(),
  effectiveDate: IsoDateSchema.nullable().optional(),
  totalAmount: InrDecimalStringSchema,
  currency: z.literal("INR").default("INR"),
  status: FeeStructureStatusSchema.default("draft"),
  components: z.array(FeeConfigComponentInputSchema).default([]),
});
export type CreateFeeConfigStructureInput = z.infer<typeof CreateFeeConfigStructureSchema>;

export const UpdateFeeConfigStructureSchema = z.object({
  semesterId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  effectiveDate: IsoDateSchema.nullable().optional(),
  totalAmount: InrDecimalStringSchema.optional(),
});
export type UpdateFeeConfigStructureInput = z.infer<typeof UpdateFeeConfigStructureSchema>;

export const UpdateFeeStructureStatusSchema = z.object({
  status: FeeStructureStatusSchema,
  reason: z.string().trim().min(3, "Provide a brief reason for this status change.").max(500).optional(),
});
export type UpdateFeeStructureStatusInput = z.infer<typeof UpdateFeeStructureStatusSchema>;

// ============================================================================
// Fine / Late-Fee Penalty Policies
// ============================================================================

export const FinePolicyListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  collegeSlug: CollegeSlugSchema.optional(),
  academicYearId: z.string().uuid().optional(),
  isActive: z.enum(["true", "false"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type FinePolicyListQuery = z.infer<typeof FinePolicyListQuerySchema>;

export const FinePenaltyPolicyRecordSchema = z.object({
  id: z.string().uuid(),
  collegeId: z.string().uuid(),
  collegeSlug: CollegeSlugSchema,
  collegeName: z.string(),
  academicYearId: z.string().uuid().nullable(),
  academicYearLabel: z.string().nullable(),
  name: z.string(),
  description: z.string().nullable(),
  fineType: FineTypeSchema,
  flatAmount: z.string(),
  dailyRateAmount: z.string(),
  percentageRate: z.string(),
  applicationFrequency: FineFrequencySchema,
  graceDays: z.number().int().nonnegative(),
  maxPenaltyAmount: z.string().nullable(),
  effectiveDate: z.string().nullable(),
  defaultDueDate: z.string().nullable(),
  isInstitutionConfirmed: z.boolean(),
  isActive: z.boolean(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type FinePenaltyPolicyRecord = z.infer<typeof FinePenaltyPolicyRecordSchema>;

export const CreateFeeConfigPolicySchema = z.object({
  collegeSlug: CollegeSlugSchema,
  academicYearId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(2, "Policy name is required.").max(140),
  description: z.string().trim().max(2000).nullable().optional(),
  fineType: FineTypeSchema.default("fixed"),
  flatAmount: InrDecimalStringSchema.default("0.00"),
  dailyRateAmount: InrDecimalStringSchema.default("0.00"),
  percentageRate: PercentageDecimalStringSchema.default("0.00"),
  applicationFrequency: FineFrequencySchema.default("one_time"),
  graceDays: z.number().int().min(0).max(365).default(0),
  maxPenaltyAmount: InrDecimalStringSchema.nullable().optional(),
  effectiveDate: IsoDateSchema.nullable().optional(),
  defaultDueDate: IsoDateSchema.nullable().optional(),
  isInstitutionConfirmed: z.boolean().default(false),
  isActive: z.boolean().default(true),
});
export type CreateFeeConfigPolicyInput = z.infer<typeof CreateFeeConfigPolicySchema>;

export const UpdateFeeConfigPolicySchema = CreateFeeConfigPolicySchema.omit({
  collegeSlug: true,
}).partial();
export type UpdateFeeConfigPolicyInput = z.infer<typeof UpdateFeeConfigPolicySchema>;

export const UpdateFinePolicyStatusSchema = z.object({
  isActive: z.boolean(),
  reason: z.string().trim().min(3, "Provide a brief reason.").max(500).optional(),
});
export type UpdateFinePolicyStatusInput = z.infer<typeof UpdateFinePolicyStatusSchema>;

export const FeeConfigurationOverviewSchema = z.object({
  totalStructures: z.number().int().nonnegative(),
  activeStructures: z.number().int().nonnegative(),
  draftStructures: z.number().int().nonnegative(),
  inactiveStructures: z.number().int().nonnegative(),
  archivedStructures: z.number().int().nonnegative(),
  totalComponents: z.number().int().nonnegative(),
  totalInstallmentTemplates: z.number().int().nonnegative(),
  totalPolicies: z.number().int().nonnegative(),
  activePolicies: z.number().int().nonnegative(),
  unconfirmedPolicies: z.number().int().nonnegative(),
  byCollege: z.array(
    z.object({
      collegeSlug: CollegeSlugSchema,
      collegeName: z.string(),
      activeStructures: z.number().int().nonnegative(),
      draftStructures: z.number().int().nonnegative(),
      activePolicies: z.number().int().nonnegative(),
    }),
  ),
  generatedAtIso: z.string(),
});
export type FeeConfigurationOverview = z.infer<typeof FeeConfigurationOverviewSchema>;

// ============================================================================
// Attendance Policy Configuration (reuses Migration 0004 `attendance_policies`)
// ============================================================================

export const AttendancePolicyListQuerySchema = z.object({
  collegeSlug: CollegeSlugSchema.optional(),
  courseId: z.string().uuid().optional(),
  academicYearId: z.string().uuid().optional(),
  isActive: z.enum(["true", "false"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type AttendancePolicyListQuery = z.infer<typeof AttendancePolicyListQuerySchema>;

export const AttendancePolicyRecordSchema = z.object({
  id: z.string().uuid(),
  collegeId: z.string().uuid(),
  collegeSlug: CollegeSlugSchema,
  collegeName: z.string(),
  courseId: z.string().uuid().nullable(),
  courseCode: z.string().nullable(),
  courseTitle: z.string().nullable(),
  academicYearId: z.string().uuid(),
  academicYearLabel: z.string(),
  minimumAttendancePct: z.string(),
  lateAttendanceWeight: z.string(),
  excusedCountsAsPresent: z.boolean(),
  editWindowHours: z.number().int(),
  effectiveDate: z.string().nullable(),
  notes: z.string().nullable(),
  isInstitutionConfirmed: z.boolean(),
  isActive: z.boolean(),
  createdByUserId: z.string().uuid().nullable(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type AttendancePolicyRecord = z.infer<typeof AttendancePolicyRecordSchema>;

export const AttendancePolicyDetailSchema = AttendancePolicyRecordSchema.extend({
  auditHistory: z.array(ConfigAuditHistoryItemSchema),
});
export type AttendancePolicyDetail = z.infer<typeof AttendancePolicyDetailSchema>;

export const CreateAttendanceConfigPolicySchema = z.object({
  collegeSlug: CollegeSlugSchema,
  courseId: z.string().uuid().nullable().optional(),
  academicYearId: z.string().uuid("Select an academic year."),
  minimumAttendancePct: PercentageDecimalStringSchema.default("75.00"),
  lateAttendanceWeight: UnitWeightDecimalStringSchema.default("1.00"),
  excusedCountsAsPresent: z.boolean().default(true),
  editWindowHours: z.number().int().min(0).max(720).default(24),
  effectiveDate: IsoDateSchema.nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  isInstitutionConfirmed: z.boolean().default(false),
  isActive: z.boolean().default(true),
});
export type CreateAttendanceConfigPolicyInput = z.infer<typeof CreateAttendanceConfigPolicySchema>;

export const UpdateAttendanceConfigPolicySchema = z.object({
  minimumAttendancePct: PercentageDecimalStringSchema.optional(),
  lateAttendanceWeight: UnitWeightDecimalStringSchema.optional(),
  excusedCountsAsPresent: z.boolean().optional(),
  editWindowHours: z.number().int().min(0).max(720).optional(),
  effectiveDate: IsoDateSchema.nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  isInstitutionConfirmed: z.boolean().optional(),
});
export type UpdateAttendanceConfigPolicyInput = z.infer<typeof UpdateAttendanceConfigPolicySchema>;

export const UpdateAttendancePolicyStatusSchema = z.object({
  isActive: z.boolean(),
  reason: z.string().trim().min(3, "Provide a brief reason.").max(500).optional(),
});
export type UpdateAttendancePolicyStatusInput = z.infer<typeof UpdateAttendancePolicyStatusSchema>;

export const AttendancePolicyOverviewSchema = z.object({
  totalPolicies: z.number().int().nonnegative(),
  activePolicies: z.number().int().nonnegative(),
  inactivePolicies: z.number().int().nonnegative(),
  collegeDefaultPolicies: z.number().int().nonnegative(),
  courseOverridePolicies: z.number().int().nonnegative(),
  unconfirmedPolicies: z.number().int().nonnegative(),
  byCollege: z.array(
    z.object({
      collegeSlug: CollegeSlugSchema,
      collegeName: z.string(),
      activeDefaultCount: z.number().int().nonnegative(),
      activeOverrideCount: z.number().int().nonnegative(),
      inactiveCount: z.number().int().nonnegative(),
    }),
  ),
  generatedAtIso: z.string(),
});
export type AttendancePolicyOverview = z.infer<typeof AttendancePolicyOverviewSchema>;
