import { and, asc, desc, eq, sql } from "drizzle-orm";
import {
  FEEDBACK_CATEGORY_LABELS,
  type AdminUpdateFeedbackStatusInput,
  type AuthSessionUser,
  type CollegeSlug,
  type CreateFeedbackTicketInput,
  type FeedbackCategory,
  type FeedbackDashboardStats,
  type FeedbackListQuery,
  type FeedbackPriority,
  type FeedbackStatus,
  type FeedbackTicketDetail,
  type FeedbackTicketSummary,
  type PaymentFeedbackRequirement,
  type PaymentFeedbackSummary,
  type SubmitPaymentFeedbackInput,
  type UserRole,
} from "@ddr/contracts";
import type { DdrDatabase } from "../client.ts";
import {
  adminActionHistory,
  auditLogs,
  colleges,
  feedbackAttachments,
  feedbackMessages,
  feedbackTickets,
  paymentExperienceFeedback,
  paymentRecords,
  receipts,
  userProfiles,
} from "../schema/index.ts";
import type { RequestMeta } from "./auth-repository.ts";
import type { PaginatedResult } from "./public-repository.ts";

export class FeedbackDomainError extends Error {
  readonly code: "NOT_FOUND" | "CONFLICT" | "FORBIDDEN" | "VALIDATION_ERROR";

  constructor(code: FeedbackDomainError["code"], message: string) {
    super(message);
    this.name = "FeedbackDomainError";
    this.code = code;
  }
}

