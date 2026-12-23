import { z } from "zod";

/**
 * The three constituent colleges of DDR Group of Institutions.
 * No course, fee, or faculty data is invented here.
 */
export const CollegeSlugSchema = z.enum(["paramedical", "nursing", "physiotherapy"]);
export type CollegeSlug = z.infer<typeof CollegeSlugSchema>;

export const COLLEGE_SLUGS = CollegeSlugSchema.options;

export const COLLEGE_LABELS: Record<CollegeSlug, string> = {
  paramedical: "Paramedical",
  nursing: "Nursing",
  physiotherapy: "Physiotherapy",
};

/**
 * Backend-enforced RBAC roles.
 */
export const UserRoleSchema = z.enum([
  "super_admin",
  "principal",
  "faculty",
  "student",
  "accountant",
]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const AppEnvSchema = z.enum(["development", "staging", "production"]);
export type AppEnv = z.infer<typeof AppEnvSchema>;

export const StorageProviderSchema = z.enum(["local", "r2"]);
export type StorageProviderMode = z.infer<typeof StorageProviderSchema>;

export const CacheProviderSchema = z.enum(["memory", "upstash"]);
export type CacheProviderMode = z.infer<typeof CacheProviderSchema>;

export const RateLimitProviderSchema = z.enum(["memory", "upstash"]);
export type RateLimitProviderMode = z.infer<typeof RateLimitProviderSchema>;

export const OtpProviderSchema = z.enum(["dev_simulator", "dlt_sms"]);
export type OtpProviderMode = z.infer<typeof OtpProviderSchema>;

export const EmailProviderSchema = z.enum(["console", "smtp", "resend"]);
export type EmailProviderMode = z.infer<typeof EmailProviderSchema>;

export const PaymentProviderSchema = z.enum([
  "unconfigured",
  "razorpay_test",
  "razorpay_live",
]);
export type PaymentProviderMode = z.infer<typeof PaymentProviderSchema>;
