import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { collegeSlugEnum } from "./enums.ts";

export const colleges = pgTable(
  "colleges",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: collegeSlugEnum("slug").notNull().unique(),
    code: varchar("code", { length: 32 }).notNull().unique(),
    name: varchar("name", { length: 160 }).notNull(),
    shortName: varchar("short_name", { length: 64 }).notNull(),
    affiliationText: text("affiliation_text"),
    overview: text("overview"),
    establishedYear: integer("established_year"),
    isPublished: boolean("is_published").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "chk_colleges_established_year",
      sql`${table.establishedYear} IS NULL OR (${table.establishedYear} >= 1900 AND ${table.establishedYear} <= 2100)`,
    ),
  ],
);

export const departments = pgTable(
  "departments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    code: varchar("code", { length: 32 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    description: text("description"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_departments_college_code").on(table.collegeId, table.code),
    index("idx_departments_college").on(table.collegeId),
  ],
);

export const academicPrograms = pgTable(
  "academic_programs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    departmentId: uuid("department_id").references(() => departments.id, {
      onDelete: "set null",
    }),
    code: varchar("code", { length: 40 }).notNull(),
    name: varchar("name", { length: 180 }).notNull(),
    level: varchar("level", { length: 64 }),
    isPublished: boolean("is_published").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_programs_college_code").on(table.collegeId, table.code),
    index("idx_programs_college_published").on(table.collegeId, table.isPublished),
  ],
);

export const courses = pgTable(
  "courses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    programId: uuid("program_id").references(() => academicPrograms.id, {
      onDelete: "set null",
    }),
    departmentId: uuid("department_id").references(() => departments.id, {
      onDelete: "set null",
    }),
    slug: varchar("slug", { length: 120 }).notNull().unique(),
    code: varchar("code", { length: 40 }).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    level: varchar("level", { length: 64 }),
    durationText: varchar("duration_text", { length: 80 }),
    intakeText: varchar("intake_text", { length: 80 }),
    eligibilityText: text("eligibility_text"),
    summary: text("summary"),
    syllabusHighlights: jsonb("syllabus_highlights").$type<string[]>().notNull().default([]),
    isPublished: boolean("is_published").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_courses_college_code").on(table.collegeId, table.code),
    index("idx_courses_college_published").on(table.collegeId, table.isPublished),
  ],
);

export const academicYears = pgTable(
  "academic_years",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    label: varchar("label", { length: 32 }).notNull().unique(),
    startsOn: date("starts_on").notNull(),
    endsOn: date("ends_on").notNull(),
    isCurrent: boolean("is_current").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_academic_years_range", sql`${table.endsOn} > ${table.startsOn}`),
    uniqueIndex("uq_academic_years_single_current")
      .on(table.isCurrent)
      .where(sql`${table.isCurrent} = true`),
  ],
);

export const semesters = pgTable(
  "semesters",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    academicYearId: uuid("academic_year_id")
      .notNull()
      .references(() => academicYears.id, { onDelete: "restrict" }),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    semesterNumber: integer("semester_number").notNull(),
    label: varchar("label", { length: 64 }).notNull(),
    startsOn: date("starts_on"),
    endsOn: date("ends_on"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_semesters_number", sql`${table.semesterNumber} > 0`),
    check(
      "chk_semesters_dates",
      sql`${table.endsOn} IS NULL OR ${table.startsOn} IS NULL OR ${table.endsOn} > ${table.startsOn}`,
    ),
    uniqueIndex("uq_semesters_year_course_num").on(
      table.academicYearId,
      table.courseId,
      table.semesterNumber,
    ),
  ],
);

export const subjects = pgTable(
  "subjects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    semesterNumber: integer("semester_number").notNull(),
    code: varchar("code", { length: 40 }).notNull(),
    title: varchar("title", { length: 180 }).notNull(),
    credits: numeric("credits", { precision: 4, scale: 1 }).notNull().default("0"),
    isElective: boolean("is_elective").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_subjects_semester_number", sql`${table.semesterNumber} > 0`),
    check("chk_subjects_credits", sql`${table.credits} >= 0`),
    uniqueIndex("uq_subjects_course_code").on(table.courseId, table.code),
  ],
);

export const classes = pgTable(
  "classes",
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
      onDelete: "set null",
    }),
    code: varchar("code", { length: 40 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_classes_college_year_code").on(
      table.collegeId,
      table.academicYearId,
      table.code,
    ),
    index("idx_classes_course").on(table.courseId),
  ],
);

export const sections = pgTable(
  "sections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "restrict" }),
    label: varchar("label", { length: 32 }).notNull(),
    capacity: integer("capacity"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_sections_capacity", sql`${table.capacity} IS NULL OR ${table.capacity} > 0`),
    uniqueIndex("uq_sections_class_label").on(table.classId, table.label),
  ],
);

export const syllabusDocuments = pgTable(
  "syllabus_documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    semesterId: uuid("semester_id").references(() => semesters.id, {
      onDelete: "set null",
    }),
    subjectId: uuid("subject_id").references(() => subjects.id, {
      onDelete: "set null",
    }),
    title: varchar("title", { length: 200 }).notNull(),
    storageKey: varchar("storage_key", { length: 500 }).notNull(),
    mimeType: varchar("mime_type", { length: 120 }).notNull(),
    fileSizeBytes: integer("file_size_bytes").notNull().default(0),
    isPublished: boolean("is_published").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_syllabus_file_size", sql`${table.fileSizeBytes} >= 0`),
    index("idx_syllabus_course_published").on(table.courseId, table.isPublished),
  ],
);
