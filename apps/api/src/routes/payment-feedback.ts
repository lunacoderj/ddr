import { Hono } from "hono";
import { SubmitPaymentFeedbackSchema } from "@ddr/contracts";
import { loadServerEnv, type WorkerBindings } from "../config/env.ts";
import { createRequireAuth, requireRoles, type AuthVariables } from "../middleware/auth.ts";
import { errorResponse, okResponse } from "../middleware/error-handler.ts";
import { withRepos, type DatabaseService } from "../services/database.ts";

function getClientIp(headers: Headers): string | null {
  return (
    headers.get("cf-connecting-ip")?.trim() ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    null
  );
}

/**
 * Mandatory First Successful Fee Payment Feedback router mounted at `/api/v1/payment-feedback`.
 *
 * CRITICAL:
 *   - Payment success & receipt availability NEVER depend on feedback submission.
 *   - Only `status = 'captured'` payments trigger the requirement.
 *   - Single append-only submission per student linked to their real captured payment.
 */
export function createPaymentFeedbackRouter(databaseService: DatabaseService) {
  const router = new Hono<{ Bindings: WorkerBindings; Variables: AuthVariables }>();
  router.use("*", createRequireAuth(databaseService));

  // Student: check whether mandatory first-payment feedback is pending
  router.get("/requirement", requireRoles("student"), async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const reqState = await withRepos(databaseService, env, c.env ?? {}, ({ feedbackRepo }) =>
      feedbackRepo.getPaymentFeedbackRequirement(c.get("authUser")),
    );
    return okResponse(c, reqState, 200);
  });

  // Student: submit mandatory first-payment feedback (single-use, append-only)
  router.post("/submit", requireRoles("student"), async (c) => {
    let rawBody: unknown;
    try { rawBody = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = SubmitPaymentFeedbackSchema.safeParse(rawBody);
    if (!parsed.success) {
      const out: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const k = issue.path.join(".") || "body";
        if (!out[k]) out[k] = issue.message;
      }
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid payment feedback.", out);
    }
    const env = loadServerEnv(c.env ?? {});
    const saved = await withRepos(databaseService, env, c.env ?? {}, ({ feedbackRepo }) =>
      feedbackRepo.submitPaymentFeedback(parsed.data, c.get("authUser"), {
        requestId: c.get("requestId"),
        ipAddress: getClientIp(c.req.raw.headers),
      }),
    );
    return okResponse(c, saved, 201);
  });

  // Super Admin & Principal: read aggregate rating summary (zero fake stats)
  router.get("/admin/summary", requireRoles("super_admin", "principal"), async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const summary = await withRepos(databaseService, env, c.env ?? {}, ({ feedbackRepo }) =>
      feedbackRepo.getPaymentFeedbackSummary(),
    );
    return okResponse(c, summary, 200);
  });

  return router;
}
