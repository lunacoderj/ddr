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
 * Backend-enforced RBAC login roles (strictly 5 login roles).
 * Faculty is a non-login academic profile ONLY and is NOT in this enum.
 */
export const UserRoleSchema = z.enum([
  "super_admin",
  "principal",
  "accountant",
  "attendant",
  "student",
]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const LOGIN_ROLES = UserRoleSchema.options;

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: "Super Admin",
  principal: "Principal",
  accountant: "Accountant",
  attendant: "Attendant",
  student: "Student",
};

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

/**
 * Phase 4 domain lifecycle enums shared across DB, API, Web, and Mobile.
 */
export const AccountStatusSchema = z.enum([
  "pending",
  "active",
  "suspended",
  "deactivated",
]);
export type AccountStatus = z.infer<typeof AccountStatusSchema>;

export const EnquiryStatusSchema = z.enum([
  "new",
  "contacted",
  "follow_up",
  "admitted",
  "closed",
]);
export type EnquiryStatus = z.infer<typeof EnquiryStatusSchema>;

export const EnquirySourceSchema = z.enum(["web", "mobile", "api"]);
export type EnquirySource = z.infer<typeof EnquirySourceSchema>;

export const AttendanceStatusSchema = z.enum([
  "present",
  "absent",
  "late",
  "excused",
]);
export type AttendanceStatus = z.infer<typeof AttendanceStatusSchema>;

export const LedgerEntryTypeSchema = z.enum([
  "debit",
  "credit",
  "adjustment",
  "refund",
  "fine",
  "waiver",
]);
export type LedgerEntryType = z.infer<typeof LedgerEntryTypeSchema>;

export const PaymentModeSchema = z.enum([
  "online",
  "cash",
  "upi",
  "bank_transfer",
  "cheque",
  "dd",
]);
export type PaymentMode = z.infer<typeof PaymentModeSchema>;

export const PaymentStatusSchema = z.enum([
  "initiated",
  "pending",
  "captured",
  "failed",
  "refunded",
  "reconciling",
]);
export type PaymentStatus = z.infer<typeof PaymentStatusSchema>;

export const RefundStatusSchema = z.enum([
  "requested",
  "approved",
  "rejected",
  "processed",
]);
export type RefundStatus = z.infer<typeof RefundStatusSchema>;

export const DeviceStatusSchema = z.enum([
  "active",
  "pending_approval",
  "revoked",
]);
export type DeviceStatus = z.infer<typeof DeviceStatusSchema>;

export const WorkstationStatusSchema = z.enum([
  "active",
  "pending_approval",
  "revoked",
]);
export type WorkstationStatus = z.infer<typeof WorkstationStatusSchema>;

export const NotificationChannelSchema = z.enum([
  "in_app",
  "push",
  "sms",
  "email",
]);
export type NotificationChannel = z.infer<typeof NotificationChannelSchema>;

export const NotificationStatusSchema = z.enum([
  "queued",
  "sent",
  "delivered",
  "failed",
]);
export type NotificationStatus = z.infer<typeof NotificationStatusSchema>;

