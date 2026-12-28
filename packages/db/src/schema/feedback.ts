import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { userProfiles } from "./access.ts";
import { studentProfiles } from "./academics.ts";
import {
  feedbackCategoryEnum,
  feedbackPriorityEnum,
  feedbackStatusEnum,
  userRoleEnum,
} from "./enums.ts";
import { paymentRecords } from "./finance.ts";
import { colleges } from "./institution.ts";

/**
 * Feedback & Support System (Stage 13) + Mandatory First Fee Payment Feedback (Stage 14).
 * Conversation messages and payment feedback are append-only via DB triggers.
 */
export const feedbackTickets = pgTable(
  "feedback_tickets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ticketNumber: varchar("ticket_number", { length: 40 }).notNull().unique(),
    userId: uuid("user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "restrict" }),
    usernameSnapshot: varchar("username_snapshot", { length: 64 }),
    userRole: userRoleEnum("user_role").notNull(),
    collegeId: uuid("college_id").references(() => colleges.id, { onDelete: "restrict" }),
    category: feedbackCategoryEnum("category").notNull(),
    subject: varchar("subject", { length: 200 }).notNull(),
    description: text("description").notNull(),
    status: feedbackStatusEnum("status").notNull().default("open"),
    priority: feedbackPriorityEnum("priority").notNull().default("normal"),
    assignedToUserId: uuid("assigned_to_user_id").references(() => userProfiles.id, {
      onDelete: "set null",
    }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_feedback_submitter_role", sql`${table.userRole}::text IN ('student', 'attendant', 'faculty')`),
    index("idx_feedback_tickets_user_created").on(table.userId, table.createdAt),
    index("idx_feedback_tickets_status_created").on(table.status, table.createdAt),
    index("idx_feedback_tickets_college_status").on(table.collegeId, table.status),
  ],
);

export const feedbackMessages = pgTable(
  "feedback_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => feedbackTickets.id, { onDelete: "restrict" }),
    senderUserId: uuid("sender_user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "restrict" }),
    senderRole: userRoleEnum("sender_role").notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_feedback_msg_body_non_empty", sql`length(trim(${table.body})) > 0`),
    index("idx_feedback_messages_ticket_created").on(table.ticketId, table.createdAt),
  ],
);

export const feedbackAttachments = pgTable(
  "feedback_attachments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => feedbackTickets.id, { onDelete: "restrict" }),
    messageId: uuid("message_id").references(() => feedbackMessages.id, { onDelete: "restrict" }),
    uploadedByUserId: uuid("uploaded_by_user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "restrict" }),
    storageKey: varchar("storage_key", { length: 500 }).notNull().unique(),
    originalFilename: varchar("original_filename", { length: 255 }).notNull(),
    mimeType: varchar("mime_type", { length: 120 }).notNull(),
    fileSizeBytes: integer("file_size_bytes").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "chk_feedback_att_size_bounds",
      sql`${table.fileSizeBytes} > 0 AND ${table.fileSizeBytes} <= 5242880`,
    ),
    index("idx_feedback_attachments_ticket").on(table.ticketId),
  ],
);

export const paymentExperienceFeedback = pgTable(
  "payment_experience_feedback",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    studentId: uuid("student_id")
      .notNull()
      .unique()
      .references(() => studentProfiles.id, { onDelete: "restrict" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "restrict" }),
    paymentId: uuid("payment_id")
      .notNull()
      .unique()
      .references(() => paymentRecords.id, { onDelete: "restrict" }),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    rating: integer("rating").notNull(),
    wasEasy: boolean("was_easy").notNull(),
    wasFast: boolean("was_fast").notNull(),
    instructionsClear: boolean("instructions_clear").notNull(),
    hadProblems: boolean("had_problems").notNull(),
    comments: text("comments"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_pay_feedback_rating_bounds", sql`${table.rating} >= 1 AND ${table.rating} <= 5`),
    index("idx_pay_feedback_college_submitted").on(table.collegeId, table.submittedAt),
  ],
);
