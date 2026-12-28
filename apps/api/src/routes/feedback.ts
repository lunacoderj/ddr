import { Hono } from "hono";
import {
  AdminUpdateFeedbackStatusSchema,
  CreateFeedbackReplySchema,
  CreateFeedbackTicketSchema,
  FEEDBACK_ALLOWED_MIME_TYPES,
  FEEDBACK_MAX_ATTACHMENT_BYTES,
  FeedbackListQuerySchema,
} from "@ddr/contracts";
import type { StorageProvider } from "../adapters/types.ts";
import { loadServerEnv, type WorkerBindings } from "../config/env.ts";
import { createRequireAuth, requireRoles, type AuthVariables } from "../middleware/auth.ts";
import { errorResponse, okResponse } from "../middleware/error-handler.ts";
import { withRepos, type DatabaseService } from "../services/database.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getClientIp(headers: Headers): string | null {
  return (
    headers.get("cf-connecting-ip")?.trim() ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    null
  );
}

function metaOf(c: {
  get: (k: "requestId") => string;
  req: { raw: { headers: Headers }; header: (n: string) => string | undefined };
}) {
  return {
    requestId: c.get("requestId"),
    ipAddress: getClientIp(c.req.raw.headers),
    userAgent: c.req.header("user-agent") ?? null,
  };
}

function fieldErrors(error: {
  issues: ReadonlyArray<{ path: ReadonlyArray<string | number>; message: string }>;
}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const k = issue.path.join(".") || "body";
    if (!out[k]) out[k] = issue.message;
  }
  return out;
}

function safeFilename(name: string): string {
  const cleaned = name
    .replace(/\\/g, "/")
    .split("/")
    .pop()
    ?.replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 120);
  return cleaned && cleaned.length > 0 ? cleaned : "attachment";
}

/**
 * Validates actual file magic bytes against the claimed MIME type (F5-1).
 * Prevents uploading spoofed executables/HTML disguised with an image/PDF Content-Type.
 */
function matchesMagicBytes(bytes: Uint8Array, mimeType: string): boolean {
  if (mimeType === "image/png") {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  if (mimeType === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "image/webp") {
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 && // R
      bytes[1] === 0x49 && // I
      bytes[2] === 0x46 && // F
      bytes[3] === 0x46 && // F
      bytes[8] === 0x57 && // W
      bytes[9] === 0x45 && // E
      bytes[10] === 0x42 && // B
      bytes[11] === 0x50 // P
    );
  }
  if (mimeType === "application/pdf") {
    return (
      bytes.length >= 5 &&
      bytes[0] === 0x25 && // %
      bytes[1] === 0x50 && // P
      bytes[2] === 0x44 && // D
      bytes[3] === 0x46 && // F
      bytes[4] === 0x2d // -
    );
  }
  if (mimeType === "text/plain") {
    // Reject binary NUL bytes and disallowed ASCII control characters
    for (let i = 0; i < Math.min(bytes.length, 4096); i++) {
      const b = bytes[i]!;
      if (b === 0x00 || (b < 0x20 && b !== 0x09 && b !== 0x0a && b !== 0x0d)) {
        return false;
      }
    }
    return true;
  }
  return false;
}

/**
 * Feedback & Support System router mounted at `/api/v1/feedback`.
 *
 *   - Student & Faculty: submit tickets, view/reply/attach strictly to OWN tickets.
 *   - Super Admin: view all tickets, filter, reply, update status/priority.
 *   - Principal, Accountant: no access to private user support tickets (403).
 */
