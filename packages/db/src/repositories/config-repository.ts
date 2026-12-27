import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import {
  formatPaiseToInr,
  normalizeInrString,
  parseInrToPaise,
  type AttendancePolicyDetail,
  type AttendancePolicyListQuery,
  type AttendancePolicyOverview,
  type AttendancePolicyRecord,
  type AuthSessionUser,
  type CollegeSlug,
  type ConfigAuditHistoryItem,
  type ConfigHistoryQuery,
  type CreateAttendanceConfigPolicyInput,
  type CreateFeeConfigPolicyInput,
  type CreateFeeConfigStructureInput,
  type FeeComponentRecord,
  type FeeConfigComponentInput,
  type FeeConfigComponentUpdateInput,
  type FeeConfigurationOverview,
  type FeeInstallmentTemplateRecord,
  type FeeStructureDetail,
  type FeeStructureListItem,
  type FeeStructureListQuery,
  type FeeStructureStatus,
  type FinePenaltyPolicyRecord,
  type FinePolicyListQuery,
  type ReplaceFeeInstallmentsInput,
  type UpdateAttendanceConfigPolicyInput,
  type UpdateAttendancePolicyStatusInput,
  type UpdateFeeConfigPolicyInput,
  type UpdateFeeConfigStructureInput,
  type UpdateFeeStructureStatusInput,
  type UserRole,
} from "@ddr/contracts";
import type { DdrDatabase } from "../client.ts";
import {
  academicYears,
  attendancePolicies,
  auditLogs,
  colleges,
  courses,
  feeComponents,
  feeStructureInstallments,
  feeStructures,
  finePenaltyPolicies,
  semesters,
  studentFeeAssignments,
  userProfiles,
} from "../schema/index.ts";
import type { RequestMeta } from "./auth-repository.ts";
import type { PaginatedResult } from "./public-repository.ts";

export class ConfigDomainError extends Error {
  readonly code: "NOT_FOUND" | "CONFLICT" | "FORBIDDEN" | "VALIDATION_ERROR" | "HAS_DEPENDENTS";

  constructor(code: ConfigDomainError["code"], message: string) {
    super(message);
    this.name = "ConfigDomainError";
    this.code = code;
  }
}

export const FEE_AUDIT_ENTITY_TYPES = [
  "fee_structure",
  "fee_component",
  "fee_structure_installments",
  "fine_penalty_policy",
] as const;

export const ATTENDANCE_POLICY_AUDIT_ENTITY_TYPES = ["attendance_policy"] as const;

