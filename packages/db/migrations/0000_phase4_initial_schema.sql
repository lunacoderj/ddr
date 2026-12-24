CREATE TYPE "public"."account_status" AS ENUM('pending', 'active', 'suspended', 'deactivated');--> statement-breakpoint
CREATE TYPE "public"."attendance_status" AS ENUM('present', 'absent', 'late', 'excused');--> statement-breakpoint
CREATE TYPE "public"."college_slug" AS ENUM('paramedical', 'nursing', 'physiotherapy');--> statement-breakpoint
CREATE TYPE "public"."device_status" AS ENUM('active', 'pending_approval', 'revoked');--> statement-breakpoint
CREATE TYPE "public"."enquiry_source" AS ENUM('web', 'mobile', 'api');--> statement-breakpoint
CREATE TYPE "public"."enquiry_status" AS ENUM('new', 'contacted', 'follow_up', 'admitted', 'closed');--> statement-breakpoint
CREATE TYPE "public"."ledger_entry_type" AS ENUM('debit', 'credit', 'adjustment', 'refund', 'fine', 'waiver');--> statement-breakpoint
CREATE TYPE "public"."notification_channel" AS ENUM('in_app', 'push', 'sms', 'email');--> statement-breakpoint
CREATE TYPE "public"."notification_status" AS ENUM('queued', 'sent', 'delivered', 'failed');--> statement-breakpoint
CREATE TYPE "public"."payment_mode" AS ENUM('online', 'cash', 'upi', 'bank_transfer', 'cheque', 'dd');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('initiated', 'pending', 'captured', 'failed', 'refunded', 'reconciling');--> statement-breakpoint
CREATE TYPE "public"."refund_kind" AS ENUM('refund', 'adjustment', 'waiver');--> statement-breakpoint
CREATE TYPE "public"."refund_status" AS ENUM('requested', 'approved', 'rejected', 'processed');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('super_admin', 'principal', 'faculty', 'student', 'accountant');--> statement-breakpoint
CREATE TYPE "public"."workstation_status" AS ENUM('active', 'pending_approval', 'revoked');--> statement-breakpoint
CREATE TABLE "class_teacher_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"faculty_id" uuid NOT NULL,
	"class_id" uuid NOT NULL,
	"section_id" uuid NOT NULL,
	"academic_year_id" uuid NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"assigned_from" date DEFAULT now() NOT NULL,
	"assigned_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "faculty_course_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"faculty_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"subject_id" uuid,
	"section_id" uuid,
	"academic_year_id" uuid NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "faculty_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"college_id" uuid NOT NULL,
	"department_id" uuid,
	"employee_code" varchar(40) NOT NULL,
	"full_name" varchar(160) NOT NULL,
	"designation" varchar(120) NOT NULL,
	"qualification" varchar(200),
	"photo_url" varchar(500),
	"is_active" boolean DEFAULT true NOT NULL,
	"is_public_listed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "faculty_profiles_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "faculty_profiles_employee_code_unique" UNIQUE("employee_code")
);
--> statement-breakpoint
CREATE TABLE "student_admissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" uuid NOT NULL,
	"college_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"academic_year_id" uuid NOT NULL,
	"enquiry_id" uuid,
	"admission_number" varchar(48) NOT NULL,
	"admitted_on" date NOT NULL,
	"quota_category" varchar(64),
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_admissions_admission_number_unique" UNIQUE("admission_number")
);
--> statement-breakpoint
CREATE TABLE "student_enrollments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" uuid NOT NULL,
	"college_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"class_id" uuid NOT NULL,
	"section_id" uuid NOT NULL,
	"academic_year_id" uuid NOT NULL,
	"roll_number" varchar(32),
	"status" varchar(32) DEFAULT 'enrolled' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "student_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"college_id" uuid NOT NULL,
	"admission_number" varchar(48) NOT NULL,
	"full_name" varchar(160) NOT NULL,
	"date_of_birth" date,
	"gender" varchar(32),
	"guardian_name" varchar(160),
	"status" varchar(32) DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_profiles_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "student_profiles_admission_number_unique" UNIQUE("admission_number")
);
--> statement-breakpoint
CREATE TABLE "account_status_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"previous_status" "account_status",
	"new_status" "account_status" NOT NULL,
	"reason" text NOT NULL,
	"changed_by_user_id" uuid,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "device_registrations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"device_fingerprint_hash" varchar(128) NOT NULL,
	"device_label" varchar(120),
	"platform" varchar(32),
	"status" "device_status" DEFAULT 'pending_approval' NOT NULL,
	"approved_by_user_id" uuid,
	"last_seen_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_college_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"college_id" uuid NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_mobile_numbers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"mobile_e164" varchar(20) NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"is_verified" boolean DEFAULT false NOT NULL,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_mobile_numbers_mobile_e164_unique" UNIQUE("mobile_e164")
);
--> statement-breakpoint
CREATE TABLE "user_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"full_name" varchar(160) NOT NULL,
	"email" varchar(160),
	"primary_mobile" varchar(20),
	"account_status" "account_status" DEFAULT 'pending' NOT NULL,
	"is_protected_super_admin" boolean DEFAULT false NOT NULL,
	"activated_at" timestamp with time zone,
	"deactivated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_profiles_primary_mobile_unique" UNIQUE("primary_mobile")
);
--> statement-breakpoint
CREATE TABLE "user_role_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"role" "user_role" NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"assigned_by_user_id" uuid,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admission_enquiries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference_code" varchar(40) NOT NULL,
	"college_id" uuid NOT NULL,
	"preferred_course_id" uuid,
	"preferred_course_text" varchar(120),
	"applicant_name" varchar(120) NOT NULL,
	"mobile_number" varchar(20) NOT NULL,
	"email" varchar(160),
	"qualification" varchar(120),
	"message" text,
	"consent_accepted" boolean NOT NULL,
	"consent_accepted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" "enquiry_status" DEFAULT 'new' NOT NULL,
	"follow_up_notes" text,
	"follow_up_due_at" timestamp with time zone,
	"assigned_to_user_id" uuid,
	"source" "enquiry_source" DEFAULT 'api' NOT NULL,
	"request_id" varchar(64),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admission_enquiries_reference_code_unique" UNIQUE("reference_code"),
	CONSTRAINT "chk_enquiry_consent_true" CHECK ("admission_enquiries"."consent_accepted" = true)
);
--> statement-breakpoint
CREATE TABLE "attendance_corrections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"attendance_record_id" uuid NOT NULL,
	"previous_status" "attendance_status" NOT NULL,
	"new_status" "attendance_status" NOT NULL,
	"reason" text NOT NULL,
	"corrected_by_faculty_id" uuid NOT NULL,
	"is_class_teacher_correction" boolean DEFAULT false NOT NULL,
	"corrected_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "attendance_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"college_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"class_id" uuid NOT NULL,
	"section_id" uuid NOT NULL,
	"subject_id" uuid,
	"faculty_id" uuid NOT NULL,
	"session_date" date NOT NULL,
	"period_label" varchar(40) NOT NULL,
	"marked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "student_attendance_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"college_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"status" "attendance_status" NOT NULL,
	"marked_by_faculty_id" uuid NOT NULL,
	"remarks" text,
	"marked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_action_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_user_id" uuid,
	"target_user_id" uuid,
	"college_id" uuid,
	"action_type" varchar(80) NOT NULL,
	"reason" text NOT NULL,
	"request_id" varchar(64),
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"performed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" varchar(64),
	"actor_user_id" uuid,
	"actor_role" "user_role",
	"college_id" uuid,
	"action" varchar(120) NOT NULL,
	"entity_type" varchar(80) NOT NULL,
	"entity_id" varchar(120),
	"previous_state" jsonb,
	"new_state" jsonb,
	"ip_address" varchar(64),
	"user_agent" varchar(300),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_activity_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"college_id" uuid,
	"activity_type" varchar(80) NOT NULL,
	"request_id" varchar(64),
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "achievements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"college_id" uuid,
	"title" varchar(220) NOT NULL,
	"summary" text NOT NULL,
	"achieved_on" date,
	"image_document_id" uuid,
	"image_url" varchar(600),
	"is_published" boolean DEFAULT false NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"college_id" uuid,
	"title" varchar(220) NOT NULL,
	"summary" text NOT NULL,
	"body" text,
	"event_date" date,
	"location" varchar(180),
	"image_document_id" uuid,
	"image_url" varchar(600),
	"is_published" boolean DEFAULT false NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "facilities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"college_id" uuid,
	"title" varchar(180) NOT NULL,
	"category" varchar(80) NOT NULL,
	"description" text,
	"document_id" uuid,
	"image_url" varchar(600),
	"is_published" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gallery_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"college_id" uuid,
	"title" varchar(180) NOT NULL,
	"alt_text" varchar(240) NOT NULL,
	"document_id" uuid,
	"image_url" varchar(600) NOT NULL,
	"captured_on" date,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "media_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"college_id" uuid,
	"title" varchar(200) NOT NULL,
	"storage_provider" varchar(24) DEFAULT 'local' NOT NULL,
	"storage_key" varchar(500) NOT NULL,
	"public_url" varchar(600),
	"mime_type" varchar(120) NOT NULL,
	"size_bytes" integer DEFAULT 0 NOT NULL,
	"is_public" boolean DEFAULT false NOT NULL,
	"uploaded_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_documents_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "chk_media_size_non_neg" CHECK ("media_documents"."size_bytes" >= 0),
	CONSTRAINT "chk_media_provider" CHECK ("media_documents"."storage_provider" IN ('local', 'r2'))
);
--> statement-breakpoint
CREATE TABLE "notices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"college_id" uuid,
	"title" varchar(220) NOT NULL,
	"category" varchar(64) NOT NULL,
	"summary" text NOT NULL,
	"body" text,
	"attachment_document_id" uuid,
	"attachment_url" varchar(600),
	"is_published" boolean DEFAULT false NOT NULL,
	"published_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification_delivery_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"notification_id" uuid NOT NULL,
	"channel" "notification_channel" NOT NULL,
	"provider" varchar(48) NOT NULL,
	"status" "notification_status" NOT NULL,
	"provider_message_id" varchar(128),
	"error_message" text,
	"attempted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"college_id" uuid,
	"recipient_user_id" uuid,
	"title" varchar(180) NOT NULL,
	"body" text NOT NULL,
	"channel" "notification_channel" DEFAULT 'in_app' NOT NULL,
	"status" "notification_status" DEFAULT 'queued' NOT NULL,
	"scheduled_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "website_pages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(120) NOT NULL,
	"college_id" uuid,
	"title" varchar(200) NOT NULL,
	"summary" text,
	"body_markdown" text,
	"is_published" boolean DEFAULT false NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "website_pages_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "accountant_workstations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"college_id" uuid NOT NULL,
	"workstation_fingerprint_hash" varchar(128) NOT NULL,
	"label" varchar(120) NOT NULL,
	"status" "workstation_status" DEFAULT 'pending_approval' NOT NULL,
	"approved_by_user_id" uuid,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "accountant_workstations_workstation_fingerprint_hash_unique" UNIQUE("workstation_fingerprint_hash")
);
--> statement-breakpoint
CREATE TABLE "fee_components" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"fee_structure_id" uuid NOT NULL,
	"code" varchar(40) NOT NULL,
	"label" varchar(140) NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"is_mandatory" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_fee_component_amount_non_neg" CHECK ("fee_components"."amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "fee_installments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"assignment_id" uuid NOT NULL,
	"installment_number" integer NOT NULL,
	"due_date" date NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"paid_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"status" varchar(32) DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_installment_number_pos" CHECK ("fee_installments"."installment_number" > 0),
	CONSTRAINT "chk_installment_amount_pos" CHECK ("fee_installments"."amount" > 0),
	CONSTRAINT "chk_installment_paid_bounds" CHECK ("fee_installments"."paid_amount" >= 0 AND "fee_installments"."paid_amount" <= "fee_installments"."amount")
);
--> statement-breakpoint
CREATE TABLE "fee_ledger_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"college_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"assignment_id" uuid,
	"payment_id" uuid,
	"receipt_id" uuid,
	"entry_type" "ledger_entry_type" NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"currency" varchar(3) DEFAULT 'INR' NOT NULL,
	"idempotency_key" varchar(96) NOT NULL,
	"description" text NOT NULL,
	"created_by_user_id" uuid,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fee_ledger_entries_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "chk_ledger_amount_pos" CHECK ("fee_ledger_entries"."amount" > 0),
	CONSTRAINT "chk_ledger_currency_inr" CHECK ("fee_ledger_entries"."currency" = 'INR')
);
--> statement-breakpoint
CREATE TABLE "fee_structures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"college_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"academic_year_id" uuid NOT NULL,
	"name" varchar(160) NOT NULL,
	"total_amount" numeric(14, 2) NOT NULL,
	"currency" varchar(3) DEFAULT 'INR' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_fee_struct_total_non_neg" CHECK ("fee_structures"."total_amount" >= 0),
	CONSTRAINT "chk_fee_struct_currency_inr" CHECK ("fee_structures"."currency" = 'INR')
);
--> statement-breakpoint
CREATE TABLE "fine_penalty_policies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"college_id" uuid NOT NULL,
	"name" varchar(140) NOT NULL,
	"flat_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"daily_rate_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"grace_days" integer DEFAULT 0 NOT NULL,
	"max_penalty_amount" numeric(14, 2),
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_fine_flat_non_neg" CHECK ("fine_penalty_policies"."flat_amount" >= 0),
	CONSTRAINT "chk_fine_daily_non_neg" CHECK ("fine_penalty_policies"."daily_rate_amount" >= 0),
	CONSTRAINT "chk_fine_grace_non_neg" CHECK ("fine_penalty_policies"."grace_days" >= 0),
	CONSTRAINT "chk_fine_max_non_neg" CHECK ("fine_penalty_policies"."max_penalty_amount" IS NULL OR "fine_penalty_policies"."max_penalty_amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "offline_payment_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payment_id" uuid NOT NULL,
	"instrument_number" varchar(80),
	"bank_name" varchar(120),
	"branch_name" varchar(120),
	"instrument_date" date,
	"received_by_user_id" uuid NOT NULL,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "offline_payment_records_payment_id_unique" UNIQUE("payment_id")
);
--> statement-breakpoint
CREATE TABLE "online_payment_references" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payment_id" uuid NOT NULL,
	"provider" varchar(32) NOT NULL,
	"provider_order_id" varchar(96) NOT NULL,
	"provider_payment_id" varchar(96),
	"webhook_event_id" varchar(96),
	"signature_verified" boolean DEFAULT false NOT NULL,
	"raw_status" varchar(48),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "online_payment_references_payment_id_unique" UNIQUE("payment_id"),
	CONSTRAINT "online_payment_references_provider_order_id_unique" UNIQUE("provider_order_id"),
	CONSTRAINT "online_payment_references_provider_payment_id_unique" UNIQUE("provider_payment_id"),
	CONSTRAINT "online_payment_references_webhook_event_id_unique" UNIQUE("webhook_event_id"),
	CONSTRAINT "chk_online_provider_allowed" CHECK ("online_payment_references"."provider" IN ('razorpay_test', 'razorpay_live'))
);
--> statement-breakpoint
CREATE TABLE "payment_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"college_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"assignment_id" uuid NOT NULL,
	"installment_id" uuid,
	"payment_reference" varchar(64) NOT NULL,
	"idempotency_key" varchar(96) NOT NULL,
	"mode" "payment_mode" NOT NULL,
	"status" "payment_status" DEFAULT 'initiated' NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"currency" varchar(3) DEFAULT 'INR' NOT NULL,
	"recorded_by_user_id" uuid,
	"workstation_id" uuid,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_records_payment_reference_unique" UNIQUE("payment_reference"),
	CONSTRAINT "payment_records_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "chk_payment_amount_pos" CHECK ("payment_records"."amount" > 0),
	CONSTRAINT "chk_payment_currency_inr" CHECK ("payment_records"."currency" = 'INR')
);
--> statement-breakpoint
CREATE TABLE "receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payment_id" uuid NOT NULL,
	"college_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"receipt_number" varchar(48) NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"currency" varchar(3) DEFAULT 'INR' NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"issued_by_user_id" uuid,
	"is_voided" boolean DEFAULT false NOT NULL,
	"void_reason" text,
	"voided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "receipts_payment_id_unique" UNIQUE("payment_id"),
	CONSTRAINT "receipts_receipt_number_unique" UNIQUE("receipt_number"),
	CONSTRAINT "chk_receipt_amount_pos" CHECK ("receipts"."amount" > 0),
	CONSTRAINT "chk_receipt_currency_inr" CHECK ("receipts"."currency" = 'INR'),
	CONSTRAINT "chk_receipt_void_reason" CHECK ("receipts"."is_voided" = false OR ("receipts"."void_reason" IS NOT NULL AND length(trim("receipts"."void_reason")) > 0))
);
--> statement-breakpoint
CREATE TABLE "refunds_and_adjustments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"college_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"payment_id" uuid,
	"ledger_entry_id" uuid,
	"kind" "refund_kind" NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"reason" text NOT NULL,
	"status" "refund_status" DEFAULT 'requested' NOT NULL,
	"requested_by_user_id" uuid,
	"approved_by_user_id" uuid,
	"processed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_refund_amount_pos" CHECK ("refunds_and_adjustments"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "student_fee_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" uuid NOT NULL,
	"college_id" uuid NOT NULL,
	"fee_structure_id" uuid NOT NULL,
	"fine_policy_id" uuid,
	"gross_amount" numeric(14, 2) NOT NULL,
	"concession_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"net_amount" numeric(14, 2) NOT NULL,
	"status" varchar(32) DEFAULT 'assigned' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_sfa_gross_non_neg" CHECK ("student_fee_assignments"."gross_amount" >= 0),
	CONSTRAINT "chk_sfa_concession_non_neg" CHECK ("student_fee_assignments"."concession_amount" >= 0),
	CONSTRAINT "chk_sfa_net_exact" CHECK ("student_fee_assignments"."net_amount" >= 0 AND "student_fee_assignments"."net_amount" = "student_fee_assignments"."gross_amount" - "student_fee_assignments"."concession_amount")
);
--> statement-breakpoint
CREATE TABLE "academic_programs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"college_id" uuid NOT NULL,
	"department_id" uuid,
	"code" varchar(40) NOT NULL,
	"name" varchar(180) NOT NULL,
	"level" varchar(64),
	"is_published" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "academic_years" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"label" varchar(32) NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"is_current" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "academic_years_label_unique" UNIQUE("label"),
	CONSTRAINT "chk_academic_years_range" CHECK ("academic_years"."ends_on" > "academic_years"."starts_on")
);
--> statement-breakpoint
CREATE TABLE "classes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"college_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"academic_year_id" uuid NOT NULL,
	"semester_id" uuid,
	"code" varchar(40) NOT NULL,
	"name" varchar(120) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "colleges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" "college_slug" NOT NULL,
	"code" varchar(32) NOT NULL,
	"name" varchar(160) NOT NULL,
	"short_name" varchar(64) NOT NULL,
	"affiliation_text" text,
	"overview" text,
	"established_year" integer,
	"is_published" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "colleges_slug_unique" UNIQUE("slug"),
	CONSTRAINT "colleges_code_unique" UNIQUE("code"),
	CONSTRAINT "chk_colleges_established_year" CHECK ("colleges"."established_year" IS NULL OR ("colleges"."established_year" >= 1900 AND "colleges"."established_year" <= 2100))
);
--> statement-breakpoint
CREATE TABLE "courses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"college_id" uuid NOT NULL,
	"program_id" uuid,
	"department_id" uuid,
	"slug" varchar(120) NOT NULL,
	"code" varchar(40) NOT NULL,
	"title" varchar(200) NOT NULL,
	"level" varchar(64),
	"duration_text" varchar(80),
	"intake_text" varchar(80),
	"eligibility_text" text,
	"summary" text,
	"syllabus_highlights" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "courses_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "departments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"college_id" uuid NOT NULL,
	"code" varchar(32) NOT NULL,
	"name" varchar(160) NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"class_id" uuid NOT NULL,
	"label" varchar(32) NOT NULL,
	"capacity" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_sections_capacity" CHECK ("sections"."capacity" IS NULL OR "sections"."capacity" > 0)
);
--> statement-breakpoint
CREATE TABLE "semesters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"academic_year_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"semester_number" integer NOT NULL,
	"label" varchar(64) NOT NULL,
	"starts_on" date,
	"ends_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_semesters_number" CHECK ("semesters"."semester_number" > 0),
	CONSTRAINT "chk_semesters_dates" CHECK ("semesters"."ends_on" IS NULL OR "semesters"."starts_on" IS NULL OR "semesters"."ends_on" > "semesters"."starts_on")
);
--> statement-breakpoint
CREATE TABLE "subjects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_id" uuid NOT NULL,
	"semester_number" integer NOT NULL,
	"code" varchar(40) NOT NULL,
	"title" varchar(180) NOT NULL,
	"credits" numeric(4, 1) DEFAULT '0' NOT NULL,
	"is_elective" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_subjects_semester_number" CHECK ("subjects"."semester_number" > 0),
	CONSTRAINT "chk_subjects_credits" CHECK ("subjects"."credits" >= 0)
);
--> statement-breakpoint
CREATE TABLE "syllabus_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_id" uuid NOT NULL,
	"semester_id" uuid,
	"subject_id" uuid,
	"title" varchar(200) NOT NULL,
	"storage_key" varchar(500) NOT NULL,
	"mime_type" varchar(120) NOT NULL,
	"file_size_bytes" integer DEFAULT 0 NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_syllabus_file_size" CHECK ("syllabus_documents"."file_size_bytes" >= 0)
);
--> statement-breakpoint
ALTER TABLE "class_teacher_assignments" ADD CONSTRAINT "class_teacher_assignments_faculty_id_faculty_profiles_id_fk" FOREIGN KEY ("faculty_id") REFERENCES "public"."faculty_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_teacher_assignments" ADD CONSTRAINT "class_teacher_assignments_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_teacher_assignments" ADD CONSTRAINT "class_teacher_assignments_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_teacher_assignments" ADD CONSTRAINT "class_teacher_assignments_academic_year_id_academic_years_id_fk" FOREIGN KEY ("academic_year_id") REFERENCES "public"."academic_years"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "faculty_course_assignments" ADD CONSTRAINT "faculty_course_assignments_faculty_id_faculty_profiles_id_fk" FOREIGN KEY ("faculty_id") REFERENCES "public"."faculty_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "faculty_course_assignments" ADD CONSTRAINT "faculty_course_assignments_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "faculty_course_assignments" ADD CONSTRAINT "faculty_course_assignments_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "faculty_course_assignments" ADD CONSTRAINT "faculty_course_assignments_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "faculty_course_assignments" ADD CONSTRAINT "faculty_course_assignments_academic_year_id_academic_years_id_fk" FOREIGN KEY ("academic_year_id") REFERENCES "public"."academic_years"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "faculty_profiles" ADD CONSTRAINT "faculty_profiles_user_id_user_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "faculty_profiles" ADD CONSTRAINT "faculty_profiles_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "faculty_profiles" ADD CONSTRAINT "faculty_profiles_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_admissions" ADD CONSTRAINT "student_admissions_student_id_student_profiles_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_admissions" ADD CONSTRAINT "student_admissions_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_admissions" ADD CONSTRAINT "student_admissions_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_admissions" ADD CONSTRAINT "student_admissions_academic_year_id_academic_years_id_fk" FOREIGN KEY ("academic_year_id") REFERENCES "public"."academic_years"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_admissions" ADD CONSTRAINT "student_admissions_enquiry_id_admission_enquiries_id_fk" FOREIGN KEY ("enquiry_id") REFERENCES "public"."admission_enquiries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_enrollments" ADD CONSTRAINT "student_enrollments_student_id_student_profiles_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_enrollments" ADD CONSTRAINT "student_enrollments_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_enrollments" ADD CONSTRAINT "student_enrollments_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_enrollments" ADD CONSTRAINT "student_enrollments_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_enrollments" ADD CONSTRAINT "student_enrollments_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_enrollments" ADD CONSTRAINT "student_enrollments_academic_year_id_academic_years_id_fk" FOREIGN KEY ("academic_year_id") REFERENCES "public"."academic_years"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_user_id_user_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_status_history" ADD CONSTRAINT "account_status_history_user_id_user_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_status_history" ADD CONSTRAINT "account_status_history_changed_by_user_id_user_profiles_id_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."user_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_registrations" ADD CONSTRAINT "device_registrations_user_id_user_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_registrations" ADD CONSTRAINT "device_registrations_approved_by_user_id_user_profiles_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "public"."user_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_college_assignments" ADD CONSTRAINT "user_college_assignments_user_id_user_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_college_assignments" ADD CONSTRAINT "user_college_assignments_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_mobile_numbers" ADD CONSTRAINT "user_mobile_numbers_user_id_user_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_role_assignments" ADD CONSTRAINT "user_role_assignments_user_id_user_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_role_assignments" ADD CONSTRAINT "user_role_assignments_assigned_by_user_id_user_profiles_id_fk" FOREIGN KEY ("assigned_by_user_id") REFERENCES "public"."user_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admission_enquiries" ADD CONSTRAINT "admission_enquiries_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admission_enquiries" ADD CONSTRAINT "admission_enquiries_preferred_course_id_courses_id_fk" FOREIGN KEY ("preferred_course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admission_enquiries" ADD CONSTRAINT "admission_enquiries_assigned_to_user_id_user_profiles_id_fk" FOREIGN KEY ("assigned_to_user_id") REFERENCES "public"."user_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_corrections" ADD CONSTRAINT "attendance_corrections_attendance_record_id_student_attendance_records_id_fk" FOREIGN KEY ("attendance_record_id") REFERENCES "public"."student_attendance_records"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_corrections" ADD CONSTRAINT "attendance_corrections_corrected_by_faculty_id_faculty_profiles_id_fk" FOREIGN KEY ("corrected_by_faculty_id") REFERENCES "public"."faculty_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_faculty_id_faculty_profiles_id_fk" FOREIGN KEY ("faculty_id") REFERENCES "public"."faculty_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_attendance_records" ADD CONSTRAINT "student_attendance_records_session_id_attendance_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."attendance_sessions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_attendance_records" ADD CONSTRAINT "student_attendance_records_student_id_student_profiles_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_attendance_records" ADD CONSTRAINT "student_attendance_records_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_attendance_records" ADD CONSTRAINT "student_attendance_records_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_attendance_records" ADD CONSTRAINT "student_attendance_records_marked_by_faculty_id_faculty_profiles_id_fk" FOREIGN KEY ("marked_by_faculty_id") REFERENCES "public"."faculty_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_action_history" ADD CONSTRAINT "admin_action_history_actor_user_id_user_profiles_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_action_history" ADD CONSTRAINT "admin_action_history_target_user_id_user_profiles_id_fk" FOREIGN KEY ("target_user_id") REFERENCES "public"."user_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_action_history" ADD CONSTRAINT "admin_action_history_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_user_profiles_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_activity_records" ADD CONSTRAINT "user_activity_records_user_id_user_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_activity_records" ADD CONSTRAINT "user_activity_records_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "achievements" ADD CONSTRAINT "achievements_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "achievements" ADD CONSTRAINT "achievements_image_document_id_media_documents_id_fk" FOREIGN KEY ("image_document_id") REFERENCES "public"."media_documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_image_document_id_media_documents_id_fk" FOREIGN KEY ("image_document_id") REFERENCES "public"."media_documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "facilities" ADD CONSTRAINT "facilities_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "facilities" ADD CONSTRAINT "facilities_document_id_media_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."media_documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gallery_items" ADD CONSTRAINT "gallery_items_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gallery_items" ADD CONSTRAINT "gallery_items_document_id_media_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."media_documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_documents" ADD CONSTRAINT "media_documents_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_documents" ADD CONSTRAINT "media_documents_uploaded_by_user_id_user_profiles_id_fk" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "public"."user_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notices" ADD CONSTRAINT "notices_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notices" ADD CONSTRAINT "notices_attachment_document_id_media_documents_id_fk" FOREIGN KEY ("attachment_document_id") REFERENCES "public"."media_documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notices" ADD CONSTRAINT "notices_created_by_user_id_user_profiles_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_delivery_logs" ADD CONSTRAINT "notification_delivery_logs_notification_id_notifications_id_fk" FOREIGN KEY ("notification_id") REFERENCES "public"."notifications"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_user_id_user_profiles_id_fk" FOREIGN KEY ("recipient_user_id") REFERENCES "public"."user_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "website_pages" ADD CONSTRAINT "website_pages_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accountant_workstations" ADD CONSTRAINT "accountant_workstations_user_id_user_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accountant_workstations" ADD CONSTRAINT "accountant_workstations_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accountant_workstations" ADD CONSTRAINT "accountant_workstations_approved_by_user_id_user_profiles_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "public"."user_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_components" ADD CONSTRAINT "fee_components_fee_structure_id_fee_structures_id_fk" FOREIGN KEY ("fee_structure_id") REFERENCES "public"."fee_structures"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_installments" ADD CONSTRAINT "fee_installments_assignment_id_student_fee_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."student_fee_assignments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_ledger_entries" ADD CONSTRAINT "fee_ledger_entries_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_ledger_entries" ADD CONSTRAINT "fee_ledger_entries_student_id_student_profiles_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_ledger_entries" ADD CONSTRAINT "fee_ledger_entries_assignment_id_student_fee_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."student_fee_assignments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_ledger_entries" ADD CONSTRAINT "fee_ledger_entries_payment_id_payment_records_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payment_records"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_ledger_entries" ADD CONSTRAINT "fee_ledger_entries_receipt_id_receipts_id_fk" FOREIGN KEY ("receipt_id") REFERENCES "public"."receipts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_ledger_entries" ADD CONSTRAINT "fee_ledger_entries_created_by_user_id_user_profiles_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_structures" ADD CONSTRAINT "fee_structures_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_structures" ADD CONSTRAINT "fee_structures_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_structures" ADD CONSTRAINT "fee_structures_academic_year_id_academic_years_id_fk" FOREIGN KEY ("academic_year_id") REFERENCES "public"."academic_years"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fine_penalty_policies" ADD CONSTRAINT "fine_penalty_policies_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offline_payment_records" ADD CONSTRAINT "offline_payment_records_payment_id_payment_records_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payment_records"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offline_payment_records" ADD CONSTRAINT "offline_payment_records_received_by_user_id_user_profiles_id_fk" FOREIGN KEY ("received_by_user_id") REFERENCES "public"."user_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "online_payment_references" ADD CONSTRAINT "online_payment_references_payment_id_payment_records_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payment_records"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_records" ADD CONSTRAINT "payment_records_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_records" ADD CONSTRAINT "payment_records_student_id_student_profiles_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_records" ADD CONSTRAINT "payment_records_assignment_id_student_fee_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."student_fee_assignments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_records" ADD CONSTRAINT "payment_records_installment_id_fee_installments_id_fk" FOREIGN KEY ("installment_id") REFERENCES "public"."fee_installments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_records" ADD CONSTRAINT "payment_records_recorded_by_user_id_user_profiles_id_fk" FOREIGN KEY ("recorded_by_user_id") REFERENCES "public"."user_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_records" ADD CONSTRAINT "payment_records_workstation_id_accountant_workstations_id_fk" FOREIGN KEY ("workstation_id") REFERENCES "public"."accountant_workstations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_payment_id_payment_records_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payment_records"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_student_id_student_profiles_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_issued_by_user_id_user_profiles_id_fk" FOREIGN KEY ("issued_by_user_id") REFERENCES "public"."user_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds_and_adjustments" ADD CONSTRAINT "refunds_and_adjustments_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds_and_adjustments" ADD CONSTRAINT "refunds_and_adjustments_student_id_student_profiles_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds_and_adjustments" ADD CONSTRAINT "refunds_and_adjustments_payment_id_payment_records_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payment_records"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds_and_adjustments" ADD CONSTRAINT "refunds_and_adjustments_ledger_entry_id_fee_ledger_entries_id_fk" FOREIGN KEY ("ledger_entry_id") REFERENCES "public"."fee_ledger_entries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds_and_adjustments" ADD CONSTRAINT "refunds_and_adjustments_requested_by_user_id_user_profiles_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."user_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds_and_adjustments" ADD CONSTRAINT "refunds_and_adjustments_approved_by_user_id_user_profiles_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "public"."user_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_fee_assignments" ADD CONSTRAINT "student_fee_assignments_student_id_student_profiles_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_fee_assignments" ADD CONSTRAINT "student_fee_assignments_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_fee_assignments" ADD CONSTRAINT "student_fee_assignments_fee_structure_id_fee_structures_id_fk" FOREIGN KEY ("fee_structure_id") REFERENCES "public"."fee_structures"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_fee_assignments" ADD CONSTRAINT "student_fee_assignments_fine_policy_id_fine_penalty_policies_id_fk" FOREIGN KEY ("fine_policy_id") REFERENCES "public"."fine_penalty_policies"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_programs" ADD CONSTRAINT "academic_programs_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_programs" ADD CONSTRAINT "academic_programs_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classes" ADD CONSTRAINT "classes_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classes" ADD CONSTRAINT "classes_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classes" ADD CONSTRAINT "classes_academic_year_id_academic_years_id_fk" FOREIGN KEY ("academic_year_id") REFERENCES "public"."academic_years"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classes" ADD CONSTRAINT "classes_semester_id_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."semesters"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_program_id_academic_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."academic_programs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "departments_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sections" ADD CONSTRAINT "sections_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "semesters" ADD CONSTRAINT "semesters_academic_year_id_academic_years_id_fk" FOREIGN KEY ("academic_year_id") REFERENCES "public"."academic_years"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "semesters" ADD CONSTRAINT "semesters_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "syllabus_documents" ADD CONSTRAINT "syllabus_documents_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "syllabus_documents" ADD CONSTRAINT "syllabus_documents_semester_id_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."semesters"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "syllabus_documents" ADD CONSTRAINT "syllabus_documents_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_active_class_teacher_per_section" ON "class_teacher_assignments" USING btree ("section_id") WHERE "class_teacher_assignments"."is_active" = true;--> statement-breakpoint
CREATE INDEX "idx_class_teacher_faculty" ON "class_teacher_assignments" USING btree ("faculty_id","is_active");--> statement-breakpoint
CREATE INDEX "idx_faculty_course_faculty" ON "faculty_course_assignments" USING btree ("faculty_id","is_active");--> statement-breakpoint
CREATE INDEX "idx_faculty_course_course" ON "faculty_course_assignments" USING btree ("course_id","academic_year_id");--> statement-breakpoint
CREATE INDEX "idx_faculty_college_public" ON "faculty_profiles" USING btree ("college_id","is_public_listed","is_active");--> statement-breakpoint
CREATE INDEX "idx_student_admissions_student" ON "student_admissions" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "idx_student_admissions_college" ON "student_admissions" USING btree ("college_id","academic_year_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_student_enrollment_year_course" ON "student_enrollments" USING btree ("student_id","academic_year_id","course_id");--> statement-breakpoint
CREATE INDEX "idx_enrollments_section" ON "student_enrollments" USING btree ("section_id");--> statement-breakpoint
CREATE INDEX "idx_students_college_status" ON "student_profiles" USING btree ("college_id","status");--> statement-breakpoint
CREATE INDEX "idx_account_status_history_user" ON "account_status_history" USING btree ("user_id","changed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_device_user_fingerprint" ON "device_registrations" USING btree ("user_id","device_fingerprint_hash");--> statement-breakpoint
CREATE INDEX "idx_device_status" ON "device_registrations" USING btree ("user_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_user_college" ON "user_college_assignments" USING btree ("user_id","college_id");--> statement-breakpoint
CREATE INDEX "idx_user_colleges_college" ON "user_college_assignments" USING btree ("college_id","is_active");--> statement-breakpoint
CREATE INDEX "idx_user_mobiles_user" ON "user_mobile_numbers" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_user_profiles_status" ON "user_profiles" USING btree ("account_status");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_user_active_role" ON "user_role_assignments" USING btree ("user_id","role") WHERE "user_role_assignments"."is_active" = true;--> statement-breakpoint
CREATE INDEX "idx_user_roles_role_active" ON "user_role_assignments" USING btree ("role","is_active");--> statement-breakpoint
CREATE INDEX "idx_enquiries_college_status" ON "admission_enquiries" USING btree ("college_id","status");--> statement-breakpoint
CREATE INDEX "idx_enquiries_created_at" ON "admission_enquiries" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_attendance_corrections_record" ON "attendance_corrections" USING btree ("attendance_record_id","corrected_at");--> statement-breakpoint
CREATE INDEX "idx_attendance_sessions_section_date" ON "attendance_sessions" USING btree ("section_id","session_date");--> statement-breakpoint
CREATE INDEX "idx_attendance_sessions_college_date" ON "attendance_sessions" USING btree ("college_id","session_date");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_attendance_session_student_course" ON "student_attendance_records" USING btree ("session_id","student_id","course_id");--> statement-breakpoint
CREATE INDEX "idx_attendance_records_student" ON "student_attendance_records" USING btree ("student_id","marked_at");--> statement-breakpoint
CREATE INDEX "idx_admin_actions_target" ON "admin_action_history" USING btree ("target_user_id","performed_at");--> statement-breakpoint
CREATE INDEX "idx_admin_actions_actor" ON "admin_action_history" USING btree ("actor_user_id","performed_at");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_entity" ON "audit_logs" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_created" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_request" ON "audit_logs" USING btree ("request_id");--> statement-breakpoint
CREATE INDEX "idx_user_activity_user" ON "user_activity_records" USING btree ("user_id","occurred_at");--> statement-breakpoint
CREATE INDEX "idx_achievements_published_date" ON "achievements" USING btree ("is_published","achieved_on");--> statement-breakpoint
CREATE INDEX "idx_events_published_date" ON "events" USING btree ("is_published","event_date");--> statement-breakpoint
CREATE INDEX "idx_facilities_published" ON "facilities" USING btree ("is_published","college_id");--> statement-breakpoint
CREATE INDEX "idx_gallery_published_order" ON "gallery_items" USING btree ("is_published","sort_order");--> statement-breakpoint
CREATE INDEX "idx_notices_published_date" ON "notices" USING btree ("is_published","published_at");--> statement-breakpoint
CREATE INDEX "idx_notices_college" ON "notices" USING btree ("college_id","is_published");--> statement-breakpoint
CREATE INDEX "idx_notif_delivery_notif" ON "notification_delivery_logs" USING btree ("notification_id","attempted_at");--> statement-breakpoint
CREATE INDEX "idx_notifications_recipient_status" ON "notifications" USING btree ("recipient_user_id","status");--> statement-breakpoint
CREATE INDEX "idx_workstations_college_status" ON "accountant_workstations" USING btree ("college_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_fee_components_struct_code" ON "fee_components" USING btree ("fee_structure_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_installment_assignment_num" ON "fee_installments" USING btree ("assignment_id","installment_number");--> statement-breakpoint
CREATE INDEX "idx_ledger_student_occurred" ON "fee_ledger_entries" USING btree ("student_id","occurred_at");--> statement-breakpoint
CREATE INDEX "idx_ledger_college_occurred" ON "fee_ledger_entries" USING btree ("college_id","occurred_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_fee_structures_scope_name" ON "fee_structures" USING btree ("college_id","course_id","academic_year_id","name");--> statement-breakpoint
CREATE INDEX "idx_payments_student_created" ON "payment_records" USING btree ("student_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_payments_college_status" ON "payment_records" USING btree ("college_id","status");--> statement-breakpoint
CREATE INDEX "idx_receipts_student" ON "receipts" USING btree ("student_id","issued_at");--> statement-breakpoint
CREATE INDEX "idx_refunds_college_status" ON "refunds_and_adjustments" USING btree ("college_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_sfa_student_structure" ON "student_fee_assignments" USING btree ("student_id","fee_structure_id");--> statement-breakpoint
CREATE INDEX "idx_sfa_college_status" ON "student_fee_assignments" USING btree ("college_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_programs_college_code" ON "academic_programs" USING btree ("college_id","code");--> statement-breakpoint
CREATE INDEX "idx_programs_college_published" ON "academic_programs" USING btree ("college_id","is_published");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_academic_years_single_current" ON "academic_years" USING btree ("is_current") WHERE "academic_years"."is_current" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_classes_college_year_code" ON "classes" USING btree ("college_id","academic_year_id","code");--> statement-breakpoint
CREATE INDEX "idx_classes_course" ON "classes" USING btree ("course_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_courses_college_code" ON "courses" USING btree ("college_id","code");--> statement-breakpoint
CREATE INDEX "idx_courses_college_published" ON "courses" USING btree ("college_id","is_published");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_departments_college_code" ON "departments" USING btree ("college_id","code");--> statement-breakpoint
CREATE INDEX "idx_departments_college" ON "departments" USING btree ("college_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_sections_class_label" ON "sections" USING btree ("class_id","label");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_semesters_year_course_num" ON "semesters" USING btree ("academic_year_id","course_id","semester_number");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_subjects_course_code" ON "subjects" USING btree ("course_id","code");--> statement-breakpoint
CREATE INDEX "idx_syllabus_course_published" ON "syllabus_documents" USING btree ("course_id","is_published");