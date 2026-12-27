import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import {
  FACULTY_IMPORT_FIELDS,
  IMPORT_MAX_CHUNK_ROWS,
  RegisterFacultySchema,
  RegisterStudentSchema,
  STUDENT_IMPORT_FIELDS,
  normalizeIndianPhoneE164,
  type AuthSessionUser,
  type BulkImportCommitProgress,
  type BulkImportDashboard,
  type BulkImportEntity,
  type BulkImportJobStatus,
  type BulkImportJobSummary,
  type BulkImportRowRecord,
  type BulkImportRowStatus,
  type BulkImportValidationResult,
  type CollegeSlug,
  type CommitImportChunkInput,
  type CreateImportJobInput,
  type ImportJobListQuery,
  type ImportRowListQuery,
  type UpdateImportMappingInput,
  type UploadImportChunkInput,
  type UserRole,
} from "@ddr/contracts";
import type { DdrDatabase } from "../client.ts";
import {
  academicYears,
  auditLogs,
  bulkImportJobs,
  bulkImportRows,
  classes,
  colleges,
  courses,
  departments,
  facultyProfiles,
  sections,
  studentEnrollments,
  studentProfiles,
  userMobileNumbers,
  userProfiles,
} from "../schema/index.ts";
import type { RequestMeta } from "./auth-repository.ts";
import { createDrizzleFacultyRepository, FacultyDomainError } from "./faculty-repository.ts";
import type { PaginatedResult } from "./public-repository.ts";
import { createDrizzleStudentRepository, StudentDomainError } from "./student-repository.ts";

export class ImportDomainError extends Error {
  readonly code: "NOT_FOUND" | "CONFLICT" | "FORBIDDEN" | "VALIDATION_ERROR";

  constructor(code: ImportDomainError["code"], message: string) {
    super(message);
    this.name = "ImportDomainError";
    this.code = code;
  }
}

export interface ImportErrorExportRow {
  rowNumber: number;
  field: string;
  errorCode: string;
  errorMessage: string;
  safeValue: string;
}

