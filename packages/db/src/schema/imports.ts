import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { userProfiles } from "./access.ts";
import {
  bulkImportEntityEnum,
  bulkImportJobStatusEnum,
  bulkImportRowStatusEnum,
} from "./enums.ts";
import { colleges } from "./institution.ts";

/**
 * Resumable, bounded-chunk Excel/CSV bulk import tracking tables (Phase 6).
 * Strictly Super Admin scoped — never exposed to anon or non-admin portal roles.
 * Jobs use ON DELETE restrict on rows/FKs and transition to `cancelled` rather than hard-delete.
 */
export const bulkImportJobs = pgTable(
  "bulk_import_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    collegeId: uuid("college_id").references(() => colleges.id, { onDelete: "restrict" }),
    entityType: bulkImportEntityEnum("entity_type").notNull(),
    originalFilename: varchar("original_filename", { length: 255 }).notNull(),
    storageKey: varchar("storage_key", { length: 500 }),
    mimeType: varchar("mime_type", { length: 120 }),
    fileSizeBytes: integer("file_size_bytes").notNull().default(0),
    status: bulkImportJobStatusEnum("status").notNull().default("uploaded"),
    columnMapping: jsonb("column_mapping").$type<Record<string, string>>().notNull().default({}),
    totalRows: integer("total_rows").notNull().default(0),
    validRows: integer("valid_rows").notNull().default(0),
    invalidRows: integer("invalid_rows").notNull().default(0),
    importedRows: integer("imported_rows").notNull().default(0),
    skippedRows: integer("skipped_rows").notNull().default(0),
    errorSummary: jsonb("error_summary").$type<Record<string, unknown>>().notNull().default({}),
    createdByUserId: uuid("created_by_user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "restrict" }),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_bulk_import_jobs_file_size", sql`${table.fileSizeBytes} >= 0`),
    check("chk_bulk_import_jobs_total_rows", sql`${table.totalRows} >= 0`),
    check("chk_bulk_import_jobs_valid_rows", sql`${table.validRows} >= 0`),
    check("chk_bulk_import_jobs_invalid_rows", sql`${table.invalidRows} >= 0`),
    check("chk_bulk_import_jobs_imported_rows", sql`${table.importedRows} >= 0`),
    check("chk_bulk_import_jobs_skipped_rows", sql`${table.skippedRows} >= 0`),
    index("idx_bulk_import_jobs_status_created").on(table.status, table.createdAt),
    index("idx_bulk_import_jobs_creator").on(table.createdByUserId, table.createdAt),
    index("idx_bulk_import_jobs_college_entity").on(table.collegeId, table.entityType),
  ],
);

export const bulkImportRows = pgTable(
  "bulk_import_rows",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => bulkImportJobs.id, { onDelete: "restrict" }),
    rowNumber: integer("row_number").notNull(),
    rawPayload: jsonb("raw_payload").$type<Record<string, unknown>>().notNull(),
    normalizedPayload: jsonb("normalized_payload").$type<Record<string, unknown> | null>(),
    status: bulkImportRowStatusEnum("status").notNull().default("pending"),
    errorCodes: jsonb("error_codes").$type<string[]>().notNull().default([]),
    errorMessage: text("error_message"),
    createdEntityId: uuid("created_entity_id"),
    idempotencyKey: varchar("idempotency_key", { length: 128 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_bulk_import_rows_row_num_pos", sql`${table.rowNumber} > 0`),
    uniqueIndex("uq_bulk_import_rows_job_row").on(table.jobId, table.rowNumber),
    uniqueIndex("uq_bulk_import_rows_job_idemp").on(table.jobId, table.idempotencyKey),
    index("idx_bulk_import_rows_job_status").on(table.jobId, table.status, table.rowNumber),
  ],
);