export interface ConfigRepository {
  // Fee Configuration
  getFeeOverview(allowedCollegeSlugs?: readonly CollegeSlug[]): Promise<FeeConfigurationOverview>;
  listFeeStructures(
    query: FeeStructureListQuery,
    allowedCollegeSlugs?: readonly CollegeSlug[],
  ): Promise<PaginatedResult<FeeStructureListItem>>;
  getFeeStructureDetail(
    id: string,
    allowedCollegeSlugs?: readonly CollegeSlug[],
  ): Promise<FeeStructureDetail>;
  createFeeStructure(
    input: CreateFeeConfigStructureInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<FeeStructureDetail>;
  updateFeeStructure(
    id: string,
    input: UpdateFeeConfigStructureInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<FeeStructureDetail>;
  updateFeeStructureStatus(
    id: string,
    input: UpdateFeeStructureStatusInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<FeeStructureDetail>;

  // Fee Components
  listFeeComponents(
    feeStructureId: string,
    allowedCollegeSlugs?: readonly CollegeSlug[],
  ): Promise<FeeComponentRecord[]>;
  addFeeComponent(
    feeStructureId: string,
    input: FeeConfigComponentInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<FeeComponentRecord>;
  updateFeeComponent(
    componentId: string,
    input: FeeConfigComponentUpdateInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<FeeComponentRecord>;
  deleteFeeComponent(
    componentId: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ deleted: true; id: string; feeStructureId: string }>;

  // Fee Installment Schedule Templates
  listFeeInstallments(
    feeStructureId: string,
    allowedCollegeSlugs?: readonly CollegeSlug[],
  ): Promise<FeeInstallmentTemplateRecord[]>;
  replaceFeeInstallments(
    input: ReplaceFeeInstallmentsInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{
    feeStructureId: string;
    totalAmount: string;
    activeInstallmentsTotal: string;
    installments: FeeInstallmentTemplateRecord[];
  }>;

  // Fine / Late-Fee Penalty Policies
  listFinePolicies(
    query: FinePolicyListQuery,
    allowedCollegeSlugs?: readonly CollegeSlug[],
  ): Promise<PaginatedResult<FinePenaltyPolicyRecord>>;
  createFinePolicy(
    input: CreateFeeConfigPolicyInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<FinePenaltyPolicyRecord>;
  updateFinePolicy(
    id: string,
    input: UpdateFeeConfigPolicyInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<FinePenaltyPolicyRecord>;
  updateFinePolicyStatus(
    id: string,
    isActive: boolean,
    actor: AuthSessionUser,
    meta: RequestMeta,
    reason?: string,
  ): Promise<FinePenaltyPolicyRecord>;

  // Attendance Policy Configuration
  getAttendancePolicyOverview(): Promise<AttendancePolicyOverview>;
  listAttendancePolicies(
    query: AttendancePolicyListQuery,
  ): Promise<PaginatedResult<AttendancePolicyRecord>>;
  getAttendancePolicyDetail(id: string): Promise<AttendancePolicyDetail>;
  createAttendancePolicy(
    input: CreateAttendanceConfigPolicyInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<AttendancePolicyDetail>;
  updateAttendancePolicy(
    id: string,
    input: UpdateAttendanceConfigPolicyInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<AttendancePolicyDetail>;
  updateAttendancePolicyStatus(
    id: string,
    input: UpdateAttendancePolicyStatusInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<AttendancePolicyDetail>;

  // Audit History
  listConfigAuditHistory(
    scope: "fees" | "attendance",
    query: ConfigHistoryQuery,
    allowedCollegeSlugs?: readonly CollegeSlug[],
  ): Promise<PaginatedResult<ConfigAuditHistoryItem>>;
}

type DbExecutor = DdrDatabase | Parameters<Parameters<DdrDatabase["transaction"]>[0]>[0];

function primaryActorRole(actor: AuthSessionUser): UserRole {
  if (actor.roles.includes("super_admin")) return "super_admin";
  if (actor.roles.includes("principal")) return "principal";
  return actor.roles[0] ?? "super_admin";
}

function getPgCode(err: unknown): string | null {
  if (!err || typeof err !== "object") return null;
  const c = err as { code?: unknown; cause?: unknown };
  if (typeof c.code === "string") return c.code;
  if (c.cause && typeof c.cause === "object") {
    const n = c.cause as { code?: unknown };
    if (typeof n.code === "string") return n.code;
  }
  return null;
}

function normalizePct(value: string): string {
  const num = value.trim();
  const [whole, frac = ""] = num.split(".");
  return `${whole}.${frac.padEnd(2, "0")}`;
}

export function createDrizzleConfigRepository(rawDb: unknown): ConfigRepository {
  const db = rawDb as DdrDatabase;
  async function writeAudit(
    tx: DbExecutor,
    actor: AuthSessionUser,
    meta: RequestMeta,
    params: {
      collegeId: string | null;
      action: string;
      entityType: string;
      entityId: string;
      previousState?: Record<string, unknown> | null;
      newState?: Record<string, unknown> | null;
    },
  ) {
    await tx.insert(auditLogs).values({
      requestId: meta.requestId ?? null,
      actorUserId: actor.userId,
      actorRole: primaryActorRole(actor),
      collegeId: params.collegeId,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      previousState: params.previousState ?? null,
      newState: params.newState ?? null,
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
    });
  }

  async function resolveCollegeBySlug(tx: DbExecutor, slug: CollegeSlug) {
    const rows = await tx
      .select({ id: colleges.id, slug: colleges.slug, name: colleges.name })
      .from(colleges)
      .where(eq(colleges.slug, slug))
      .limit(1);
    const row = rows[0];
    if (!row) throw new ConfigDomainError("NOT_FOUND", `College "${slug}" was not found.`);
    return row;
  }

  async function resolveAllowedCollegeIds(
    tx: DbExecutor,
    allowedCollegeSlugs?: readonly CollegeSlug[],
  ): Promise<string[] | null> {
    if (!allowedCollegeSlugs) return null; // unrestricted (super_admin / principal)
    if (allowedCollegeSlugs.length === 0) return [];
    const rows = await tx
      .select({ id: colleges.id })
      .from(colleges)
      .where(inArray(colleges.slug, [...allowedCollegeSlugs]));
    return rows.map((r) => r.id);
  }

  function mapComponent(row: typeof feeComponents.$inferSelect): FeeComponentRecord {
    return {
      id: row.id,
      feeStructureId: row.feeStructureId,
      code: row.code,
      label: row.label,
      description: row.description ?? null,
      amount: normalizeInrString(String(row.amount)),
      isMandatory: row.isMandatory,
      isActive: row.isActive,
      displayOrder: row.displayOrder,
      createdAtIso: row.createdAt.toISOString(),
      updatedAtIso: row.updatedAt.toISOString(),
    };
  }

  function mapInstallment(row: typeof feeStructureInstallments.$inferSelect): FeeInstallmentTemplateRecord {
    return {
      id: row.id,
      feeStructureId: row.feeStructureId,
      installmentNumber: row.installmentNumber,
      name: row.name,
      amount: normalizeInrString(String(row.amount)),
      dueDate: row.dueDate ?? null,
      sequenceOrder: row.sequenceOrder,
      isActive: row.isActive,
      createdAtIso: row.createdAt.toISOString(),
      updatedAtIso: row.updatedAt.toISOString(),
    };
  }

  async function loadEntityHistory(
    tx: DbExecutor,
    entityTypes: readonly string[],
    entityIds: readonly string[],
    limit = 30,
  ): Promise<ConfigAuditHistoryItem[]> {
    if (entityIds.length === 0) return [];
    const rows = await tx
      .select({
        id: auditLogs.id,
        actorUserId: auditLogs.actorUserId,
        actorName: userProfiles.fullName,
        actorRole: auditLogs.actorRole,
        collegeSlug: colleges.slug,
        action: auditLogs.action,
        entityType: auditLogs.entityType,
        entityId: auditLogs.entityId,
        previousState: auditLogs.previousState,
        newState: auditLogs.newState,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .leftJoin(userProfiles, eq(auditLogs.actorUserId, userProfiles.id))
      .leftJoin(colleges, eq(auditLogs.collegeId, colleges.id))
      .where(
        and(
          inArray(auditLogs.entityType, [...entityTypes]),
          inArray(auditLogs.entityId, [...entityIds]),
        ),
      )
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit);

    return rows.map((r) => ({
      id: r.id,
      actorUserId: r.actorUserId ?? null,
      actorName: r.actorName ?? null,
      actorRole: r.actorRole ?? null,
      collegeSlug: (r.collegeSlug as CollegeSlug | null) ?? null,
      action: r.action,
      entityType: r.entityType,
      entityId: r.entityId ?? null,
      previousState: r.previousState ?? null,
      newState: r.newState ?? null,
      createdAtIso: r.createdAt.toISOString(),
    }));
  }

  async function loadFeeStructureAggregates(tx: DbExecutor, structureIds: string[]) {
    if (structureIds.length === 0) {
      return {
        compMap: new Map<string, { count: number; activeTotalPaise: bigint }>(),
        instMap: new Map<string, { count: number; activeTotalPaise: bigint }>(),
        assignMap: new Map<string, number>(),
      };
    }

    const [compRows, instRows, assignRows] = await Promise.all([
      tx
        .select({
          feeStructureId: feeComponents.feeStructureId,
          amount: feeComponents.amount,
          isActive: feeComponents.isActive,
        })
        .from(feeComponents)
        .where(inArray(feeComponents.feeStructureId, structureIds)),
      tx
        .select({
          feeStructureId: feeStructureInstallments.feeStructureId,
          amount: feeStructureInstallments.amount,
          isActive: feeStructureInstallments.isActive,
        })
        .from(feeStructureInstallments)
        .where(inArray(feeStructureInstallments.feeStructureId, structureIds)),
      tx
        .select({
          feeStructureId: studentFeeAssignments.feeStructureId,
          count: sql<number>`count(*)::int`,
        })
        .from(studentFeeAssignments)
        .where(inArray(studentFeeAssignments.feeStructureId, structureIds))
        .groupBy(studentFeeAssignments.feeStructureId),
    ]);

    const compMap = new Map<string, { count: number; activeTotalPaise: bigint }>();
    for (const c of compRows) {
      const prev = compMap.get(c.feeStructureId) ?? { count: 0, activeTotalPaise: 0n };
      prev.count += 1;
      if (c.isActive) prev.activeTotalPaise += parseInrToPaise(String(c.amount));
      compMap.set(c.feeStructureId, prev);
    }

    const instMap = new Map<string, { count: number; activeTotalPaise: bigint }>();
    for (const i of instRows) {
      const prev = instMap.get(i.feeStructureId) ?? { count: 0, activeTotalPaise: 0n };
      prev.count += 1;
      if (i.isActive) prev.activeTotalPaise += parseInrToPaise(String(i.amount));
      instMap.set(i.feeStructureId, prev);
    }

    const assignMap = new Map<string, number>();
    for (const a of assignRows) {
      assignMap.set(a.feeStructureId, Number(a.count));
    }

    return { compMap, instMap, assignMap };
  }

  async function buildFeeStructureDetail(
    tx: DbExecutor,
    id: string,
    allowedCollegeSlugs?: readonly CollegeSlug[],
  ): Promise<FeeStructureDetail> {
    const allowedIds = await resolveAllowedCollegeIds(tx, allowedCollegeSlugs);
    const rows = await tx
      .select({
        s: feeStructures,
        collegeSlug: colleges.slug,
        collegeName: colleges.name,
        courseCode: courses.code,
        courseTitle: courses.title,
        academicYearLabel: academicYears.label,
        semesterLabel: semesters.label,
      })
      .from(feeStructures)
      .innerJoin(colleges, eq(feeStructures.collegeId, colleges.id))
      .innerJoin(courses, eq(feeStructures.courseId, courses.id))
      .innerJoin(academicYears, eq(feeStructures.academicYearId, academicYears.id))
      .leftJoin(semesters, eq(feeStructures.semesterId, semesters.id))
      .where(eq(feeStructures.id, id))
      .limit(1);

    const row = rows[0];
    if (!row) {
      throw new ConfigDomainError("NOT_FOUND", "Fee structure not found.");
    }
    if (allowedIds !== null && !allowedIds.includes(row.s.collegeId)) {
      throw new ConfigDomainError("FORBIDDEN", "Fee structure belongs to a college outside your assigned scope.");
    }

    const [compRows, instRows, assignCountRes] = await Promise.all([
      tx
        .select()
        .from(feeComponents)
        .where(eq(feeComponents.feeStructureId, id))
        .orderBy(asc(feeComponents.displayOrder), asc(feeComponents.code)),
      tx
        .select()
        .from(feeStructureInstallments)
        .where(eq(feeStructureInstallments.feeStructureId, id))
        .orderBy(asc(feeStructureInstallments.sequenceOrder), asc(feeStructureInstallments.installmentNumber)),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(studentFeeAssignments)
        .where(eq(studentFeeAssignments.feeStructureId, id)),
    ]);

    const totalPaise = parseInrToPaise(String(row.s.totalAmount));
    let activeCompPaise = 0n;
    for (const c of compRows) {
      if (c.isActive) activeCompPaise += parseInrToPaise(String(c.amount));
    }
    let activeInstPaise = 0n;
    for (const i of instRows) {
      if (i.isActive) activeInstPaise += parseInrToPaise(String(i.amount));
    }

    const relatedEntityIds = [id, ...compRows.map((c) => c.id)];
    const history = await loadEntityHistory(tx, FEE_AUDIT_ENTITY_TYPES, relatedEntityIds, 40);

    return {
      id: row.s.id,
      collegeId: row.s.collegeId,
      collegeSlug: row.collegeSlug as CollegeSlug,
      collegeName: row.collegeName,
      courseId: row.s.courseId,
      courseCode: row.courseCode,
      courseTitle: row.courseTitle,
      academicYearId: row.s.academicYearId,
      academicYearLabel: row.academicYearLabel,
      semesterId: row.s.semesterId ?? null,
      semesterLabel: row.semesterLabel ?? null,
      name: row.s.name,
      description: row.s.description ?? null,
      effectiveDate: row.s.effectiveDate ?? null,
      totalAmount: formatPaiseToInr(totalPaise),
      currency: "INR",
      status: row.s.status as FeeStructureStatus,
      isActive: row.s.isActive,
      componentCount: compRows.length,
      activeComponentsTotal: formatPaiseToInr(activeCompPaise),
      installmentCount: instRows.length,
      activeInstallmentsTotal: formatPaiseToInr(activeInstPaise),
      installmentsMatched: instRows.length > 0 && activeInstPaise === totalPaise,
      assignmentCount: Number(assignCountRes[0]?.count ?? 0),
      createdAtIso: row.s.createdAt.toISOString(),
      updatedAtIso: row.s.updatedAt.toISOString(),
      components: compRows.map(mapComponent),
      installments: instRows.map(mapInstallment),
      componentVariance: formatPaiseToInr(totalPaise - activeCompPaise),
      installmentVariance: formatPaiseToInr(totalPaise - activeInstPaise),
      auditHistory: history,
    };
  }

  async function validateCourseAndSemesterScope(
    tx: DbExecutor,
    collegeId: string,
    courseId: string,
    academicYearId: string,
    semesterId?: string | null,
  ) {
    const [courseRows, yearRows] = await Promise.all([
      tx
        .select({ id: courses.id, collegeId: courses.collegeId })
        .from(courses)
        .where(eq(courses.id, courseId))
        .limit(1),
      tx
        .select({ id: academicYears.id })
        .from(academicYears)
        .where(eq(academicYears.id, academicYearId))
        .limit(1),
    ]);
    if (!courseRows[0]) {
      throw new ConfigDomainError("NOT_FOUND", "Selected course was not found.");
    }
    if (courseRows[0].collegeId !== collegeId) {
      throw new ConfigDomainError(
        "VALIDATION_ERROR",
        "Selected course does not belong to the chosen college.",
      );
    }
    if (!yearRows[0]) {
      throw new ConfigDomainError("NOT_FOUND", "Selected academic year was not found.");
    }
    if (semesterId) {
      const semRows = await tx
        .select({
          id: semesters.id,
          courseId: semesters.courseId,
          academicYearId: semesters.academicYearId,
        })
        .from(semesters)
        .where(eq(semesters.id, semesterId))
        .limit(1);
      if (!semRows[0]) {
        throw new ConfigDomainError("NOT_FOUND", "Selected semester was not found.");
      }
      if (semRows[0].courseId !== courseId || semRows[0].academicYearId !== academicYearId) {
        throw new ConfigDomainError(
          "VALIDATION_ERROR",
          "Selected semester does not match the chosen course and academic year.",
        );
      }
    }
  }

  async function buildFinePolicyRecord(tx: DbExecutor, id: string): Promise<FinePenaltyPolicyRecord> {
    const rows = await tx
      .select({
        p: finePenaltyPolicies,
        collegeSlug: colleges.slug,
        collegeName: colleges.name,
        academicYearLabel: academicYears.label,
      })
      .from(finePenaltyPolicies)
      .innerJoin(colleges, eq(finePenaltyPolicies.collegeId, colleges.id))
      .leftJoin(academicYears, eq(finePenaltyPolicies.academicYearId, academicYears.id))
      .where(eq(finePenaltyPolicies.id, id))
      .limit(1);
    const r = rows[0];
    if (!r) throw new ConfigDomainError("NOT_FOUND", "Fee penalty policy not found.");
    return {
      id: r.p.id,
      collegeId: r.p.collegeId,
      collegeSlug: r.collegeSlug as CollegeSlug,
      collegeName: r.collegeName,
      academicYearId: r.p.academicYearId ?? null,
      academicYearLabel: r.academicYearLabel ?? null,
      name: r.p.name,
      description: r.p.description ?? null,
      fineType: r.p.fineType as "fixed" | "percentage",
      flatAmount: normalizeInrString(String(r.p.flatAmount)),
      dailyRateAmount: normalizeInrString(String(r.p.dailyRateAmount)),
      percentageRate: normalizePct(String(r.p.percentageRate)),
      applicationFrequency: r.p.applicationFrequency as "one_time" | "daily" | "weekly" | "monthly",
      graceDays: r.p.graceDays,
      maxPenaltyAmount: r.p.maxPenaltyAmount !== null ? normalizeInrString(String(r.p.maxPenaltyAmount)) : null,
      effectiveDate: r.p.effectiveDate ?? null,
      defaultDueDate: r.p.defaultDueDate ?? null,
      isInstitutionConfirmed: r.p.isInstitutionConfirmed,
      isActive: r.p.isActive,
      createdAtIso: r.p.createdAt.toISOString(),
      updatedAtIso: r.p.updatedAt.toISOString(),
    };
  }

  async function buildAttendancePolicyDetail(tx: DbExecutor, id: string): Promise<AttendancePolicyDetail> {
    const rows = await tx
      .select({
        p: attendancePolicies,
        collegeSlug: colleges.slug,
        collegeName: colleges.name,
        courseCode: courses.code,
        courseTitle: courses.title,
        academicYearLabel: academicYears.label,
      })
      .from(attendancePolicies)
      .innerJoin(colleges, eq(attendancePolicies.collegeId, colleges.id))
      .innerJoin(academicYears, eq(attendancePolicies.academicYearId, academicYears.id))
      .leftJoin(courses, eq(attendancePolicies.courseId, courses.id))
      .where(eq(attendancePolicies.id, id))
      .limit(1);
    const r = rows[0];
    if (!r) throw new ConfigDomainError("NOT_FOUND", "Attendance policy not found.");
    const auditHistory = await loadEntityHistory(tx, ATTENDANCE_POLICY_AUDIT_ENTITY_TYPES, [id], 40);
    return {
      id: r.p.id,
      collegeId: r.p.collegeId,
      collegeSlug: r.collegeSlug as CollegeSlug,
      collegeName: r.collegeName,
      courseId: r.p.courseId ?? null,
      courseCode: r.courseCode ?? null,
      courseTitle: r.courseTitle ?? null,
      academicYearId: r.p.academicYearId,
      academicYearLabel: r.academicYearLabel,
      minimumAttendancePct: normalizePct(String(r.p.minimumAttendancePct)),
      lateAttendanceWeight: normalizePct(String(r.p.lateAttendanceWeight)),
      excusedCountsAsPresent: r.p.excusedCountsAsPresent,
      editWindowHours: r.p.editWindowHours,
      effectiveDate: r.p.effectiveDate ?? null,
      notes: r.p.notes ?? null,
      isInstitutionConfirmed: r.p.isInstitutionConfirmed,
      isActive: r.p.isActive,
      createdByUserId: r.p.createdByUserId ?? null,
      createdAtIso: r.p.createdAt.toISOString(),
      updatedAtIso: r.p.updatedAt.toISOString(),
      auditHistory,
    };
  }

  return {
    // ========================================================================
    // Fee Configuration Overview
    // ========================================================================
    async getFeeOverview(allowedCollegeSlugs) {
      const allowedIds = await resolveAllowedCollegeIds(db, allowedCollegeSlugs);
      const colRows = await db
        .select({ id: colleges.id, slug: colleges.slug, name: colleges.name })
        .from(colleges)
        .where(allowedIds !== null && allowedIds.length > 0 ? inArray(colleges.id, allowedIds) : undefined)
        .orderBy(asc(colleges.name));

      const scopedColIds = allowedIds !== null ? allowedIds : colRows.map((c) => c.id);
      if (scopedColIds.length === 0) {
        return {
          totalStructures: 0,
          activeStructures: 0,
          draftStructures: 0,
          inactiveStructures: 0,
          archivedStructures: 0,
          totalComponents: 0,
          totalInstallmentTemplates: 0,
          totalPolicies: 0,
          activePolicies: 0,
          unconfirmedPolicies: 0,
          byCollege: [],
          generatedAtIso: new Date().toISOString(),
        };
      }

      const [structRows, compCount, instCount, policyRows] = await Promise.all([
        db
          .select({ collegeId: feeStructures.collegeId, status: feeStructures.status })
          .from(feeStructures)
          .where(inArray(feeStructures.collegeId, scopedColIds)),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(feeComponents)
          .innerJoin(feeStructures, eq(feeComponents.feeStructureId, feeStructures.id))
          .where(inArray(feeStructures.collegeId, scopedColIds)),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(feeStructureInstallments)
          .innerJoin(feeStructures, eq(feeStructureInstallments.feeStructureId, feeStructures.id))
          .where(inArray(feeStructures.collegeId, scopedColIds)),
        db
          .select({
            collegeId: finePenaltyPolicies.collegeId,
            isActive: finePenaltyPolicies.isActive,
            isConfirmed: finePenaltyPolicies.isInstitutionConfirmed,
          })
          .from(finePenaltyPolicies)
          .where(inArray(finePenaltyPolicies.collegeId, scopedColIds)),
      ]);

      let activeStructures = 0;
      let draftStructures = 0;
      let inactiveStructures = 0;
      let archivedStructures = 0;
      for (const s of structRows) {
        if (s.status === "active") activeStructures += 1;
        else if (s.status === "draft") draftStructures += 1;
        else if (s.status === "inactive") inactiveStructures += 1;
        else if (s.status === "archived") archivedStructures += 1;
      }

      let activePolicies = 0;
      let unconfirmedPolicies = 0;
      for (const p of policyRows) {
        if (p.isActive) activePolicies += 1;
        if (!p.isConfirmed) unconfirmedPolicies += 1;
      }

      return {
        totalStructures: structRows.length,
        activeStructures,
        draftStructures,
        inactiveStructures,
        archivedStructures,
        totalComponents: Number(compCount[0]?.count ?? 0),
        totalInstallmentTemplates: Number(instCount[0]?.count ?? 0),
        totalPolicies: policyRows.length,
        activePolicies,
        unconfirmedPolicies,
        byCollege: colRows.map((c) => ({
          collegeSlug: c.slug as CollegeSlug,
          collegeName: c.name,
          activeStructures: structRows.filter((s) => s.collegeId === c.id && s.status === "active").length,
          draftStructures: structRows.filter((s) => s.collegeId === c.id && s.status === "draft").length,
          activePolicies: policyRows.filter((p) => p.collegeId === c.id && p.isActive).length,
        })),
        generatedAtIso: new Date().toISOString(),
      };
    },

    // ========================================================================
    // Fee Structures
    // ========================================================================
    async listFeeStructures(query, allowedCollegeSlugs) {
      const allowedIds = await resolveAllowedCollegeIds(db, allowedCollegeSlugs);
      if (allowedIds !== null && allowedIds.length === 0) {
        return { items: [], total: 0, page: query.page, limit: query.limit, hasMore: false };
      }

      const filters = [];
      if (allowedIds !== null) {
        filters.push(inArray(feeStructures.collegeId, allowedIds));
      }
      if (query.collegeSlug) {
        const col = await resolveCollegeBySlug(db, query.collegeSlug);
        if (allowedIds !== null && !allowedIds.includes(col.id)) {
          throw new ConfigDomainError("FORBIDDEN", "Access is restricted to your assigned college.");
        }
        filters.push(eq(feeStructures.collegeId, col.id));
      }
      if (query.courseId) filters.push(eq(feeStructures.courseId, query.courseId));
      if (query.academicYearId) filters.push(eq(feeStructures.academicYearId, query.academicYearId));
      if (query.semesterId) filters.push(eq(feeStructures.semesterId, query.semesterId));
      if (query.status) filters.push(eq(feeStructures.status, query.status));
      if (query.search) {
        const pat = `%${query.search}%`;
        filters.push(
          or(
            ilike(feeStructures.name, pat),
            ilike(courses.title, pat),
            ilike(courses.code, pat),
          ),
        );
      }

      const whereClause = filters.length > 0 ? and(...filters) : undefined;
      const offset = (query.page - 1) * query.limit;

      const [countRes, rows] = await Promise.all([
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(feeStructures)
          .innerJoin(courses, eq(feeStructures.courseId, courses.id))
          .where(whereClause),
        db
          .select({
            s: feeStructures,
            collegeSlug: colleges.slug,
            collegeName: colleges.name,
            courseCode: courses.code,
            courseTitle: courses.title,
            academicYearLabel: academicYears.label,
            semesterLabel: semesters.label,
          })
          .from(feeStructures)
          .innerJoin(colleges, eq(feeStructures.collegeId, colleges.id))
          .innerJoin(courses, eq(feeStructures.courseId, courses.id))
          .innerJoin(academicYears, eq(feeStructures.academicYearId, academicYears.id))
          .leftJoin(semesters, eq(feeStructures.semesterId, semesters.id))
          .where(whereClause)
          .orderBy(desc(feeStructures.updatedAt), asc(feeStructures.name))
          .limit(query.limit)
          .offset(offset),
      ]);

      const { compMap, instMap, assignMap } = await loadFeeStructureAggregates(
        db,
        rows.map((r) => r.s.id),
      );

      const items: FeeStructureListItem[] = rows.map((r) => {
        const totalPaise = parseInrToPaise(String(r.s.totalAmount));
        const compAgg = compMap.get(r.s.id) ?? { count: 0, activeTotalPaise: 0n };
        const instAgg = instMap.get(r.s.id) ?? { count: 0, activeTotalPaise: 0n };
        return {
          id: r.s.id,
          collegeId: r.s.collegeId,
          collegeSlug: r.collegeSlug as CollegeSlug,
          collegeName: r.collegeName,
          courseId: r.s.courseId,
          courseCode: r.courseCode,
          courseTitle: r.courseTitle,
          academicYearId: r.s.academicYearId,
          academicYearLabel: r.academicYearLabel,
          semesterId: r.s.semesterId ?? null,
          semesterLabel: r.semesterLabel ?? null,
          name: r.s.name,
          description: r.s.description ?? null,
          effectiveDate: r.s.effectiveDate ?? null,
          totalAmount: formatPaiseToInr(totalPaise),
          currency: "INR",
          status: r.s.status as FeeStructureStatus,
          isActive: r.s.isActive,
          componentCount: compAgg.count,
          activeComponentsTotal: formatPaiseToInr(compAgg.activeTotalPaise),
          installmentCount: instAgg.count,
          activeInstallmentsTotal: formatPaiseToInr(instAgg.activeTotalPaise),
          installmentsMatched: instAgg.count > 0 && instAgg.activeTotalPaise === totalPaise,
          assignmentCount: assignMap.get(r.s.id) ?? 0,
          createdAtIso: r.s.createdAt.toISOString(),
          updatedAtIso: r.s.updatedAt.toISOString(),
        };
      });

      const total = Number(countRes[0]?.count ?? 0);
      return { items, total, page: query.page, limit: query.limit, hasMore: offset + items.length < total };
    },

    async getFeeStructureDetail(id, allowedCollegeSlugs) {
      return buildFeeStructureDetail(db, id, allowedCollegeSlugs);
    },

    async createFeeStructure(input, actor, meta) {
      // Check duplicate component codes/labels inside the incoming array before DB write
      const seenCodes = new Set<string>();
      const seenLabels = new Set<string>();
      for (const comp of input.components) {
        const cKey = comp.code.trim().toLowerCase();
        const lKey = comp.label.trim().toLowerCase();
        if (seenCodes.has(cKey)) {
          throw new ConfigDomainError("VALIDATION_ERROR", `Duplicate component code "${comp.code}" in request.`);
        }
        if (seenLabels.has(lKey)) {
          throw new ConfigDomainError("VALIDATION_ERROR", `Duplicate component name "${comp.label}" in request.`);
        }
        seenCodes.add(cKey);
        seenLabels.add(lKey);
      }

      const totalAmount = normalizeInrString(input.totalAmount);
      return db.transaction(async (tx) => {
        const col = await resolveCollegeBySlug(tx, input.collegeSlug);
        await validateCourseAndSemesterScope(
          tx,
          col.id,
          input.courseId,
          input.academicYearId,
          input.semesterId ?? null,
        );

        let inserted;
        try {
          const res = await tx
            .insert(feeStructures)
            .values({
              collegeId: col.id,
              courseId: input.courseId,
              academicYearId: input.academicYearId,
              semesterId: input.semesterId ?? null,
              name: input.name.trim(),
              description: input.description?.trim() || null,
              effectiveDate: input.effectiveDate ?? null,
              totalAmount,
              currency: "INR",
              status: input.status,
              isActive: input.status === "active",
            })
            .returning();
          inserted = res[0]!;
        } catch (err) {
          if (getPgCode(err) === "23505") {
            throw new ConfigDomainError(
              "CONFLICT",
              `A fee structure named "${input.name}" already exists for this college, course, and academic year.`,
            );
          }
          throw err;
        }

        if (input.components.length > 0) {
          await tx.insert(feeComponents).values(
            input.components.map((c, idx) => ({
              feeStructureId: inserted.id,
              code: c.code.trim().toUpperCase(),
              label: c.label.trim(),
              description: c.description?.trim() || null,
              amount: normalizeInrString(c.amount),
              isMandatory: c.isMandatory,
              isActive: c.isActive,
              displayOrder: c.displayOrder ?? idx,
            })),
          );
        }

        await writeAudit(tx, actor, meta, {
          collegeId: col.id,
          action: "fee_structure.created",
          entityType: "fee_structure",
          entityId: inserted.id,
          newState: {
            name: inserted.name,
            courseId: inserted.courseId,
            academicYearId: inserted.academicYearId,
            semesterId: inserted.semesterId,
            totalAmount,
            currency: "INR",
            status: inserted.status,
            componentCount: input.components.length,
          },
        });

        return buildFeeStructureDetail(tx, inserted.id);
      });
    },

    async updateFeeStructure(id, input, actor, meta) {
      return db.transaction(async (tx) => {
        const locked = await tx.execute<{
          id: string;
          college_id: string;
          course_id: string;
          academic_year_id: string;
          semester_id: string | null;
          name: string;
          description: string | null;
          effective_date: string | null;
          total_amount: string;
          status: string;
        }>(sql`SELECT id, college_id, course_id, academic_year_id, semester_id, name, description, effective_date::text, total_amount::text, status FROM public.fee_structures WHERE id = ${id} FOR UPDATE`);
        const current = locked.rows[0];
        if (!current) throw new ConfigDomainError("NOT_FOUND", "Fee structure not found.");

        if (current.status === "archived") {
          throw new ConfigDomainError("CONFLICT", "Archived fee structures cannot be edited.");
        }

        const nextSemesterId = input.semesterId !== undefined ? input.semesterId : current.semester_id;
        if (input.semesterId !== undefined && input.semesterId !== null) {
          await validateCourseAndSemesterScope(
            tx,
            current.college_id,
            current.course_id,
            current.academic_year_id,
            nextSemesterId,
          );
        }

        const nextTotal =
          input.totalAmount !== undefined
            ? normalizeInrString(input.totalAmount)
            : normalizeInrString(current.total_amount);

        // If total amount changes, ensure existing active installment schedule still matches or warn via conflict
        if (input.totalAmount !== undefined && parseInrToPaise(nextTotal) !== parseInrToPaise(current.total_amount)) {
          const instRows = await tx
            .select({ amount: feeStructureInstallments.amount, isActive: feeStructureInstallments.isActive })
            .from(feeStructureInstallments)
            .where(eq(feeStructureInstallments.feeStructureId, id));
          const activeInst = instRows.filter((i) => i.isActive);
          if (activeInst.length > 0) {
            const instSum = activeInst.reduce((acc, i) => acc + parseInrToPaise(String(i.amount)), 0n);
            if (instSum !== parseInrToPaise(nextTotal)) {
              throw new ConfigDomainError(
                "VALIDATION_ERROR",
                `Cannot change total fee to INR ${nextTotal} because active installments sum to INR ${formatPaiseToInr(instSum)}. Update the installment schedule first so totals match exactly.`,
              );
            }
          }
        }

        const nextName = input.name !== undefined ? input.name.trim() : current.name;
        const nextDesc = input.description !== undefined ? input.description?.trim() || null : current.description;
        const nextEffectiveDate = input.effectiveDate !== undefined ? input.effectiveDate : current.effective_date;

        try {
          await tx
            .update(feeStructures)
            .set({
              semesterId: nextSemesterId,
              name: nextName,
              description: nextDesc,
              effectiveDate: nextEffectiveDate,
              totalAmount: nextTotal,
            })
            .where(eq(feeStructures.id, id));
        } catch (err) {
          if (getPgCode(err) === "23505") {
            throw new ConfigDomainError(
              "CONFLICT",
              `A fee structure named "${nextName}" already exists for this scope.`,
            );
          }
          throw err;
        }

        await writeAudit(tx, actor, meta, {
          collegeId: current.college_id,
          action: "fee_structure.updated",
          entityType: "fee_structure",
          entityId: id,
          previousState: {
            name: current.name,
            totalAmount: normalizeInrString(current.total_amount),
            semesterId: current.semester_id,
            effectiveDate: current.effective_date,
          },
          newState: {
            name: nextName,
            totalAmount: nextTotal,
            semesterId: nextSemesterId,
            effectiveDate: nextEffectiveDate,
          },
        });

        return buildFeeStructureDetail(tx, id);
      });
    },

    async updateFeeStructureStatus(id, input, actor, meta) {
      return db.transaction(async (tx) => {
        const locked = await tx.execute<{
          id: string;
          college_id: string;
          name: string;
          status: string;
          is_active: boolean;
          total_amount: string;
        }>(sql`SELECT id, college_id, name, status, is_active, total_amount::text FROM public.fee_structures WHERE id = ${id} FOR UPDATE`);
        const current = locked.rows[0];
        if (!current) throw new ConfigDomainError("NOT_FOUND", "Fee structure not found.");

        if (current.status === "archived" && input.status !== "archived") {
          throw new ConfigDomainError("CONFLICT", "Archived fee structures are preserved permanently and cannot be reactivated.");
        }

        // If activating, verify that any configured active installments sum EXACTLY to total_amount
        if (input.status === "active") {
          const instRows = await tx
            .select({ amount: feeStructureInstallments.amount, isActive: feeStructureInstallments.isActive })
            .from(feeStructureInstallments)
            .where(eq(feeStructureInstallments.feeStructureId, id));
          const activeInst = instRows.filter((i) => i.isActive);
          if (activeInst.length > 0) {
            const totalPaise = parseInrToPaise(current.total_amount);
            const sumPaise = activeInst.reduce((acc, i) => acc + parseInrToPaise(String(i.amount)), 0n);
            if (sumPaise !== totalPaise) {
              throw new ConfigDomainError(
                "VALIDATION_ERROR",
                `Installment total (INR ${formatPaiseToInr(sumPaise)}) must match fee structure total (INR ${formatPaiseToInr(totalPaise)}) before activation.`,
              );
            }
          }
        }

        const isActive = input.status === "active";
        await tx
          .update(feeStructures)
          .set({ status: input.status, isActive })
          .where(eq(feeStructures.id, id));

        await writeAudit(tx, actor, meta, {
          collegeId: current.college_id,
          action: `fee_structure.${input.status === "active" ? "activated" : input.status === "archived" ? "archived" : "status_changed"}`,
          entityType: "fee_structure",
          entityId: id,
          previousState: { status: current.status, isActive: current.is_active },
          newState: { status: input.status, isActive, reason: input.reason ?? null },
        });

        return buildFeeStructureDetail(tx, id);
      });
    },

    // ========================================================================
    // Fee Components
    // ========================================================================
    async listFeeComponents(feeStructureId, allowedCollegeSlugs) {
      const detail = await buildFeeStructureDetail(db, feeStructureId, allowedCollegeSlugs);
      return detail.components;
    },

    async addFeeComponent(feeStructureId, input, actor, meta) {
      return db.transaction(async (tx) => {
        const structRows = await tx
          .select({ id: feeStructures.id, collegeId: feeStructures.collegeId, status: feeStructures.status })
          .from(feeStructures)
          .where(eq(feeStructures.id, feeStructureId))
          .limit(1);
        const struct = structRows[0];
        if (!struct) throw new ConfigDomainError("NOT_FOUND", "Fee structure not found.");
        if (struct.status === "archived") {
          throw new ConfigDomainError("CONFLICT", "Cannot add components to an archived fee structure.");
        }

        const amount = normalizeInrString(input.amount);
        const code = input.code.trim().toUpperCase();
        const label = input.label.trim();

        let inserted;
        try {
          const res = await tx
            .insert(feeComponents)
            .values({
              feeStructureId,
              code,
              label,
              description: input.description?.trim() || null,
              amount,
              isMandatory: input.isMandatory,
              isActive: input.isActive,
              displayOrder: input.displayOrder,
            })
            .returning();
          inserted = res[0]!;
        } catch (err) {
          if (getPgCode(err) === "23505") {
            throw new ConfigDomainError(
              "CONFLICT",
              `A fee component with code "${code}" or name "${label}" already exists in this fee structure.`,
            );
          }
          throw err;
        }

        await writeAudit(tx, actor, meta, {
          collegeId: struct.collegeId,
          action: "fee_component.created",
          entityType: "fee_component",
          entityId: inserted.id,
          newState: {
            feeStructureId,
            code,
            label,
            amount,
            isMandatory: inserted.isMandatory,
            isActive: inserted.isActive,
            displayOrder: inserted.displayOrder,
          },
        });

        return mapComponent(inserted);
      });
    },

    async updateFeeComponent(componentId, input, actor, meta) {
      return db.transaction(async (tx) => {
        const existingRows = await tx
          .select({ c: feeComponents, collegeId: feeStructures.collegeId, structStatus: feeStructures.status })
          .from(feeComponents)
          .innerJoin(feeStructures, eq(feeComponents.feeStructureId, feeStructures.id))
          .where(eq(feeComponents.id, componentId))
          .limit(1);
        const row = existingRows[0];
        if (!row) throw new ConfigDomainError("NOT_FOUND", "Fee component not found.");
        if (row.structStatus === "archived") {
          throw new ConfigDomainError("CONFLICT", "Cannot modify components on an archived fee structure.");
        }

        const nextCode = input.code !== undefined ? input.code.trim().toUpperCase() : row.c.code;
        const nextLabel = input.label !== undefined ? input.label.trim() : row.c.label;
        const nextDesc = input.description !== undefined ? input.description?.trim() || null : row.c.description;
        const nextAmount = input.amount !== undefined ? normalizeInrString(input.amount) : normalizeInrString(String(row.c.amount));
        const nextMandatory = input.isMandatory !== undefined ? input.isMandatory : row.c.isMandatory;
        const nextActive = input.isActive !== undefined ? input.isActive : row.c.isActive;
        const nextOrder = input.displayOrder !== undefined ? input.displayOrder : row.c.displayOrder;

        let updated;
        try {
          const res = await tx
            .update(feeComponents)
            .set({
              code: nextCode,
              label: nextLabel,
              description: nextDesc,
              amount: nextAmount,
              isMandatory: nextMandatory,
              isActive: nextActive,
              displayOrder: nextOrder,
            })
            .where(eq(feeComponents.id, componentId))
            .returning();
          updated = res[0]!;
        } catch (err) {
          if (getPgCode(err) === "23505") {
            throw new ConfigDomainError(
              "CONFLICT",
              `A fee component with code "${nextCode}" or name "${nextLabel}" already exists in this fee structure.`,
            );
          }
          throw err;
        }

        await writeAudit(tx, actor, meta, {
          collegeId: row.collegeId,
          action: "fee_component.updated",
          entityType: "fee_component",
          entityId: componentId,
          previousState: {
            code: row.c.code,
            label: row.c.label,
            amount: normalizeInrString(String(row.c.amount)),
            isMandatory: row.c.isMandatory,
            isActive: row.c.isActive,
            displayOrder: row.c.displayOrder,
          },
          newState: {
            code: nextCode,
            label: nextLabel,
            amount: nextAmount,
            isMandatory: nextMandatory,
            isActive: nextActive,
            displayOrder: nextOrder,
          },
        });

        return mapComponent(updated);
      });
    },

    async deleteFeeComponent(componentId, actor, meta) {
      return db.transaction(async (tx) => {
        const rows = await tx
          .select({ c: feeComponents, collegeId: feeStructures.collegeId, structStatus: feeStructures.status })
          .from(feeComponents)
          .innerJoin(feeStructures, eq(feeComponents.feeStructureId, feeStructures.id))
          .where(eq(feeComponents.id, componentId))
          .limit(1);
        const row = rows[0];
        if (!row) throw new ConfigDomainError("NOT_FOUND", "Fee component not found.");
        if (row.structStatus === "archived") {
          throw new ConfigDomainError("CONFLICT", "Cannot delete components from an archived fee structure.");
        }

        const used = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(studentFeeAssignments)
          .where(eq(studentFeeAssignments.feeStructureId, row.c.feeStructureId));
        if (Number(used[0]?.count ?? 0) > 0) {
          throw new ConfigDomainError(
            "HAS_DEPENDENTS",
            "This fee structure already has student fee assignments. Deactivate the component instead of deleting it to preserve historical records.",
          );
        }

        await tx.delete(feeComponents).where(eq(feeComponents.id, componentId));

        await writeAudit(tx, actor, meta, {
          collegeId: row.collegeId,
          action: "fee_component.deleted",
          entityType: "fee_component",
          entityId: componentId,
          previousState: {
            feeStructureId: row.c.feeStructureId,
            code: row.c.code,
            label: row.c.label,
            amount: normalizeInrString(String(row.c.amount)),
          },
        });

        return { deleted: true as const, id: componentId, feeStructureId: row.c.feeStructureId };
      });
    },

    // ========================================================================
    // Fee Structure Installment Schedule Templates (Exact BigInt Paise Sum!)
    // ========================================================================
    async listFeeInstallments(feeStructureId, allowedCollegeSlugs) {
      const detail = await buildFeeStructureDetail(db, feeStructureId, allowedCollegeSlugs);
      return detail.installments;
    },

    async replaceFeeInstallments(input, actor, meta) {
      const seenNums = new Set<number>();
      const seenSeqs = new Set<number>();
      let activeSumPaise = 0n;

      for (const item of input.installments) {
        if (seenNums.has(item.installmentNumber)) {
          throw new ConfigDomainError(
            "VALIDATION_ERROR",
            `Duplicate installment number #${item.installmentNumber}.`,
          );
        }
        if (seenSeqs.has(item.sequenceOrder)) {
          throw new ConfigDomainError(
            "VALIDATION_ERROR",
            `Duplicate sequence order ${item.sequenceOrder}.`,
          );
        }
        seenNums.add(item.installmentNumber);
        seenSeqs.add(item.sequenceOrder);
        if (item.isActive) {
          activeSumPaise += parseInrToPaise(item.amount);
        }
      }

      return db.transaction(async (tx) => {
        const locked = await tx.execute<{
          id: string;
          college_id: string;
          total_amount: string;
          status: string;
        }>(sql`SELECT id, college_id, total_amount::text, status FROM public.fee_structures WHERE id = ${input.feeStructureId} FOR UPDATE`);
        const struct = locked.rows[0];
        if (!struct) throw new ConfigDomainError("NOT_FOUND", "Fee structure not found.");
        if (struct.status === "archived") {
          throw new ConfigDomainError("CONFLICT", "Cannot modify installments on an archived fee structure.");
        }

        const totalPaise = parseInrToPaise(struct.total_amount);
        if (activeSumPaise !== totalPaise) {
          const diff = totalPaise - activeSumPaise;
          throw new ConfigDomainError(
            "VALIDATION_ERROR",
            `Active installment total (INR ${formatPaiseToInr(activeSumPaise)}) does not match the fee structure total (INR ${formatPaiseToInr(totalPaise)}). Difference: INR ${formatPaiseToInr(diff)}. Adjust amounts explicitly — totals are never silently modified.`,
          );
        }

        const previous = await tx
          .select()
          .from(feeStructureInstallments)
          .where(eq(feeStructureInstallments.feeStructureId, input.feeStructureId))
          .orderBy(asc(feeStructureInstallments.sequenceOrder));

        await tx
          .delete(feeStructureInstallments)
          .where(eq(feeStructureInstallments.feeStructureId, input.feeStructureId));

        const inserted = await tx
          .insert(feeStructureInstallments)
          .values(
            input.installments.map((i) => ({
              feeStructureId: input.feeStructureId,
              installmentNumber: i.installmentNumber,
              name: i.name.trim(),
              amount: normalizeInrString(i.amount),
              dueDate: i.dueDate ?? null,
              sequenceOrder: i.sequenceOrder,
              isActive: i.isActive,
            })),
          )
          .returning();

        inserted.sort((a, b) => a.sequenceOrder - b.sequenceOrder);

        await writeAudit(tx, actor, meta, {
          collegeId: struct.college_id,
          action: "fee_installments.replaced",
          entityType: "fee_structure_installments",
          entityId: input.feeStructureId,
          previousState: {
            count: previous.length,
            installments: previous.map((p) => ({
              installmentNumber: p.installmentNumber,
              name: p.name,
              amount: normalizeInrString(String(p.amount)),
              dueDate: p.dueDate,
              isActive: p.isActive,
            })),
          },
          newState: {
            count: inserted.length,
            totalAmount: formatPaiseToInr(totalPaise),
            activeInstallmentsTotal: formatPaiseToInr(activeSumPaise),
            installments: inserted.map((i) => ({
              installmentNumber: i.installmentNumber,
              name: i.name,
              amount: normalizeInrString(String(i.amount)),
              dueDate: i.dueDate,
              isActive: i.isActive,
            })),
          },
        });

        return {
          feeStructureId: input.feeStructureId,
          totalAmount: formatPaiseToInr(totalPaise),
          activeInstallmentsTotal: formatPaiseToInr(activeSumPaise),
          installments: inserted.map(mapInstallment),
        };
      });
    },

    // ========================================================================
    // Fine / Late-Fee Penalty Policies
    // ========================================================================
    async listFinePolicies(query, allowedCollegeSlugs) {
      const allowedIds = await resolveAllowedCollegeIds(db, allowedCollegeSlugs);
      if (allowedIds !== null && allowedIds.length === 0) {
        return { items: [], total: 0, page: query.page, limit: query.limit, hasMore: false };
      }

      const filters = [];
      if (allowedIds !== null) filters.push(inArray(finePenaltyPolicies.collegeId, allowedIds));
      if (query.collegeSlug) {
        const col = await resolveCollegeBySlug(db, query.collegeSlug);
        if (allowedIds !== null && !allowedIds.includes(col.id)) {
          throw new ConfigDomainError("FORBIDDEN", "Access is restricted to your assigned college.");
        }
        filters.push(eq(finePenaltyPolicies.collegeId, col.id));
      }
      if (query.academicYearId) filters.push(eq(finePenaltyPolicies.academicYearId, query.academicYearId));
      if (query.isActive === "true") filters.push(eq(finePenaltyPolicies.isActive, true));
      if (query.isActive === "false") filters.push(eq(finePenaltyPolicies.isActive, false));
      if (query.search) filters.push(ilike(finePenaltyPolicies.name, `%${query.search}%`));

      const whereClause = filters.length > 0 ? and(...filters) : undefined;
      const offset = (query.page - 1) * query.limit;

      const [countRes, rows] = await Promise.all([
        db.select({ count: sql<number>`count(*)::int` }).from(finePenaltyPolicies).where(whereClause),
        db
          .select({
            p: finePenaltyPolicies,
            collegeSlug: colleges.slug,
            collegeName: colleges.name,
            academicYearLabel: academicYears.label,
          })
          .from(finePenaltyPolicies)
          .innerJoin(colleges, eq(finePenaltyPolicies.collegeId, colleges.id))
          .leftJoin(academicYears, eq(finePenaltyPolicies.academicYearId, academicYears.id))
          .where(whereClause)
          .orderBy(desc(finePenaltyPolicies.updatedAt), asc(finePenaltyPolicies.name))
          .limit(query.limit)
          .offset(offset),
      ]);

      return {
        items: rows.map((r) => ({
          id: r.p.id,
          collegeId: r.p.collegeId,
          collegeSlug: r.collegeSlug as CollegeSlug,
          collegeName: r.collegeName,
          academicYearId: r.p.academicYearId ?? null,
          academicYearLabel: r.academicYearLabel ?? null,
          name: r.p.name,
          description: r.p.description ?? null,
          fineType: r.p.fineType as "fixed" | "percentage",
          flatAmount: normalizeInrString(String(r.p.flatAmount)),
          dailyRateAmount: normalizeInrString(String(r.p.dailyRateAmount)),
          percentageRate: normalizePct(String(r.p.percentageRate)),
          applicationFrequency: r.p.applicationFrequency as "one_time" | "daily" | "weekly" | "monthly",
          graceDays: r.p.graceDays,
          maxPenaltyAmount: r.p.maxPenaltyAmount !== null ? normalizeInrString(String(r.p.maxPenaltyAmount)) : null,
          effectiveDate: r.p.effectiveDate ?? null,
          defaultDueDate: r.p.defaultDueDate ?? null,
          isInstitutionConfirmed: r.p.isInstitutionConfirmed,
          isActive: r.p.isActive,
          createdAtIso: r.p.createdAt.toISOString(),
          updatedAtIso: r.p.updatedAt.toISOString(),
        })),
        total: Number(countRes[0]?.count ?? 0),
        page: query.page,
        limit: query.limit,
        hasMore: offset + rows.length < Number(countRes[0]?.count ?? 0),
      };
    },

    async createFinePolicy(input, actor, meta) {
      return db.transaction(async (tx) => {
        const col = await resolveCollegeBySlug(tx, input.collegeSlug);
        if (input.academicYearId) {
          const yr = await tx
            .select({ id: academicYears.id })
            .from(academicYears)
            .where(eq(academicYears.id, input.academicYearId))
            .limit(1);
          if (!yr[0]) throw new ConfigDomainError("NOT_FOUND", "Selected academic year was not found.");
        }

        const inserted = (
          await tx
            .insert(finePenaltyPolicies)
            .values({
              collegeId: col.id,
              academicYearId: input.academicYearId ?? null,
              name: input.name.trim(),
              description: input.description?.trim() || null,
              fineType: input.fineType,
              flatAmount: normalizeInrString(input.flatAmount),
              dailyRateAmount: normalizeInrString(input.dailyRateAmount),
              percentageRate: normalizePct(input.percentageRate),
              applicationFrequency: input.applicationFrequency,
              graceDays: input.graceDays,
              maxPenaltyAmount:
                input.maxPenaltyAmount !== undefined && input.maxPenaltyAmount !== null
                  ? normalizeInrString(input.maxPenaltyAmount)
                  : null,
              effectiveDate: input.effectiveDate ?? null,
              defaultDueDate: input.defaultDueDate ?? null,
              isInstitutionConfirmed: input.isInstitutionConfirmed,
              isActive: input.isActive,
            })
            .returning()
        )[0]!;

        await writeAudit(tx, actor, meta, {
          collegeId: col.id,
          action: "fine_policy.created",
          entityType: "fine_penalty_policy",
          entityId: inserted.id,
          newState: {
            name: inserted.name,
            fineType: inserted.fineType,
            flatAmount: normalizeInrString(String(inserted.flatAmount)),
            dailyRateAmount: normalizeInrString(String(inserted.dailyRateAmount)),
            percentageRate: normalizePct(String(inserted.percentageRate)),
            applicationFrequency: inserted.applicationFrequency,
            graceDays: inserted.graceDays,
            maxPenaltyAmount: inserted.maxPenaltyAmount,
            isInstitutionConfirmed: inserted.isInstitutionConfirmed,
            isActive: inserted.isActive,
          },
        });

        return buildFinePolicyRecord(tx, inserted.id);
      });
    },

    async updateFinePolicy(id, input, actor, meta) {
      return db.transaction(async (tx) => {
        const existingRows = await tx
          .select()
          .from(finePenaltyPolicies)
          .where(eq(finePenaltyPolicies.id, id))
          .limit(1);
        const cur = existingRows[0];
        if (!cur) throw new ConfigDomainError("NOT_FOUND", "Fee penalty policy not found.");

        if (input.academicYearId !== undefined && input.academicYearId !== null) {
          const yr = await tx
            .select({ id: academicYears.id })
            .from(academicYears)
            .where(eq(academicYears.id, input.academicYearId))
            .limit(1);
          if (!yr[0]) throw new ConfigDomainError("NOT_FOUND", "Selected academic year was not found.");
        }

        const nextValues = {
          academicYearId: input.academicYearId !== undefined ? input.academicYearId : cur.academicYearId,
          name: input.name !== undefined ? input.name.trim() : cur.name,
          description: input.description !== undefined ? input.description?.trim() || null : cur.description,
          fineType: input.fineType ?? cur.fineType,
          flatAmount: input.flatAmount !== undefined ? normalizeInrString(input.flatAmount) : normalizeInrString(String(cur.flatAmount)),
          dailyRateAmount: input.dailyRateAmount !== undefined ? normalizeInrString(input.dailyRateAmount) : normalizeInrString(String(cur.dailyRateAmount)),
          percentageRate: input.percentageRate !== undefined ? normalizePct(input.percentageRate) : normalizePct(String(cur.percentageRate)),
          applicationFrequency: input.applicationFrequency ?? cur.applicationFrequency,
          graceDays: input.graceDays ?? cur.graceDays,
          maxPenaltyAmount:
            input.maxPenaltyAmount !== undefined
              ? input.maxPenaltyAmount !== null
                ? normalizeInrString(input.maxPenaltyAmount)
                : null
              : cur.maxPenaltyAmount,
          effectiveDate: input.effectiveDate !== undefined ? input.effectiveDate : cur.effectiveDate,
          defaultDueDate: input.defaultDueDate !== undefined ? input.defaultDueDate : cur.defaultDueDate,
          isInstitutionConfirmed: input.isInstitutionConfirmed ?? cur.isInstitutionConfirmed,
          isActive: input.isActive ?? cur.isActive,
        };

        await tx.update(finePenaltyPolicies).set(nextValues).where(eq(finePenaltyPolicies.id, id));

        await writeAudit(tx, actor, meta, {
          collegeId: cur.collegeId,
          action: "fine_policy.updated",
          entityType: "fine_penalty_policy",
          entityId: id,
          previousState: {
            name: cur.name,
            fineType: cur.fineType,
            flatAmount: normalizeInrString(String(cur.flatAmount)),
            dailyRateAmount: normalizeInrString(String(cur.dailyRateAmount)),
            percentageRate: normalizePct(String(cur.percentageRate)),
            graceDays: cur.graceDays,
            isInstitutionConfirmed: cur.isInstitutionConfirmed,
            isActive: cur.isActive,
          },
          newState: nextValues,
        });

        return buildFinePolicyRecord(tx, id);
      });
    },

    async updateFinePolicyStatus(id, isActive, actor, meta, reason) {
      return db.transaction(async (tx) => {
        const cur = (
          await tx.select().from(finePenaltyPolicies).where(eq(finePenaltyPolicies.id, id)).limit(1)
        )[0];
        if (!cur) throw new ConfigDomainError("NOT_FOUND", "Fee penalty policy not found.");

        await tx.update(finePenaltyPolicies).set({ isActive }).where(eq(finePenaltyPolicies.id, id));
        await writeAudit(tx, actor, meta, {
          collegeId: cur.collegeId,
          action: isActive ? "fine_policy.activated" : "fine_policy.deactivated",
          entityType: "fine_penalty_policy",
          entityId: id,
          previousState: { isActive: cur.isActive },
          newState: { isActive, reason: reason ?? null },
        });
        return buildFinePolicyRecord(tx, id);
      });
    },

    // ========================================================================
    // Attendance Policies (reuses Migration 0004 `attendance_policies`)
    // ========================================================================
    async getAttendancePolicyOverview() {
      const [colRows, policyRows] = await Promise.all([
        db.select({ id: colleges.id, slug: colleges.slug, name: colleges.name }).from(colleges).orderBy(asc(colleges.name)),
        db
          .select({
            collegeId: attendancePolicies.collegeId,
            courseId: attendancePolicies.courseId,
            isActive: attendancePolicies.isActive,
            isConfirmed: attendancePolicies.isInstitutionConfirmed,
          })
          .from(attendancePolicies),
      ]);

      let activePolicies = 0;
      let inactivePolicies = 0;
      let collegeDefaultPolicies = 0;
      let courseOverridePolicies = 0;
      let unconfirmedPolicies = 0;
      for (const p of policyRows) {
        if (p.isActive) activePolicies += 1;
        else inactivePolicies += 1;
        if (p.courseId === null) collegeDefaultPolicies += 1;
        else courseOverridePolicies += 1;
        if (!p.isConfirmed) unconfirmedPolicies += 1;
      }

      return {
        totalPolicies: policyRows.length,
        activePolicies,
        inactivePolicies,
        collegeDefaultPolicies,
        courseOverridePolicies,
        unconfirmedPolicies,
        byCollege: colRows.map((c) => ({
          collegeSlug: c.slug as CollegeSlug,
          collegeName: c.name,
          activeDefaultCount: policyRows.filter((p) => p.collegeId === c.id && p.courseId === null && p.isActive).length,
          activeOverrideCount: policyRows.filter((p) => p.collegeId === c.id && p.courseId !== null && p.isActive).length,
          inactiveCount: policyRows.filter((p) => p.collegeId === c.id && !p.isActive).length,
        })),
        generatedAtIso: new Date().toISOString(),
      };
    },

    async listAttendancePolicies(query) {
      const filters = [];
      if (query.collegeSlug) {
        const col = await resolveCollegeBySlug(db, query.collegeSlug);
        filters.push(eq(attendancePolicies.collegeId, col.id));
      }
      if (query.courseId) filters.push(eq(attendancePolicies.courseId, query.courseId));
      if (query.academicYearId) filters.push(eq(attendancePolicies.academicYearId, query.academicYearId));
      if (query.isActive === "true") filters.push(eq(attendancePolicies.isActive, true));
      if (query.isActive === "false") filters.push(eq(attendancePolicies.isActive, false));

      const whereClause = filters.length > 0 ? and(...filters) : undefined;
      const offset = (query.page - 1) * query.limit;

      const [countRes, rows] = await Promise.all([
        db.select({ count: sql<number>`count(*)::int` }).from(attendancePolicies).where(whereClause),
        db
          .select({
            p: attendancePolicies,
            collegeSlug: colleges.slug,
            collegeName: colleges.name,
            courseCode: courses.code,
            courseTitle: courses.title,
            academicYearLabel: academicYears.label,
          })
          .from(attendancePolicies)
          .innerJoin(colleges, eq(attendancePolicies.collegeId, colleges.id))
          .innerJoin(academicYears, eq(attendancePolicies.academicYearId, academicYears.id))
          .leftJoin(courses, eq(attendancePolicies.courseId, courses.id))
          .where(whereClause)
          .orderBy(desc(attendancePolicies.isActive), desc(attendancePolicies.updatedAt))
          .limit(query.limit)
          .offset(offset),
      ]);

      return {
        items: rows.map((r) => ({
          id: r.p.id,
          collegeId: r.p.collegeId,
          collegeSlug: r.collegeSlug as CollegeSlug,
          collegeName: r.collegeName,
          courseId: r.p.courseId ?? null,
          courseCode: r.courseCode ?? null,
          courseTitle: r.courseTitle ?? null,
          academicYearId: r.p.academicYearId,
          academicYearLabel: r.academicYearLabel,
          minimumAttendancePct: normalizePct(String(r.p.minimumAttendancePct)),
          lateAttendanceWeight: normalizePct(String(r.p.lateAttendanceWeight)),
          excusedCountsAsPresent: r.p.excusedCountsAsPresent,
          editWindowHours: r.p.editWindowHours,
          effectiveDate: r.p.effectiveDate ?? null,
          notes: r.p.notes ?? null,
          isInstitutionConfirmed: r.p.isInstitutionConfirmed,
          isActive: r.p.isActive,
          createdByUserId: r.p.createdByUserId ?? null,
          createdAtIso: r.p.createdAt.toISOString(),
          updatedAtIso: r.p.updatedAt.toISOString(),
        })),
        total: Number(countRes[0]?.count ?? 0),
        page: query.page,
        limit: query.limit,
        hasMore: offset + rows.length < Number(countRes[0]?.count ?? 0),
      };
    },

    async getAttendancePolicyDetail(id) {
      return buildAttendancePolicyDetail(db, id);
    },

    async createAttendancePolicy(input, actor, meta) {
      return db.transaction(async (tx) => {
        const col = await resolveCollegeBySlug(tx, input.collegeSlug);
        // Serialize concurrent policy activation/creation per college
        await tx.execute(sql`SELECT id FROM public.colleges WHERE id = ${col.id} FOR UPDATE`);

        const yr = await tx
          .select({ id: academicYears.id })
          .from(academicYears)
          .where(eq(academicYears.id, input.academicYearId))
          .limit(1);
        if (!yr[0]) throw new ConfigDomainError("NOT_FOUND", "Selected academic year was not found.");

        if (input.courseId) {
          const courseRows = await tx
            .select({ id: courses.id, collegeId: courses.collegeId })
            .from(courses)
            .where(eq(courses.id, input.courseId))
            .limit(1);
          if (!courseRows[0]) throw new ConfigDomainError("NOT_FOUND", "Selected course was not found.");
          if (courseRows[0].collegeId !== col.id) {
            throw new ConfigDomainError(
              "VALIDATION_ERROR",
              "Selected course does not belong to the chosen college.",
            );
          }
        }

        if (input.isActive) {
          const scopeFilter = input.courseId
            ? eq(attendancePolicies.courseId, input.courseId)
            : isNull(attendancePolicies.courseId);
          const conflict = await tx
            .select({ id: attendancePolicies.id })
            .from(attendancePolicies)
            .where(
              and(
                eq(attendancePolicies.collegeId, col.id),
                eq(attendancePolicies.academicYearId, input.academicYearId),
                scopeFilter,
                eq(attendancePolicies.isActive, true),
              ),
            )
            .limit(1);
          if (conflict[0]) {
            throw new ConfigDomainError(
              "CONFLICT",
              "An active attendance policy already exists for this college, academic year, and course scope. Deactivate or edit the existing policy first.",
            );
          }
        }

        let inserted;
        try {
          inserted = (
            await tx
              .insert(attendancePolicies)
              .values({
                collegeId: col.id,
                courseId: input.courseId ?? null,
                academicYearId: input.academicYearId,
                minimumAttendancePct: normalizePct(input.minimumAttendancePct),
                lateAttendanceWeight: normalizePct(input.lateAttendanceWeight),
                excusedCountsAsPresent: input.excusedCountsAsPresent,
                editWindowHours: input.editWindowHours,
                effectiveDate: input.effectiveDate ?? null,
                notes: input.notes?.trim() || null,
                isInstitutionConfirmed: input.isInstitutionConfirmed,
                isActive: input.isActive,
                createdByUserId: actor.userId,
              })
              .returning()
          )[0]!;
        } catch (err) {
          if (getPgCode(err) === "23505") {
            throw new ConfigDomainError(
              "CONFLICT",
              "An active attendance policy already exists for this scope.",
            );
          }
          throw err;
        }

        await writeAudit(tx, actor, meta, {
          collegeId: col.id,
          action: "attendance_policy.created",
          entityType: "attendance_policy",
          entityId: inserted.id,
          newState: {
            collegeSlug: input.collegeSlug,
            courseId: inserted.courseId,
            academicYearId: inserted.academicYearId,
            minimumAttendancePct: normalizePct(String(inserted.minimumAttendancePct)),
            lateAttendanceWeight: normalizePct(String(inserted.lateAttendanceWeight)),
            excusedCountsAsPresent: inserted.excusedCountsAsPresent,
            editWindowHours: inserted.editWindowHours,
            effectiveDate: inserted.effectiveDate,
            isInstitutionConfirmed: inserted.isInstitutionConfirmed,
            isActive: inserted.isActive,
          },
        });

        return buildAttendancePolicyDetail(tx, inserted.id);
      });
    },

    async updateAttendancePolicy(id, input, actor, meta) {
      return db.transaction(async (tx) => {
        const cur = (
          await tx.select().from(attendancePolicies).where(eq(attendancePolicies.id, id)).limit(1)
        )[0];
        if (!cur) throw new ConfigDomainError("NOT_FOUND", "Attendance policy not found.");

        const nextValues = {
          minimumAttendancePct:
            input.minimumAttendancePct !== undefined
              ? normalizePct(input.minimumAttendancePct)
              : normalizePct(String(cur.minimumAttendancePct)),
          lateAttendanceWeight:
            input.lateAttendanceWeight !== undefined
              ? normalizePct(input.lateAttendanceWeight)
              : normalizePct(String(cur.lateAttendanceWeight)),
          excusedCountsAsPresent: input.excusedCountsAsPresent ?? cur.excusedCountsAsPresent,
          editWindowHours: input.editWindowHours ?? cur.editWindowHours,
          effectiveDate: input.effectiveDate !== undefined ? input.effectiveDate : cur.effectiveDate,
          notes: input.notes !== undefined ? input.notes?.trim() || null : cur.notes,
          isInstitutionConfirmed: input.isInstitutionConfirmed ?? cur.isInstitutionConfirmed,
        };

        await tx.update(attendancePolicies).set(nextValues).where(eq(attendancePolicies.id, id));

        await writeAudit(tx, actor, meta, {
          collegeId: cur.collegeId,
          action: "attendance_policy.updated",
          entityType: "attendance_policy",
          entityId: id,
          previousState: {
            minimumAttendancePct: normalizePct(String(cur.minimumAttendancePct)),
            lateAttendanceWeight: normalizePct(String(cur.lateAttendanceWeight)),
            excusedCountsAsPresent: cur.excusedCountsAsPresent,
            editWindowHours: cur.editWindowHours,
            effectiveDate: cur.effectiveDate,
            isInstitutionConfirmed: cur.isInstitutionConfirmed,
          },
          newState: nextValues,
        });

        return buildAttendancePolicyDetail(tx, id);
      });
    },

    async updateAttendancePolicyStatus(id, input, actor, meta) {
      return db.transaction(async (tx) => {
        const cur = (
          await tx.select().from(attendancePolicies).where(eq(attendancePolicies.id, id)).limit(1)
        )[0];
        if (!cur) throw new ConfigDomainError("NOT_FOUND", "Attendance policy not found.");

        await tx.execute(sql`SELECT id FROM public.colleges WHERE id = ${cur.collegeId} FOR UPDATE`);

        if (input.isActive && !cur.isActive) {
          const scopeFilter = cur.courseId
            ? eq(attendancePolicies.courseId, cur.courseId)
            : isNull(attendancePolicies.courseId);
          const conflict = await tx
            .select({ id: attendancePolicies.id })
            .from(attendancePolicies)
            .where(
              and(
                eq(attendancePolicies.collegeId, cur.collegeId),
                eq(attendancePolicies.academicYearId, cur.academicYearId),
                scopeFilter,
                eq(attendancePolicies.isActive, true),
              ),
            )
            .limit(1);
          if (conflict[0] && conflict[0].id !== id) {
            throw new ConfigDomainError(
              "CONFLICT",
              "Another active attendance policy already exists for this scope. Deactivate it before activating this policy.",
            );
          }
        }

        try {
          await tx
            .update(attendancePolicies)
            .set({ isActive: input.isActive })
            .where(eq(attendancePolicies.id, id));
        } catch (err) {
          if (getPgCode(err) === "23505") {
            throw new ConfigDomainError(
              "CONFLICT",
              "Another active attendance policy already exists for this scope.",
            );
          }
          throw err;
        }

        await writeAudit(tx, actor, meta, {
          collegeId: cur.collegeId,
          action: input.isActive ? "attendance_policy.activated" : "attendance_policy.deactivated",
          entityType: "attendance_policy",
          entityId: id,
          previousState: { isActive: cur.isActive },
          newState: { isActive: input.isActive, reason: input.reason ?? null },
        });

        return buildAttendancePolicyDetail(tx, id);
      });
    },

    // ========================================================================
    // Configuration Audit History
    // ========================================================================
    async listConfigAuditHistory(scope, query, allowedCollegeSlugs) {
      const allowedIds = await resolveAllowedCollegeIds(db, allowedCollegeSlugs);
      if (allowedIds !== null && allowedIds.length === 0) {
        return { items: [], total: 0, page: query.page, limit: query.limit, hasMore: false };
      }

      const entityTypes = scope === "fees" ? FEE_AUDIT_ENTITY_TYPES : ATTENDANCE_POLICY_AUDIT_ENTITY_TYPES;
      const filters = [inArray(auditLogs.entityType, [...entityTypes])];

      if (allowedIds !== null) filters.push(inArray(auditLogs.collegeId, allowedIds));
      if (query.collegeSlug) {
        const col = await resolveCollegeBySlug(db, query.collegeSlug);
        if (allowedIds !== null && !allowedIds.includes(col.id)) {
          throw new ConfigDomainError("FORBIDDEN", "Access is restricted to your assigned college.");
        }
        filters.push(eq(auditLogs.collegeId, col.id));
      }
      if (query.entityType && (entityTypes as readonly string[]).includes(query.entityType)) {
        filters.push(eq(auditLogs.entityType, query.entityType));
      }
      if (query.entityId) filters.push(eq(auditLogs.entityId, query.entityId));
      if (query.action) filters.push(ilike(auditLogs.action, `%${query.action}%`));

      const whereClause = and(...filters);
      const offset = (query.page - 1) * query.limit;

      const [countRes, rows] = await Promise.all([
        db.select({ count: sql<number>`count(*)::int` }).from(auditLogs).where(whereClause),
        db
          .select({
            id: auditLogs.id,
            actorUserId: auditLogs.actorUserId,
            actorName: userProfiles.fullName,
            actorRole: auditLogs.actorRole,
            collegeSlug: colleges.slug,
            action: auditLogs.action,
            entityType: auditLogs.entityType,
            entityId: auditLogs.entityId,
            previousState: auditLogs.previousState,
            newState: auditLogs.newState,
            createdAt: auditLogs.createdAt,
          })
          .from(auditLogs)
          .leftJoin(userProfiles, eq(auditLogs.actorUserId, userProfiles.id))
          .leftJoin(colleges, eq(auditLogs.collegeId, colleges.id))
          .where(whereClause)
          .orderBy(desc(auditLogs.createdAt))
          .limit(query.limit)
          .offset(offset),
      ]);

      return {
        items: rows.map((r) => ({
          id: r.id,
          actorUserId: r.actorUserId ?? null,
          actorName: r.actorName ?? null,
          actorRole: r.actorRole ?? null,
          collegeSlug: (r.collegeSlug as CollegeSlug | null) ?? null,
          action: r.action,
          entityType: r.entityType,
          entityId: r.entityId ?? null,
          previousState: r.previousState ?? null,
          newState: r.newState ?? null,
          createdAtIso: r.createdAt.toISOString(),
        })),
        total: Number(countRes[0]?.count ?? 0),
        page: query.page,
        limit: query.limit,
        hasMore: offset + rows.length < Number(countRes[0]?.count ?? 0),
      };
    },
  };
}
