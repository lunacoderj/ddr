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
import { attendanceStatusEnum } from "./enums.ts";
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
    facultyId: uuid("faculty_id")
      .notNull()
      .references(() => facultyProfiles.id, { onDelete: "restrict" }),
    sessionDate: date("session_date").notNull(),
    periodLabel: varchar("period_label", { length: 40 }).notNull(),
    markedAt: timestamp("marked_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_attendance_sessions_section_date").on(table.sectionId, table.sessionDate),
    index("idx_attendance_sessions_college_date").on(table.collegeId, table.sessionDate),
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
    markedByFacultyId: uuid("marked_by_faculty_id")
      .notNull()
      .references(() => facultyProfiles.id, { onDelete: "restrict" }),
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
    correctedByFacultyId: uuid("corrected_by_faculty_id")
      .notNull()
      .references(() => facultyProfiles.id, { onDelete: "restrict" }),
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
