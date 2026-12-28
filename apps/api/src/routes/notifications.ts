import { Hono } from "hono";
import { loadServerEnv, type WorkerBindings } from "../config/env.ts";
import { createRequireAuth, type AuthVariables } from "../middleware/auth.ts";
import { errorResponse, okResponse } from "../middleware/error-handler.ts";
import { withRepos, type DatabaseService } from "../services/database.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * In-app Notification Router mounted at `/api/v1/notifications`.
 * Strictly owner-scoped: every authenticated user can ONLY read and mark their own notifications.
 */
export function createNotificationsRouter(databaseService: DatabaseService) {
  const router = new Hono<{ Bindings: WorkerBindings; Variables: AuthVariables }>();
  router.use("*", createRequireAuth(databaseService));

  router.get("/me", async (c) => {
    const page = Number(c.req.query("page") ?? 1);
    const limit = Number(c.req.query("limit") ?? 25);
    const env = loadServerEnv(c.env ?? {});
    const res = await withRepos(databaseService, env, c.env ?? {}, ({ notificationRepo }) =>
      notificationRepo.listForUser(c.get("authUser").userId, page, limit),
    );
    return okResponse(c, res, 200);
  });

  router.post("/:notificationId/read", async (c) => {
    const notificationId = c.req.param("notificationId");
    if (!UUID_RE.test(notificationId)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid notificationId.");
    }
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ notificationRepo }) =>
      notificationRepo.markRead(c.get("authUser").userId, notificationId),
    );
    if (!updated) {
      return errorResponse(c, 404, "NOT_FOUND", "Notification not found.");
    }
    return okResponse(c, { id: notificationId, isRead: true }, 200);
  });

  router.post("/read-all", async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const count = await withRepos(databaseService, env, c.env ?? {}, ({ notificationRepo }) =>
      notificationRepo.markAllRead(c.get("authUser").userId),
    );
    return okResponse(c, { markedRead: count }, 200);
  });

  return router;
}
