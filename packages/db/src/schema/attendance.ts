import {
  boolean,
  date,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { facultyProfiles, studentProfiles } from "./academics.ts";
import { attendanceStatusEnum } from "./enums.ts";
import { classes, colleges, courses, sections, subjects } from "./institution.ts";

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
