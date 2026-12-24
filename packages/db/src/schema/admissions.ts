import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { userProfiles } from "./access.ts";
import { enquirySourceEnum, enquiryStatusEnum } from "./enums.ts";
import { colleges, courses } from "./institution.ts";

export const admissionEnquiries = pgTable(
  "admission_enquiries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    referenceCode: varchar("reference_code", { length: 40 }).notNull().unique(),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    preferredCourseId: uuid("preferred_course_id").references(() => courses.id, {
      onDelete: "set null",
    }),
    preferredCourseText: varchar("preferred_course_text", { length: 120 }),
    applicantName: varchar("applicant_name", { length: 120 }).notNull(),
    mobileNumber: varchar("mobile_number", { length: 20 }).notNull(),
    email: varchar("email", { length: 160 }),
    qualification: varchar("qualification", { length: 120 }),
    message: text("message"),
    consentAccepted: boolean("consent_accepted").notNull(),
    consentAcceptedAt: timestamp("consent_accepted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    status: enquiryStatusEnum("status").notNull().default("new"),
    followUpNotes: text("follow_up_notes"),
    followUpDueAt: timestamp("follow_up_due_at", { withTimezone: true }),
    assignedToUserId: uuid("assigned_to_user_id").references(() => userProfiles.id, {
      onDelete: "set null",
    }),
    source: enquirySourceEnum("source").notNull().default("api"),
    requestId: varchar("request_id", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_enquiry_consent_true", sql`${table.consentAccepted} = true`),
    index("idx_enquiries_college_status").on(table.collegeId, table.status),
    index("idx_enquiries_created_at").on(table.createdAt),
  ],
);
