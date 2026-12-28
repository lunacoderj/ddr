import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { userProfiles } from "./access.ts";
import { admissionEnquiries } from "./admissions.ts";
import {
  academicYears,
  classes,
  colleges,
  courses,
  departments,
  sections,
  subjects,
} from "./institution.ts";

export const facultyProfiles = pgTable(
  "faculty_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .unique()
      .references(() => userProfiles.id, { onDelete: "set null" }),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    departmentId: uuid("department_id").references(() => departments.id, {
      onDelete: "set null",
    }),
    employeeCode: varchar("employee_code", { length: 40 }).notNull().unique(),
    fullName: varchar("full_name", { length: 160 }).notNull(),
    designation: varchar("designation", { length: 120 }).notNull(),
    qualification: varchar("qualification", { length: 200 }),
    gender: varchar("gender", { length: 32 }),
    teachingExperienceYears: integer("teaching_experience_years"),
    experienceSummary: text("experience_summary"),
    photoUrl: varchar("photo_url", { length: 500 }),
    isActive: boolean("is_active").notNull().default(true),
    /** Only explicitly approved profiles appear via public API / view. */
    isPublicListed: boolean("is_public_listed").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "chk_faculty_experience_non_neg",
      sql`${table.teachingExperienceYears} IS NULL OR (${table.teachingExperienceYears} >= 0 AND ${table.teachingExperienceYears} <= 80)`,
    ),
    index("idx_faculty_college_public").on(table.collegeId, table.isPublicListed, table.isActive),
  ],
);

export const facultyCourseAssignments = pgTable(
  "faculty_course_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    facultyId: uuid("faculty_id")
      .notNull()
      .references(() => facultyProfiles.id, { onDelete: "restrict" }),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    subjectId: uuid("subject_id").references(() => subjects.id, {
      onDelete: "set null",
    }),
    sectionId: uuid("section_id").references(() => sections.id, {
      onDelete: "set null",
    }),
    academicYearId: uuid("academic_year_id")
      .notNull()
      .references(() => academicYears.id, { onDelete: "restrict" }),
    isActive: boolean("is_active").notNull().default(true),
    assignedAt: timestamp("assigned_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_faculty_course_faculty").on(table.facultyId, table.isActive),
    index("idx_faculty_course_course").on(table.courseId, table.academicYearId),
  ],
);

/**
 * Enforces the approved business rule: only ONE active class teacher may be
 * assigned to a class/section at any time via a partial unique index.
 */
export const classTeacherAssignments = pgTable(
  "class_teacher_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    facultyId: uuid("faculty_id")
      .notNull()
      .references(() => facultyProfiles.id, { onDelete: "restrict" }),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "restrict" }),
    sectionId: uuid("section_id")
      .notNull()
      .references(() => sections.id, { onDelete: "restrict" }),
    academicYearId: uuid("academic_year_id")
      .notNull()
      .references(() => academicYears.id, { onDelete: "restrict" }),
    isActive: boolean("is_active").notNull().default(true),
    assignedFrom: date("assigned_from").notNull().defaultNow(),
    assignedTo: date("assigned_to"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_active_class_teacher_per_section")
      .on(table.sectionId)
      .where(sql`${table.isActive} = true`),
    index("idx_class_teacher_faculty").on(table.facultyId, table.isActive),
  ],
);

export const studentProfiles = pgTable(
  "student_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .unique()
      .references(() => userProfiles.id, { onDelete: "set null" }),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    /** Institution admission number — strictly distinct from internal UUID `id`. */
    admissionNumber: varchar("admission_number", { length: 48 }).notNull().unique(),
    fullName: varchar("full_name", { length: 160 }).notNull(),
    dateOfBirth: date("date_of_birth"),
    gender: varchar("gender", { length: 32 }),
    guardianName: varchar("guardian_name", { length: 160 }),
    status: varchar("status", { length: 32 }).notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_students_college_status").on(table.collegeId, table.status),
  ],
);

export const studentAdmissions = pgTable(
  "student_admissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    studentId: uuid("student_id")
      .notNull()
      .references(() => studentProfiles.id, { onDelete: "restrict" }),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    academicYearId: uuid("academic_year_id")
      .notNull()
      .references(() => academicYears.id, { onDelete: "restrict" }),
    enquiryId: uuid("enquiry_id").references(() => admissionEnquiries.id, {
      onDelete: "set null",
    }),
    admissionNumber: varchar("admission_number", { length: 48 }).notNull().unique(),
    admittedOn: date("admitted_on").notNull(),
    quotaCategory: varchar("quota_category", { length: 64 }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_student_admissions_student").on(table.studentId),
    index("idx_student_admissions_college").on(table.collegeId, table.academicYearId),
  ],
);

export const studentEnrollments = pgTable(
  "student_enrollments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    studentId: uuid("student_id")
      .notNull()
      .references(() => studentProfiles.id, { onDelete: "restrict" }),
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
    academicYearId: uuid("academic_year_id")
      .notNull()
      .references(() => academicYears.id, { onDelete: "restrict" }),
    rollNumber: varchar("roll_number", { length: 32 }),
    status: varchar("status", { length: 32 }).notNull().default("enrolled"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_student_enrollment_year_course").on(
      table.studentId,
      table.academicYearId,
      table.courseId,
    ),
    index("idx_enrollments_section").on(table.sectionId),
  ],
);
