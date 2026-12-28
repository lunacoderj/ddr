import type { MiddlewareHandler } from "hono";
import type { RateLimitProvider } from "../adapters/types.ts";
import type { WorkerBindings } from "../config/env.ts";
import { errorResponse } from "./error-handler.ts";
import type { RequestVariables } from "./request-id.ts";

export interface RateLimitOptions {
  keyPrefix: string;
  limit: number;
  windowSeconds: number;
  resolveProvider: (env: Record<string, unknown>) => RateLimitProvider;
}

function getClientIp(headers: Headers): string {
  const cfIp = headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  return "unknown";
}

/**
 * Rate-limit middleware backed by the pluggable RateLimitProvider adapter
 * (in-memory in local dev, Upstash Redis in production).
 */
export function createRateLimitMiddleware(
  options: RateLimitOptions,
): MiddlewareHandler<{ Bindings: WorkerBindings; Variables: RequestVariables }> {
  return async (c, next) => {
    const provider = options.resolveProvider(c.env ?? {});
    const ip = getClientIp(c.req.raw.headers);
    const key = `${options.keyPrefix}:${ip}`;
    let result;
    try {
      result = await provider.check(key, options.limit, options.windowSeconds);
    } catch {
      // Fail closed when distributed rate limiter (Upstash) is unavailable — never bypass!
      return errorResponse(
        c,
        503,
        "SERVICE_UNAVAILABLE",
        "Rate limiting service is temporarily unavailable. Please try again shortly.",
      );
    }

    c.header("X-RateLimit-Limit", String(options.limit));
    c.header("X-RateLimit-Remaining", String(Math.max(0, result.remaining)));

    if (!result.allowed) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((result.resetAtUnixMs - Date.now()) / 1000),
      );
      c.header("Retry-After", String(retryAfterSec));
      return errorResponse(
        c,
        429,
        "RATE_LIMITED",
        "Too many requests. Please wait before trying again.",
      );
    }

    await next();
  };
}
