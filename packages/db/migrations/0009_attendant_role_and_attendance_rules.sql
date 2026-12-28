-- Phase 2 Migration 0009: Attendant Role, Non-Login Faculty Expansion,
-- 3-Option Attendance Rules, Correction Approval Workflow, and Notification Hardening
--
-- Purely additive: preserves migrations 0000–0008, all existing 66 tables, historical rows,
-- and all existing RLS policies.
--
-- Role model remains STRICTLY 5 login roles:
--   super_admin, principal, accountant, attendant, student
-- Faculty remains a non-login academic profile ONLY.
--
-- NOTE: New enum literal 'attendant' is compared via `::text` inside this migration
-- so PostgreSQL 12–17 (Supabase), PGlite, and single-transaction migration runners
-- never hit "unsafe use of new value of enum type".

-- 1. Add 'attendant' to public.user_role enum
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'attendant';

--> statement-breakpoint

-- 2. New Attendance Workflow Enums
DO $$ BEGIN
  CREATE TYPE public.attendance_mode AS ENUM (
    'flexible',
    'fixed_deadlines',
    'custom_deadlines'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

--> statement-breakpoint

DO $$ BEGIN
  CREATE TYPE public.attendance_session_slot AS ENUM (
    'morning',
    'afternoon'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

--> statement-breakpoint

DO $$ BEGIN
  CREATE TYPE public.attendance_session_status AS ENUM (
    'not_submitted',
    'draft',
    'submitted',
    'locked',
    'correction_requested',
    'correction_approved',
    'correction_rejected',
    'reopened_for_correction',
    'locked_after_correction',
    'attendance_not_given'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

--> statement-breakpoint

DO $$ BEGIN
  CREATE TYPE public.attendance_correction_status AS ENUM (
    'pending',
    'approved',
    'rejected',
    'completed'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

--> statement-breakpoint

-- 3. Block NEW active 'faculty' login-role assignments while preserving historical rows
CREATE OR REPLACE FUNCTION public.block_new_faculty_login_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.role::text = 'faculty' AND NEW.is_active = true THEN
    IF TG_OP = 'INSERT' THEN
      RAISE EXCEPTION 'Faculty is a non-login academic profile and cannot be assigned as an active login role.'
        USING ERRCODE = 'insufficient_privilege';
    ELSIF TG_OP = 'UPDATE' AND (OLD.is_active = false OR OLD.role::text <> 'faculty') THEN
      RAISE EXCEPTION 'Faculty is a non-login academic profile and cannot be reactivated as a login role.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

--> statement-breakpoint

DROP TRIGGER IF EXISTS trg_block_new_faculty_login_role ON public.user_role_assignments;
CREATE TRIGGER trg_block_new_faculty_login_role
  BEFORE INSERT OR UPDATE ON public.user_role_assignments
  FOR EACH ROW EXECUTE FUNCTION public.block_new_faculty_login_role();

--> statement-breakpoint

-- 4. Feedback submitter role check: allow student & attendant going forward, preserve historical faculty rows
ALTER TABLE public.feedback_tickets
  DROP CONSTRAINT IF EXISTS chk_feedback_submitter_role;
ALTER TABLE public.feedback_tickets
  ADD CONSTRAINT chk_feedback_submitter_role
  CHECK (user_role::text IN ('student', 'attendant', 'faculty'));

--> statement-breakpoint

-- 5. Attendant college assignments (mathematically enforces 1 active Attendant per college)
CREATE TABLE IF NOT EXISTS public.attendant_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE restrict,
  college_id uuid NOT NULL REFERENCES public.colleges(id) ON DELETE restrict,
  is_active boolean NOT NULL DEFAULT true,
  assigned_by_user_id uuid REFERENCES public.user_profiles(id) ON DELETE set null,
  assigned_at timestamp with time zone NOT NULL DEFAULT now(),
  revoked_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_active_attendant_per_college
  ON public.attendant_assignments (college_id)
  WHERE is_active = true;

CREATE UNIQUE INDEX IF NOT EXISTS uq_active_attendant_per_user
  ON public.attendant_assignments (user_id)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_attendant_assignments_college
  ON public.attendant_assignments (college_id, is_active);

--> statement-breakpoint

-- 6. Expand faculty_profiles (non-login academic profile) & public_faculty_profiles view
ALTER TABLE public.faculty_profiles
  ADD COLUMN IF NOT EXISTS gender varchar(32),
  ADD COLUMN IF NOT EXISTS teaching_experience_years integer,
  ADD COLUMN IF NOT EXISTS experience_summary text;

ALTER TABLE public.faculty_profiles
  DROP CONSTRAINT IF EXISTS chk_faculty_experience_non_neg;
ALTER TABLE public.faculty_profiles
  ADD CONSTRAINT chk_faculty_experience_non_neg
  CHECK (teaching_experience_years IS NULL OR (teaching_experience_years >= 0 AND teaching_experience_years <= 80));

CREATE OR REPLACE VIEW public.public_faculty_profiles
WITH (security_invoker = true) AS
SELECT
  fp.id,
  c.slug::text AS college_slug,
  fp.full_name,
  fp.designation,
  d.name AS department_name,
  fp.qualification,
  fp.photo_url,
  fp.gender,
  fp.teaching_experience_years,
  fp.experience_summary
FROM public.faculty_profiles fp
INNER JOIN public.colleges c ON c.id = fp.college_id
LEFT JOIN public.departments d ON d.id = fp.department_id
WHERE fp.is_public_listed = true
  AND fp.is_active = true
  AND c.is_published = true;

--> statement-breakpoint

-- 7. College Attendance Rules (Option 1/2/3 — independently configurable per college)
CREATE TABLE IF NOT EXISTS public.college_attendance_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  college_id uuid NOT NULL UNIQUE REFERENCES public.colleges(id) ON DELETE restrict,
  mode public.attendance_mode NOT NULL DEFAULT 'flexible',
  timezone varchar(64) NOT NULL DEFAULT 'Asia/Kolkata',
  morning_deadline_time varchar(5) NOT NULL DEFAULT '12:00',
  afternoon_deadline_time varchar(5) NOT NULL DEFAULT '16:00',
  effective_from timestamp with time zone NOT NULL DEFAULT now(),
  updated_by_user_id uuid REFERENCES public.user_profiles(id) ON DELETE set null,
  notes text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT chk_morning_deadline_hhmm CHECK (morning_deadline_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  CONSTRAINT chk_afternoon_deadline_hhmm CHECK (afternoon_deadline_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  CONSTRAINT chk_deadline_order CHECK (morning_deadline_time < afternoon_deadline_time)
);

--> statement-breakpoint

-- 8. Append-only Attendance Rule Change History
CREATE TABLE IF NOT EXISTS public.attendance_rule_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  batch_id uuid NOT NULL,
  college_id uuid NOT NULL REFERENCES public.colleges(id) ON DELETE restrict,
  selected_colleges text[] NOT NULL,
  previous_mode public.attendance_mode,
  new_mode public.attendance_mode NOT NULL,
  previous_morning_time varchar(5),
  new_morning_time varchar(5) NOT NULL,
  previous_afternoon_time varchar(5),
  new_afternoon_time varchar(5) NOT NULL,
  timezone varchar(64) NOT NULL,
  changed_by_user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE restrict,
  reason text,
  effective_from timestamp with time zone NOT NULL DEFAULT now(),
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_attendance_rule_history_college_created
  ON public.attendance_rule_history (college_id, created_at);

CREATE INDEX IF NOT EXISTS idx_attendance_rule_history_batch
  ON public.attendance_rule_history (batch_id);

--> statement-breakpoint

-- 9. Extend attendance_sessions, student_attendance_records & attendance_corrections for Attendant workflow
ALTER TABLE public.attendance_sessions
  ALTER COLUMN faculty_id DROP NOT NULL;

ALTER TABLE public.attendance_sessions
  ADD COLUMN IF NOT EXISTS session_slot public.attendance_session_slot,
  ADD COLUMN IF NOT EXISTS session_status public.attendance_session_status NOT NULL DEFAULT 'submitted',
  ADD COLUMN IF NOT EXISTS attendant_user_id uuid REFERENCES public.user_profiles(id) ON DELETE restrict,
  ADD COLUMN IF NOT EXISTS timezone varchar(64) NOT NULL DEFAULT 'Asia/Kolkata',
  ADD COLUMN IF NOT EXISTS rule_mode_snapshot public.attendance_mode,
  ADD COLUMN IF NOT EXISTS deadline_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS submitted_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS confirmed_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS locked_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS locked_by_user_id uuid REFERENCES public.user_profiles(id) ON DELETE set null,
  ADD COLUMN IF NOT EXISTS auto_locked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS active_correction_request_id uuid,
  ADD COLUMN IF NOT EXISTS relocked_at timestamp with time zone;

CREATE UNIQUE INDEX IF NOT EXISTS uq_attendance_sessions_section_date_slot
  ON public.attendance_sessions (section_id, session_date, session_slot)
  WHERE session_slot IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_attendance_sessions_college_slot_date
  ON public.attendance_sessions (college_id, session_date, session_slot);

CREATE INDEX IF NOT EXISTS idx_attendance_sessions_deadline_scan
  ON public.attendance_sessions (session_status, deadline_at)
  WHERE session_status IN ('not_submitted', 'draft', 'submitted');

ALTER TABLE public.student_attendance_records
  ALTER COLUMN marked_by_faculty_id DROP NOT NULL;

ALTER TABLE public.student_attendance_records
  ADD COLUMN IF NOT EXISTS marked_by_user_id uuid REFERENCES public.user_profiles(id) ON DELETE restrict;

ALTER TABLE public.attendance_corrections
  ALTER COLUMN corrected_by_faculty_id DROP NOT NULL;

ALTER TABLE public.attendance_corrections
  ADD COLUMN IF NOT EXISTS corrected_by_user_id uuid REFERENCES public.user_profiles(id) ON DELETE restrict,
  ADD COLUMN IF NOT EXISTS correction_request_id uuid,
  ADD COLUMN IF NOT EXISTS session_id uuid REFERENCES public.attendance_sessions(id) ON DELETE restrict;

--> statement-breakpoint

-- 10. Attendance Correction Requests (Attendant requests -> Principal approves/rejects -> temporary unlock -> relock)
CREATE TABLE IF NOT EXISTS public.attendance_correction_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  college_id uuid NOT NULL REFERENCES public.colleges(id) ON DELETE restrict,
  session_id uuid NOT NULL REFERENCES public.attendance_sessions(id) ON DELETE restrict,
  session_date date NOT NULL,
  session_slot public.attendance_session_slot NOT NULL,
  requested_by_user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE restrict,
  reason text NOT NULL,
  status public.attendance_correction_status NOT NULL DEFAULT 'pending',
  decided_by_user_id uuid REFERENCES public.user_profiles(id) ON DELETE set null,
  decided_at timestamp with time zone,
  decision_reason text,
  unlocked_at timestamp with time zone,
  relocked_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT chk_correction_reason_length CHECK (length(trim(reason)) >= 5)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_open_correction_per_session
  ON public.attendance_correction_requests (session_id)
  WHERE status IN ('pending', 'approved');

CREATE INDEX IF NOT EXISTS idx_correction_requests_college_status
  ON public.attendance_correction_requests (college_id, status, created_at);

CREATE INDEX IF NOT EXISTS idx_correction_requests_requester
  ON public.attendance_correction_requests (requested_by_user_id, created_at);

DO $$ BEGIN
  ALTER TABLE public.attendance_sessions
    ADD CONSTRAINT fk_att_sessions_active_correction
    FOREIGN KEY (active_correction_request_id)
    REFERENCES public.attendance_correction_requests(id)
    ON DELETE set null;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE public.attendance_corrections
    ADD CONSTRAINT fk_att_corrections_request
    FOREIGN KEY (correction_request_id)
    REFERENCES public.attendance_correction_requests(id)
    ON DELETE restrict;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

--> statement-breakpoint

-- 11. Notification hardening (deduplication idempotency key + read_at + metadata)
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS notification_type varchar(64) NOT NULL DEFAULT 'general',
  ADD COLUMN IF NOT EXISTS idempotency_key varchar(180),
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS read_at timestamp with time zone;

CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_idempotency_key
  ON public.notifications (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread
  ON public.notifications (recipient_user_id, created_at)
  WHERE read_at IS NULL;

--> statement-breakpoint

-- 12. Triggers: updated_at + append-only rule history
DROP TRIGGER IF EXISTS trg_attendant_assignments_updated_at ON public.attendant_assignments;
CREATE TRIGGER trg_attendant_assignments_updated_at
  BEFORE UPDATE ON public.attendant_assignments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_college_attendance_rules_updated_at ON public.college_attendance_rules;
CREATE TRIGGER trg_college_attendance_rules_updated_at
  BEFORE UPDATE ON public.college_attendance_rules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_attendance_correction_requests_updated_at ON public.attendance_correction_requests;
CREATE TRIGGER trg_attendance_correction_requests_updated_at
  BEFORE UPDATE ON public.attendance_correction_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_attendance_rule_history_append_only ON public.attendance_rule_history;
CREATE TRIGGER trg_attendance_rule_history_append_only
  BEFORE UPDATE OR DELETE ON public.attendance_rule_history
  FOR EACH ROW EXECUTE FUNCTION public.prevent_mutation();

--> statement-breakpoint

-- 13. Helper functions & strict RLS on all 4 new tables (70/70 tables RLS-enabled)
CREATE OR REPLACE FUNCTION public.is_attendant(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_role_assignments ura
    INNER JOIN public.attendant_assignments aa ON aa.user_id = ura.user_id AND aa.is_active = true
    WHERE ura.user_id = p_user_id
      AND ura.role::text = 'attendant'
      AND ura.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.attendant_college_id(p_user_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT aa.college_id
  FROM public.attendant_assignments aa
  WHERE aa.user_id = p_user_id
    AND aa.is_active = true
  LIMIT 1;
$$;

ALTER TABLE public.attendant_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.college_attendance_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_rule_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_correction_requests ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  has_anon boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon');
  has_authenticated boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated');
BEGIN
  IF has_anon THEN
    EXECUTE 'REVOKE ALL ON public.attendant_assignments, public.college_attendance_rules, public.attendance_rule_history, public.attendance_correction_requests FROM anon;';
  END IF;

  IF has_authenticated THEN
    EXECUTE 'REVOKE ALL ON public.attendant_assignments, public.college_attendance_rules, public.attendance_rule_history, public.attendance_correction_requests FROM authenticated;';
    EXECUTE 'GRANT SELECT ON public.attendant_assignments, public.college_attendance_rules, public.attendance_rule_history, public.attendance_correction_requests TO authenticated;';

    DROP POLICY IF EXISTS p_attendant_assignments_select ON public.attendant_assignments;
    CREATE POLICY p_attendant_assignments_select ON public.attendant_assignments
      FOR SELECT TO authenticated
      USING (
        user_id = public.current_app_user_id()
        OR public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
      );

    DROP POLICY IF EXISTS p_college_attendance_rules_select ON public.college_attendance_rules;
    CREATE POLICY p_college_attendance_rules_select ON public.college_attendance_rules
      FOR SELECT TO authenticated
      USING (
        public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
        OR college_id = public.attendant_college_id(public.current_app_user_id())
      );

    DROP POLICY IF EXISTS p_attendance_rule_history_select ON public.attendance_rule_history;
    CREATE POLICY p_attendance_rule_history_select ON public.attendance_rule_history
      FOR SELECT TO authenticated
      USING (
        public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
      );

    DROP POLICY IF EXISTS p_correction_requests_select ON public.attendance_correction_requests;
    CREATE POLICY p_correction_requests_select ON public.attendance_correction_requests
      FOR SELECT TO authenticated
      USING (
        public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
        OR (
          requested_by_user_id = public.current_app_user_id()
          AND college_id = public.attendant_college_id(public.current_app_user_id())
        )
      );
  END IF;
END;
$$;
