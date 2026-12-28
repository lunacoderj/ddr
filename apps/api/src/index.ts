import { Hono } from "hono";
import { cors } from "hono/cors";
import type { PublicRepository } from "@ddr/db";
import {
  FirebaseIdentityToolkitAdapter,
  LocalDevFirebaseAuthAdapter,
  type FirebaseAuthProvider,
} from "./adapters/firebase-auth.ts";
import {
  createAdapters,
  isHostedEnvironment,
  resolveEmailAdapter,
  resolveStorageAdapter,
} from "./adapters/index.ts";
import { MemoryRateLimitProvider, UpstashRateLimitProvider } from "./adapters/rate-limit.ts";
import { LocalDevStorageProvider } from "./adapters/storage.ts";
import type { EmailProvider, RateLimitProvider, StorageProvider } from "./adapters/types.ts";
import { loadServerEnv, type WorkerBindings } from "./config/env.ts";
import { errorResponse, handleApiError } from "./middleware/error-handler.ts";
import { loggerMiddleware } from "./middleware/logger.ts";
import { requestIdMiddleware, type RequestVariables } from "./middleware/request-id.ts";
import { createAuthRouter } from "./routes/auth.ts";
import { createAuthV2Router } from "./routes/auth-v2.ts";
import { createAdminAcademicRouter } from "./routes/admin-academics.ts";
import { createAdminAdministrationRouter } from "./routes/admin-administration.ts";
import { createAdminAuditRouter } from "./routes/admin-audit.ts";
import {
  createAdminAttendanceConfigRouter,
  createAdminFeesConfigRouter,
} from "./routes/admin-config.ts";
import { createAdminCredentialsRouter } from "./routes/admin-credentials.ts";
import { createAdminFacultyRouter } from "./routes/admin-faculty.ts";
import { createAdminImportsRouter } from "./routes/admin-imports.ts";
import { createAdminLeadershipRouter } from "./routes/admin-leadership.ts";
import { createAdminStudentsRouter } from "./routes/admin-students.ts";
import { createAttendanceWorkflowRouter } from "./routes/attendance-workflow.ts";
import {
  createAdminDynamicAcademicRouter,
  createPublicDynamicAcademicRouter,
} from "./routes/dynamic-academics.ts";
import { createFeedbackRouter } from "./routes/feedback.ts";
import { createNotificationsRouter } from "./routes/notifications.ts";
import { createPaymentFeedbackRouter } from "./routes/payment-feedback.ts";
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
  /** Optional custom Firebase Auth provider override for tests. */
  firebaseAuthProvider?: FirebaseAuthProvider;
  /** Optional custom email provider override for tests. */
  emailProvider?: EmailProvider;
  /** Optional custom storage provider override for tests. */
  storageProvider?: StorageProvider;
}

