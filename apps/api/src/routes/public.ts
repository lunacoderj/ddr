import { Hono } from "hono";
import {
  CollegeSlugSchema,
  PublicEnquiryCreateSchema,
  PublicEventsQuerySchema,
  PublicFacultyFilterQuerySchema,
  PublicListQuerySchema,
  type V1HealthData,
} from "@ddr/contracts";
import type { RateLimitProvider } from "../adapters/types.ts";
import { loadServerEnv, type WorkerBindings } from "../config/env.ts";
import { ApiError, errorResponse, okResponse } from "../middleware/error-handler.ts";
import { createRateLimitMiddleware } from "../middleware/rate-limit.ts";
import type { RequestVariables } from "../middleware/request-id.ts";
import { withRepository, type DatabaseService } from "../services/database.ts";

export interface PublicRouterOptions {
  databaseService: DatabaseService;
  resolveRateLimiter: (env: Record<string, unknown>) => RateLimitProvider;
}

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,119}$/;

function zodFieldErrors(error: {
  issues: ReadonlyArray<{ path: ReadonlyArray<string | number>; message: string }>;
}): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "body";
    if (!fields[key]) {
      fields[key] = issue.message;
    }
  }
  return fields;
}

function getClientIp(headers: Headers): string | null {
  const cfIp = headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  return null;
}