export interface FeedbackRepository {
  // Student / Faculty own tickets
  createTicket(
    input: CreateFeedbackTicketInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<FeedbackTicketDetail>;
  listMyTickets(userId: string, page: number, limit: number): Promise<PaginatedResult<FeedbackTicketSummary>>;
  getTicketDetailForActor(ticketId: string, actor: AuthSessionUser): Promise<FeedbackTicketDetail>;
  addReply(
    ticketId: string,
    body: string,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<FeedbackTicketDetail>;
  recordAttachment(input: {
    ticketId: string;
    messageId?: string | null;
    actor: AuthSessionUser;
    storageKey: string;
    originalFilename: string;
    mimeType: string;
    fileSizeBytes: number;
    meta: RequestMeta;
  }): Promise<{ id: string; storageKey: string; originalFilename: string; mimeType: string; fileSizeBytes: number }>;
  getAttachmentForActor(
    attachmentId: string,
    actor: AuthSessionUser,
  ): Promise<{ id: string; ticketId: string; storageKey: string; originalFilename: string; mimeType: string; fileSizeBytes: number }>;

  // Super Admin oversight
  getDashboardStats(): Promise<FeedbackDashboardStats>;
  listAllTickets(query: FeedbackListQuery): Promise<PaginatedResult<FeedbackTicketSummary>>;
  updateTicketStatusOrPriority(
    ticketId: string,
    input: AdminUpdateFeedbackStatusInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<FeedbackTicketDetail>;

  // Stage 14: Mandatory first successful fee payment feedback
  getPaymentFeedbackRequirement(actor: AuthSessionUser): Promise<PaymentFeedbackRequirement>;
  submitPaymentFeedback(
    input: SubmitPaymentFeedbackInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ id: string; paymentId: string; submittedAtIso: string }>;
  getPaymentFeedbackSummary(): Promise<PaymentFeedbackSummary>;
}

function generateTicketNumber(): string {
  const d = new Date();
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  const rand = crypto.randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase();
  return `DDR-TKT-${y}${m}${day}-${rand}`;
}

export function createDrizzleFeedbackRepository(rawDb: unknown): FeedbackRepository {
  const db = rawDb as DdrDatabase;

  async function loadDetail(ticketId: string): Promise<FeedbackTicketDetail> {
    const res = await db.execute<{
      id: string;
      ticket_number: string;
      user_id: string;
      user_name: string;
      username_snapshot: string | null;
      user_role: UserRole;
      college_slug: CollegeSlug | null;
      college_name: string | null;
      category: FeedbackCategory;
      subject: string;
      description: string;
      status: FeedbackStatus;
      priority: FeedbackPriority;
      resolved_at: string | Date | null;
      closed_at: string | Date | null;
      created_at: string | Date;
      updated_at: string | Date;
    }>(sql`
      SELECT
        t.id, t.ticket_number, t.user_id, up.full_name AS user_name, t.username_snapshot,
        t.user_role, c.slug AS college_slug, c.name AS college_name,
        t.category, t.subject, t.description, t.status, t.priority,
        t.resolved_at, t.closed_at, t.created_at, t.updated_at
      FROM public.feedback_tickets t
      INNER JOIN public.user_profiles up ON up.id = t.user_id
      LEFT JOIN public.colleges c ON c.id = t.college_id
      WHERE t.id = ${ticketId}::uuid
      LIMIT 1
    `);

    const r = res.rows[0];
    if (!r) throw new FeedbackDomainError("NOT_FOUND", "Support ticket not found.");

    const [msgRes, attRows] = await Promise.all([
      db.execute<{
        id: string;
        sender_user_id: string;
        sender_name: string | null;
        sender_role: UserRole;
        body: string;
        created_at: string | Date;
      }>(sql`
        SELECT m.id, m.sender_user_id, up.full_name AS sender_name, m.sender_role, m.body, m.created_at
        FROM public.feedback_messages m
        LEFT JOIN public.user_profiles up ON up.id = m.sender_user_id
        WHERE m.ticket_id = ${ticketId}::uuid
        ORDER BY m.created_at ASC
      `),
      db
        .select({
          id: feedbackAttachments.id,
          originalFilename: feedbackAttachments.originalFilename,
          mimeType: feedbackAttachments.mimeType,
          fileSizeBytes: feedbackAttachments.fileSizeBytes,
          createdAt: feedbackAttachments.createdAt,
        })
        .from(feedbackAttachments)
        .where(eq(feedbackAttachments.ticketId, ticketId))
        .orderBy(asc(feedbackAttachments.createdAt)),
    ]);

    return {
      id: r.id,
      ticketNumber: r.ticket_number,
      userId: r.user_id,
      userName: r.user_name,
      username: r.username_snapshot,
      userRole: r.user_role,
      collegeSlug: r.college_slug,
      collegeName: r.college_name,
      category: r.category,
      subject: r.subject,
      description: r.description,
      status: r.status,
      priority: r.priority,
      messagesCount: msgRes.rows.length,
      resolvedAtIso: r.resolved_at ? new Date(r.resolved_at).toISOString() : null,
      closedAtIso: r.closed_at ? new Date(r.closed_at).toISOString() : null,
      createdAtIso: new Date(r.created_at).toISOString(),
      updatedAtIso: new Date(r.updated_at).toISOString(),
      messages: msgRes.rows.map((m) => ({
        id: m.id,
        senderUserId: m.sender_user_id,
        senderName: m.sender_name,
        senderRole: m.sender_role,
        body: m.body,
        createdAtIso: new Date(m.created_at).toISOString(),
      })),
      attachments: attRows.map((a) => ({
        id: a.id,
        originalFilename: a.originalFilename,
        mimeType: a.mimeType,
        fileSizeBytes: a.fileSizeBytes,
        createdAtIso: a.createdAt.toISOString(),
      })),
    };
  }

  return {
    async createTicket(input, actor, meta) {
      const role: UserRole = actor.roles.includes("student")
        ? "student"
        : actor.roles.includes("attendant")
          ? "attendant"
          : (() => {
              throw new FeedbackDomainError(
                "FORBIDDEN",
                "Only students and attendants may submit support tickets.",
              );
            })();

      const [profile] = await db
        .select({ username: userProfiles.username })
        .from(userProfiles)
        .where(eq(userProfiles.id, actor.userId))
        .limit(1);

      const primaryCollegeSlug = actor.collegeSlugs[0] ?? null;
      let collegeId: string | null = null;
      if (primaryCollegeSlug) {
        const [c] = await db
          .select({ id: colleges.id })
          .from(colleges)
          .where(eq(colleges.slug, primaryCollegeSlug))
          .limit(1);
        collegeId = c?.id ?? null;
      }

      const ticketId = await db.transaction(async (tx) => {
        const [created] = await tx
          .insert(feedbackTickets)
          .values({
            ticketNumber: generateTicketNumber(),
            userId: actor.userId,
            usernameSnapshot: profile?.username ?? null,
            userRole: role,
            collegeId,
            category: input.category,
            subject: input.subject,
            description: input.description,
            status: "open",
            priority: input.priority ?? "normal",
          })
          .returning({ id: feedbackTickets.id, ticketNumber: feedbackTickets.ticketNumber });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: role,
          collegeId,
          action: "feedback.ticket.created",
          entityType: "feedback_tickets",
          entityId: created!.id,
          newState: { ticketNumber: created!.ticketNumber, category: input.category, status: "open" },
          ipAddress: meta.ipAddress ?? null,
        });

        return created!.id;
      });

      return loadDetail(ticketId);
    },

    async listMyTickets(userId, page, limit) {
      const safePage = Math.max(1, page);
      const safeLimit = Math.min(100, Math.max(1, limit));
      const offset = (safePage - 1) * safeLimit;

      const countRes = await db.execute<{ total: number }>(
        sql`SELECT count(*)::int AS total FROM public.feedback_tickets WHERE user_id = ${userId}::uuid`,
      );
      const total = Number(countRes.rows[0]?.total ?? 0);

      const res = await db.execute<{
        id: string;
        ticket_number: string;
        user_id: string;
        user_name: string;
        username_snapshot: string | null;
        user_role: UserRole;
        college_slug: CollegeSlug | null;
        college_name: string | null;
        category: FeedbackCategory;
        subject: string;
        status: FeedbackStatus;
        priority: FeedbackPriority;
        messages_count: number;
        created_at: string | Date;
        updated_at: string | Date;
      }>(sql`
        SELECT
          t.id, t.ticket_number, t.user_id, up.full_name AS user_name, t.username_snapshot,
          t.user_role, c.slug AS college_slug, c.name AS college_name,
          t.category, t.subject, t.status, t.priority,
          (SELECT count(*)::int FROM public.feedback_messages m WHERE m.ticket_id = t.id) AS messages_count,
          t.created_at, t.updated_at
        FROM public.feedback_tickets t
        INNER JOIN public.user_profiles up ON up.id = t.user_id
        LEFT JOIN public.colleges c ON c.id = t.college_id
        WHERE t.user_id = ${userId}::uuid
        ORDER BY t.updated_at DESC
        LIMIT ${safeLimit} OFFSET ${offset}
      `);

      const items: FeedbackTicketSummary[] = res.rows.map((r) => ({
        id: r.id,
        ticketNumber: r.ticket_number,
        userId: r.user_id,
        userName: r.user_name,
        username: r.username_snapshot,
        userRole: r.user_role,
        collegeSlug: r.college_slug,
        collegeName: r.college_name,
        category: r.category,
        subject: r.subject,
        status: r.status,
        priority: r.priority,
        messagesCount: Number(r.messages_count ?? 0),
        createdAtIso: new Date(r.created_at).toISOString(),
        updatedAtIso: new Date(r.updated_at).toISOString(),
      }));

      return { items, total, page: safePage, limit: safeLimit, hasMore: offset + items.length < total };
    },

    async getTicketDetailForActor(ticketId, actor) {
      const detail = await loadDetail(ticketId);
      const isSuperAdmin = actor.roles.includes("super_admin");
      if (!isSuperAdmin && detail.userId !== actor.userId) {
        throw new FeedbackDomainError("FORBIDDEN", "You may only view your own support tickets.");
      }
      return detail;
    },

    async addReply(ticketId, body, actor, meta) {
      const isSuperAdmin = actor.roles.includes("super_admin");
      const [ticket] = await db
        .select({
          id: feedbackTickets.id,
          userId: feedbackTickets.userId,
          collegeId: feedbackTickets.collegeId,
          status: feedbackTickets.status,
        })
        .from(feedbackTickets)
        .where(eq(feedbackTickets.id, ticketId))
        .limit(1);

      if (!ticket) throw new FeedbackDomainError("NOT_FOUND", "Support ticket not found.");
      if (!isSuperAdmin && ticket.userId !== actor.userId) {
        throw new FeedbackDomainError("FORBIDDEN", "You may only reply to your own support tickets.");
      }
      if (!isSuperAdmin && ticket.status === "closed") {
        throw new FeedbackDomainError("CONFLICT", "Closed tickets cannot receive new user replies.");
      }

      await db.transaction(async (tx) => {
        await tx.insert(feedbackMessages).values({
          ticketId,
          senderUserId: actor.userId,
          senderRole: isSuperAdmin ? "super_admin" : actor.primaryRole,
          body,
        });

        const nextStatus: FeedbackStatus | undefined = isSuperAdmin
          ? ticket.status === "open"
            ? "in_progress"
            : undefined
          : ticket.status === "waiting_for_user"
            ? "in_progress"
            : undefined;

        await tx
          .update(feedbackTickets)
          .set({ ...(nextStatus ? { status: nextStatus } : {}), updatedAt: new Date() })
          .where(eq(feedbackTickets.id, ticketId));

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: isSuperAdmin ? "super_admin" : actor.primaryRole,
          collegeId: ticket.collegeId,
          action: isSuperAdmin ? "feedback.admin_replied" : "feedback.user_replied",
          entityType: "feedback_tickets",
          entityId: ticketId,
          newState: { nextStatus: nextStatus ?? ticket.status },
          ipAddress: meta.ipAddress ?? null,
        });
      });

      return loadDetail(ticketId);
    },

