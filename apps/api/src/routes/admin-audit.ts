import { Hono } from "hono";
import {
  AccountStatusHistoryQuerySchema,
  AdminActionsQuerySchema,
  AuditEventsQuerySchema,
  type AuthSessionUser,
} from "@ddr/contracts";
import { loadServerEnv, type WorkerBindings } from "../config/env.ts";
import { createRequireAuth, requireRoles, type AuthVariables } from "../middleware/auth.ts";
import { errorResponse, okResponse } from "../middleware/error-handler.ts";
import { withRepos, type DatabaseService } from "../services/database.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fieldErrors(error: {
  issues: ReadonlyArray<{ path: ReadonlyArray<string | number>; message: string }>;
}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "query";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

function resolveViewerRole(user: AuthSessionUser): "super_admin" | "principal" {
  return user.roles.includes("super_admin") ? "super_admin" : "principal";
}

/**
 * Centralized Append-Only Audit History router mounted at `/api/v1/admin/audit`.
 *
 * STRICT RBAC & IMMUTABILITY:
 *   - `super_admin`: platform-wide read-only access (redacted payloads; IP/UA visible).
 *   - `principal`: authorized institutional read-only oversight across 3 colleges (redacted payloads; IP/UA stripped).
 *   - `accountant`, `faculty`, `student`: DENIED (403).
 *   - Unauthenticated: DENIED (401).
 *   - ZERO POST/PUT/PATCH/DELETE routes — audit records are strictly append-only.
 */
export function createAdminAuditRouter(databaseService: DatabaseService) {
  const router = new Hono<{ Bindings: WorkerBindings; Variables: AuthVariables }>();
  router.use("*", createRequireAuth(databaseService));
  router.use("*", requireRoles("super_admin", "principal"));

  // Overview KPIs & module breakdown
  router.get("/overview", async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ administrationRepo }) =>
      administrationRepo.getAuditOverview(),
    );
    return okResponse(c, data, 200);
  });

  // Chronological audit events (redacted, paginated, filtered)
  router.get("/events", async (c) => {
    const parsed = AuditEventsQuerySchema.safeParse({
      search: c.req.query("search") || undefined,
      module: c.req.query("module") || undefined,
      action: c.req.query("action") || undefined,
      entityType: c.req.query("entityType") || undefined,
      actorUserId: c.req.query("actorUserId") || undefined,
      actorRole: c.req.query("actorRole") || undefined,
      collegeSlug: c.req.query("collegeSlug") || undefined,
      outcome: c.req.query("outcome") || undefined,
      fromDate: c.req.query("fromDate") || undefined,
      toDate: c.req.query("toDate") || undefined,
      page: c.req.query("page") || undefined,
      limit: c.req.query("limit") || undefined,
    });
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid audit filter parameters.", fieldErrors(parsed.error));
    }
    const viewerRole = resolveViewerRole(c.get("authUser"));
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ administrationRepo }) =>
      administrationRepo.listAuditEvents(parsed.data, viewerRole),
    );
    return okResponse(c, data, 200);
  });

  // Single audit event detail (redacted diffs + related admin actions)
  router.get("/events/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid audit event UUID.");
    }
    const viewerRole = resolveViewerRole(c.get("authUser"));
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ administrationRepo }) =>
      administrationRepo.getAuditEventDetail(id, viewerRole),
    );
    return okResponse(c, data, 200);
  });

  // Administrative Action History (append-only)
  router.get("/admin-actions", async (c) => {
    const parsed = AdminActionsQuerySchema.safeParse({
      search: c.req.query("search") || undefined,
      actionType: c.req.query("actionType") || undefined,
      collegeSlug: c.req.query("collegeSlug") || undefined,
      fromDate: c.req.query("fromDate") || undefined,
      toDate: c.req.query("toDate") || undefined,
      page: c.req.query("page") || undefined,
      limit: c.req.query("limit") || undefined,
    });
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid admin-action filter parameters.", fieldErrors(parsed.error));
    }
    const viewerRole = resolveViewerRole(c.get("authUser"));
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ administrationRepo }) =>
      administrationRepo.listAdminActionHistory(parsed.data, viewerRole),
    );
    return okResponse(c, data, 200);
  });

  // Account Status History (append-only)
  router.get("/status-history", async (c) => {
    const parsed = AccountStatusHistoryQuerySchema.safeParse({
      search: c.req.query("search") || undefined,
      newStatus: c.req.query("newStatus") || undefined,
      fromDate: c.req.query("fromDate") || undefined,
      toDate: c.req.query("toDate") || undefined,
      page: c.req.query("page") || undefined,
      limit: c.req.query("limit") || undefined,
    });
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid status-history filter parameters.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ administrationRepo }) =>
      administrationRepo.listAccountStatusHistory(parsed.data),
    );
    return okResponse(c, data, 200);
  });

  return router;
}
