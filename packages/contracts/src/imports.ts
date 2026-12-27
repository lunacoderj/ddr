import { z } from "zod";
import { CollegeSlugSchema } from "./enums.ts";

/**
 * Shared Phase 6 Excel/CSV Bulk Import contracts.
 *
 * Processing architecture:
 *   - Browser parses .xlsx/.csv into normalized JSON chunks (keeps Cloudflare Workers Free
 *     within the 10 ms CPU ceiling).
 *   - Server NEVER trusts client-side validation: every chunk is validated against strict Zod,
 *     foreign-key existence, and duplicate checks before persisting.
 *   - Bounded resumable commits target 25–50 rows per request with row-level idempotency keys.
 */

export const IMPORT_MAX_CHUNK_ROWS = 50;
export const IMPORT_RECOMMENDED_CHUNK_ROWS = 25;
export const IMPORT_MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB Cloudflare-safe limit
export const IMPORT_MAX_ROWS = 2000;
export const IMPORT_MAX_COLS = 40;

export interface ImportFieldSpec {
  key: string;
  label: string;
  required: boolean;
  description: string;
  sensitive?: boolean;
  aliases: readonly string[];
  sampleValue: string;
}

/**
 * Supported Student import fields strictly matching existing schema & RegisterStudentSchema.
 * NO invented database columns. `initialStatus` defaults to `pending` when omitted.
 */
export const STUDENT_IMPORT_FIELDS: readonly ImportFieldSpec[] = [
  { key: "fullName", label: "Full Name", required: true, description: "Student full legal name", aliases: ["full_name", "name", "student_name", "student name"], sampleValue: "SAMPLE_STUDENT_ONE" },
  { key: "phone", label: "Registered Mobile", required: true, description: "10-digit Indian mobile or +91XXXXXXXXXX", sensitive: true, aliases: ["mobile", "mobile_number", "phone_number", "contact", "registered_mobile"], sampleValue: "9000000101" },
  { key: "collegeSlug", label: "College", required: true, description: "paramedical, nursing, or physiotherapy", aliases: ["college", "college_slug", "institution"], sampleValue: "nursing" },
  { key: "admissionNumber", label: "Admission Number", required: true, description: "Unique institutional admission identifier", aliases: ["admission_no", "admission_number", "adm_no", "admission id"], sampleValue: "SAMPLE-ADM-001" },
  { key: "admittedOn", label: "Admission Date", required: true, description: "YYYY-MM-DD", aliases: ["admitted_on", "admission_date", "date_of_admission"], sampleValue: "2026-07-15" },
  { key: "courseCode", label: "Course Code", required: true, description: "Existing course code inside selected college", aliases: ["course_code", "course", "program_code"], sampleValue: "SAMPLE-COURSE" },
  { key: "academicYearLabel", label: "Academic Year", required: true, description: "Existing academic year label (e.g. 2026-27)", aliases: ["academic_year", "academic_year_label", "year", "session"], sampleValue: "2026-27" },
  { key: "classCode", label: "Class Code", required: true, description: "Existing class code for course & year", aliases: ["class_code", "class"], sampleValue: "SAMPLE-CLS1" },
  { key: "sectionLabel", label: "Section", required: true, description: "Existing section label inside class", aliases: ["section", "section_label"], sampleValue: "A" },
  { key: "rollNumber", label: "Roll Number", required: false, description: "Unique within enrolled section scope", aliases: ["roll_no", "roll_number", "roll"], sampleValue: "01" },
  { key: "dateOfBirth", label: "Date of Birth", required: false, description: "YYYY-MM-DD (optional)", aliases: ["dob", "date_of_birth", "birth_date"], sampleValue: "2006-05-12" },
  { key: "gender", label: "Gender", required: false, description: "Optional", aliases: ["sex"], sampleValue: "" },
  { key: "guardianName", label: "Guardian Name", required: false, description: "Optional", aliases: ["guardian", "guardian_name", "parent_name"], sampleValue: "SAMPLE_GUARDIAN" },
  { key: "email", label: "Email", required: false, description: "Optional valid email address", sensitive: true, aliases: ["email_address", "mail"], sampleValue: "sample.student@example.test" },
  { key: "quotaCategory", label: "Quota / Category", required: false, description: "Optional", aliases: ["quota", "quota_category", "category"], sampleValue: "" },
  { key: "initialStatus", label: "Account Status", required: false, description: "pending (default), active, suspended, deactivated", aliases: ["status", "account_status", "student_status"], sampleValue: "pending" },
];