    async recordAttachment(input) {
      const isSuperAdmin = input.actor.roles.includes("super_admin");
      const [ticket] = await db
        .select({ id: feedbackTickets.id, userId: feedbackTickets.userId, collegeId: feedbackTickets.collegeId })
        .from(feedbackTickets)
        .where(eq(feedbackTickets.id, input.ticketId))
        .limit(1);
      if (!ticket) throw new FeedbackDomainError("NOT_FOUND", "Support ticket not found.");
      if (!isSuperAdmin && ticket.userId !== input.actor.userId) {
        throw new FeedbackDomainError("FORBIDDEN", "You may only attach files to your own tickets.");
      }

      const [att] = await db
        .insert(feedbackAttachments)
        .values({
          ticketId: input.ticketId,
          messageId: input.messageId ?? null,
          uploadedByUserId: input.actor.userId,
          storageKey: input.storageKey,
          originalFilename: input.originalFilename,
          mimeType: input.mimeType,
          fileSizeBytes: input.fileSizeBytes,
        })
        .returning();

      await db.insert(auditLogs).values({
        requestId: input.meta.requestId,
        actorUserId: input.actor.userId,
        actorRole: input.actor.primaryRole,
        collegeId: ticket.collegeId,
        action: "feedback.attachment_uploaded",
        entityType: "feedback_attachments",
        entityId: att!.id,
        newState: { ticketId: input.ticketId, fileSizeBytes: input.fileSizeBytes, mimeType: input.mimeType },
        ipAddress: input.meta.ipAddress ?? null,
      });

      return {
        id: att!.id,
        storageKey: att!.storageKey,
        originalFilename: att!.originalFilename,
        mimeType: att!.mimeType,
        fileSizeBytes: att!.fileSizeBytes,
      };
    },