export function createApp(options: CreateAppOptions = {}) {
  const app = new Hono<{ Bindings: WorkerBindings; Variables: RequestVariables }>();

  // Persistent per-app memory rate limiter for local dev/testing (never allowed in production).
  const sharedMemoryRateLimiter = new MemoryRateLimitProvider();
  const sharedLocalStorage = new LocalDevStorageProvider();
  let sharedLocalFirebase: LocalDevFirebaseAuthAdapter | null = null;
  let cachedRestFirebase: { key: string; adapter: FirebaseIdentityToolkitAdapter } | null = null;

  const resolveFirebaseAuth = (rawEnv: Record<string, unknown>): FirebaseAuthProvider => {
    if (options.firebaseAuthProvider) return options.firebaseAuthProvider;
    const env = loadServerEnv(rawEnv);
    const apiKey = typeof rawEnv.FIREBASE_WEB_API_KEY === "string" ? rawEnv.FIREBASE_WEB_API_KEY : "";
    if (apiKey.trim()) {
      const projectId = typeof rawEnv.FIREBASE_PROJECT_ID === "string" ? rawEnv.FIREBASE_PROJECT_ID : "";
      const clientEmail = typeof rawEnv.FIREBASE_CLIENT_EMAIL === "string" ? rawEnv.FIREBASE_CLIENT_EMAIL : "";
      const privateKeyPem = typeof rawEnv.FIREBASE_PRIVATE_KEY === "string" ? rawEnv.FIREBASE_PRIVATE_KEY : "";
      const cacheKey = `${apiKey}:${projectId}:${clientEmail}`;
      if (!cachedRestFirebase || cachedRestFirebase.key !== cacheKey) {
        cachedRestFirebase = {
          key: cacheKey,
          adapter: new FirebaseIdentityToolkitAdapter(
            apiKey,
            projectId && clientEmail && privateKeyPem
              ? { projectId, clientEmail, privateKeyPem }
              : undefined,
          ),
        };
      }
      return cachedRestFirebase.adapter;
    }
    if (!sharedLocalFirebase) {
      sharedLocalFirebase = new LocalDevFirebaseAuthAdapter(env.APP_ENV, env.NODE_ENV);
    }
    return sharedLocalFirebase;
  };

  const resolveEmailProvider = (rawEnv: Record<string, unknown>): EmailProvider => {
    if (options.emailProvider) return options.emailProvider;
    const env = loadServerEnv(rawEnv);
    return resolveEmailAdapter(env);
  };

  const resolveStorage = (rawEnv: Record<string, unknown>, bindings: WorkerBindings): StorageProvider => {
    if (options.storageProvider) return options.storageProvider;
    const env = loadServerEnv(rawEnv);
    return resolveStorageAdapter(env, bindings, sharedLocalStorage);
  };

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
    if (isHostedEnvironment(env)) {
      throw new Error("SECURITY BLOCK: in-memory rate limiter is forbidden in staging and production (use upstash).");
    }
    return sharedMemoryRateLimiter;
  };

  const databaseService =
    options.databaseService ??
    createDatabaseService(options.repositories ?? options.repository);

  app.use("*", requestIdMiddleware);
  app.use("*", loggerMiddleware);

  // Global API security headers (Phase 7 Stage 2)
  app.use("*", async (c, next) => {
    await next();
    c.header("X-Content-Type-Options", "nosniff");
    c.header("X-Frame-Options", "DENY");
    c.header("Referrer-Policy", "no-referrer");
    const env = loadServerEnv(c.env ?? {});
    if (env.APP_ENV === "production" || env.APP_ENV === "staging") {
      c.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
  });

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
  app.route(
    "/api/v1/public/academic",
    createPublicDynamicAcademicRouter(databaseService, resolveStorage),
  );

  // Phase 5 authentication & protected RBAC routers
  app.route("/api/v1/auth", createAuthRouter({ databaseService, resolveRateLimiter }));
  // Phase 6 Stages 11–12 updated Firebase/username/email-OTP/accountant-workstation auth router
  app.route(
    "/api/v1/auth/v2",
    createAuthV2Router({
      databaseService,
      resolveRateLimiter,
      resolveFirebaseAuth,
      resolveEmailProvider,
    }),
  );
  const protectedRouters = createProtectedRouters(databaseService);
  app.route("/api/v1/attendance/workflow", createAttendanceWorkflowRouter(databaseService));
  app.route("/api/v1/attendance", protectedRouters.attendance);
  app.route("/api/v1/notifications", createNotificationsRouter(databaseService));
  app.route("/api/v1/fees", protectedRouters.fees);
  app.route("/api/v1/admin", protectedRouters.admin);
  app.route("/api/v1/admin/academic", createAdminAcademicRouter(databaseService));
  app.route(
    "/api/v1/admin/academic-content",
    createAdminDynamicAcademicRouter(databaseService, resolveStorage),
  );
  app.route("/api/v1/admin/students", createAdminStudentsRouter(databaseService));
  app.route("/api/v1/admin/faculty", createAdminFacultyRouter(databaseService));
  app.route("/api/v1/admin/leadership", createAdminLeadershipRouter(databaseService));
  app.route("/api/v1/admin/fees", createAdminFeesConfigRouter(databaseService));
  app.route("/api/v1/admin/attendance", createAdminAttendanceConfigRouter(databaseService));
  app.route("/api/v1/admin/imports", createAdminImportsRouter(databaseService));
  app.route("/api/v1/admin/administration", createAdminAdministrationRouter(databaseService));
  app.route("/api/v1/admin/audit", createAdminAuditRouter(databaseService));
  app.route("/api/v1/admin/credentials", createAdminCredentialsRouter(databaseService, resolveFirebaseAuth));
  app.route("/api/v1/feedback", createFeedbackRouter(databaseService, resolveStorage));
  app.route("/api/v1/payment-feedback", createPaymentFeedbackRouter(databaseService));

  app.notFound((c) => errorResponse(c, 404, "NOT_FOUND", "Route not found."));
  app.onError((err, c) => handleApiError(err, c));

  return app;
}

const workerApp = createApp();

export async function runScheduledCleanup(env: WorkerBindings = {}) {
  const serverEnv = loadServerEnv(env);
  const databaseService = createDatabaseService();
  const resolution = databaseService.resolve(serverEnv, env);
  if (resolution.status !== "connected" || !resolution.repos?.authV2Repo) {
    return { skipped: true as const, reason: resolution.status };
  }
  try {
    const purged = await resolution.repos.authV2Repo.purgeExpiredAuthArtifacts(60);
    const deadlines = resolution.repos.attendanceWorkflowRepo
      ? await resolution.repos.attendanceWorkflowRepo.processDueAttendanceDeadlines(new Date())
      : null;
    return { skipped: false as const, ...purged, deadlines };
  } finally {
    await resolution.close().catch(() => {});
  }
}

export default {
  fetch: workerApp.fetch,
  async scheduled(
    _event: ScheduledController,
    env: WorkerBindings,
    ctx: ExecutionContext,
  ) {
    ctx.waitUntil(
      runScheduledCleanup(env).catch((err) => {
        console.error(
          JSON.stringify({
            level: "error",
            event: "scheduled_cleanup_failed",
            message: err instanceof Error ? err.message : "unknown_error",
            timestamp: new Date().toISOString(),
          }),
        );
      }),
    );
  },
};
