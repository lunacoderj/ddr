import type { MiddlewareHandler } from "hono";
import type { RequestVariables } from "./request-id.ts";

/**
 * Structured JSON access logger.
 * NEVER logs request bodies, authorization headers, cookies, phone numbers, or secrets.
 */
export const loggerMiddleware: MiddlewareHandler<{
  Variables: RequestVariables;
}> = async (c, next) => {
  const startedAt = Date.now();
  await next();
  const durationMs = Date.now() - startedAt;

  // Skip noisy logs during node:test runs unless explicitly enabled
  if (
    typeof process !== "undefined" &&
    process.env?.NODE_TEST_CONTEXT &&
    process.env?.DDR_API_LOG_IN_TEST !== "true"
  ) {
    return;
  }

  const entry = {
    level: c.res.status >= 500 ? "error" : c.res.status >= 400 ? "warn" : "info",
    requestId: c.get("requestId"),
    method: c.req.method,
    path: c.req.path,
    status: c.res.status,
    durationMs,
    timestamp: new Date().toISOString(),
  };

  console.log(JSON.stringify(entry));
};