    async getAttachmentForActor(attachmentId, actor) {
      const res = await db.execute<{
        id: string;
        ticket_id: string;
        user_id: string;
        storage_key: string;
        original_filename: string;
        mime_type: string;
        file_size_bytes: number;
      }>(sql`
        SELECT a.id, a.ticket_id, t.user_id, a.storage_key, a.original_filename, a.mime_type, a.file_size_bytes
        FROM public.feedback_attachments a
        INNER JOIN public.feedback_tickets t ON t.id = a.ticket_id
        WHERE a.id = ${attachmentId}::uuid
        LIMIT 1
      `);
      const r = res.rows[0];
      if (!r) throw new FeedbackDomainError("NOT_FOUND", "Attachment not found.");
      if (!actor.roles.includes("super_admin") && r.user_id !== actor.userId) {
        throw new FeedbackDomainError("FORBIDDEN", "Not authorized to access this attachment.");
      }
      return {
        id: r.id,
        ticketId: r.ticket_id,
        storageKey: r.storage_key,
        originalFilename: r.original_filename,
        mimeType: r.mime_type,
        fileSizeBytes: Number(r.file_size_bytes),
      };
    },

    async getDashboardStats() {
      const res = await db.execute<{
        total: number;
        open: number;
        in_progress: number;
        waiting_for_user: number;
        resolved: number;
        closed: number;
      }>(sql`
        SELECT
          count(*)::int AS total,
          count(*) FILTER (WHERE status = 'open')::int AS open,
          count(*) FILTER (WHERE status = 'in_progress')::int AS in_progress,
          count(*) FILTER (WHERE status = 'waiting_for_user')::int AS waiting_for_user,
          count(*) FILTER (WHERE status = 'resolved')::int AS resolved,
          count(*) FILTER (WHERE status = 'closed')::int AS closed
        FROM public.feedback_tickets
      `);
      const catRes = await db.execute<{ category: FeedbackCategory; cnt: number }>(sql`
        SELECT category, count(*)::int AS cnt FROM public.feedback_tickets GROUP BY category
      `);
      const counts = new Map(catRes.rows.map((r) => [r.category, Number(r.cnt ?? 0)]));
      const r = res.rows[0];
      return {
        total: Number(r?.total ?? 0),
        open: Number(r?.open ?? 0),
        inProgress: Number(r?.in_progress ?? 0),
        waitingForUser: Number(r?.waiting_for_user ?? 0),
        resolved: Number(r?.resolved ?? 0),
        closed: Number(r?.closed ?? 0),
        byCategory: (Object.keys(FEEDBACK_CATEGORY_LABELS) as FeedbackCategory[]).map((cat) => ({
          category: cat,
          label: FEEDBACK_CATEGORY_LABELS[cat],
          count: counts.get(cat) ?? 0,
        })),
      };
    },

