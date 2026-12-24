import { index, jsonb, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { userProfiles } from "./access.ts";
import { userRoleEnum } from "./enums.ts";
import { colleges } from "./institution.ts";

/**
 * Append-only security & auditing tables (UPDATE/DELETE blocked by DB trigger).
 */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    requestId: varchar("request_id", { length: 64 }),
    actorUserId: uuid("actor_user_id").references(() => userProfiles.id, {
      onDelete: "set null",
    }),
    actorRole: userRoleEnum("actor_role"),
    collegeId: uuid("college_id").references(() => colleges.id, {
      onDelete: "set null",
    }),
    action: varchar("action", { length: 120 }).notNull(),
    entityType: varchar("entity_type", { length: 80 }).notNull(),
    entityId: varchar("entity_id", { length: 120 }),
    previousState: jsonb("previous_state").$type<Record<string, unknown> | null>(),
    newState: jsonb("new_state").$type<Record<string, unknown> | null>(),
    ipAddress: varchar("ip_address", { length: 64 }),
    userAgent: varchar("user_agent", { length: 300 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_audit_logs_entity").on(table.entityType, table.entityId),
    index("idx_audit_logs_created").on(table.createdAt),
    index("idx_audit_logs_request").on(table.requestId),
  ],
);

export const userActivityRecords = pgTable(
  "user_activity_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").references(() => userProfiles.id, { onDelete: "set null" }),
    collegeId: uuid("college_id").references(() => colleges.id, { onDelete: "set null" }),
    activityType: varchar("activity_type", { length: 80 }).notNull(),
    requestId: varchar("request_id", { length: 64 }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_user_activity_user").on(table.userId, table.occurredAt),
  ],
);

export const adminActionHistory = pgTable(
  "admin_action_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorUserId: uuid("actor_user_id").references(() => userProfiles.id, {
      onDelete: "set null",
    }),
    targetUserId: uuid("target_user_id").references(() => userProfiles.id, {
      onDelete: "set null",
    }),
    collegeId: uuid("college_id").references(() => colleges.id, {
      onDelete: "set null",
    }),
    actionType: varchar("action_type", { length: 80 }).notNull(),
    reason: text("reason").notNull(),
    requestId: varchar("request_id", { length: 64 }),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    performedAt: timestamp("performed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_admin_actions_target").on(table.targetUserId, table.performedAt),
    index("idx_admin_actions_actor").on(table.actorUserId, table.performedAt),
  ],
);
