-- Rollback script for Migration 0009 (manual recovery only — never auto-run).
-- Preserves PostgreSQL user_role enum value 'attendant' because PG cannot drop enum values.
-- Preserves historical faculty records and existing attendance rows.

DROP POLICY IF EXISTS p_correction_requests_select ON public.attendance_correction_requests;
DROP POLICY IF EXISTS p_attendance_rule_history_select ON public.attendance_rule_history;
DROP POLICY IF EXISTS p_college_attendance_rules_select ON public.college_attendance_rules;
DROP POLICY IF EXISTS p_attendant_assignments_select ON public.attendant_assignments;

DROP FUNCTION IF EXISTS public.attendant_college_id(uuid);
DROP FUNCTION IF EXISTS public.is_attendant(uuid);

DROP TRIGGER IF EXISTS trg_attendance_rule_history_append_only ON public.attendance_rule_history;
DROP TRIGGER IF EXISTS trg_attendance_correction_requests_updated_at ON public.attendance_correction_requests;
DROP TRIGGER IF EXISTS trg_college_attendance_rules_updated_at ON public.college_attendance_rules;
DROP TRIGGER IF EXISTS trg_attendant_assignments_updated_at ON public.attendant_assignments;
DROP TRIGGER IF EXISTS trg_block_new_faculty_login_role ON public.user_role_assignments;
DROP FUNCTION IF EXISTS public.block_new_faculty_login_role();

ALTER TABLE public.attendance_corrections DROP CONSTRAINT IF EXISTS fk_att_corrections_request;
ALTER TABLE public.attendance_sessions DROP CONSTRAINT IF EXISTS fk_att_sessions_active_correction;

DROP TABLE IF EXISTS public.attendance_correction_requests;
DROP TABLE IF EXISTS public.attendance_rule_history;
DROP TABLE IF EXISTS public.college_attendance_rules;
DROP TABLE IF EXISTS public.attendant_assignments;

DROP INDEX IF EXISTS uq_notifications_idempotency_key;
DROP INDEX IF EXISTS idx_notifications_recipient_unread;
ALTER TABLE public.notifications
  DROP COLUMN IF EXISTS notification_type,
  DROP COLUMN IF EXISTS idempotency_key,
  DROP COLUMN IF EXISTS metadata,
  DROP COLUMN IF EXISTS read_at;

DROP INDEX IF EXISTS uq_attendance_sessions_section_date_slot;
DROP INDEX IF EXISTS idx_attendance_sessions_college_slot_date;
DROP INDEX IF EXISTS idx_attendance_sessions_deadline_scan;
ALTER TABLE public.attendance_sessions
  DROP COLUMN IF EXISTS session_slot,
  DROP COLUMN IF EXISTS session_status,
  DROP COLUMN IF EXISTS attendant_user_id,
  DROP COLUMN IF EXISTS timezone,
  DROP COLUMN IF EXISTS rule_mode_snapshot,
  DROP COLUMN IF EXISTS deadline_at,
  DROP COLUMN IF EXISTS submitted_at,
  DROP COLUMN IF EXISTS confirmed_at,
  DROP COLUMN IF EXISTS locked_at,
  DROP COLUMN IF EXISTS locked_by_user_id,
  DROP COLUMN IF EXISTS auto_locked,
  DROP COLUMN IF EXISTS active_correction_request_id,
  DROP COLUMN IF EXISTS relocked_at;

ALTER TABLE public.student_attendance_records DROP COLUMN IF EXISTS marked_by_user_id;
ALTER TABLE public.attendance_corrections
  DROP COLUMN IF EXISTS corrected_by_user_id,
  DROP COLUMN IF EXISTS correction_request_id,
  DROP COLUMN IF EXISTS session_id;

DROP VIEW IF EXISTS public.public_faculty_profiles;
CREATE VIEW public.public_faculty_profiles
WITH (security_invoker = true) AS
SELECT
  fp.id,
  c.slug::text AS college_slug,
  fp.full_name,
  fp.designation,
  d.name AS department_name,
  fp.qualification,
  fp.photo_url
FROM public.faculty_profiles fp
INNER JOIN public.colleges c ON c.id = fp.college_id
LEFT JOIN public.departments d ON d.id = fp.department_id
WHERE fp.is_public_listed = true
  AND fp.is_active = true
  AND c.is_published = true;

ALTER TABLE public.faculty_profiles
  DROP CONSTRAINT IF EXISTS chk_faculty_experience_non_neg,
  DROP COLUMN IF EXISTS gender,
  DROP COLUMN IF EXISTS teaching_experience_years,
  DROP COLUMN IF EXISTS experience_summary;

DROP TYPE IF EXISTS public.attendance_correction_status;
DROP TYPE IF EXISTS public.attendance_session_status;
DROP TYPE IF EXISTS public.attendance_session_slot;
DROP TYPE IF EXISTS public.attendance_mode;
