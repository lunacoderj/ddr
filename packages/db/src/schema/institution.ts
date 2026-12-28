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
    shortDescription: text("short_description"),
    collegeType: varchar("college_type", { length: 80 }),
    address: text("address"),
    city: varchar("city", { length: 100 }),
    district: varchar("district", { length: 100 }),
    state: varchar("state", { length: 100 }),
    pincode: varchar("pincode", { length: 16 }),
    contactNumber: varchar("contact_number", { length: 32 }),
    email: varchar("email", { length: 160 }),
    website: varchar("website", { length: 300 }),
    principalName: varchar("principal_name", { length: 160 }),
    logoUrl: varchar("logo_url", { length: 600 }),
    coverImageUrl: varchar("cover_image_url", { length: 600 }),
    status: varchar("status", { length: 24 }).notNull().default("published"),
    displayOrder: integer("display_order").notNull().default(0),
    associatedHospitalName: varchar("associated_hospital_name", { length: 200 }),
    associatedHospitalDescription: text("associated_hospital_description"),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    isPublished: boolean("is_published").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "chk_colleges_established_year",
      sql`${table.establishedYear} IS NULL OR (${table.establishedYear} >= 1900 AND ${table.establishedYear} <= 2100)`,
    ),
    check("chk_colleges_status", sql`${table.status} IN ('draft', 'published', 'inactive')`),
    index("idx_colleges_status_order").on(table.status, table.displayOrder),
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
    shortName: varchar("short_name", { length: 80 }),
    courseCategory: varchar("course_category", { length: 80 }),
    overview: text("overview"),
    admissionInformation: text("admission_information"),
    durationValue: integer("duration_value"),
    durationUnit: varchar("duration_unit", { length: 32 }),
    totalAcademicYears: integer("total_academic_years"),
    totalSemesters: integer("total_semesters"),
    internshipDuration: varchar("internship_duration", { length: 120 }),
    internshipDescription: text("internship_description"),
    careerOpportunities: text("career_opportunities"),
    trainingOverview: text("training_overview"),
    syllabusDocumentUrl: varchar("syllabus_document_url", { length: 600 }),
    courseCoverImageUrl: varchar("course_cover_image_url", { length: 600 }),
    status: varchar("status", { length: 24 }).notNull().default("draft"),
    verificationStatus: varchar("verification_status", { length: 24 }).notNull().default("pending"),
    displayOrder: integer("display_order").notNull().default(0),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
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
    courseAcademicYearId: uuid("course_academic_year_id").references(
      () => courseAcademicYears.id,
      { onDelete: "set null" },
    ),
    curriculumSemesterId: uuid("curriculum_semester_id").references(
      () => courseCurriculumSemesters.id,
      { onDelete: "set null" },
    ),
    description: text("description"),
    subjectType: varchar("subject_type", { length: 32 }).notNull().default("Theory"),
    theoryHours: integer("theory_hours"),
    practicalHours: integer("practical_hours"),
    clinicalHours: integer("clinical_hours"),
    syllabusUrl: varchar("syllabus_url", { length: 600 }),
    status: varchar("status", { length: 24 }).notNull().default("published"),
    displayOrder: integer("display_order").notNull().default(0),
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

// ============================================================================
// Migration 0010 — Dynamic Academic Management Tables
// ============================================================================

export const collegeImages = pgTable(
  "college_images",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    storageKey: varchar("storage_key", { length: 500 }),
    imageUrl: varchar("image_url", { length: 600 }).notNull(),
    imageTitle: varchar("image_title", { length: 200 }).notNull(),
    imageDescription: text("image_description"),
    imageCategory: varchar("image_category", { length: 40 }).notNull().default("other"),
    altText: varchar("alt_text", { length: 240 }),
    mimeType: varchar("mime_type", { length: 120 }),
    fileSizeBytes: integer("file_size_bytes"),
    displayOrder: integer("display_order").notNull().default(0),
    isFeatured: boolean("is_featured").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_college_images_college_order").on(table.collegeId, table.displayOrder),
  ],
);

export const courseImages = pgTable(
  "course_images",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    storageKey: varchar("storage_key", { length: 500 }),
    imageUrl: varchar("image_url", { length: 600 }).notNull(),
    imageTitle: varchar("image_title", { length: 200 }).notNull(),
    imageDescription: text("image_description"),
    imageCategory: varchar("image_category", { length: 40 }).notNull().default("other"),
    altText: varchar("alt_text", { length: 240 }),
    mimeType: varchar("mime_type", { length: 120 }),
    fileSizeBytes: integer("file_size_bytes"),
    displayOrder: integer("display_order").notNull().default(0),
    isFeatured: boolean("is_featured").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_course_images_course_order").on(table.courseId, table.displayOrder),
  ],
);

export const courseAcademicYears = pgTable(
  "course_academic_years",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    yearNumber: integer("year_number").notNull(),
    yearTitle: varchar("year_title", { length: 120 }).notNull(),
    description: text("description"),
    duration: varchar("duration", { length: 80 }),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_course_academic_years_course_num").on(table.courseId, table.yearNumber),
    index("idx_course_academic_years_order").on(table.courseId, table.displayOrder),
  ],
);

export const courseCurriculumSemesters = pgTable(
  "course_curriculum_semesters",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    academicYearId: uuid("academic_year_id")
      .notNull()
      .references(() => courseAcademicYears.id, { onDelete: "restrict" }),
    semesterNumber: integer("semester_number").notNull(),
    semesterName: varchar("semester_name", { length: 120 }).notNull(),
    description: text("description"),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_course_curr_sem_year_num").on(table.academicYearId, table.semesterNumber),
    index("idx_course_curr_sem_course").on(table.courseId, table.displayOrder),
  ],
);

export const courseTraining = pgTable(
  "course_training",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    courseAcademicYearId: uuid("course_academic_year_id").references(
      () => courseAcademicYears.id,
      { onDelete: "set null" },
    ),
    trainingTitle: varchar("training_title", { length: 200 }).notNull(),
    trainingType: varchar("training_type", { length: 48 }).notNull(),
    trainingDescription: text("training_description"),
    learningObjectives: text("learning_objectives"),
    trainingLocation: varchar("training_location", { length: 200 }),
    duration: varchar("duration", { length: 80 }),
    assessmentMethod: text("assessment_method"),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_course_training_course_order").on(table.courseId, table.displayOrder),
  ],
);

export const subjectResources = pgTable(
  "subject_resources",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "restrict" }),
    resourceTitle: varchar("resource_title", { length: 200 }).notNull(),
    resourceDescription: text("resource_description"),
    resourceType: varchar("resource_type", { length: 32 }).notNull(),
    storageKey: varchar("storage_key", { length: 500 }),
    resourceUrl: varchar("resource_url", { length: 600 }),
    mimeType: varchar("mime_type", { length: 120 }),
    fileSizeBytes: integer("file_size_bytes"),
    isPublished: boolean("is_published").notNull().default(false),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_subject_resources_subject_order").on(table.subjectId, table.displayOrder),
  ],
);
