import type { MiddlewareHandler } from "hono";

export interface RequestVariables {
  requestId: string;
}

const SAFE_REQUEST_ID_RE = /^[a-zA-Z0-9._-]{8,64}$/;

/**
 * Assigns or propagates a validated X-Request-Id header on every request/response.
 */
export const requestIdMiddleware: MiddlewareHandler<{
  Variables: RequestVariables;
}> = async (c, next) => {
  const incoming = c.req.header("x-request-id")?.trim();
  const requestId =
    incoming && SAFE_REQUEST_ID_RE.test(incoming) ? incoming : globalThis.crypto.randomUUID();
  c.set("requestId", requestId);
  c.header("X-Request-Id", requestId);
  await next();
};