/**
 * Supported Faculty import fields strictly matching existing schema & RegisterFacultySchema.
 * Does NOT auto-assign Course Teacher or Class Teacher roles.
 */
export const FACULTY_IMPORT_FIELDS: readonly ImportFieldSpec[] = [
  { key: "fullName", label: "Full Name", required: true, description: "Faculty full name", aliases: ["full_name", "name", "faculty_name", "teacher_name"], sampleValue: "SAMPLE_FACULTY_ONE" },
  { key: "phone", label: "Registered Mobile", required: true, description: "10-digit Indian mobile or +91XXXXXXXXXX", sensitive: true, aliases: ["mobile", "mobile_number", "phone_number", "contact", "registered_mobile"], sampleValue: "9000000201" },
  { key: "employeeCode", label: "Employee Code", required: true, description: "Unique employee identifier", aliases: ["employee_code", "emp_code", "employee_id", "staff_id", "emp_id"], sampleValue: "SAMPLE-EMP-001" },
  { key: "designation", label: "Designation", required: true, description: "Role title / designation", aliases: ["role_title", "title", "position"], sampleValue: "Lecturer" },
  { key: "collegeSlug", label: "College", required: true, description: "paramedical, nursing, or physiotherapy", aliases: ["college", "college_slug", "institution"], sampleValue: "nursing" },
  { key: "departmentCode", label: "Department Code", required: false, description: "Existing department code inside college (optional)", aliases: ["department_code", "dept_code", "department", "dept"], sampleValue: "" },
  { key: "qualification", label: "Qualification", required: false, description: "Optional", aliases: ["degree", "education"], sampleValue: "M.Sc. (Sample)" },
  { key: "email", label: "Email", required: false, description: "Optional valid email address", sensitive: true, aliases: ["email_address", "mail"], sampleValue: "sample.faculty@example.test" },
  { key: "initialStatus", label: "Account Status", required: false, description: "pending (default), active, suspended, deactivated", aliases: ["status", "account_status", "employment_status"], sampleValue: "pending" },
];

export const BulkImportDashboardSchema = z.object({
  totalJobs: z.number().int().nonnegative(),
  completedJobs: z.number().int().nonnegative(),
  partiallyCompletedJobs: z.number().int().nonnegative(),
  failedJobs: z.number().int().nonnegative(),
  pendingJobs: z.number().int().nonnegative(),
  cancelledJobs: z.number().int().nonnegative(),
  studentJobs: z.number().int().nonnegative(),
  facultyJobs: z.number().int().nonnegative(),
  totalImportedRows: z.number().int().nonnegative(),
  recentJobs: z.array(z.lazy(() => BulkImportJobSummarySchema)),
  generatedAtIso: z.string(),
});
export type BulkImportDashboard = z.infer<typeof BulkImportDashboardSchema>;

export const BulkImportEntitySchema = z.enum([
  "students",
  "faculty",
  "departments",
  "academic_programs",
  "courses",
  "subjects",
  "classes",
  "sections",
  "fee_structures",
]);
export type BulkImportEntity = z.infer<typeof BulkImportEntitySchema>;

export const BulkImportJobStatusSchema = z.enum([
  "uploaded",
  "mapped",
  "validating",
  "preview_ready",
  "committing",
  "completed",
  "completed_with_errors",
  "failed",
  "cancelled",
]);
export type BulkImportJobStatus = z.infer<typeof BulkImportJobStatusSchema>;

export const BulkImportRowStatusSchema = z.enum([
  "pending",
  "valid",
  "invalid",
  "duplicate",
  "imported",
  "failed",
]);
export type BulkImportRowStatus = z.infer<typeof BulkImportRowStatusSchema>;

export const CreateImportJobSchema = z.object({
  collegeSlug: CollegeSlugSchema.nullable().optional(),
  entityType: BulkImportEntitySchema,
  originalFilename: z.string().trim().min(1).max(255),
  storageKey: z.string().trim().max(500).nullable().optional(),
  mimeType: z.string().trim().max(120).nullable().optional(),
  fileSizeBytes: z.number().int().min(0).max(20 * 1024 * 1024).default(0),
});
export type CreateImportJobInput = z.infer<typeof CreateImportJobSchema>;

export const UpdateImportMappingSchema = z.object({
  columnMapping: z.record(z.string().trim().min(1).max(120), z.string().trim().min(1).max(120)),
});
export type UpdateImportMappingInput = z.infer<typeof UpdateImportMappingSchema>;

