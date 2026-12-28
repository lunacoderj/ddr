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
import { facultyProfiles, studentProfiles } from "./academics.ts";
import {
  attendanceCorrectionStatusEnum,
  attendanceModeEnum,
  attendanceSessionSlotEnum,
  attendanceSessionStatusEnum,
  attendanceStatusEnum,
} from "./enums.ts";
import { academicYears, classes, colleges, courses, sections, subjects } from "./institution.ts";

export const attendanceSessions = pgTable(
  "attendance_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "restrict" }),
    sectionId: uuid("section_id")
      .notNull()
      .references(() => sections.id, { onDelete: "restrict" }),
    subjectId: uuid("subject_id").references(() => subjects.id, {
      onDelete: "set null",
    }),
    facultyId: uuid("faculty_id").references(() => facultyProfiles.id, { onDelete: "restrict" }),
    attendantUserId: uuid("attendant_user_id").references(() => userProfiles.id, {
      onDelete: "restrict",
    }),
    sessionDate: date("session_date").notNull(),
    periodLabel: varchar("period_label", { length: 40 }).notNull(),
    sessionSlot: attendanceSessionSlotEnum("session_slot"),
    sessionStatus: attendanceSessionStatusEnum("session_status").notNull().default("submitted"),
    timezone: varchar("timezone", { length: 64 }).notNull().default("Asia/Kolkata"),
    ruleModeSnapshot: attendanceModeEnum("rule_mode_snapshot"),
    deadlineAt: timestamp("deadline_at", { withTimezone: true }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    lockedByUserId: uuid("locked_by_user_id").references(() => userProfiles.id, {
      onDelete: "set null",
    }),
    autoLocked: boolean("auto_locked").notNull().default(false),
    activeCorrectionRequestId: uuid("active_correction_request_id"),
    relockedAt: timestamp("relocked_at", { withTimezone: true }),
    markedAt: timestamp("marked_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_attendance_sessions_section_date_slot")
      .on(table.sectionId, table.sessionDate, table.sessionSlot)
      .where(sql`${table.sessionSlot} IS NOT NULL`),
    index("idx_attendance_sessions_section_date").on(table.sectionId, table.sessionDate),
    index("idx_attendance_sessions_college_date").on(table.collegeId, table.sessionDate),
    index("idx_attendance_sessions_college_slot_date").on(
      table.collegeId,
      table.sessionDate,
      table.sessionSlot,
    ),
  ],
);

/**
 * Prevents duplicate attendance entries for the same student, session, and course.
 */
export const studentAttendanceRecords = pgTable(
  "student_attendance_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => attendanceSessions.id, { onDelete: "restrict" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => studentProfiles.id, { onDelete: "restrict" }),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    status: attendanceStatusEnum("status").notNull(),
    markedByFacultyId: uuid("marked_by_faculty_id").references(() => facultyProfiles.id, {
      onDelete: "restrict",
    }),
    markedByUserId: uuid("marked_by_user_id").references(() => userProfiles.id, {
      onDelete: "restrict",
    }),
    remarks: text("remarks"),
    markedAt: timestamp("marked_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_attendance_session_student_course").on(
      table.sessionId,
      table.studentId,
      table.courseId,
    ),
    index("idx_attendance_records_student").on(table.studentId, table.markedAt),
  ],
);

/**
 * Append-only attendance correction history (enforced by PostgreSQL trigger).
 */
export const attendanceCorrections = pgTable(
  "attendance_corrections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    attendanceRecordId: uuid("attendance_record_id")
      .notNull()
      .references(() => studentAttendanceRecords.id, { onDelete: "restrict" }),
    previousStatus: attendanceStatusEnum("previous_status").notNull(),
    newStatus: attendanceStatusEnum("new_status").notNull(),
    reason: text("reason").notNull(),
    correctedByFacultyId: uuid("corrected_by_faculty_id").references(() => facultyProfiles.id, {
      onDelete: "restrict",
    }),
    correctedByUserId: uuid("corrected_by_user_id").references(() => userProfiles.id, {
      onDelete: "restrict",
    }),
    correctionRequestId: uuid("correction_request_id"),
    sessionId: uuid("session_id").references(() => attendanceSessions.id, {
      onDelete: "restrict",
    }),
    isClassTeacherCorrection: boolean("is_class_teacher_correction").notNull().default(false),
    correctedAt: timestamp("corrected_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_attendance_corrections_record").on(table.attendanceRecordId, table.correctedAt),
  ],
);

/**
 * Attendance configuration policies scoped per college, optional course override,
 * and academic year (Phase 6). Single active policy enforced in migration 0004
 * via coalesced partial unique index `uq_attendance_policies_active_scope`.
 */
