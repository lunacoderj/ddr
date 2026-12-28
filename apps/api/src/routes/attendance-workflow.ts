import { Hono } from "hono";
import {
  ApplyCorrectionEditSchema,
  AttendanceCorrectionDecisionSchema,
  AttendanceCorrectionRequestCreateSchema,
  AttendanceCorrectionStatusSchema,
  AttendanceSessionSlotSchema,
  AttendanceSessionStatusSchema,
  CollegeSlugSchema,
  IsoDateSchema,
  SaveAttendanceSessionSchema,
  UpdateCollegeAttendanceRulesSchema,
} from "@ddr/contracts";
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

/**
 * Attendance Workflow Router mounted at `/api/v1/attendance/workflow`.
 *
 * Strictly enforces:
 *   - Principal / Super Admin: rules (Option 1/2/3 per college), overview, Attendance Not Given, correction approvals.
 *   - Attendant: strictly isolated to their SINGLE assigned college; marks morning/afternoon, submits/locks, requests corrections (NO OTP), edits approved single session & relocks.
 *   - Student: own morning/afternoon daily sessions & explicit Attendance Not Given notices (ZERO peer info).
 *   - Faculty: non-login academic profile ONLY (never allowed here).
 */
export function createAttendanceWorkflowRouter(databaseService: DatabaseService) {
  const router = new Hono<{ Bindings: WorkerBindings; Variables: AuthVariables }>();
  router.use("*", createRequireAuth(databaseService));

  // ==========================================================================
  // Principal / Super Admin — Rules & History
  // ==========================================================================
  router.get("/rules", requireRoles("principal", "super_admin"), async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const rules = await withRepos(databaseService, env, c.env ?? {}, ({ attendanceWorkflowRepo }) =>
      attendanceWorkflowRepo.getCollegeRules(),
    );
    return okResponse(c, rules, 200);
  });

  router.put("/rules", requireRoles("principal", "super_admin"), async (c) => {
    let rawBody: unknown;
    try { rawBody = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = UpdateCollegeAttendanceRulesSchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid attendance rule configuration.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const result = await withRepos(databaseService, env, c.env ?? {}, ({ attendanceWorkflowRepo }) =>
      attendanceWorkflowRepo.updateCollegeRules(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, result, 200);
  });

  router.get("/rules/history", requireRoles("principal", "super_admin"), async (c) => {
    const colRaw = c.req.query("collegeSlug")?.trim();
    const colParsed = colRaw ? CollegeSlugSchema.safeParse(colRaw) : null;
    if (colParsed && !colParsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid collegeSlug.");
    }
    const limit = Number(c.req.query("limit") ?? 50);
    const env = loadServerEnv(c.env ?? {});
    const items = await withRepos(databaseService, env, c.env ?? {}, ({ attendanceWorkflowRepo }) =>
      attendanceWorkflowRepo.getRuleHistory(colParsed?.success ? colParsed.data : undefined, limit),
    );
    return okResponse(c, items, 200);
  });

  // ==========================================================================
  // Principal / Super Admin — Overview & Correction Approvals
  // ==========================================================================
  router.get("/overview", requireRoles("principal", "super_admin"), async (c) => {
    const colRaw = c.req.query("collegeSlug")?.trim();
    const dateRaw = c.req.query("date")?.trim();
    const statusRaw = c.req.query("status")?.trim();

    const colParsed = colRaw ? CollegeSlugSchema.safeParse(colRaw) : null;
    if (colParsed && !colParsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid collegeSlug.");
    }
    const dateParsed = dateRaw ? IsoDateSchema.safeParse(dateRaw) : null;
    if (dateParsed && !dateParsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid date (expected YYYY-MM-DD).");
    }
    const statusParsed = statusRaw ? AttendanceSessionStatusSchema.safeParse(statusRaw) : null;
    if (statusParsed && !statusParsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid session status.");
    }

    const env = loadServerEnv(c.env ?? {});
    const overview = await withRepos(databaseService, env, c.env ?? {}, ({ attendanceWorkflowRepo }) =>
      attendanceWorkflowRepo.getPrincipalOverview({
        collegeSlug: colParsed?.success ? colParsed.data : undefined,
        date: dateParsed?.success ? dateParsed.data : undefined,
        status: statusParsed?.success ? statusParsed.data : undefined,
      }),
    );
    return okResponse(c, overview, 200);
  });

  router.get("/correction-requests", requireRoles("principal", "super_admin"), async (c) => {
    const colRaw = c.req.query("collegeSlug")?.trim();
    const statusRaw = c.req.query("status")?.trim();
    const colParsed = colRaw ? CollegeSlugSchema.safeParse(colRaw) : null;
    if (colParsed && !colParsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid collegeSlug.");
    }
    const statusParsed = statusRaw ? AttendanceCorrectionStatusSchema.safeParse(statusRaw) : null;
    if (statusParsed && !statusParsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid correction status.");
    }
    const env = loadServerEnv(c.env ?? {});
    const items = await withRepos(databaseService, env, c.env ?? {}, ({ attendanceWorkflowRepo }) =>
      attendanceWorkflowRepo.listCorrectionRequests({
        collegeSlug: colParsed?.success ? colParsed.data : undefined,
        status: statusParsed?.success ? statusParsed.data : undefined,
      }),
    );
    return okResponse(c, items, 200);
  });

  router.post(
    "/correction-requests/:requestId/decide",
    requireRoles("principal", "super_admin"),
    async (c) => {
      const requestId = c.req.param("requestId");
      if (!UUID_RE.test(requestId)) {
        return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid correction requestId.");
      }
      let rawBody: unknown;
      try { rawBody = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
      const parsed = AttendanceCorrectionDecisionSchema.safeParse(rawBody);
      if (!parsed.success) {
        return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid decision payload.", fieldErrors(parsed.error));
      }
      const env = loadServerEnv(c.env ?? {});
      const item = await withRepos(databaseService, env, c.env ?? {}, ({ attendanceWorkflowRepo }) =>
        attendanceWorkflowRepo.decideCorrectionRequest(
          requestId,
          parsed.data,
          c.get("authUser"),
          metaOf(c),
        ),
      );
      return okResponse(c, item, 200);
    },
  );

  // Manual deadline sweep trigger for Super Admin recovery/verification (idempotent)
  router.post("/cron/process-deadlines", requireRoles("super_admin"), async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const res = await withRepos(databaseService, env, c.env ?? {}, ({ attendanceWorkflowRepo }) =>
      attendanceWorkflowRepo.processDueAttendanceDeadlines(new Date()),
    );
    return okResponse(c, res, 200);
  });

  // ==========================================================================
  // Attendant — Strictly college-isolated session marking & corrections
  // ==========================================================================
  router.get("/attendant/dashboard", requireRoles("attendant"), async (c) => {
    const dateRaw = c.req.query("date")?.trim();
    if (dateRaw && !IsoDateSchema.safeParse(dateRaw).success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid date (expected YYYY-MM-DD).");
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ attendanceWorkflowRepo }) =>
      attendanceWorkflowRepo.getAttendantDashboard(c.get("authUser"), dateRaw || undefined),
    );
    return okResponse(c, data, 200);
  });

  router.get("/attendant/sections/:sectionId/roster", requireRoles("attendant"), async (c) => {
    const sectionId = c.req.param("sectionId");
    if (!UUID_RE.test(sectionId)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid sectionId.");
    }
    const dateRaw = c.req.query("date")?.trim();
    const slotRaw = c.req.query("slot")?.trim();
    if (dateRaw && !IsoDateSchema.safeParse(dateRaw).success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid date.");
    }
    const slotParsed = slotRaw ? AttendanceSessionSlotSchema.safeParse(slotRaw) : null;
    if (slotParsed && !slotParsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid slot (expected morning or afternoon).");
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ attendanceWorkflowRepo }) =>
      attendanceWorkflowRepo.getSectionRoster(
        c.get("authUser"),
        sectionId,
        dateRaw || undefined,
        slotParsed?.success ? slotParsed.data : undefined,
      ),
    );
    return okResponse(c, data, 200);
  });

  router.post("/attendant/sessions", requireRoles("attendant"), async (c) => {
    let rawBody: unknown;
    try { rawBody = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = SaveAttendanceSessionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid attendance session payload.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ attendanceWorkflowRepo }) =>
      attendanceWorkflowRepo.saveAttendanceSession(c.get("authUser"), parsed.data, metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  router.post("/attendant/correction-requests", requireRoles("attendant"), async (c) => {
    let rawBody: unknown;
    try { rawBody = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = AttendanceCorrectionRequestCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid correction request.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const item = await withRepos(databaseService, env, c.env ?? {}, ({ attendanceWorkflowRepo }) =>
      attendanceWorkflowRepo.requestCorrection(c.get("authUser"), parsed.data, metaOf(c)),
    );
    return okResponse(c, item, 201);
  });

  router.post("/attendant/correction-requests/:requestId/apply", requireRoles("attendant"), async (c) => {
    const requestId = c.req.param("requestId");
    if (!UUID_RE.test(requestId)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid correction requestId.");
    }
    let rawBody: unknown;
    try { rawBody = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = ApplyCorrectionEditSchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid correction edit payload.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ attendanceWorkflowRepo }) =>
      attendanceWorkflowRepo.applyApprovedCorrection(
        c.get("authUser"),
        requestId,
        parsed.data,
        metaOf(c),
      ),
    );
    return okResponse(c, data, 200);
  });

  // ==========================================================================
  // Student — Own morning/afternoon daily attendance (incl. Attendance Not Given)
  // ==========================================================================
  router.get("/student/daily", requireRoles("student"), async (c) => {
    const fromDate = c.req.query("fromDate")?.trim() || undefined;
    const toDate = c.req.query("toDate")?.trim() || undefined;
    if (fromDate && !IsoDateSchema.safeParse(fromDate).success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid fromDate.");
    }
    if (toDate && !IsoDateSchema.safeParse(toDate).success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid toDate.");
    }
    const env = loadServerEnv(c.env ?? {});
    const items = await withRepos(databaseService, env, c.env ?? {}, ({ attendanceWorkflowRepo }) =>
      attendanceWorkflowRepo.getStudentDailySessions(c.get("authUser"), { fromDate, toDate }),
    );
    return okResponse(c, items, 200);
  });

  return router;
}
