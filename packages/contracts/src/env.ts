import { z } from "zod";
import {
  AppEnvSchema,
  CacheProviderSchema,
  EmailProviderSchema,
  OtpProviderSchema,
  PaymentProviderSchema,
  RateLimitProviderSchema,
  StorageProviderSchema,
} from "./enums.ts";

/**
 * Common pagination query/response contracts.
 */
export const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;

export const HealthResponseSchema = z.object({
  ok: z.literal(true),
  service: z.string(),
  version: z.string(),
  environment: AppEnvSchema,
  timestamp: z.string(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const AdapterMetaResponseSchema = z.object({
  environment: AppEnvSchema,
  adapters: z.object({
    storage: StorageProviderSchema,
    cache: CacheProviderSchema,
    rateLimit: RateLimitProviderSchema,
    sms: OtpProviderSchema,
    email: EmailProviderSchema,
    payment: PaymentProviderSchema,
  }),
  warnings: z.array(z.string()),
});
export type AdapterMetaResponse = z.infer<typeof AdapterMetaResponseSchema>;

/**
 * Runtime environment schema with fail-closed production safety guards.
 * Prevents dev-only simulators or test payment modes from booting in production.
 */
export const ServerEnvSchema = z
  .object({
    APP_ENV: AppEnvSchema.default("development"),
    NODE_ENV: z.string().optional(),
    APP_VERSION: z.string().default("0.1.0"),
    CORS_ALLOWED_ORIGINS: z.string().default("http://localhost:3000,http://localhost:3001"),

    DATABASE_URL: z.string().optional(),
    // Reserved / UNUSED by runtime: backend connects directly to PostgreSQL via DATABASE_URL
    // (or Hyperdrive), authenticates via Firebase Auth, and stores media in Cloudflare R2.
    // Do NOT configure SUPABASE_SERVICE_ROLE_KEY in Worker staging/production secrets.
    SUPABASE_URL: z.string().optional(),
    SUPABASE_ANON_KEY: z.string().optional(),
    SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),

    STORAGE_PROVIDER: StorageProviderSchema.default("local"),
    LOCAL_STORAGE_DIR: z.string().default(".local-storage"),
    R2_BUCKET_NAME: z.string().optional(),
    R2_PUBLIC_BASE_URL: z.string().optional(),

    CACHE_PROVIDER: CacheProviderSchema.default("memory"),
    RATE_LIMIT_PROVIDER: RateLimitProviderSchema.default("memory"),
    UPSTASH_REDIS_REST_URL: z.string().optional(),
    UPSTASH_REDIS_REST_TOKEN: z.string().optional(),

    OTP_PROVIDER: OtpProviderSchema.default("dev_simulator"),
    DEV_OTP_TTL_SECONDS: z.coerce.number().int().min(30).max(900).default(300),
    DEV_OTP_LOG_CODE: z
      .enum(["true", "false"])
      .optional()
      .transform((v) => v !== "false"),

    EMAIL_PROVIDER: EmailProviderSchema.default("console"),
    EMAIL_FROM: z.string().optional(),
    EMAIL_API_KEY: z.string().optional(),

    // Firebase Auth server-only configuration (NEVER expose private key to browser/mobile!)
    FIREBASE_WEB_API_KEY: z.string().optional(),
    FIREBASE_PROJECT_ID: z.string().optional(),
    FIREBASE_CLIENT_EMAIL: z.string().optional(),
    FIREBASE_PRIVATE_KEY: z.string().optional(),

    PAYMENT_PROVIDER: PaymentProviderSchema.default("unconfigured"),
    RAZORPAY_KEY_ID: z.string().optional(),
    RAZORPAY_KEY_SECRET: z.string().optional(),
    RAZORPAY_WEBHOOK_SECRET: z.string().optional(),

    SESSION_SECRET: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    const isProd = env.APP_ENV === "production" || env.NODE_ENV === "production";
    const isHosted = isProd || env.APP_ENV === "staging";

    if (isHosted) {
      if (env.OTP_PROVIDER === "dev_simulator") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["OTP_PROVIDER"],
          message: "CRITICAL: dev_simulator OTP provider is forbidden in staging and production.",
        });
      }
      if (env.EMAIL_PROVIDER === "console") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["EMAIL_PROVIDER"],
          message: "CRITICAL: console email provider is forbidden in staging and production.",
        });
      }
      if (env.EMAIL_PROVIDER === "resend" && (!env.EMAIL_API_KEY?.trim() || !env.EMAIL_FROM?.trim())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["EMAIL_API_KEY"],
          message: "EMAIL_API_KEY and EMAIL_FROM are required when EMAIL_PROVIDER=resend in staging and production.",
        });
      }
      if (env.STORAGE_PROVIDER === "local") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["STORAGE_PROVIDER"],
          message: "CRITICAL: local storage adapter is forbidden in staging and production (use r2).",
        });
      }
      if (env.CACHE_PROVIDER === "memory") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["CACHE_PROVIDER"],
          message: "CRITICAL: in-memory cache is forbidden in staging and production (use upstash).",
        });
      }
      if (env.RATE_LIMIT_PROVIDER === "memory") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["RATE_LIMIT_PROVIDER"],
          message: "CRITICAL: in-memory rate limiter is forbidden in staging and production (use upstash).",
        });
      }
    }

    if (isProd) {
      if (env.PAYMENT_PROVIDER === "razorpay_test") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["PAYMENT_PROVIDER"],
          message: "CRITICAL: razorpay_test is forbidden in production (use razorpay_live).",
        });
      }
      if (env.PAYMENT_PROVIDER === "razorpay_live") {
        if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET || !env.RAZORPAY_WEBHOOK_SECRET) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["RAZORPAY_KEY_ID"],
            message: "RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET are required for razorpay_live.",
          });
        }
        if (env.RAZORPAY_KEY_ID?.startsWith("rzp_test_")) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["RAZORPAY_KEY_ID"],
            message: "CRITICAL: Razorpay test key cannot be used when PAYMENT_PROVIDER=razorpay_live.",
          });
        }
      }
    }

    if (env.CACHE_PROVIDER === "upstash" || env.RATE_LIMIT_PROVIDER === "upstash") {
      if (!env.UPSTASH_REDIS_REST_URL || !env.UPSTASH_REDIS_REST_TOKEN) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["UPSTASH_REDIS_REST_URL"],
          message: "UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required when using upstash.",
        });
      }
    }

    if (env.PAYMENT_PROVIDER === "razorpay_test") {
      if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["RAZORPAY_KEY_ID"],
          message: "RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are required for razorpay_test.",
        });
      }
      if (env.RAZORPAY_KEY_ID?.startsWith("rzp_live_")) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["RAZORPAY_KEY_ID"],
          message: "CRITICAL: Razorpay live key cannot be used when PAYMENT_PROVIDER=razorpay_test.",
        });
      }
    }
  });

export type ServerEnv = z.infer<typeof ServerEnvSchema>;
