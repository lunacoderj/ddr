import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { ApiErrorCode, ApiErrorEnvelope, ApiPaginationMeta, ApiSuccessEnvelope } from "@ddr/contracts";
import type { WorkerBindings } from "../config/env.ts";
import type { RequestVariables } from "./request-id.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ApiContext = Context<{ Bindings: WorkerBindings; Variables: any }, any, any>;

export class ApiError extends Error {
  readonly status: ContentfulStatusCode;
  readonly code: ApiErrorCode;
  readonly fieldErrors?: Record<string, string>;

  constructor(
    status: ContentfulStatusCode,
    code: ApiErrorCode,
    message: string,
    fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export function okResponse<T>(
  c: ApiContext,
  data: T,
  status: ContentfulStatusCode = 200,
  meta?: ApiPaginationMeta,
) {
  const body: ApiSuccessEnvelope<T> = {
    ok: true,
    data,
    requestId: c.get("requestId"),
    ...(meta ? { meta } : {}),
  };
  return c.json(body, status);
}

export function errorResponse(
  c: ApiContext,
  status: ContentfulStatusCode,
  code: ApiErrorCode,
  message: string,
  fieldErrors?: Record<string, string>,
) {
  const body: ApiErrorEnvelope = {
    ok: false,
    error: {
      code,
      message,
      ...(fieldErrors && Object.keys(fieldErrors).length > 0 ? { fieldErrors } : {}),
    },
    requestId: c.get("requestId"),
  };
  return c.json(body, status);
}

export function handleApiError(err: Error, c: ApiContext) {
  if (err instanceof ApiError) {
    return errorResponse(c, err.status, err.code, err.message, err.fieldErrors);
  }

  // Log only safe error metadata — never leak stack traces or DB secrets to clients.
  console.error(
    JSON.stringify({
      level: "error",
      requestId: c.get("requestId"),
      event: "unhandled_api_error",
      errorName: err.name,
      message: err.message,
      timestamp: new Date().toISOString(),
    }),
  );

  return errorResponse(c, 500, "INTERNAL_ERROR", "An unexpected internal error occurred.");
}
