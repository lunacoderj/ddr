import { Hono } from "hono";
import {
  AssignStudentEnrollmentSchema,
  MobileChangeRequestSchema,
  RegisterStudentSchema,
  StudentListQuerySchema,
  UpdateStudentProfileSchema,
  UpdateStudentStatusSchema,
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

/**
 * Super Admin Student Management router mounted at `/api/v1/admin/students`.
 * Strictly enforces authenticated `super_admin` access on every route.
 * Preserves existing Phase 5 `POST /api/v1/admin/provisioning/students`.
 */
export function createAdminStudentsRouter(databaseService: DatabaseService) {
  const router = new Hono<{ Bindings: WorkerBindings; Variables: AuthVariables }>();
  router.use("*", createRequireAuth(databaseService), requireRoles("super_admin"));

  const metaOf = (c: {
    get: (k: "requestId") => string;
    req: { raw: { headers: Headers }; header: (n: string) => string | undefined };
  }) => ({
    requestId: c.get("requestId"),
    ipAddress: getClientIp(c.req.raw.headers),
    userAgent: c.req.header("user-agent") ?? null,
  });

  // GET /api/v1/admin/students/summary
  router.get("/summary", async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const summary = await withRepos(databaseService, env, c.env ?? {}, ({ studentRepo }) =>
      studentRepo.getSummary(),
    );
    return okResponse(c, summary, 200);
  });

  // GET /api/v1/admin/students
  router.get("/", async (c) => {
    const q = StudentListQuerySchema.safeParse(c.req.query());
    if (!q.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid query parameters.", fieldErrors(q.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const page = await withRepos(databaseService, env, c.env ?? {}, ({ studentRepo }) =>
      studentRepo.listStudents(q.data),
    );
    return okResponse(c, page.items, 200, {
      page: page.page,
      limit: page.limit,
      total: page.total,
      hasMore: page.hasMore,
    });
  });

  // POST /api/v1/admin/students
  router.post("/", async (c) => {
    const json = await readJson(c);
    if (!json.ok) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    }
    const parsed = RegisterStudentSchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid student registration fields.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const created = await withRepos(databaseService, env, c.env ?? {}, ({ studentRepo }) =>
      studentRepo.registerStudent(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, created, 201);
  });

  // GET /api/v1/admin/students/:id
  router.get("/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid student identifier.");
    }
    const env = loadServerEnv(c.env ?? {});
    const detail = await withRepos(databaseService, env, c.env ?? {}, ({ studentRepo }) =>
      studentRepo.getStudentById(id),
    );
    if (!detail) {
      return errorResponse(c, 404, "NOT_FOUND", "Student record not found.");
    }
    return okResponse(c, detail, 200);
  });

  // PATCH /api/v1/admin/students/:id
  router.patch("/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid student identifier.");
    }
    const json = await readJson(c);
    if (!json.ok) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    }
    const parsed = UpdateStudentProfileSchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid student profile fields.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ studentRepo }) =>
      studentRepo.updateStudentProfile(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  // POST /api/v1/admin/students/:id/enrollments
  router.post("/:id/enrollments", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid student identifier.");
    }
    const json = await readJson(c);
    if (!json.ok) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    }
    const parsed = AssignStudentEnrollmentSchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid academic assignment fields.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ studentRepo }) =>
      studentRepo.assignEnrollment(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  // POST /api/v1/admin/students/:id/status
  router.post("/:id/status", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid student identifier.");
    }
    const json = await readJson(c);
    if (!json.ok) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    }
    const parsed = UpdateStudentStatusSchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid status update payload.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ studentRepo }) =>
      studentRepo.updateStudentStatus(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  // POST /api/v1/admin/students/:id/mobile-change-requests
  router.post("/:id/mobile-change-requests", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid student identifier.");
    }
    const json = await readJson(c);
    if (!json.ok) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    }
    const parsed = MobileChangeRequestSchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid mobile change request payload.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const created = await withRepos(databaseService, env, c.env ?? {}, ({ studentRepo }) =>
      studentRepo.createMobileChangeRequest(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, created, 201);
  });

  // POST /api/v1/admin/students/:id/mobile-change-requests/:requestId/complete
  router.post("/:id/mobile-change-requests/:requestId/complete", async (c) => {
    const id = c.req.param("id");
    const requestId = c.req.param("requestId");
    if (!UUID_RE.test(id) || !UUID_RE.test(requestId)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid identifier.");
    }
    const env = loadServerEnv(c.env ?? {});
    const result = await withRepos(databaseService, env, c.env ?? {}, ({ studentRepo }) =>
      studentRepo.completeMobileChangeRequest(id, requestId, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, result, 200);
  });

  return router;
}
