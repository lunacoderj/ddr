import { Hono } from "hono";
import { cors } from "hono/cors";
import { createAdapters } from "./adapters/index.ts";
import { loadServerEnv, type WorkerBindings } from "./config/env.ts";

export function createApp() {
  const app = new Hono<{ Bindings: WorkerBindings }>();

  app.use("*", async (c, next) => {
    const env = loadServerEnv(c.env ?? {});
    const allowedOrigins = env.CORS_ALLOWED_ORIGINS.split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const corsMiddleware = cors({
      origin: (origin) => (allowedOrigins.includes(origin) ? origin : ""),
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type", "Authorization"],
      credentials: true,
    });
    return corsMiddleware(c, next);
  });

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
      return c.json({ error: "Not found" }, 404);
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

  app.notFound((c) => c.json({ error: "Not found" }, 404));

  app.onError((err, c) => {
    console.error("Unhandled API error:", err.message);
    return c.json({ error: "Internal server error" }, 500);
  });

  return app;
}

export default createApp();
