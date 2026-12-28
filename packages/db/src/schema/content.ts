import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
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
import { notificationChannelEnum, notificationStatusEnum } from "./enums.ts";
import { colleges } from "./institution.ts";

export const mediaDocuments = pgTable(
  "media_documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    collegeId: uuid("college_id").references(() => colleges.id, { onDelete: "set null" }),
    title: varchar("title", { length: 200 }).notNull(),
    storageProvider: varchar("storage_provider", { length: 24 }).notNull().default("local"),
    storageKey: varchar("storage_key", { length: 500 }).notNull().unique(),
    publicUrl: varchar("public_url", { length: 600 }),
    mimeType: varchar("mime_type", { length: 120 }).notNull(),
    sizeBytes: integer("size_bytes").notNull().default(0),
    isPublic: boolean("is_public").notNull().default(false),
    uploadedByUserId: uuid("uploaded_by_user_id").references(() => userProfiles.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_media_size_non_neg", sql`${table.sizeBytes} >= 0`),
    check("chk_media_provider", sql`${table.storageProvider} IN ('local', 'r2')`),
  ],
);

export const notices = pgTable(
  "notices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    collegeId: uuid("college_id").references(() => colleges.id, { onDelete: "set null" }),
    title: varchar("title", { length: 220 }).notNull(),
    category: varchar("category", { length: 64 }).notNull(),
    summary: text("summary").notNull(),
    body: text("body"),
    attachmentDocumentId: uuid("attachment_document_id").references(() => mediaDocuments.id, {
      onDelete: "set null",
    }),
    attachmentUrl: varchar("attachment_url", { length: 600 }),
    isPublished: boolean("is_published").notNull().default(false),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdByUserId: uuid("created_by_user_id").references(() => userProfiles.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_notices_published_date").on(table.isPublished, table.publishedAt),
    index("idx_notices_college").on(table.collegeId, table.isPublished),
  ],
);

export const events = pgTable(
  "events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    collegeId: uuid("college_id").references(() => colleges.id, { onDelete: "set null" }),
    title: varchar("title", { length: 220 }).notNull(),
    summary: text("summary").notNull(),
    body: text("body"),
    eventDate: date("event_date"),
    location: varchar("location", { length: 180 }),
    imageDocumentId: uuid("image_document_id").references(() => mediaDocuments.id, {
      onDelete: "set null",
    }),
    imageUrl: varchar("image_url", { length: 600 }),
    isPublished: boolean("is_published").notNull().default(false),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_events_published_date").on(table.isPublished, table.eventDate),
  ],
);

export const achievements = pgTable(
  "achievements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    collegeId: uuid("college_id").references(() => colleges.id, { onDelete: "set null" }),
    title: varchar("title", { length: 220 }).notNull(),
    summary: text("summary").notNull(),
    achievedOn: date("achieved_on"),
    imageDocumentId: uuid("image_document_id").references(() => mediaDocuments.id, {
      onDelete: "set null",
    }),
    imageUrl: varchar("image_url", { length: 600 }),
    isPublished: boolean("is_published").notNull().default(false),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_achievements_published_date").on(table.isPublished, table.achievedOn),
  ],
);

export const galleryItems = pgTable(
  "gallery_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    collegeId: uuid("college_id").references(() => colleges.id, { onDelete: "set null" }),
    title: varchar("title", { length: 180 }).notNull(),
    altText: varchar("alt_text", { length: 240 }).notNull(),
    documentId: uuid("document_id").references(() => mediaDocuments.id, {
      onDelete: "set null",
    }),
    imageUrl: varchar("image_url", { length: 600 }).notNull(),
    capturedOn: date("captured_on"),
    sortOrder: integer("sort_order").notNull().default(0),
    isPublished: boolean("is_published").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_gallery_published_order").on(table.isPublished, table.sortOrder),
  ],
);

export const facilities = pgTable(
  "facilities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    collegeId: uuid("college_id").references(() => colleges.id, { onDelete: "set null" }),
    title: varchar("title", { length: 180 }).notNull(),
    category: varchar("category", { length: 80 }).notNull(),
    description: text("description"),
    documentId: uuid("document_id").references(() => mediaDocuments.id, {
      onDelete: "set null",
    }),
    imageUrl: varchar("image_url", { length: 600 }),
    isPublished: boolean("is_published").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_facilities_published").on(table.isPublished, table.collegeId),
  ],
);

export const websitePages = pgTable("website_pages", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: varchar("slug", { length: 120 }).notNull().unique(),
  collegeId: uuid("college_id").references(() => colleges.id, { onDelete: "set null" }),
  title: varchar("title", { length: 200 }).notNull(),
  summary: text("summary"),
  bodyMarkdown: text("body_markdown"),
  isPublished: boolean("is_published").notNull().default(false),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    collegeId: uuid("college_id").references(() => colleges.id, { onDelete: "set null" }),
    recipientUserId: uuid("recipient_user_id").references(() => userProfiles.id, {
      onDelete: "set null",
    }),
    title: varchar("title", { length: 180 }).notNull(),
    body: text("body").notNull(),
    channel: notificationChannelEnum("channel").notNull().default("in_app"),
    status: notificationStatusEnum("status").notNull().default("queued"),
    notificationType: varchar("notification_type", { length: 64 }).notNull().default("general"),
    idempotencyKey: varchar("idempotency_key", { length: 180 }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    readAt: timestamp("read_at", { withTimezone: true }),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_notifications_idempotency_key")
      .on(table.idempotencyKey)
      .where(sql`${table.idempotencyKey} IS NOT NULL`),
    index("idx_notifications_recipient_status").on(table.recipientUserId, table.status),
    index("idx_notifications_recipient_unread")
      .on(table.recipientUserId, table.createdAt)
      .where(sql`${table.readAt} IS NULL`),
  ],
);

export const notificationDeliveryLogs = pgTable(
  "notification_delivery_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    notificationId: uuid("notification_id")
      .notNull()
      .references(() => notifications.id, { onDelete: "restrict" }),
    channel: notificationChannelEnum("channel").notNull(),
    provider: varchar("provider", { length: 48 }).notNull(),
    status: notificationStatusEnum("status").notNull(),
    providerMessageId: varchar("provider_message_id", { length: 128 }),
    errorMessage: text("error_message"),
    attemptedAt: timestamp("attempted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_notif_delivery_notif").on(table.notificationId, table.attemptedAt),
  ],
);