export function createFeedbackRouter(
  databaseService: DatabaseService,
  resolveStorage: (env: Record<string, unknown>, bindings: WorkerBindings) => StorageProvider,
) {
  const router = new Hono<{ Bindings: WorkerBindings; Variables: AuthVariables }>();
  router.use("*", createRequireAuth(databaseService));

  // Student / Attendant: create ticket (Faculty is non-login; historical faculty tickets preserved)
  router.post("/tickets", requireRoles("student", "attendant"), async (c) => {
    let rawBody: unknown;
    try { rawBody = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = CreateFeedbackTicketSchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid ticket details.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const created = await withRepos(databaseService, env, c.env ?? {}, ({ feedbackRepo }) =>
      feedbackRepo.createTicket(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, created, 201);
  });

  // Student / Attendant: list own tickets
  router.get("/tickets/me", requireRoles("student", "attendant"), async (c) => {
    const page = Number(c.req.query("page") ?? 1);
    const limit = Number(c.req.query("limit") ?? 20);
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ feedbackRepo }) =>
      feedbackRepo.listMyTickets(c.get("authUser").userId, page, limit),
    );
    return okResponse(c, data, 200);
  });

  // Student / Attendant: read own ticket (owner-checked)
  router.get("/tickets/me/:id", requireRoles("student", "attendant"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid ticket ID.");
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ feedbackRepo }) =>
      feedbackRepo.getTicketDetailForActor(id, c.get("authUser")),
    );
    return okResponse(c, data, 200);
  });

  // Student / Attendant: reply to own ticket (append-only)
  router.post("/tickets/me/:id/replies", requireRoles("student", "attendant"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid ticket ID.");
    let rawBody: unknown;
    try { rawBody = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = CreateFeedbackReplySchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid reply.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ feedbackRepo }) =>
      feedbackRepo.addReply(id, parsed.data.body, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 201);
  });

  // Private attachment upload via StorageProvider (validates MIME & <=5MB; zero public path!)
  router.post("/tickets/:id/attachments", requireRoles("student", "attendant", "super_admin"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid ticket ID.");

    // Early Content-Length guard BEFORE parsing multipart body into Worker RAM (L-2).
    // Not relied on alone — actual File.size & byteLength are still checked below.
    const rawContentLength = c.req.header("content-length");
    if (rawContentLength !== undefined) {
      const trimmed = rawContentLength.trim();
      if (!/^\d+$/.test(trimmed)) {
        return errorResponse(c, 400, "VALIDATION_ERROR", "Malformed Content-Length header.");
      }
      const declaredBytes = Number(trimmed);
      if (!Number.isSafeInteger(declaredBytes) || declaredBytes > FEEDBACK_MAX_ATTACHMENT_BYTES + 262_144) {
        return errorResponse(
          c,
          413,
          "VALIDATION_ERROR",
          "Attachment request exceeds the maximum allowed 5 MB upload size.",
        );
      }
    }

    const form = await c.req.parseBody();
    const file = form["file"];
    if (!(file instanceof File)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Attach a file under form field 'file'.");
    }
    if (file.size <= 0 || file.size > FEEDBACK_MAX_ATTACHMENT_BYTES) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Attachment must be between 1 byte and 5 MB.");
    }
    if (!(FEEDBACK_ALLOWED_MIME_TYPES as readonly string[]).includes(file.type)) {
      return errorResponse(
        c,
        400,
        "VALIDATION_ERROR",
        "Allowed attachment types: PNG, JPEG, WebP, PDF, or plain text.",
      );
    }

    const env = loadServerEnv(c.env ?? {});
    const actor = c.get("authUser");
    const safeName = safeFilename(file.name);
    const storageKey = `feedback/${id}/${crypto.randomUUID()}-${safeName}`;
    const storage = resolveStorage(c.env ?? {}, c.env ?? {});
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.byteLength <= 0 || bytes.byteLength > FEEDBACK_MAX_ATTACHMENT_BYTES) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Attachment must be between 1 byte and 5 MB.");
    }
    if (!matchesMagicBytes(bytes, file.type)) {
      return errorResponse(
        c,
        400,
        "VALIDATION_ERROR",
        "File content signature does not match the declared file type.",
      );
    }

    const meta = await withRepos(databaseService, env, c.env ?? {}, async ({ authRepo, feedbackRepo }) => {
      // Ensure caller owns ticket (or is super_admin) BEFORE writing object!
      await feedbackRepo.getTicketDetailForActor(id, actor);
      await storage.put(storageKey, bytes, file.type);
      try {
        return await feedbackRepo.recordAttachment({
          ticketId: id,
          actor,
          storageKey,
          originalFilename: safeName,
          mimeType: file.type,
          fileSizeBytes: bytes.byteLength,
          meta: metaOf(c),
        });
      } catch (err) {
        // Compensating storage deletion prevents orphaned private blobs (F5-3)
        let deleted = false;
        try {
          await storage.delete(storageKey);
          deleted = true;
        } catch {
          deleted = false;
        }
        await authRepo.writeAuditLog({
          requestId: c.get("requestId"),
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          action: "feedback.attachment_orphan_cleanup",
          entityType: "feedback_attachments",
          entityId: null,
          newState: {
            ticketId: id,
            storageKey,
            deleted,
            error: err instanceof Error ? err.message.slice(0, 200) : "db_error",
          },
          ipAddress: getClientIp(c.req.raw.headers),
        });
        throw err;
      }
    });

    return okResponse(c, meta, 201);
  });

  // Private attachment download (owner or super_admin ONLY)
  router.get("/attachments/:attachmentId", requireRoles("student", "attendant", "super_admin"), async (c) => {
    const attachmentId = c.req.param("attachmentId");
    if (!UUID_RE.test(attachmentId)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid attachment ID.");
    const env = loadServerEnv(c.env ?? {});
    const att = await withRepos(databaseService, env, c.env ?? {}, ({ feedbackRepo }) =>
      feedbackRepo.getAttachmentForActor(attachmentId, c.get("authUser")),
    );
    const storage = resolveStorage(c.env ?? {}, c.env ?? {});
    const obj = await storage.get(att.storageKey);
    if (!obj) {
      return errorResponse(c, 404, "NOT_FOUND", "Stored attachment object was not found.");
    }
    return new Response(obj.body, {
      status: 200,
      headers: {
        "Content-Type": att.mimeType,
        "Content-Disposition": `attachment; filename="${safeFilename(att.originalFilename)}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });

  // --- Super Admin Feedback & Support Console ---
  router.get("/admin/overview", requireRoles("super_admin"), async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const stats = await withRepos(databaseService, env, c.env ?? {}, ({ feedbackRepo }) =>
      feedbackRepo.getDashboardStats(),
    );
    return okResponse(c, stats, 200);
  });

  router.get("/admin/tickets", requireRoles("super_admin"), async (c) => {
    const parsed = FeedbackListQuerySchema.safeParse({
      search: c.req.query("search") || undefined,
      collegeSlug: c.req.query("collegeSlug") || undefined,
      role: c.req.query("role") || undefined,
      category: c.req.query("category") || undefined,
      status: c.req.query("status") || undefined,
      page: c.req.query("page") || undefined,
      limit: c.req.query("limit") || undefined,
    });
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid filter parameters.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ feedbackRepo }) =>
      feedbackRepo.listAllTickets(parsed.data),
    );
    return okResponse(c, data, 200);
  });

  router.get("/admin/tickets/:id", requireRoles("super_admin"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid ticket ID.");
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ feedbackRepo }) =>
      feedbackRepo.getTicketDetailForActor(id, c.get("authUser")),
    );
    return okResponse(c, data, 200);
  });

  router.post("/admin/tickets/:id/reply", requireRoles("super_admin"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid ticket ID.");
    let rawBody: unknown;
    try { rawBody = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = CreateFeedbackReplySchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid reply.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ feedbackRepo }) =>
      feedbackRepo.addReply(id, parsed.data.body, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 201);
  });

  router.patch("/admin/tickets/:id/status", requireRoles("super_admin"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid ticket ID.");
    let rawBody: unknown;
    try { rawBody = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = AdminUpdateFeedbackStatusSchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid status update.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ feedbackRepo }) =>
      feedbackRepo.updateTicketStatusOrPriority(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  return router;
}