export interface ImportRepository {
  getDashboard(): Promise<BulkImportDashboard>;
  listJobs(query: ImportJobListQuery): Promise<PaginatedResult<BulkImportJobSummary>>;
  getJobById(jobId: string): Promise<BulkImportJobSummary>;
  listJobRows(jobId: string, query: ImportRowListQuery): Promise<PaginatedResult<BulkImportRowRecord>>;
  createJob(input: CreateImportJobInput, actor: AuthSessionUser, meta: RequestMeta): Promise<BulkImportJobSummary>;
  uploadRowsChunk(
    jobId: string,
    input: UploadImportChunkInput,
    actor: AuthSessionUser,
  ): Promise<{ jobId: string; inserted: number; totalRows: number }>;
  saveColumnMapping(
    jobId: string,
    input: UpdateImportMappingInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<BulkImportJobSummary>;
  validateJob(jobId: string, actor: AuthSessionUser, meta: RequestMeta): Promise<BulkImportValidationResult>;
  commitJobChunk(
    jobId: string,
    input: CommitImportChunkInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<BulkImportCommitProgress>;
  retryFailedRows(jobId: string, actor: AuthSessionUser, meta: RequestMeta): Promise<BulkImportJobSummary>;
  cancelJob(
    jobId: string,
    reason: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<BulkImportJobSummary>;
  getErrorRowsForExport(jobId: string): Promise<ImportErrorExportRow[]>;
}

type DbExecutor = DdrDatabase | Parameters<Parameters<DdrDatabase["transaction"]>[0]>[0];

function actorRole(actor: AuthSessionUser): UserRole {
  return actor.roles.includes("super_admin") ? "super_admin" : (actor.roles[0] ?? "super_admin");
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

function sanitizeUploadFilename(name: string): string {
  const base = name.replace(/\\/g, "/").split("/").pop() ?? "import.csv";
  const cleaned = base.replace(/[\0<>:"|?*\x00-\x1f]/g, "_").trim();
  return cleaned.length > 0 ? cleaned.slice(0, 200) : "import.csv";
}

function maskSensitiveValue(field: string, value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value).trim();
  if (!raw) return "";
  const f = field.toLowerCase();
  if (f.includes("phone") || f.includes("mobile")) {
    const digits = raw.replace(/\D/g, "");
    return digits.length >= 4 ? `${raw.startsWith("+") ? "+" : ""}******${digits.slice(-4)}` : "******";
  }
  if (f.includes("email")) {
    const at = raw.indexOf("@");
    return at > 0 ? `${raw[0]}***${raw.slice(at)}` : "***";
  }
  return raw;
}

function sanitizePayloadForView(payload: Record<string, unknown> | null): Record<string, unknown> | null {
  if (!payload) return null;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    out[k] = k.toLowerCase().includes("phone") || k.toLowerCase().includes("mobile") || k.toLowerCase().includes("email")
      ? maskSensitiveValue(k, v)
      : v;
  }
  return out;
}

function extractMappedValues(
  raw: Record<string, unknown>,
  columnMapping: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [sourceCol, targetField] of Object.entries(columnMapping)) {
    if (!targetField) continue;
    const val = raw[sourceCol];
    if (val !== undefined && val !== null) {
      out[targetField] = String(val).trim();
    }
  }
  return out;
}

function simpleHash(input: string): string {
  // Deterministic FNV-1a 64-bit hex idempotency key (zero crypto dependency needed)
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

export function createDrizzleImportRepository(rawDb: unknown): ImportRepository {
  const db = rawDb as DdrDatabase;
  const studentRepo = createDrizzleStudentRepository(db);
  const facultyRepo = createDrizzleFacultyRepository(db);

  async function writeAudit(
    tx: DbExecutor,
    actor: AuthSessionUser,
    meta: RequestMeta,
    params: {
      collegeId: string | null;
      action: string;
      entityId: string;
      previousState?: Record<string, unknown> | null;
      newState?: Record<string, unknown> | null;
    },
  ) {
    await tx.insert(auditLogs).values({
      requestId: meta.requestId ?? null,
      actorUserId: actor.userId,
      actorRole: actorRole(actor),
      collegeId: params.collegeId,
      action: params.action,
      entityType: "bulk_import_job",
      entityId: params.entityId,
      previousState: params.previousState ?? null,
      newState: params.newState ?? null,
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
    });
  }

  async function loadJobSummary(tx: DbExecutor, jobId: string): Promise<BulkImportJobSummary> {
    const rows = await tx
      .select({
        j: bulkImportJobs,
        collegeSlug: colleges.slug,
        collegeName: colleges.name,
        creatorName: userProfiles.fullName,
      })
      .from(bulkImportJobs)
      .leftJoin(colleges, eq(bulkImportJobs.collegeId, colleges.id))
      .leftJoin(userProfiles, eq(bulkImportJobs.createdByUserId, userProfiles.id))
      .where(eq(bulkImportJobs.id, jobId))
      .limit(1);

    const r = rows[0];
    if (!r) throw new ImportDomainError("NOT_FOUND", "Import job not found.");

    const countsRes = await tx
      .select({
        status: bulkImportRows.status,
        count: sql<number>`count(*)::int`,
      })
      .from(bulkImportRows)
      .where(eq(bulkImportRows.jobId, jobId))
      .groupBy(bulkImportRows.status);

    let duplicateRows = 0;
    let failedRows = 0;
    for (const c of countsRes) {
      if (c.status === "duplicate") duplicateRows = Number(c.count);
      if (c.status === "failed") failedRows = Number(c.count);
    }

    return {
      id: r.j.id,
      collegeId: r.j.collegeId ?? null,
      collegeSlug: (r.collegeSlug as CollegeSlug | null) ?? null,
      collegeName: r.collegeName ?? null,
      entityType: r.j.entityType as BulkImportEntity,
      originalFilename: r.j.originalFilename,
      status: r.j.status as BulkImportJobStatus,
      columnMapping: r.j.columnMapping ?? {},
      totalRows: r.j.totalRows,
      validRows: r.j.validRows,
      invalidRows: r.j.invalidRows,
      duplicateRows,
      failedRows,
      importedRows: r.j.importedRows,
      skippedRows: r.j.skippedRows,
      errorSummary: r.j.errorSummary ?? {},
      createdByUserId: r.j.createdByUserId,
      createdByName: r.creatorName ?? null,
      startedAtIso: r.j.startedAt ? r.j.startedAt.toISOString() : null,
      completedAtIso: r.j.completedAt ? r.j.completedAt.toISOString() : null,
      createdAtIso: r.j.createdAt.toISOString(),
    };
  }

  async function recomputeJobCounters(tx: DbExecutor, jobId: string) {
    const counts = await tx
      .select({
        status: bulkImportRows.status,
        count: sql<number>`count(*)::int`,
      })
      .from(bulkImportRows)
      .where(eq(bulkImportRows.jobId, jobId))
      .groupBy(bulkImportRows.status);

    let totalRows = 0;
    let validRows = 0;
    let invalidRows = 0;
    let duplicateRows = 0;
    let importedRows = 0;
    let failedRows = 0;
    for (const c of counts) {
      const n = Number(c.count);
      totalRows += n;
      if (c.status === "valid") validRows += n;
      else if (c.status === "invalid") invalidRows += n;
      else if (c.status === "duplicate") duplicateRows += n;
      else if (c.status === "imported") importedRows += n;
      else if (c.status === "failed") failedRows += n;
    }
    return {
      totalRows,
      validRows,
      invalidRows,
      duplicateRows,
      importedRows,
      failedRows,
      skippedRows: duplicateRows,
    };
  }

  return {
    async getDashboard() {
      const rows = await db
        .select({
          j: bulkImportJobs,
          collegeSlug: colleges.slug,
          collegeName: colleges.name,
          creatorName: userProfiles.fullName,
        })
        .from(bulkImportJobs)
        .leftJoin(colleges, eq(bulkImportJobs.collegeId, colleges.id))
        .leftJoin(userProfiles, eq(bulkImportJobs.createdByUserId, userProfiles.id))
        .orderBy(desc(bulkImportJobs.createdAt));

      let completedJobs = 0;
      let partiallyCompletedJobs = 0;
      let failedJobs = 0;
      let pendingJobs = 0;
      let cancelledJobs = 0;
      let studentJobs = 0;
      let facultyJobs = 0;
      let totalImportedRows = 0;

      for (const r of rows) {
        totalImportedRows += r.j.importedRows;
        if (r.j.entityType === "students") studentJobs += 1;
        if (r.j.entityType === "faculty") facultyJobs += 1;
        if (r.j.status === "completed") completedJobs += 1;
        else if (r.j.status === "completed_with_errors") partiallyCompletedJobs += 1;
        else if (r.j.status === "failed") failedJobs += 1;
        else if (r.j.status === "cancelled") cancelledJobs += 1;
        else pendingJobs += 1;
      }

      const recentJobs: BulkImportJobSummary[] = [];
      for (const r of rows.slice(0, 8)) {
        recentJobs.push(await loadJobSummary(db, r.j.id));
      }

      return {
        totalJobs: rows.length,
        completedJobs,
        partiallyCompletedJobs,
        failedJobs,
        pendingJobs,
        cancelledJobs,
        studentJobs,
        facultyJobs,
        totalImportedRows,
        recentJobs,
        generatedAtIso: new Date().toISOString(),
      };
    },

    async listJobs(query) {
      const filters = [];
      if (query.entityType) filters.push(eq(bulkImportJobs.entityType, query.entityType));
      if (query.status) filters.push(eq(bulkImportJobs.status, query.status));
      if (query.collegeSlug) {
        const col = (
          await db.select({ id: colleges.id }).from(colleges).where(eq(colleges.slug, query.collegeSlug)).limit(1)
        )[0];
        if (!col) return { items: [], total: 0, page: query.page, limit: query.limit, hasMore: false };
        filters.push(eq(bulkImportJobs.collegeId, col.id));
      }

      const whereClause = filters.length > 0 ? and(...filters) : undefined;
      const offset = (query.page - 1) * query.limit;

      const [countRes, jobRows] = await Promise.all([
        db.select({ count: sql<number>`count(*)::int` }).from(bulkImportJobs).where(whereClause),
        db
          .select({ id: bulkImportJobs.id })
          .from(bulkImportJobs)
          .where(whereClause)
          .orderBy(desc(bulkImportJobs.createdAt))
          .limit(query.limit)
          .offset(offset),
      ]);

      const items: BulkImportJobSummary[] = [];
      for (const jr of jobRows) {
        items.push(await loadJobSummary(db, jr.id));
      }

      const total = Number(countRes[0]?.count ?? 0);
      return { items, total, page: query.page, limit: query.limit, hasMore: offset + items.length < total };
    },

    async getJobById(jobId) {
      return loadJobSummary(db, jobId);
    },

    async listJobRows(jobId, query) {
      const exists = (await db.select({ id: bulkImportJobs.id }).from(bulkImportJobs).where(eq(bulkImportJobs.id, jobId)).limit(1))[0];
      if (!exists) throw new ImportDomainError("NOT_FOUND", "Import job not found.");

      const filters = [eq(bulkImportRows.jobId, jobId)];
      if (query.status) filters.push(eq(bulkImportRows.status, query.status));
      const whereClause = and(...filters);
      const offset = (query.page - 1) * query.limit;

      const [countRes, rows] = await Promise.all([
        db.select({ count: sql<number>`count(*)::int` }).from(bulkImportRows).where(whereClause),
        db
          .select()
          .from(bulkImportRows)
          .where(whereClause)
          .orderBy(asc(bulkImportRows.rowNumber))
          .limit(query.limit)
          .offset(offset),
      ]);

      const total = Number(countRes[0]?.count ?? 0);
      return {
        items: rows.map((r) => ({
          id: r.id,
          jobId: r.jobId,
          rowNumber: r.rowNumber,
          rawPayload: sanitizePayloadForView(r.rawPayload) ?? {},
          normalizedPayload: sanitizePayloadForView(r.normalizedPayload),
          status: r.status as BulkImportRowStatus,
          errorCodes: r.errorCodes ?? [],
          errorMessage: r.errorMessage ?? null,
          createdEntityId: r.createdEntityId ?? null,
        })),
        total,
        page: query.page,
        limit: query.limit,
        hasMore: offset + rows.length < total,
      };
    },

    async createJob(input, actor, meta) {
      if (input.entityType !== "students" && input.entityType !== "faculty") {
        throw new ImportDomainError(
          "VALIDATION_ERROR",
          "Stage 8 supports bulk import for 'students' and 'faculty' only.",
        );
      }

      const safeFilename = sanitizeUploadFilename(input.originalFilename);
      return db.transaction(async (tx) => {
        let collegeId: string | null = null;
        if (input.collegeSlug) {
          const col = (
            await tx.select({ id: colleges.id }).from(colleges).where(eq(colleges.slug, input.collegeSlug)).limit(1)
          )[0];
          if (!col) throw new ImportDomainError("NOT_FOUND", `College "${input.collegeSlug}" not found.`);
          collegeId = col.id;
        }

        const inserted = (
          await tx
            .insert(bulkImportJobs)
            .values({
              collegeId,
              entityType: input.entityType,
              originalFilename: safeFilename,
              storageKey: input.storageKey ?? null,
              mimeType: input.mimeType ?? null,
              fileSizeBytes: input.fileSizeBytes,
              status: "uploaded",
              createdByUserId: actor.userId,
            })
            .returning()
        )[0]!;

        await writeAudit(tx, actor, meta, {
          collegeId,
          action: "import_job.created",
          entityId: inserted.id,
          newState: {
            entityType: input.entityType,
            originalFilename: safeFilename,
            fileSizeBytes: input.fileSizeBytes,
            collegeSlug: input.collegeSlug ?? null,
          },
        });

        return loadJobSummary(tx, inserted.id);
      });
    },

    async uploadRowsChunk(jobId, input, _actor) {
      if (input.rows.length > IMPORT_MAX_CHUNK_ROWS) {
        throw new ImportDomainError("VALIDATION_ERROR", `Maximum chunk size is ${IMPORT_MAX_CHUNK_ROWS} rows.`);
      }
      return db.transaction(async (tx) => {
        const job = (
          await tx.select().from(bulkImportJobs).where(eq(bulkImportJobs.id, jobId)).limit(1)
        )[0];
        if (!job) throw new ImportDomainError("NOT_FOUND", "Import job not found.");
        if (!["uploaded", "mapped"].includes(job.status)) {
          throw new ImportDomainError("CONFLICT", `Cannot upload rows while job status is "${job.status}".`);
        }

        let inserted = 0;
        for (const r of input.rows) {
          const idempotencyKey = `${jobId}:${r.rowNumber}:${simpleHash(JSON.stringify(r.rawPayload))}`.slice(0, 128);
          try {
            const res = await tx
              .insert(bulkImportRows)
              .values({
                jobId,
                rowNumber: r.rowNumber,
                rawPayload: r.rawPayload,
                status: "pending",
                idempotencyKey,
              })
              .onConflictDoNothing()
              .returning({ id: bulkImportRows.id });
            if (res.length > 0) inserted += 1;
          } catch (err) {
            if (getPgCode(err) !== "23505") throw err;
          }
        }

        const counts = await recomputeJobCounters(tx, jobId);
        await tx
          .update(bulkImportJobs)
          .set({ totalRows: counts.totalRows })
          .where(eq(bulkImportJobs.id, jobId));

        return { jobId, inserted, totalRows: counts.totalRows };
      });
    },

    async saveColumnMapping(jobId, input, actor, meta) {
      return db.transaction(async (tx) => {
        const job = (
          await tx.select().from(bulkImportJobs).where(eq(bulkImportJobs.id, jobId)).limit(1)
        )[0];
        if (!job) throw new ImportDomainError("NOT_FOUND", "Import job not found.");
        if (!["uploaded", "mapped", "preview_ready"].includes(job.status)) {
          throw new ImportDomainError("CONFLICT", `Cannot update column mapping when job status is "${job.status}".`);
        }

        const allowedFields = new Set(
          (job.entityType === "students" ? STUDENT_IMPORT_FIELDS : FACULTY_IMPORT_FIELDS).map((f) => f.key),
        );
        const seenTargets = new Map<string, string>();
        for (const [sourceCol, target] of Object.entries(input.columnMapping)) {
          if (!allowedFields.has(target)) {
            throw new ImportDomainError("VALIDATION_ERROR", `Unsupported destination field "${target}".`);
          }
          if (seenTargets.has(target)) {
            throw new ImportDomainError(
              "VALIDATION_ERROR",
              `Cannot map multiple columns ("${seenTargets.get(target)}" and "${sourceCol}") to the same destination field "${target}".`,
            );
          }
          seenTargets.set(target, sourceCol);
        }

        await tx
          .update(bulkImportJobs)
          .set({ columnMapping: input.columnMapping, status: "mapped" })
          .where(eq(bulkImportJobs.id, jobId));

        await writeAudit(tx, actor, meta, {
          collegeId: job.collegeId ?? null,
          action: "import_job.mapped",
          entityId: jobId,
          newState: { mappedColumns: Object.keys(input.columnMapping).length },
        });

        return loadJobSummary(tx, jobId);
      });
    },

    async validateJob(jobId, actor, meta) {
      const job = (await db.select().from(bulkImportJobs).where(eq(bulkImportJobs.id, jobId)).limit(1))[0];
      if (!job) throw new ImportDomainError("NOT_FOUND", "Import job not found.");
      if (!["uploaded", "mapped", "preview_ready"].includes(job.status)) {
        throw new ImportDomainError("CONFLICT", `Cannot validate job in status "${job.status}".`);
      }

      const requiredFields = (job.entityType === "students" ? STUDENT_IMPORT_FIELDS : FACULTY_IMPORT_FIELDS)
        .filter((f) => f.required)
        .map((f) => f.key);
      const mappedTargets = new Set(Object.values(job.columnMapping ?? {}));
      const missingReq = requiredFields.filter((r) => !mappedTargets.has(r));
      if (missingReq.length > 0) {
        throw new ImportDomainError(
          "VALIDATION_ERROR",
          `Required destination field(s) not mapped: ${missingReq.join(", ")}.`,
        );
      }

      await db.update(bulkImportJobs).set({ status: "validating" }).where(eq(bulkImportJobs.id, jobId));

      // Load reference tables once (no N+1 lookups)
      const [colRows, courseRows, yearRows, classRows, secRows, deptRows, mobRows, admRows, empRows, enrRows] =
        await Promise.all([
          db.select({ id: colleges.id, slug: colleges.slug }).from(colleges),
          db.select({ id: courses.id, collegeId: courses.collegeId, code: courses.code }).from(courses),
          db.select({ id: academicYears.id, label: academicYears.label }).from(academicYears),
          db.select({ id: classes.id, collegeId: classes.collegeId, courseId: classes.courseId, academicYearId: classes.academicYearId, code: classes.code }).from(classes),
          db.select({ id: sections.id, classId: sections.classId, label: sections.label }).from(sections),
          db.select({ id: departments.id, collegeId: departments.collegeId, code: departments.code }).from(departments),
          db.select({ mobile: userMobileNumbers.mobileE164 }).from(userMobileNumbers),
          db.select({ admissionNumber: studentProfiles.admissionNumber }).from(studentProfiles),
          db.select({ employeeCode: facultyProfiles.employeeCode }).from(facultyProfiles),
          db.select({ sectionId: studentEnrollments.sectionId, rollNumber: studentEnrollments.rollNumber, status: studentEnrollments.status }).from(studentEnrollments),
        ]);

      const colBySlug = new Map(colRows.map((c) => [c.slug.toLowerCase(), c]));
      const colSlugById = new Map(colRows.map((c) => [c.id, c.slug as CollegeSlug]));
      const jobCollegeSlug = job.collegeId ? colSlugById.get(job.collegeId) ?? null : null;

      const existingMobiles = new Set(mobRows.map((m) => m.mobile));
      const existingAdm = new Set(admRows.map((a) => a.admissionNumber.toLowerCase()));
      const existingEmp = new Set(empRows.map((e) => e.employeeCode.toLowerCase()));
      const existingRolls = new Set(
        enrRows
          .filter((e) => e.status === "enrolled" && e.rollNumber)
          .map((e) => `${e.sectionId}:${e.rollNumber!.toLowerCase()}`),
      );

      // In-file duplicate trackers
      const seenPhones = new Set<string>();
      const seenAdm = new Set<string>();
      const seenEmp = new Set<string>();
      const seenRolls = new Set<string>();

      const allRows = await db
        .select()
        .from(bulkImportRows)
        .where(eq(bulkImportRows.jobId, jobId))
        .orderBy(asc(bulkImportRows.rowNumber));

      let validCount = 0;
      let invalidCount = 0;
      let duplicateCount = 0;

      for (const row of allRows) {
        const mapped = extractMappedValues(row.rawPayload ?? {}, job.columnMapping ?? {});
        const errorCodes: string[] = [];
        const errorMessages: string[] = [];
        let isDuplicate = false;

        // Validate college scope
        const rawCollege = (mapped.collegeSlug ?? "").toLowerCase();
        const colMatch = colBySlug.get(rawCollege);
        if (!colMatch) {
          errorCodes.push("RELATION_ERROR");
          errorMessages.push(`College "${mapped.collegeSlug ?? ""}" is invalid. Use paramedical, nursing, or physiotherapy.`);
        } else if (jobCollegeSlug && colMatch.slug !== jobCollegeSlug) {
          errorCodes.push("RELATION_ERROR");
          errorMessages.push(`Row belongs to college "${colMatch.slug}" which does not match this job's college scope "${jobCollegeSlug}".`);
        }

        const phoneE164 = mapped.phone ? normalizeIndianPhoneE164(mapped.phone) : null;
        if (!phoneE164) {
          errorCodes.push("INVALID_PHONE");
          errorMessages.push("Registered mobile number must be a valid 10-digit Indian mobile number.");
        }

        let normalized: Record<string, unknown> | null = null;

        if (job.entityType === "students") {
          const courseMatch = colMatch
            ? courseRows.find((c) => c.collegeId === colMatch.id && c.code.toLowerCase() === (mapped.courseCode ?? "").toLowerCase())
            : undefined;
          const yearMatch = yearRows.find((y) => y.label.toLowerCase() === (mapped.academicYearLabel ?? "").toLowerCase());
          const classMatch =
            colMatch && courseMatch && yearMatch
              ? classRows.find(
                  (cl) =>
                    cl.collegeId === colMatch.id &&
                    cl.courseId === courseMatch.id &&
                    cl.academicYearId === yearMatch.id &&
                    cl.code.toLowerCase() === (mapped.classCode ?? "").toLowerCase(),
                )
              : undefined;
          const sectionMatch = classMatch
            ? secRows.find((s) => s.classId === classMatch.id && s.label.toLowerCase() === (mapped.sectionLabel ?? "").toLowerCase())
            : undefined;

          if (!courseMatch) {
            errorCodes.push("RELATION_ERROR");
            errorMessages.push(`Course code "${mapped.courseCode ?? ""}" not found in college "${rawCollege}".`);
          }
          if (!yearMatch) {
            errorCodes.push("RELATION_ERROR");
            errorMessages.push(`Academic year "${mapped.academicYearLabel ?? ""}" not found.`);
          }
          if (courseMatch && yearMatch && !classMatch) {
            errorCodes.push("RELATION_ERROR");
            errorMessages.push(`Class code "${mapped.classCode ?? ""}" not found for selected course and academic year.`);
          }
          if (classMatch && !sectionMatch) {
            errorCodes.push("RELATION_ERROR");
            errorMessages.push(`Section "${mapped.sectionLabel ?? ""}" not found in class "${mapped.classCode ?? ""}".`);
          }

          // Duplicate & conflict checks (4 explicit categories)
          const admKey = (mapped.admissionNumber ?? "").toLowerCase();
          if (admKey) {
            if (existingAdm.has(admKey)) {
              isDuplicate = true;
              errorCodes.push("DB_DUPLICATE");
              errorMessages.push(`Admission number "${mapped.admissionNumber}" already exists in the database.`);
            } else if (seenAdm.has(admKey)) {
              isDuplicate = true;
              errorCodes.push("FILE_DUPLICATE");
              errorMessages.push(`Admission number "${mapped.admissionNumber}" is duplicated inside this file.`);
            }
          }
          if (phoneE164) {
            if (existingMobiles.has(phoneE164)) {
              isDuplicate = true;
              errorCodes.push("IDENTITY_CONFLICT");
              errorMessages.push("Registered mobile number is already linked to an existing account (manual resolution required; bulk import never overwrites accounts).");
            } else if (seenPhones.has(phoneE164)) {
              isDuplicate = true;
              errorCodes.push("FILE_DUPLICATE");
              errorMessages.push("Registered mobile number is duplicated inside this file.");
            }
          }
          const rollKey = sectionMatch && mapped.rollNumber ? `${sectionMatch.id}:${mapped.rollNumber.toLowerCase()}` : null;
          if (rollKey) {
            if (existingRolls.has(rollKey)) {
              isDuplicate = true;
              errorCodes.push("DB_DUPLICATE");
              errorMessages.push(`Roll number "${mapped.rollNumber}" already exists in this section.`);
            } else if (seenRolls.has(rollKey)) {
              isDuplicate = true;
              errorCodes.push("FILE_DUPLICATE");
              errorMessages.push(`Roll number "${mapped.rollNumber}" is duplicated inside this file for the same section.`);
            }
          }

          if (colMatch && courseMatch && yearMatch && classMatch && sectionMatch && phoneE164) {
            const candidate = {
              fullName: mapped.fullName ?? "",
              dateOfBirth: mapped.dateOfBirth || null,
              gender: mapped.gender || null,
              guardianName: mapped.guardianName || null,
              phone: phoneE164,
              email: mapped.email || null,
              collegeSlug: colMatch.slug as CollegeSlug,
              admissionNumber: mapped.admissionNumber ?? "",
              admittedOn: mapped.admittedOn ?? "",
              quotaCategory: mapped.quotaCategory || null,
              courseId: courseMatch.id,
              academicYearId: yearMatch.id,
              classId: classMatch.id,
              sectionId: sectionMatch.id,
              rollNumber: mapped.rollNumber || null,
              // Safe default: `pending` unless explicitly supplied!
              initialStatus: (mapped.initialStatus || "pending") as "pending" | "active" | "suspended" | "deactivated",
            };
            const parsed = RegisterStudentSchema.safeParse(candidate);
            if (!parsed.success) {
              for (const issue of parsed.error.issues) {
                errorCodes.push("VALIDATION_ERROR");
                errorMessages.push(`${issue.path.join(".") || "field"}: ${issue.message}`);
              }
            } else {
              normalized = parsed.data as unknown as Record<string, unknown>;
            }
          }

          if (admKey) seenAdm.add(admKey);
          if (phoneE164) seenPhones.add(phoneE164);
          if (rollKey) seenRolls.add(rollKey);
        } else {
          // FACULTY validation (NO auto Course/Class Teacher assignments!)
          const deptMatch =
            colMatch && mapped.departmentCode
              ? deptRows.find((d) => d.collegeId === colMatch.id && d.code.toLowerCase() === mapped.departmentCode!.toLowerCase())
              : undefined;
          if (colMatch && mapped.departmentCode && !deptMatch) {
            errorCodes.push("RELATION_ERROR");
            errorMessages.push(`Department code "${mapped.departmentCode}" not found in college "${rawCollege}".`);
          }

          const empKey = (mapped.employeeCode ?? "").toLowerCase();
          if (empKey) {
            if (existingEmp.has(empKey)) {
              isDuplicate = true;
              errorCodes.push("DB_DUPLICATE");
              errorMessages.push(`Employee code "${mapped.employeeCode}" already exists in the database.`);
            } else if (seenEmp.has(empKey)) {
              isDuplicate = true;
              errorCodes.push("FILE_DUPLICATE");
              errorMessages.push(`Employee code "${mapped.employeeCode}" is duplicated inside this file.`);
            }
          }
          if (phoneE164) {
            if (existingMobiles.has(phoneE164)) {
              isDuplicate = true;
              errorCodes.push("IDENTITY_CONFLICT");
              errorMessages.push("Registered mobile number is already linked to an existing account (manual resolution required).");
            } else if (seenPhones.has(phoneE164)) {
              isDuplicate = true;
              errorCodes.push("FILE_DUPLICATE");
              errorMessages.push("Registered mobile number is duplicated inside this file.");
            }
          }

          if (colMatch && phoneE164 && (!mapped.departmentCode || deptMatch)) {
            const candidate = {
              fullName: mapped.fullName ?? "",
              qualification: mapped.qualification || null,
              photoUrl: null,
              phone: phoneE164,
              email: mapped.email || null,
              employeeCode: mapped.employeeCode ?? "",
              designation: mapped.designation ?? "",
              isPublicListed: false,
              initialStatus: (mapped.initialStatus || "pending") as "pending" | "active" | "suspended" | "deactivated",
              collegeSlug: colMatch.slug as CollegeSlug,
              departmentId: deptMatch?.id ?? null,
              courseAssignments: [],
              classTeacherAssignment: null,
            };
            const parsed = RegisterFacultySchema.safeParse(candidate);
            if (!parsed.success) {
              for (const issue of parsed.error.issues) {
                errorCodes.push("VALIDATION_ERROR");
                errorMessages.push(`${issue.path.join(".") || "field"}: ${issue.message}`);
              }
            } else {
              normalized = parsed.data as unknown as Record<string, unknown>;
            }
          }

          if (empKey) seenEmp.add(empKey);
          if (phoneE164) seenPhones.add(phoneE164);
        }

        let rowStatus: BulkImportRowStatus = "valid";
        if (errorCodes.length > 0) {
          rowStatus = isDuplicate && !errorCodes.some((c) => c === "RELATION_ERROR" || c === "VALIDATION_ERROR" || c === "INVALID_PHONE")
            ? "duplicate"
            : "invalid";
        }

        if (rowStatus === "valid") validCount += 1;
        else if (rowStatus === "duplicate") duplicateCount += 1;
        else invalidCount += 1;

        await db
          .update(bulkImportRows)
          .set({
            normalizedPayload: normalized,
            status: rowStatus,
            errorCodes: Array.from(new Set(errorCodes)),
            errorMessage: errorMessages.length > 0 ? errorMessages.join(" | ") : null,
          })
          .where(eq(bulkImportRows.id, row.id));
      }

      await db
        .update(bulkImportJobs)
        .set({
          status: "preview_ready",
          totalRows: allRows.length,
          validRows: validCount,
          invalidRows: invalidCount,
          skippedRows: duplicateCount,
          errorSummary: { duplicateRows: duplicateCount, invalidRows: invalidCount },
        })
        .where(eq(bulkImportJobs.id, jobId));

      await writeAudit(db, actor, meta, {
        collegeId: job.collegeId ?? null,
        action: "import_job.validated",
        entityId: jobId,
        newState: { totalRows: allRows.length, validRows: validCount, invalidRows: invalidCount, duplicateRows: duplicateCount },
      });

      const sampleErrorsRaw = await db
        .select()
        .from(bulkImportRows)
        .where(and(eq(bulkImportRows.jobId, jobId), inArray(bulkImportRows.status, ["invalid", "duplicate"])))
        .orderBy(asc(bulkImportRows.rowNumber))
        .limit(15);

      return {
        jobId,
        status: "preview_ready",
        totalRows: allRows.length,
        validRows: validCount,
        invalidRows: invalidCount,
        duplicateRows: duplicateCount,
        sampleErrors: sampleErrorsRaw.map((r) => ({
          id: r.id,
          jobId: r.jobId,
          rowNumber: r.rowNumber,
          rawPayload: sanitizePayloadForView(r.rawPayload) ?? {},
          normalizedPayload: sanitizePayloadForView(r.normalizedPayload),
          status: r.status as BulkImportRowStatus,
          errorCodes: r.errorCodes ?? [],
          errorMessage: r.errorMessage ?? null,
          createdEntityId: r.createdEntityId ?? null,
        })),
      };
    },

    async commitJobChunk(jobId, input, actor, meta) {
      const limit = Math.min(Math.max(1, input.limit), IMPORT_MAX_CHUNK_ROWS);

      // Lock job row atomically to prevent concurrent double execution
      const lockResult = await db.transaction(async (tx) => {
        const locked = await tx.execute<{
          id: string;
          status: string;
          entity_type: string;
          college_id: string | null;
          started_at: string | null;
        }>(sql`SELECT id, status::text, entity_type::text, college_id, started_at::text FROM public.bulk_import_jobs WHERE id = ${jobId} FOR UPDATE`);
        const job = locked.rows[0];
        if (!job) throw new ImportDomainError("NOT_FOUND", "Import job not found.");
        if (job.status === "cancelled") {
          throw new ImportDomainError("CONFLICT", "Cannot execute a cancelled import job.");
        }
        if (job.status === "completed") {
          throw new ImportDomainError("CONFLICT", "This import job has already completed.");
        }
        if (!["preview_ready", "committing"].includes(job.status)) {
          throw new ImportDomainError("CONFLICT", `Job must be validated (preview_ready) before committing (current status: "${job.status}").`);
        }

        if (job.status === "preview_ready") {
          await tx
            .update(bulkImportJobs)
            .set({ status: "committing", startedAt: job.started_at ? new Date(job.started_at) : new Date() })
            .where(eq(bulkImportJobs.id, jobId));
        }

        const chunkRows = await tx
          .select()
          .from(bulkImportRows)
          .where(and(eq(bulkImportRows.jobId, jobId), eq(bulkImportRows.status, "valid")))
          .orderBy(asc(bulkImportRows.rowNumber))
          .limit(limit);

        return { job, chunkRows };
      });

      let importedInChunk = 0;
      let failedInChunk = 0;

      // Process each valid row independently using the EXISTING student/faculty registration services
      // so one failing row never rolls back already-imported rows in this or previous chunks!
      for (const row of lockResult.chunkRows) {
        if (row.createdEntityId) continue; // strict idempotency guard
        try {
          if (!row.normalizedPayload) {
            throw new Error("Row has no normalized payload; re-validate job before committing.");
          }
          let createdId: string;
          if (lockResult.job.entity_type === "students") {
            const parsed = RegisterStudentSchema.parse(row.normalizedPayload);
            const created = await studentRepo.registerStudent(parsed, actor, meta);
            createdId = created.id;
          } else {
            const parsed = RegisterFacultySchema.parse(row.normalizedPayload);
            const created = await facultyRepo.registerFaculty(parsed, actor, meta);
            createdId = created.id;
          }
          await db
            .update(bulkImportRows)
            .set({ status: "imported", createdEntityId: createdId, errorCodes: [], errorMessage: null })
            .where(eq(bulkImportRows.id, row.id));
          importedInChunk += 1;
        } catch (err) {
          const isDup =
            err instanceof StudentDomainError
              ? err.code === "CONFLICT"
              : err instanceof FacultyDomainError
                ? err.code === "CONFLICT"
                : getPgCode(err) === "23505";
          const code = isDup ? "DB_DUPLICATE" : "EXECUTION_FAILED";
          const msg = err instanceof Error ? err.message : "Unable to import row.";
          await db
            .update(bulkImportRows)
            .set({ status: isDup ? "duplicate" : "failed", errorCodes: [code], errorMessage: msg })
            .where(eq(bulkImportRows.id, row.id));
          failedInChunk += 1;
        }
      }

      const counts = await recomputeJobCounters(db, jobId);
      const hasMore = counts.validRows > 0;
      let finalStatus: BulkImportJobStatus = "committing";
      if (!hasMore) {
        if (counts.importedRows > 0 && counts.failedRows === 0 && counts.invalidRows === 0 && counts.duplicateRows === 0) {
          finalStatus = "completed";
        } else if (counts.importedRows > 0) {
          finalStatus = "completed_with_errors";
        } else {
          finalStatus = "failed";
        }
      }

      await db
        .update(bulkImportJobs)
        .set({
          status: finalStatus,
          importedRows: counts.importedRows,
          validRows: counts.validRows,
          invalidRows: counts.invalidRows,
          skippedRows: counts.skippedRows,
          completedAt: hasMore ? null : new Date(),
          errorSummary: { duplicateRows: counts.duplicateRows, invalidRows: counts.invalidRows, failedRows: counts.failedRows },
        })
        .where(eq(bulkImportJobs.id, jobId));

      await writeAudit(db, actor, meta, {
        collegeId: lockResult.job.college_id,
        action: hasMore ? "import_job.chunk_committed" : "import_job.completed",
        entityId: jobId,
        newState: {
          status: finalStatus,
          processedInChunk: lockResult.chunkRows.length,
          importedInChunk,
          failedInChunk,
          importedRows: counts.importedRows,
          remainingValidRows: counts.validRows,
        },
      });

      return {
        jobId,
        status: finalStatus,
        processedInChunk: lockResult.chunkRows.length,
        importedInChunk,
        failedInChunk,
        importedRows: counts.importedRows,
        skippedRows: counts.skippedRows,
        remainingValidRows: counts.validRows,
        hasMore,
        nextOffset: hasMore ? 0 : null, // always pops remaining `valid` rows cleanly
      };
    },

    async retryFailedRows(jobId, actor, meta) {
      return db.transaction(async (tx) => {
        const job = (await tx.select().from(bulkImportJobs).where(eq(bulkImportJobs.id, jobId)).limit(1))[0];
        if (!job) throw new ImportDomainError("NOT_FOUND", "Import job not found.");
        if (job.status === "cancelled") {
          throw new ImportDomainError("CONFLICT", "Cancelled jobs cannot be retried.");
        }

        const failedRows = await tx
          .select({ id: bulkImportRows.id, normalizedPayload: bulkImportRows.normalizedPayload })
          .from(bulkImportRows)
          .where(and(eq(bulkImportRows.jobId, jobId), eq(bulkImportRows.status, "failed")));

        const eligibleIds = failedRows.filter((r) => Boolean(r.normalizedPayload)).map((r) => r.id);
        if (eligibleIds.length === 0) {
          throw new ImportDomainError("CONFLICT", "No eligible failed rows are available to retry.");
        }

        await tx
          .update(bulkImportRows)
          .set({ status: "valid", errorCodes: [], errorMessage: null })
          .where(inArray(bulkImportRows.id, eligibleIds));

        const counts = await recomputeJobCounters(tx, jobId);
        await tx
          .update(bulkImportJobs)
          .set({ status: "preview_ready", validRows: counts.validRows, completedAt: null })
          .where(eq(bulkImportJobs.id, jobId));

        await writeAudit(tx, actor, meta, {
          collegeId: job.collegeId ?? null,
          action: "import_job.retry_requested",
          entityId: jobId,
          newState: { retriedRows: eligibleIds.length },
        });

        return loadJobSummary(tx, jobId);
      });
    },

    async cancelJob(jobId, reason, actor, meta) {
      return db.transaction(async (tx) => {
        const job = (await tx.select().from(bulkImportJobs).where(eq(bulkImportJobs.id, jobId)).limit(1))[0];
        if (!job) throw new ImportDomainError("NOT_FOUND", "Import job not found.");
        if (["completed", "completed_with_errors", "cancelled"].includes(job.status)) {
          throw new ImportDomainError("CONFLICT", `Job in status "${job.status}" cannot be cancelled.`);
        }

        await tx
          .update(bulkImportJobs)
          .set({
            status: "cancelled",
            completedAt: new Date(),
            errorSummary: { ...(job.errorSummary ?? {}), cancelReason: reason },
          })
          .where(eq(bulkImportJobs.id, jobId));

        await writeAudit(tx, actor, meta, {
          collegeId: job.collegeId ?? null,
          action: "import_job.cancelled",
          entityId: jobId,
          previousState: { status: job.status },
          newState: { status: "cancelled", reason },
        });

        return loadJobSummary(tx, jobId);
      });
    },

    async getErrorRowsForExport(jobId) {
      const exists = (await db.select({ id: bulkImportJobs.id }).from(bulkImportJobs).where(eq(bulkImportJobs.id, jobId)).limit(1))[0];
      if (!exists) throw new ImportDomainError("NOT_FOUND", "Import job not found.");

      const rows = await db
        .select()
        .from(bulkImportRows)
        .where(and(eq(bulkImportRows.jobId, jobId), inArray(bulkImportRows.status, ["invalid", "duplicate", "failed"])))
        .orderBy(asc(bulkImportRows.rowNumber));

      return rows.map((r) => {
        const safeObj = sanitizePayloadForView(r.rawPayload) ?? {};
        const entries = Object.entries(safeObj);
        entries.sort(([a], [b]) => {
          const score = (k: string) => {
            const lk = k.toLowerCase();
            if (lk.includes("name")) return 0;
            if (lk.includes("adm") || lk.includes("emp")) return 1;
            if (lk.includes("mobile") || lk.includes("phone")) return 2;
            return 3;
          };
          return score(a) - score(b);
        });
        const previewVal = entries
          .slice(0, 4)
          .map(([k, v]) => `${k}=${String(v ?? "")}`)
          .join("; ");
        return {
          rowNumber: r.rowNumber,
          field: r.status,
          errorCode: (r.errorCodes ?? []).join("|") || r.status.toUpperCase(),
          errorMessage: r.errorMessage ?? "",
          safeValue: previewVal,
        };
      });
    },
  };
}
