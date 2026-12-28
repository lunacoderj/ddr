import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { CollegeSlug, NotificationItem, NotificationListResponse } from "@ddr/contracts";
import type { DdrDatabase } from "../client.ts";
import { colleges, notifications } from "../schema/index.ts";

export interface CreateNotificationInput {
  collegeId?: string | null;
  recipientUserId: string;
  notificationType: string;
  title: string;
  body: string;
  idempotencyKey?: string | null;
  metadata?: Record<string, unknown>;
}

export interface NotificationRepository {
  createIdempotent(input: CreateNotificationInput): Promise<{ created: boolean; id: string | null }>;
  listForUser(userId: string, page?: number, limit?: number): Promise<NotificationListResponse>;
  markRead(userId: string, notificationId: string): Promise<boolean>;
  markAllRead(userId: string): Promise<number>;
}

type DbOrTx = DdrDatabase | Parameters<Parameters<DdrDatabase["transaction"]>[0]>[0];

/**
 * Inserts an in-app notification idempotently inside an existing DB or transaction.
 * Deduplicates strictly on `idempotency_key` via partial unique index from Migration 0009.
 */
export async function insertNotificationIdempotent(
  tx: DbOrTx,
  input: CreateNotificationInput,
): Promise<{ created: boolean; id: string | null }> {
  const now = new Date();
  const metaJson = JSON.stringify(input.metadata ?? {});
  const key = input.idempotencyKey?.trim() || null;

  if (key) {
    const res = await tx.execute<{ id: string }>(sql`
      INSERT INTO public.notifications (
        college_id,
        recipient_user_id,
        title,
        body,
        channel,
        status,
        notification_type,
        idempotency_key,
        metadata,
        sent_at
      )
      VALUES (
        ${input.collegeId ?? null}::uuid,
        ${input.recipientUserId}::uuid,
        ${input.title.slice(0, 180)},
        ${input.body},
        'in_app'::public.notification_channel,
        'delivered'::public.notification_status,
        ${input.notificationType.slice(0, 64)},
        ${key.slice(0, 180)},
        ${metaJson}::jsonb,
        ${now.toISOString()}::timestamptz
      )
      ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL
      DO NOTHING
      RETURNING id
    `);
    const id = res.rows[0]?.id ?? null;
    return { created: id !== null, id };
  }

  const [row] = await tx
    .insert(notifications)
    .values({
      collegeId: input.collegeId ?? null,
      recipientUserId: input.recipientUserId,
      title: input.title.slice(0, 180),
      body: input.body,
      channel: "in_app",
      status: "delivered",
      notificationType: input.notificationType.slice(0, 64),
      idempotencyKey: null,
      metadata: input.metadata ?? {},
      sentAt: now,
    })
    .returning({ id: notifications.id });

  return { created: true, id: row?.id ?? null };
}

export function createDrizzleNotificationRepository(rawDb: unknown): NotificationRepository {
  const db = rawDb as DdrDatabase;

  return {
    async createIdempotent(input) {
      return insertNotificationIdempotent(db, input);
    },

    async listForUser(userId, page = 1, limit = 25): Promise<NotificationListResponse> {
      const safePage = Math.max(1, Math.floor(page));
      const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)));
      const offset = (safePage - 1) * safeLimit;

      const countRes = await db.execute<{ total: number; unread: number }>(sql`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE read_at IS NULL)::int AS unread
        FROM public.notifications
        WHERE recipient_user_id = ${userId}::uuid
      `);
      const total = Number(countRes.rows[0]?.total ?? 0);
      const unreadCount = Number(countRes.rows[0]?.unread ?? 0);

      const rows = await db
        .select({
          id: notifications.id,
          collegeSlug: colleges.slug,
          notificationType: notifications.notificationType,
          title: notifications.title,
          body: notifications.body,
          metadata: notifications.metadata,
          readAt: notifications.readAt,
          createdAt: notifications.createdAt,
        })
        .from(notifications)
        .leftJoin(colleges, eq(notifications.collegeId, colleges.id))
        .where(eq(notifications.recipientUserId, userId))
        .orderBy(desc(notifications.createdAt))
        .limit(safeLimit)
        .offset(offset);

      const items: NotificationItem[] = rows.map((r) => ({
        id: r.id,
        collegeSlug: (r.collegeSlug as CollegeSlug | null) ?? null,
        notificationType: r.notificationType,
        title: r.title,
        body: r.body,
        metadata: (r.metadata && typeof r.metadata === "object" ? r.metadata : {}) as Record<
          string,
          unknown
        >,
        isRead: r.readAt !== null,
        readAtIso: r.readAt ? r.readAt.toISOString() : null,
        createdAtIso: r.createdAt.toISOString(),
      }));

      return {
        items,
        unreadCount,
        total,
        page: safePage,
        limit: safeLimit,
        hasMore: offset + items.length < total,
      };
    },

    async markRead(userId, notificationId) {
      const updated = await db
        .update(notifications)
        .set({ readAt: new Date() })
        .where(
          and(
            eq(notifications.id, notificationId),
            eq(notifications.recipientUserId, userId),
            isNull(notifications.readAt),
          ),
        )
        .returning({ id: notifications.id });
      if (updated.length > 0) return true;
      // Check if it already exists and belongs to the user (idempotent mark-read)
      const [existing] = await db
        .select({ id: notifications.id })
        .from(notifications)
        .where(and(eq(notifications.id, notificationId), eq(notifications.recipientUserId, userId)))
        .limit(1);
      return Boolean(existing);
    },

    async markAllRead(userId) {
      const updated = await db
        .update(notifications)
        .set({ readAt: new Date() })
        .where(and(eq(notifications.recipientUserId, userId), isNull(notifications.readAt)))
        .returning({ id: notifications.id });
      return updated.length;
    },
  };
}