export const UploadImportChunkSchema = z.object({
  rows: z
    .array(
      z.object({
        rowNumber: z.number().int().positive(),
        rawPayload: z.record(z.unknown()),
      }),
    )
    .min(1)
    .max(IMPORT_MAX_CHUNK_ROWS),
});
export type UploadImportChunkInput = z.infer<typeof UploadImportChunkSchema>;

export const CommitImportChunkSchema = z.object({
  offset: z.number().int().min(0).default(0),
  limit: z.number().int().min(1).max(IMPORT_MAX_CHUNK_ROWS).default(IMPORT_RECOMMENDED_CHUNK_ROWS),
});
export type CommitImportChunkInput = z.infer<typeof CommitImportChunkSchema>;

export const ImportJobListQuerySchema = z.object({
  entityType: BulkImportEntitySchema.optional(),
  status: BulkImportJobStatusSchema.optional(),
  collegeSlug: CollegeSlugSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type ImportJobListQuery = z.infer<typeof ImportJobListQuerySchema>;

export const ImportRowListQuerySchema = z.object({
  status: BulkImportRowStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type ImportRowListQuery = z.infer<typeof ImportRowListQuerySchema>;

export const BulkImportJobSummarySchema = z.object({
  id: z.string().uuid(),
  collegeId: z.string().uuid().nullable(),
  collegeSlug: CollegeSlugSchema.nullable().optional(),
  collegeName: z.string().nullable().optional(),
  entityType: BulkImportEntitySchema,
  originalFilename: z.string(),
  status: BulkImportJobStatusSchema,
  columnMapping: z.record(z.string()),
  totalRows: z.number().int().nonnegative(),
  validRows: z.number().int().nonnegative(),
  invalidRows: z.number().int().nonnegative(),
  duplicateRows: z.number().int().nonnegative().default(0),
  failedRows: z.number().int().nonnegative().default(0),
  importedRows: z.number().int().nonnegative(),
  skippedRows: z.number().int().nonnegative(),
  errorSummary: z.record(z.unknown()),
  createdByUserId: z.string().uuid(),
  createdByName: z.string().nullable().optional(),
  startedAtIso: z.string().nullable(),
  completedAtIso: z.string().nullable(),
  createdAtIso: z.string(),
});
export type BulkImportJobSummary = z.infer<typeof BulkImportJobSummarySchema>;

export const BulkImportRowRecordSchema = z.object({
  id: z.string().uuid(),
  jobId: z.string().uuid(),
  rowNumber: z.number().int().positive(),
  rawPayload: z.record(z.unknown()),
  normalizedPayload: z.record(z.unknown()).nullable(),
  status: BulkImportRowStatusSchema,
  errorCodes: z.array(z.string()),
  errorMessage: z.string().nullable(),
  createdEntityId: z.string().uuid().nullable(),
});
export type BulkImportRowRecord = z.infer<typeof BulkImportRowRecordSchema>;

export const BulkImportValidationResultSchema = z.object({
  jobId: z.string().uuid(),
  status: BulkImportJobStatusSchema,
  totalRows: z.number().int().nonnegative(),
  validRows: z.number().int().nonnegative(),
  invalidRows: z.number().int().nonnegative(),
  duplicateRows: z.number().int().nonnegative(),
  sampleErrors: z.array(BulkImportRowRecordSchema),
});
export type BulkImportValidationResult = z.infer<typeof BulkImportValidationResultSchema>;

export const BulkImportCommitProgressSchema = z.object({
  jobId: z.string().uuid(),
  status: BulkImportJobStatusSchema,
  processedInChunk: z.number().int().nonnegative(),
  importedInChunk: z.number().int().nonnegative(),
  failedInChunk: z.number().int().nonnegative(),
  importedRows: z.number().int().nonnegative(),
  skippedRows: z.number().int().nonnegative(),
  remainingValidRows: z.number().int().nonnegative(),
  hasMore: z.boolean(),
  nextOffset: z.number().int().nonnegative().nullable(),
});
export type BulkImportCommitProgress = z.infer<typeof BulkImportCommitProgressSchema>;

/**
 * Prevents spreadsheet formula injection (`=`, `+`, `-`, `@`, tab, CR) in exported CSV cells.
 */
export function sanitizeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  const escaped = neutralized.replace(/"/g, '""');
  return /[",\n\r]/.test(escaped) ? `"${escaped}"` : escaped;
}
