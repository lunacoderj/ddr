import { Hono } from "hono";
import { cors } from "hono/cors";
import type { PublicRepository } from "@ddr/db";
import { createAdapters } from "./adapters/index.ts";
import { MemoryRateLimitProvider, UpstashRateLimitProvider } from "./adapters/rate-limit.ts";
import type { RateLimitProvider } from "./adapters/types.ts";
import { loadServerEnv, type WorkerBindings } from "./config/env.ts";
import { errorResponse, handleApiError } from "./middleware/error-handler.ts";
import { loggerMiddleware } from "./middleware/logger.ts";
import { requestIdMiddleware, type RequestVariables } from "./middleware/request-id.ts";
import { createAuthRouter } from "./routes/auth.ts";
import { createAdminAcademicRouter } from "./routes/admin-academics.ts";
import { createAdminAdministrationRouter } from "./routes/admin-administration.ts";
import { createAdminAuditRouter } from "./routes/admin-audit.ts";
import {
  createAdminAttendanceConfigRouter,
  createAdminFeesConfigRouter,
} from "./routes/admin-config.ts";
import { createAdminFacultyRouter } from "./routes/admin-faculty.ts";
import { createAdminImportsRouter } from "./routes/admin-imports.ts";
import { createAdminLeadershipRouter } from "./routes/admin-leadership.ts";
import { createAdminStudentsRouter } from "./routes/admin-students.ts";
import { createProtectedRouters } from "./routes/protected.ts";
import { createPublicRouter } from "./routes/public.ts";
import {
  createDatabaseService,
  type DatabaseService,
  type InjectedRepositories,
} from "./services/database.ts";

export interface CreateAppOptions {
  /** Optional injected public repository or full repository bundle for tests. */
  repository?: PublicRepository;
  repositories?: InjectedRepositories;
  /** Optional custom database service override. */
  databaseService?: DatabaseService;
  /** Optional custom rate-limit provider override for tests. */
  rateLimitProvider?: RateLimitProvider;
}

export function createApp(options: CreateAppOptions = {}) {
  const app = new Hono<{ Bindings: WorkerBindings; Variables: RequestVariables }>();

  // Persistent per-app memory rate limiter for local dev/testing (never allowed in production).
  const sharedMemoryRateLimiter = new MemoryRateLimitProvider();

  const resolveRateLimiter = (rawEnv: Record<string, unknown>): RateLimitProvider => {
    if (options.rateLimitProvider) {
      return options.rateLimitProvider;
    }
    const env = loadServerEnv(rawEnv);
    if (env.RATE_LIMIT_PROVIDER === "upstash") {
      return new UpstashRateLimitProvider(
        env.UPSTASH_REDIS_REST_URL!,
        env.UPSTASH_REDIS_REST_TOKEN!,
      );
    }
    return sharedMemoryRateLimiter;
  };

  const databaseService =
    options.databaseService ??
    createDatabaseService(options.repositories ?? options.repository);

  app.use("*", requestIdMiddleware);
  app.use("*", loggerMiddleware);

  app.use("*", async (c, next) => {
    const env = loadServerEnv(c.env ?? {});
    const allowedOrigins = env.CORS_ALLOWED_ORIGINS.split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const corsMiddleware = cors({
      origin: (origin) => (allowedOrigins.includes(origin) ? origin : ""),
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type", "Authorization", "X-Request-Id"],
      exposeHeaders: ["X-Request-Id", "X-RateLimit-Limit", "X-RateLimit-Remaining", "Retry-After"],
      credentials: true,
    });
    return corsMiddleware(c, next);
  });

  // Legacy root health check preserved for backward compatibility
  app.get("/health", (c) => {
    const env = loadServerEnv(c.env ?? {});
    return c.json({
      ok: true,
      service: "ddr-api",
      version: env.APP_VERSION,
      environment: env.APP_ENV,
      timestamp: new Date().toISOString(),
    });
  });

  // Non-production diagnostic endpoint exposing adapter mode names only (never secrets).
  app.get("/api/v1/meta/adapters", (c) => {
    const env = loadServerEnv(c.env ?? {});
    if (env.APP_ENV === "production" || env.NODE_ENV === "production") {
      return errorResponse(c, 404, "NOT_FOUND", "Not found.");
    }
    const adapters = createAdapters(env, c.env ?? {});
    return c.json({
      environment: env.APP_ENV,
      adapters: {
        storage: adapters.storage.mode,
        cache: adapters.cache.mode,
        rateLimit: adapters.rateLimit.mode,
        sms: adapters.sms.mode,
        email: adapters.email.mode,
        payment: adapters.payment.mode,
      },
      warnings: adapters.warnings,
    });
  });

  // Phase 4 v1 public & health router
  app.route("/api/v1", createPublicRouter({ databaseService, resolveRateLimiter }));

  // Phase 5 authentication & protected RBAC routers
  app.route("/api/v1/auth", createAuthRouter({ databaseService, resolveRateLimiter }));
  const protectedRouters = createProtectedRouters(databaseService);
  app.route("/api/v1/attendance", protectedRouters.attendance);
  app.route("/api/v1/fees", protectedRouters.fees);
  app.route("/api/v1/admin", protectedRouters.admin);
  app.route("/api/v1/admin/academic", createAdminAcademicRouter(databaseService));
  app.route("/api/v1/admin/students", createAdminStudentsRouter(databaseService));
  app.route("/api/v1/admin/faculty", createAdminFacultyRouter(databaseService));
  app.route("/api/v1/admin/leadership", createAdminLeadershipRouter(databaseService));
  app.route("/api/v1/admin/fees", createAdminFeesConfigRouter(databaseService));
  app.route("/api/v1/admin/attendance", createAdminAttendanceConfigRouter(databaseService));
  app.route("/api/v1/admin/imports", createAdminImportsRouter(databaseService));
  app.route("/api/v1/admin/administration", createAdminAdministrationRouter(databaseService));
  app.route("/api/v1/admin/audit", createAdminAuditRouter(databaseService));

  app.notFound((c) => errorResponse(c, 404, "NOT_FOUND", "Route not found."));
  app.onError((err, c) => handleApiError(err, c));

  return app;
}

export default createApp();
