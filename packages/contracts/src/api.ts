import { z } from "zod";
import {
  AppEnvSchema,
  CollegeSlugSchema,
  EnquirySourceSchema,
  EnquiryStatusSchema,
} from "./enums.ts";
import { AdmissionEnquirySchema } from "./public.ts";

/**
 * Shared v1 API response envelopes and public endpoint query/payload contracts.
 */
export interface ApiPaginationMeta {
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
}

export interface ApiSuccessEnvelope<T> {
  ok: true;
  data: T;
  requestId: string;
  meta?: ApiPaginationMeta;
}

export const ApiErrorCodeSchema = z.enum([
  "VALIDATION_ERROR",
  "NOT_FOUND",
  "RATE_LIMITED",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "CONFLICT",
  "DATABASE_UNAVAILABLE",
  "SERVICE_UNAVAILABLE",
  "INTERNAL_ERROR",
]);
export type ApiErrorCode = z.infer<typeof ApiErrorCodeSchema>;

export interface ApiErrorEnvelope {
  ok: false;
  error: {
    code: ApiErrorCode;
    message: string;
    fieldErrors?: Record<string, string>;
  };
  requestId: string;
}

export const V1HealthDataSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  service: z.string(),
  version: z.string(),
  environment: AppEnvSchema,
  database: z.enum(["connected", "unconfigured", "unavailable"]),
  timestamp: z.string(),
});
export type V1HealthData = z.infer<typeof V1HealthDataSchema>;

export const PublicListQuerySchema = z.object({
  collegeSlug: CollegeSlugSchema.optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type PublicListQuery = z.infer<typeof PublicListQuerySchema>;

export const PublicEventsQuerySchema = PublicListQuerySchema.extend({
  kind: z.enum(["all", "event", "achievement"]).default("all"),
});
export type PublicEventsQuery = z.infer<typeof PublicEventsQuerySchema>;

export const PublicEnquiryCreateSchema = AdmissionEnquirySchema.extend({
  source: EnquirySourceSchema.default("api"),
});
export type PublicEnquiryCreateInput = z.infer<typeof PublicEnquiryCreateSchema>;

export const PublicEnquiryCreateResponseSchema = z.object({
  id: z.string().uuid(),
  referenceCode: z.string(),
  status: EnquiryStatusSchema,
  persisted: z.literal(true),
  receivedAtIso: z.string(),
});
export type PublicEnquiryCreateResponse = z.infer<typeof PublicEnquiryCreateResponseSchema>;