    async listAllTickets(query) {
      const safePage = Math.max(1, query.page);
      const safeLimit = Math.min(100, Math.max(1, query.limit));
      const offset = (safePage - 1) * safeLimit;
      const conds = [sql`true`];

      if (query.collegeSlug) conds.push(sql`c.slug = ${query.collegeSlug}::public.college_slug`);
      if (query.role) conds.push(sql`t.user_role = ${query.role}::public.user_role`);
      if (query.category) conds.push(sql`t.category = ${query.category}::public.feedback_category`);
      if (query.status) conds.push(sql`t.status = ${query.status}::public.feedback_status`);
      if (query.search) {
        const pattern = `%${query.search.trim().toLowerCase()}%`;
        conds.push(
          sql`(lower(t.ticket_number) LIKE ${pattern} OR lower(t.subject) LIKE ${pattern} OR lower(up.full_name) LIKE ${pattern} OR lower(coalesce(t.username_snapshot, '')) LIKE ${pattern})`,
        );
      }
      const whereSql = sql.join(conds, sql` AND `);

      const countRes = await db.execute<{ total: number }>(sql`
        SELECT count(*)::int AS total
        FROM public.feedback_tickets t
        INNER JOIN public.user_profiles up ON up.id = t.user_id
        LEFT JOIN public.colleges c ON c.id = t.college_id
        WHERE ${whereSql}
      `);
      const total = Number(countRes.rows[0]?.total ?? 0);

      const res = await db.execute<{
        id: string;
        ticket_number: string;
        user_id: string;
        user_name: string;
        username_snapshot: string | null;
        user_role: UserRole;
        college_slug: CollegeSlug | null;
        college_name: string | null;
        category: FeedbackCategory;
        subject: string;
        status: FeedbackStatus;
        priority: FeedbackPriority;
        messages_count: number;
        created_at: string | Date;
        updated_at: string | Date;
      }>(sql`
        SELECT
          t.id, t.ticket_number, t.user_id, up.full_name AS user_name, t.username_snapshot,
          t.user_role, c.slug AS college_slug, c.name AS college_name,
          t.category, t.subject, t.status, t.priority,
          (SELECT count(*)::int FROM public.feedback_messages m WHERE m.ticket_id = t.id) AS messages_count,
          t.created_at, t.updated_at
        FROM public.feedback_tickets t
        INNER JOIN public.user_profiles up ON up.id = t.user_id
        LEFT JOIN public.colleges c ON c.id = t.college_id
        WHERE ${whereSql}
        ORDER BY t.updated_at DESC
        LIMIT ${safeLimit} OFFSET ${offset}
      `);

      const items: FeedbackTicketSummary[] = res.rows.map((r) => ({
        id: r.id,
        ticketNumber: r.ticket_number,
        userId: r.user_id,
        userName: r.user_name,
        username: r.username_snapshot,
        userRole: r.user_role,
        collegeSlug: r.college_slug,
        collegeName: r.college_name,
        category: r.category,
        subject: r.subject,
        status: r.status,
        priority: r.priority,
        messagesCount: Number(r.messages_count ?? 0),
        createdAtIso: new Date(r.created_at).toISOString(),
        updatedAtIso: new Date(r.updated_at).toISOString(),
      }));

      return { items, total, page: safePage, limit: safeLimit, hasMore: offset + items.length < total };
    },

