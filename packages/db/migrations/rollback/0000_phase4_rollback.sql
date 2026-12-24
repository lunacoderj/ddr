-- ============================================================================
-- DDR UNIFIED CAMPUS PLATFORM — PHASE 4 ROLLBACK / RECOVERY SCRIPT
-- ============================================================================
-- WARNING: DESTRUCTIVE! DO NOT RUN ON ANY PRODUCTION OR POPULATED DATABASE
--          WITHOUT A VERIFIED FULL BACKUP AND EXPLICIT WRITTEN APPROVAL.
--
-- Intended strictly for local development / CI test database teardown.
-- Reverses migrations 0002, 0001, and 0000 cleanly.
-- ============================================================================

DROP VIEW IF EXISTS public.public_faculty_profiles;
DROP INDEX IF EXISTS public.uq_attendance_sessions_slot;

-- Drop tables in reverse dependency order (CASCADE ensures trigger/policy cleanup)
DROP TABLE IF EXISTS public.admin_action_history CASCADE;
DROP TABLE IF EXISTS public.user_activity_records CASCADE;
DROP TABLE IF EXISTS public.audit_logs CASCADE;

DROP TABLE IF EXISTS public.notification_delivery_logs CASCADE;
DROP TABLE IF EXISTS public.notifications CASCADE;
DROP TABLE IF EXISTS public.website_pages CASCADE;
DROP TABLE IF EXISTS public.facilities CASCADE;
DROP TABLE IF EXISTS public.gallery_items CASCADE;
DROP TABLE IF EXISTS public.achievements CASCADE;
DROP TABLE IF EXISTS public.events CASCADE;
DROP TABLE IF EXISTS public.notices CASCADE;
DROP TABLE IF EXISTS public.media_documents CASCADE;

DROP TABLE IF EXISTS public.refunds_and_adjustments CASCADE;
DROP TABLE IF EXISTS public.fee_ledger_entries CASCADE;
DROP TABLE IF EXISTS public.receipts CASCADE;
DROP TABLE IF EXISTS public.online_payment_references CASCADE;
DROP TABLE IF EXISTS public.offline_payment_records CASCADE;
DROP TABLE IF EXISTS public.payment_records CASCADE;
DROP TABLE IF EXISTS public.accountant_workstations CASCADE;
DROP TABLE IF EXISTS public.fee_installments CASCADE;
DROP TABLE IF EXISTS public.student_fee_assignments CASCADE;
DROP TABLE IF EXISTS public.fee_components CASCADE;
DROP TABLE IF EXISTS public.fee_structures CASCADE;
DROP TABLE IF EXISTS public.fine_penalty_policies CASCADE;

DROP TABLE IF EXISTS public.attendance_corrections CASCADE;
DROP TABLE IF EXISTS public.student_attendance_records CASCADE;
DROP TABLE IF EXISTS public.attendance_sessions CASCADE;

DROP TABLE IF EXISTS public.student_enrollments CASCADE;
DROP TABLE IF EXISTS public.student_admissions CASCADE;
DROP TABLE IF EXISTS public.student_profiles CASCADE;
DROP TABLE IF EXISTS public.class_teacher_assignments CASCADE;
DROP TABLE IF EXISTS public.faculty_course_assignments CASCADE;
DROP TABLE IF EXISTS public.faculty_profiles CASCADE;

DROP TABLE IF EXISTS public.admission_enquiries CASCADE;

DROP TABLE IF EXISTS public.mobile_number_change_requests CASCADE;
DROP TABLE IF EXISTS public.auth_sessions CASCADE;
DROP TABLE IF EXISTS public.otp_challenges CASCADE;
DROP TABLE IF EXISTS public.account_status_history CASCADE;
DROP TABLE IF EXISTS public.device_registrations CASCADE;
DROP TABLE IF EXISTS public.user_mobile_numbers CASCADE;
DROP TABLE IF EXISTS public.user_college_assignments CASCADE;
DROP TABLE IF EXISTS public.user_role_assignments CASCADE;
DROP TABLE IF EXISTS public.user_profiles CASCADE;

DROP TABLE IF EXISTS public.syllabus_documents CASCADE;
DROP TABLE IF EXISTS public.sections CASCADE;
DROP TABLE IF EXISTS public.classes CASCADE;
DROP TABLE IF EXISTS public.subjects CASCADE;
DROP TABLE IF EXISTS public.semesters CASCADE;
DROP TABLE IF EXISTS public.academic_years CASCADE;
DROP TABLE IF EXISTS public.courses CASCADE;
DROP TABLE IF EXISTS public.academic_programs CASCADE;
DROP TABLE IF EXISTS public.departments CASCADE;
DROP TABLE IF EXISTS public.colleges CASCADE;

-- Drop Phase 5 RLS helper & aggregate functions
DROP FUNCTION IF EXISTS public.get_class_overall_attendance_average(uuid);
DROP FUNCTION IF EXISTS public.get_class_subject_attendance_averages(uuid);
DROP FUNCTION IF EXISTS public.student_enrolled_in_section(uuid, uuid);
DROP FUNCTION IF EXISTS public.faculty_teaches_course_in_class(uuid, uuid, uuid);
DROP FUNCTION IF EXISTS public.faculty_is_class_teacher_of_section(uuid, uuid);
DROP FUNCTION IF EXISTS public.faculty_id_for_user(uuid);
DROP FUNCTION IF EXISTS public.student_id_for_user(uuid);
DROP FUNCTION IF EXISTS public.user_has_college(uuid, uuid);
DROP FUNCTION IF EXISTS public.is_principal(uuid);
DROP FUNCTION IF EXISTS public.is_super_admin(uuid);
DROP FUNCTION IF EXISTS public.has_active_role(uuid, public.user_role);
DROP FUNCTION IF EXISTS public.is_active_app_user(uuid);
DROP FUNCTION IF EXISTS public.current_app_user_id();

-- Drop helper functions
DROP FUNCTION IF EXISTS public.protect_super_admin_role();
DROP FUNCTION IF EXISTS public.protect_super_admin_profile();
DROP FUNCTION IF EXISTS public.prevent_mutation();
DROP FUNCTION IF EXISTS public.set_updated_at();

-- Drop enums
DROP TYPE IF EXISTS public.mobile_change_status;
DROP TYPE IF EXISTS public.otp_provider;
DROP TYPE IF EXISTS public.otp_purpose;
DROP TYPE IF EXISTS public.workstation_status;
DROP TYPE IF EXISTS public.user_role;
DROP TYPE IF EXISTS public.refund_status;
DROP TYPE IF EXISTS public.refund_kind;
DROP TYPE IF EXISTS public.payment_status;
DROP TYPE IF EXISTS public.payment_mode;
DROP TYPE IF EXISTS public.notification_status;
DROP TYPE IF EXISTS public.notification_channel;
DROP TYPE IF EXISTS public.ledger_entry_type;
DROP TYPE IF EXISTS public.enquiry_status;
DROP TYPE IF EXISTS public.enquiry_source;
DROP TYPE IF EXISTS public.device_status;
DROP TYPE IF EXISTS public.college_slug;
DROP TYPE IF EXISTS public.attendance_status;
DROP TYPE IF EXISTS public.account_status;
