import { pgEnum } from "drizzle-orm/pg-core";

/**
 * PostgreSQL enums matching `@ddr/contracts` exactly.
 * Role enum is strictly limited to the five approved roles.
 */
export const collegeSlugEnum = pgEnum("college_slug", [
  "paramedical",
  "nursing",
  "physiotherapy",
]);

export const userRoleEnum = pgEnum("user_role", [
  "super_admin",
  "principal",
  "faculty",
  "student",
  "accountant",
]);

export const accountStatusEnum = pgEnum("account_status", [
  "pending",
  "active",
  "suspended",
  "deactivated",
]);

export const enquiryStatusEnum = pgEnum("enquiry_status", [
  "new",
  "contacted",
  "follow_up",
  "admitted",
  "closed",
]);

export const enquirySourceEnum = pgEnum("enquiry_source", [
  "web",
  "mobile",
  "api",
]);

export const attendanceStatusEnum = pgEnum("attendance_status", [
  "present",
  "absent",
  "late",
  "excused",
]);

export const ledgerEntryTypeEnum = pgEnum("ledger_entry_type", [
  "debit",
  "credit",
  "adjustment",
  "refund",
  "fine",
  "waiver",
]);

export const paymentModeEnum = pgEnum("payment_mode", [
  "online",
  "cash",
  "upi",
  "bank_transfer",
  "cheque",
  "dd",
]);

export const paymentStatusEnum = pgEnum("payment_status", [
  "initiated",
  "pending",
  "captured",
  "failed",
  "refunded",
  "reconciling",
]);

export const refundKindEnum = pgEnum("refund_kind", [
  "refund",
  "adjustment",
  "waiver",
]);

export const refundStatusEnum = pgEnum("refund_status", [
  "requested",
  "approved",
  "rejected",
  "processed",
]);

export const deviceStatusEnum = pgEnum("device_status", [
  "active",
  "pending_approval",
  "revoked",
]);

export const workstationStatusEnum = pgEnum("workstation_status", [
  "active",
  "pending_approval",
  "revoked",
]);

export const notificationChannelEnum = pgEnum("notification_channel", [
  "in_app",
  "push",
  "sms",
  "email",
]);

export const notificationStatusEnum = pgEnum("notification_status", [
  "queued",
  "sent",
  "delivered",
  "failed",
]);

export const otpPurposeEnum = pgEnum("otp_purpose", [
  "login",
  "account_recovery",
  "mobile_change",
]);

export const otpProviderEnum = pgEnum("otp_provider", [
  "dev_simulator",
  "supabase_auth",
  "dlt_sms",
]);

export const mobileChangeStatusEnum = pgEnum("mobile_change_status", [
  "requested",
  "approved",
  "rejected",
  "completed",
]);

export const bulkImportEntityEnum = pgEnum("bulk_import_entity", [
  "students",
  "faculty",
  "departments",
  "academic_programs",
  "courses",
  "subjects",
  "classes",
  "sections",
  "fee_structures",
]);

export const bulkImportJobStatusEnum = pgEnum("bulk_import_job_status", [
  "uploaded",
  "mapped",
  "validating",
  "preview_ready",
  "committing",
  "completed",
  "completed_with_errors",
  "failed",
  "cancelled",
]);

export const bulkImportRowStatusEnum = pgEnum("bulk_import_row_status", [
  "pending",
  "valid",
  "invalid",
  "duplicate",
  "imported",
  "failed",
]);
