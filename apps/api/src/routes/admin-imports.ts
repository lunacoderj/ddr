import { Hono } from "hono";
import {
  CommitImportChunkSchema,
  CreateImportJobSchema,
  ImportJobListQuerySchema,
  ImportRowListQuerySchema,
  UpdateImportMappingSchema,
  UploadImportChunkSchema,
} from "@ddr/contracts";
import { buildErrorReportCsv } from "@ddr/utils";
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

function fieldErrors(error: {
  issues: ReadonlyArray<{ path: ReadonlyArray<string | number>; message: string }>;
}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "body";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

async function readJson(c: { req: { json: () => Promise<unknown> } }) {
  try {
    return { ok: true as const, value: await c.req.json() };
  } catch {
    return { ok: false as const };
  }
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

/**
 * Bulk Import router mounted at `/api/v1/admin/imports`.
 *
 * RBAC Matrix (server-enforced):
 *   - Read endpoints (dashboard, job list, job detail, rows, error CSV): `super_admin`, `principal` (read-only oversight).
 *   - Write/execution endpoints (create, chunk upload, map, validate, commit, retry, cancel): `super_admin` ONLY.
 *   - `accountant`, `faculty`, `student`, unauthenticated: DENIED (403/401).
 */
export function createAdminImportsRouter(databaseService: DatabaseService) {
  const router = new Hono<{ Bindings: WorkerBindings; Variables: AuthVariables }>();
  router.use("*", createRequireAuth(databaseService));

  // Dashboard stats (real SQL counts)
  router.get("/dashboard", requireRoles("super_admin", "principal"), async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ importRepo }) =>
      importRepo.getDashboard(),
    );
    return okResponse(c, data, 200);
  });

  // History list
  router.get("/jobs", requireRoles("super_admin", "principal"), async (c) => {
    const parsed = ImportJobListQuerySchema.safeParse({
      entityType: c.req.query("entityType") || undefined,
      status: c.req.query("status") || undefined,
      collegeSlug: c.req.query("collegeSlug") || undefined,
      page: c.req.query("page") || undefined,
      limit: c.req.query("limit") || undefined,
    });
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid query parameters.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ importRepo }) =>
      importRepo.listJobs(parsed.data),
    );
    return okResponse(c, data, 200);
  });

  // Job detail
  router.get("/jobs/:id", requireRoles("super_admin", "principal"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid job ID.");
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ importRepo }) =>
      importRepo.getJobById(id),
    );
    return okResponse(c, data, 200);
  });

  // Job rows (masked PII)
  router.get("/jobs/:id/rows", requireRoles("super_admin", "principal"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid job ID.");
    const parsed = ImportRowListQuerySchema.safeParse({
      status: c.req.query("status") || undefined,
      page: c.req.query("page") || undefined,
      limit: c.req.query("limit") || undefined,
    });
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid row query parameters.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ importRepo }) =>
      importRepo.listJobRows(id, parsed.data),
    );
    return okResponse(c, data, 200);
  });

  // Downloadable formula-safe Error Report CSV (masked PII, zero secrets)
  router.get("/jobs/:id/errors.csv", requireRoles("super_admin", "principal"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid job ID.");
    const env = loadServerEnv(c.env ?? {});
    const rows = await withRepos(databaseService, env, c.env ?? {}, ({ importRepo }) =>
      importRepo.getErrorRowsForExport(id),
    );
    const csv = buildErrorReportCsv(rows);
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="import-errors-${id.slice(0, 8)}.csv"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });

  // ==================== WRITE / EXECUTION (super_admin ONLY) ====================

  router.post("/jobs", requireRoles("super_admin"), async (c) => {
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = CreateImportJobSchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid import job payload.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ importRepo }) =>
      importRepo.createJob(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 201);
  });

  router.post("/jobs/:id/chunks", requireRoles("super_admin"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid job ID.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = UploadImportChunkSchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid import row chunk.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ importRepo }) =>
      importRepo.uploadRowsChunk(id, parsed.data, c.get("authUser")),
    );
    return okResponse(c, data, 200);
  });

  router.put("/jobs/:id/mapping", requireRoles("super_admin"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid job ID.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = UpdateImportMappingSchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid column mapping.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ importRepo }) =>
      importRepo.saveColumnMapping(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  router.post("/jobs/:id/validate", requireRoles("super_admin"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid job ID.");
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ importRepo }) =>
      importRepo.validateJob(id, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  router.post("/jobs/:id/commit", requireRoles("super_admin"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid job ID.");
    const json = await readJson(c);
    const parsed = CommitImportChunkSchema.safeParse(json.ok ? json.value : {});
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid commit chunk options.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ importRepo }) =>
      importRepo.commitJobChunk(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  router.post("/jobs/:id/retry", requireRoles("super_admin"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid job ID.");
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ importRepo }) =>
      importRepo.retryFailedRows(id, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  router.post("/jobs/:id/cancel", requireRoles("super_admin"), async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid job ID.");
    const json = await readJson(c);
    const reasonRaw =
      json.ok && json.value && typeof json.value === "object" && "reason" in json.value
        ? String((json.value as { reason?: unknown }).reason ?? "").trim()
        : "";
    const reason = reasonRaw.length >= 3 ? reasonRaw.slice(0, 500) : "Cancelled by Super Admin";
    const env = loadServerEnv(c.env ?? {});
    const data = await withRepos(databaseService, env, c.env ?? {}, ({ importRepo }) =>
      importRepo.cancelJob(id, reason, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, data, 200);
  });

  return router;
}