export function createPublicRouter(options: PublicRouterOptions) {
  const router = new Hono<{ Bindings: WorkerBindings; Variables: RequestVariables }>();

  router.get("/health", async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const resolution = options.databaseService.resolve(env, c.env ?? {});

    let dbStatus: V1HealthData["database"] = resolution.status;
    if (resolution.status === "connected" && resolution.repository) {
      try {
        const reachable = await resolution.repository.probeHealth();
        dbStatus = reachable ? "connected" : "unavailable";
      } catch {
        dbStatus = "unavailable";
      } finally {
        await resolution.close().catch(() => {});
      }
    }

    const payload: V1HealthData = {
      status: dbStatus === "connected" ? "ok" : "degraded",
      service: "ddr-api",
      version: env.APP_VERSION,
      environment: env.APP_ENV,
      database: dbStatus,
      timestamp: new Date().toISOString(),
    };

    return okResponse(c, payload, 200);
  });

  router.get("/public/colleges", async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const items = await withRepository(options.databaseService, env, c.env ?? {}, (repo) =>
      repo.listColleges(),
    );
    return okResponse(c, items, 200);
  });

  router.get("/public/colleges/:slug", async (c) => {
    const slugParsed = CollegeSlugSchema.safeParse(c.req.param("slug"));
    if (!slugParsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid college slug.", {
        slug: "Must be one of: paramedical, nursing, physiotherapy.",
      });
    }
    const env = loadServerEnv(c.env ?? {});
    const college = await withRepository(options.databaseService, env, c.env ?? {}, (repo) =>
      repo.getCollegeBySlug(slugParsed.data),
    );
    if (!college) {
      return errorResponse(c, 404, "NOT_FOUND", "College not found.");
    }
    return okResponse(c, college, 200);
  });

  router.get("/public/courses", async (c) => {
    const parsed = PublicListQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return errorResponse(
        c,
        400,
        "VALIDATION_ERROR",
        "Invalid query parameters.",
        zodFieldErrors(parsed.error),
      );
    }
    const env = loadServerEnv(c.env ?? {});
    const page = await withRepository(options.databaseService, env, c.env ?? {}, (repo) =>
      repo.listCourses(parsed.data),
    );
    return okResponse(c, page.items, 200, {
      page: page.page,
      limit: page.limit,
      total: page.total,
      hasMore: page.hasMore,
    });
  });

  router.get("/public/courses/:slug", async (c) => {
    const slug = c.req.param("slug");
    if (!SLUG_RE.test(slug)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid course slug.", {
        slug: "Course slug must be lowercase alphanumeric with hyphens.",
      });
    }
    const env = loadServerEnv(c.env ?? {});
    const course = await withRepository(options.databaseService, env, c.env ?? {}, (repo) =>
      repo.getCourseBySlug(slug),
    );
    if (!course) {
      return errorResponse(c, 404, "NOT_FOUND", "Course not found.");
    }
    return okResponse(c, course, 200);
  });

  router.get("/public/notices", async (c) => {
    const parsed = PublicListQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return errorResponse(
        c,
        400,
        "VALIDATION_ERROR",
        "Invalid query parameters.",
        zodFieldErrors(parsed.error),
      );
    }
    const env = loadServerEnv(c.env ?? {});
    const page = await withRepository(options.databaseService, env, c.env ?? {}, (repo) =>
      repo.listNotices(parsed.data),
    );
    return okResponse(c, page.items, 200, {
      page: page.page,
      limit: page.limit,
      total: page.total,
      hasMore: page.hasMore,
    });
  });

  router.get("/public/events", async (c) => {
    const parsed = PublicEventsQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return errorResponse(
        c,
        400,
        "VALIDATION_ERROR",
        "Invalid query parameters.",
        zodFieldErrors(parsed.error),
      );
    }
    const env = loadServerEnv(c.env ?? {});
    const page = await withRepository(options.databaseService, env, c.env ?? {}, (repo) =>
      repo.listEvents(parsed.data),
    );
    return okResponse(c, page.items, 200, {
      page: page.page,
      limit: page.limit,
      total: page.total,
      hasMore: page.hasMore,
    });
  });

  router.get("/public/faculty/filters", async (c) => {
    const colRaw = c.req.query("collegeSlug")?.trim();
    const colParsed = colRaw ? CollegeSlugSchema.safeParse(colRaw) : null;
    if (colParsed && !colParsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid collegeSlug.");
    }
    const env = loadServerEnv(c.env ?? {});
    const optionsData = await withRepository(options.databaseService, env, c.env ?? {}, (repo) =>
      repo.listPublicFacultyFilterOptions(colParsed?.success ? colParsed.data : undefined),
    );
    return okResponse(c, optionsData, 200);
  });

  router.get("/public/faculty", async (c) => {
    const parsed = PublicFacultyFilterQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return errorResponse(
        c,
        400,
        "VALIDATION_ERROR",
        "Invalid query parameters.",
        zodFieldErrors(parsed.error),
      );
    }
    const env = loadServerEnv(c.env ?? {});
    const page = await withRepository(options.databaseService, env, c.env ?? {}, (repo) =>
      repo.listFaculty(parsed.data),
    );
    return okResponse(c, page.items, 200, {
      page: page.page,
      limit: page.limit,
      total: page.total,
      hasMore: page.hasMore,
    });
  });

  // Abuse-protected admission enquiry intake (5 submissions / 10 min / IP)
  const enquiryRateLimit = createRateLimitMiddleware({
    keyPrefix: "enquiry",
    limit: 5,
    windowSeconds: 600,
    resolveProvider: options.resolveRateLimiter,
  });

  router.post("/public/enquiries", enquiryRateLimit, async (c) => {
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    }

    const parsed = PublicEnquiryCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(
        c,
        400,
        "VALIDATION_ERROR",
        "Please check the highlighted enquiry fields.",
        zodFieldErrors(parsed.error),
      );
    }

    const env = loadServerEnv(c.env ?? {});
    const outcome = await withRepository(options.databaseService, env, c.env ?? {}, (repo) =>
      repo.createAdmissionEnquiry(parsed.data, {
        requestId: c.get("requestId"),
        ipAddress: getClientIp(c.req.raw.headers),
        userAgent: c.req.header("user-agent") ?? null,
      }),
    );

    if (!outcome.ok) {
      if (outcome.reason === "COLLEGE_NOT_FOUND") {
        throw new ApiError(404, "NOT_FOUND", "Selected college was not found or is not published.");
      }
      throw new ApiError(404, "NOT_FOUND", "Selected course was not found.");
    }

    return okResponse(c, outcome.data, 201);
  });

  return router;
}