    async updateTicketStatusOrPriority(ticketId, input, actor, meta) {
      await db.transaction(async (tx) => {
        const [ticket] = await tx
          .select()
          .from(feedbackTickets)
          .where(eq(feedbackTickets.id, ticketId))
          .limit(1);
        if (!ticket) throw new FeedbackDomainError("NOT_FOUND", "Support ticket not found.");

        const now = new Date();
        await tx
          .update(feedbackTickets)
          .set({
            ...(input.status ? { status: input.status } : {}),
            ...(input.priority ? { priority: input.priority } : {}),
            ...(input.status === "resolved" ? { resolvedAt: now } : {}),
            ...(input.status === "closed" ? { closedAt: now } : {}),
          })
          .where(eq(feedbackTickets.id, ticketId));

        await tx.insert(adminActionHistory).values({
          actorUserId: actor.userId,
          targetUserId: ticket.userId,
          collegeId: ticket.collegeId,
          actionType: "feedback.ticket.updated",
          reason: input.reason ?? "Updated support ticket status/priority.",
          requestId: meta.requestId,
          payload: {
            ticketNumber: ticket.ticketNumber,
            previousStatus: ticket.status,
            newStatus: input.status ?? ticket.status,
            previousPriority: ticket.priority,
            newPriority: input.priority ?? ticket.priority,
          },
        });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: "super_admin",
          collegeId: ticket.collegeId,
          action: "feedback.ticket.updated",
          entityType: "feedback_tickets",
          entityId: ticketId,
          previousState: { status: ticket.status, priority: ticket.priority },
          newState: {
            status: input.status ?? ticket.status,
            priority: input.priority ?? ticket.priority,
            reason: input.reason ?? null,
          },
          ipAddress: meta.ipAddress ?? null,
        });
      });

      return loadDetail(ticketId);
    },

    // ========================================================================
    // Stage 14: Mandatory First Successful Fee Payment Feedback
    // ========================================================================

    async getPaymentFeedbackRequirement(actor) {
      if (!actor.student) {
        return { required: false, alreadySubmitted: false, pendingPayment: null, submittedAtIso: null };
      }

      const [existing] = await db
        .select({ submittedAt: paymentExperienceFeedback.submittedAt })
        .from(paymentExperienceFeedback)
        .where(eq(paymentExperienceFeedback.studentId, actor.student.id))
        .limit(1);

      if (existing) {
        return {
          required: false,
          alreadySubmitted: true,
          pendingPayment: null,
          submittedAtIso: existing.submittedAt.toISOString(),
        };
      }

      // Strictly ONLY captured (verified successful) payments trigger this requirement!
      const [firstSuccess] = await db
        .select({
          paymentId: paymentRecords.id,
          paymentReference: paymentRecords.paymentReference,
          amount: paymentRecords.amount,
          paidAt: paymentRecords.paidAt,
          receiptNumber: receipts.receiptNumber,
        })
        .from(paymentRecords)
        .leftJoin(receipts, eq(receipts.paymentId, paymentRecords.id))
        .where(
          and(
            eq(paymentRecords.studentId, actor.student.id),
            eq(paymentRecords.status, "captured"),
          ),
        )
        .orderBy(asc(paymentRecords.paidAt), asc(paymentRecords.createdAt))
        .limit(1);

      if (!firstSuccess) {
        return { required: false, alreadySubmitted: false, pendingPayment: null, submittedAtIso: null };
      }

      return {
        required: true,
        alreadySubmitted: false,
        pendingPayment: {
          paymentId: firstSuccess.paymentId,
          paymentReference: firstSuccess.paymentReference,
          receiptNumber: firstSuccess.receiptNumber ?? null,
          amountInr: String(firstSuccess.amount),
          paidAtIso: firstSuccess.paidAt ? firstSuccess.paidAt.toISOString() : null,
        },
        submittedAtIso: null,
      };
    },

    async submitPaymentFeedback(input, actor, meta) {
      if (!actor.student) {
        throw new FeedbackDomainError("FORBIDDEN", "Only students may submit fee payment experience feedback.");
      }

      return db.transaction(async (tx) => {
        const [dup] = await tx
          .select({ id: paymentExperienceFeedback.id })
          .from(paymentExperienceFeedback)
          .where(eq(paymentExperienceFeedback.studentId, actor.student!.id))
          .limit(1);
        if (dup) {
          throw new FeedbackDomainError(
            "CONFLICT",
            "First fee payment experience feedback has already been submitted.",
          );
        }

        const [payment] = await tx
          .select({
            id: paymentRecords.id,
            studentId: paymentRecords.studentId,
            collegeId: paymentRecords.collegeId,
            status: paymentRecords.status,
          })
          .from(paymentRecords)
          .where(eq(paymentRecords.id, input.paymentId))
          .limit(1);

        if (!payment) {
          throw new FeedbackDomainError("NOT_FOUND", "Payment record not found.");
        }
        if (payment.studentId !== actor.student!.id) {
          throw new FeedbackDomainError("FORBIDDEN", "Cannot submit feedback for another student's payment.");
        }
        if (payment.status !== "captured") {
          throw new FeedbackDomainError(
            "VALIDATION_ERROR",
            "Feedback can only be linked to a verified successful (captured) payment.",
          );
        }

        // Enforce that feedback references the student's chronologically earliest captured payment (F6-1)
        const [earliest] = await tx
          .select({ id: paymentRecords.id })
          .from(paymentRecords)
          .where(
            and(
              eq(paymentRecords.studentId, actor.student!.id),
              eq(paymentRecords.status, "captured"),
            ),
          )
          .orderBy(asc(paymentRecords.paidAt), asc(paymentRecords.createdAt))
          .limit(1);
        if (!earliest || earliest.id !== payment.id) {
          throw new FeedbackDomainError(
            "VALIDATION_ERROR",
            "Feedback must be linked to your first (chronologically earliest) captured payment.",
          );
        }

        const [saved] = await tx
          .insert(paymentExperienceFeedback)
          .values({
            studentId: actor.student!.id,
            userId: actor.userId,
            paymentId: payment.id,
            collegeId: payment.collegeId,
            rating: input.rating,
            wasEasy: input.wasEasy,
            wasFast: input.wasFast,
            instructionsClear: input.instructionsClear,
            hadProblems: input.hadProblems,
            comments: input.comments?.trim() || null,
          })
          .returning({
            id: paymentExperienceFeedback.id,
            paymentId: paymentExperienceFeedback.paymentId,
            submittedAt: paymentExperienceFeedback.submittedAt,
          });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: "student",
          collegeId: payment.collegeId,
          action: "payment_feedback.submitted",
          entityType: "payment_experience_feedback",
          entityId: saved!.id,
          newState: { paymentId: payment.id, rating: input.rating, hadProblems: input.hadProblems },
          ipAddress: meta.ipAddress ?? null,
        });

        return {
          id: saved!.id,
          paymentId: saved!.paymentId,
          submittedAtIso: saved!.submittedAt.toISOString(),
        };
      });
    },

    async getPaymentFeedbackSummary() {
      const aggRes = await db.execute<{
        total: number;
        avg_rating: string | null;
        easy_pct: string | null;
        fast_pct: string | null;
        clear_pct: string | null;
        problems_cnt: number;
      }>(sql`
        SELECT
          count(*)::int AS total,
          round(avg(rating)::numeric, 2)::text AS avg_rating,
          CASE WHEN count(*) > 0 THEN round(100.0 * count(*) FILTER (WHERE was_easy) / count(*), 1)::text ELSE NULL END AS easy_pct,
          CASE WHEN count(*) > 0 THEN round(100.0 * count(*) FILTER (WHERE was_fast) / count(*), 1)::text ELSE NULL END AS fast_pct,
          CASE WHEN count(*) > 0 THEN round(100.0 * count(*) FILTER (WHERE instructions_clear) / count(*), 1)::text ELSE NULL END AS clear_pct,
          count(*) FILTER (WHERE had_problems)::int AS problems_cnt
        FROM public.payment_experience_feedback
      `);

      const recentRes = await db.execute<{
        id: string;
        college_slug: CollegeSlug;
        rating: number;
        was_easy: boolean;
        was_fast: boolean;
        instructions_clear: boolean;
        had_problems: boolean;
        comments: string | null;
        submitted_at: string | Date;
      }>(sql`
        SELECT pf.id, c.slug AS college_slug, pf.rating, pf.was_easy, pf.was_fast,
               pf.instructions_clear, pf.had_problems, pf.comments, pf.submitted_at
        FROM public.payment_experience_feedback pf
        INNER JOIN public.colleges c ON c.id = pf.college_id
        ORDER BY pf.submitted_at DESC
        LIMIT 20
      `);

      const a = aggRes.rows[0];
      return {
        totalSubmitted: Number(a?.total ?? 0),
        averageRating: a?.avg_rating ? Number(a.avg_rating) : null,
        easyPct: a?.easy_pct ? Number(a.easy_pct) : null,
        fastPct: a?.fast_pct ? Number(a.fast_pct) : null,
        clearInstructionsPct: a?.clear_pct ? Number(a.clear_pct) : null,
        hadProblemsCount: Number(a?.problems_cnt ?? 0),
        recent: recentRes.rows.map((r) => ({
          id: r.id,
          collegeSlug: r.college_slug,
          rating: Number(r.rating),
          wasEasy: Boolean(r.was_easy),
          wasFast: Boolean(r.was_fast),
          instructionsClear: Boolean(r.instructions_clear),
          hadProblems: Boolean(r.had_problems),
          comments: r.comments,
          submittedAtIso: new Date(r.submitted_at).toISOString(),
        })),
      };
    },
  };
}