export const attendancePolicies = pgTable(
  "attendance_policies",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    courseId: uuid("course_id").references(() => courses.id, { onDelete: "restrict" }),
    academicYearId: uuid("academic_year_id")
      .notNull()
      .references(() => academicYears.id, { onDelete: "restrict" }),
    minimumAttendancePct: numeric("minimum_attendance_pct", { precision: 5, scale: 2 })
      .notNull()
      .default("75.00"),
    lateAttendanceWeight: numeric("late_attendance_weight", { precision: 4, scale: 2 })
      .notNull()
      .default("1.00"),
    excusedCountsAsPresent: boolean("excused_counts_as_present").notNull().default(true),
    editWindowHours: integer("edit_window_hours").notNull().default(24),
    effectiveDate: date("effective_date"),
    notes: text("notes"),
    isInstitutionConfirmed: boolean("is_institution_confirmed").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    createdByUserId: uuid("created_by_user_id").references(() => userProfiles.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "chk_att_policy_min_pct",
      sql`${table.minimumAttendancePct} >= 0 AND ${table.minimumAttendancePct} <= 100`,
    ),
    check(
      "chk_att_policy_late_weight",
      sql`${table.lateAttendanceWeight} >= 0 AND ${table.lateAttendanceWeight} <= 1`,
    ),
    check(
      "chk_att_policy_edit_window",
      sql`${table.editWindowHours} >= 0 AND ${table.editWindowHours} <= 720`,
    ),
    index("idx_attendance_policies_lookup").on(
      table.collegeId,
      table.academicYearId,
      table.isActive,
    ),
  ],
);

/**
 * Migration 0009: 1 active Attendant per college (and 1 college per active Attendant).
 */
export const attendantAssignments = pgTable(
  "attendant_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "restrict" }),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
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
    uniqueIndex("uq_active_attendant_per_college")
      .on(table.collegeId)
      .where(sql`${table.isActive} = true`),
    uniqueIndex("uq_active_attendant_per_user")
      .on(table.userId)
      .where(sql`${table.isActive} = true`),
    index("idx_attendant_assignments_college").on(table.collegeId, table.isActive),
  ],
);

/**
 * Migration 0009: Principal-controlled per-college attendance rules (Option 1/2/3).
 */
export const collegeAttendanceRules = pgTable(
  "college_attendance_rules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    collegeId: uuid("college_id")
      .notNull()
      .unique()
      .references(() => colleges.id, { onDelete: "restrict" }),
    mode: attendanceModeEnum("mode").notNull().default("flexible"),
    timezone: varchar("timezone", { length: 64 }).notNull().default("Asia/Kolkata"),
    morningDeadlineTime: varchar("morning_deadline_time", { length: 5 }).notNull().default("12:00"),
    afternoonDeadlineTime: varchar("afternoon_deadline_time", { length: 5 }).notNull().default("16:00"),
    effectiveFrom: timestamp("effective_from", { withTimezone: true }).notNull().defaultNow(),
    updatedByUserId: uuid("updated_by_user_id").references(() => userProfiles.id, {
      onDelete: "set null",
    }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "chk_morning_deadline_hhmm",
      sql`${table.morningDeadlineTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`,
    ),
    check(
      "chk_afternoon_deadline_hhmm",
      sql`${table.afternoonDeadlineTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`,
    ),
    check(
      "chk_deadline_order",
      sql`${table.morningDeadlineTime} < ${table.afternoonDeadlineTime}`,
    ),
  ],
);

/**
 * Migration 0009: Append-only history of Principal attendance rule switches.
 */
export const attendanceRuleHistory = pgTable(
  "attendance_rule_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    batchId: uuid("batch_id").notNull(),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    selectedColleges: text("selected_colleges").array().notNull(),
    previousMode: attendanceModeEnum("previous_mode"),
    newMode: attendanceModeEnum("new_mode").notNull(),
    previousMorningTime: varchar("previous_morning_time", { length: 5 }),
    newMorningTime: varchar("new_morning_time", { length: 5 }).notNull(),
    previousAfternoonTime: varchar("previous_afternoon_time", { length: 5 }),
    newAfternoonTime: varchar("new_afternoon_time", { length: 5 }).notNull(),
    timezone: varchar("timezone", { length: 64 }).notNull(),
    changedByUserId: uuid("changed_by_user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "restrict" }),
    reason: text("reason"),
    effectiveFrom: timestamp("effective_from", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_attendance_rule_history_college_created").on(table.collegeId, table.createdAt),
    index("idx_attendance_rule_history_batch").on(table.batchId),
  ],
);

/**
 * Migration 0009: Attendant correction requests -> Principal approval -> single-session unlock -> relock.
 */
export const attendanceCorrectionRequests = pgTable(
  "attendance_correction_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => attendanceSessions.id, { onDelete: "restrict" }),
    sessionDate: date("session_date").notNull(),
    sessionSlot: attendanceSessionSlotEnum("session_slot").notNull(),
    requestedByUserId: uuid("requested_by_user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "restrict" }),
    reason: text("reason").notNull(),
    status: attendanceCorrectionStatusEnum("status").notNull().default("pending"),
    decidedByUserId: uuid("decided_by_user_id").references(() => userProfiles.id, {
      onDelete: "set null",
    }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decisionReason: text("decision_reason"),
    unlockedAt: timestamp("unlocked_at", { withTimezone: true }),
    relockedAt: timestamp("relocked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_correction_reason_length", sql`length(trim(${table.reason})) >= 5`),
    uniqueIndex("uq_open_correction_per_session")
      .on(table.sessionId)
      .where(sql`${table.status} IN ('pending', 'approved')`),
    index("idx_correction_requests_college_status").on(
      table.collegeId,
      table.status,
      table.createdAt,
    ),
    index("idx_correction_requests_requester").on(table.requestedByUserId, table.createdAt),
  ],
);
