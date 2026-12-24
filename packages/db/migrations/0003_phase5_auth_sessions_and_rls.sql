-- Phase 5 Migration 0003: Authentication tables, session revocation,
-- authenticated RLS policies across all protected domains, and
-- privacy-preserving class attendance aggregate functions.
--
-- Security design:
--   - Exact 5 approved roles: super_admin, principal, faculty, student, accountant
--   - NEVER uses Supabase user_metadata for authorization
--   - All helper functions use SECURITY DEFINER with fixed SET search_path = public
--   - Student attendance aggregates return ONLY class/subject averages (ZERO peer rows)
--   - Deny-by-default for anon and unauthorized authenticated users

-- 1. Phase 5 enums
DO $$ BEGIN
  CREATE TYPE public.otp_purpose AS ENUM ('login', 'account_recovery', 'mobile_change');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.otp_provider AS ENUM ('dev_simulator', 'supabase_auth', 'dlt_sms');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.mobile_change_status AS ENUM ('requested', 'approved', 'rejected', 'completed');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 2. Extend user_profiles & accountant_workstations
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS supabase_auth_uid uuid UNIQUE;

ALTER TABLE public.accountant_workstations
  ADD COLUMN IF NOT EXISTS workstation_token_hash varchar(128) UNIQUE;

-- 3. Phase 5 auth tables
CREATE TABLE IF NOT EXISTS public.otp_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid REFERENCES public.user_profiles(id) ON DELETE restrict,
  phone_e164 varchar(20) NOT NULL,
  identifier_hint varchar(48),
  purpose public.otp_purpose DEFAULT 'login' NOT NULL,
  provider public.otp_provider NOT NULL,
  code_hash varchar(128) NOT NULL,
  attempts integer DEFAULT 0 NOT NULL,
  max_attempts integer DEFAULT 5 NOT NULL,
  resend_available_at timestamp with time zone NOT NULL,
  expires_at timestamp with time zone NOT NULL,
  consumed_at timestamp with time zone,
  invalidated_at timestamp with time zone,
  request_id varchar(64),
  ip_address varchar(64),
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT chk_otp_attempts_non_neg CHECK (attempts >= 0),
  CONSTRAINT chk_otp_max_attempts_pos CHECK (max_attempts > 0),
  CONSTRAINT chk_otp_expires_after_created CHECK (expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS idx_otp_phone_created ON public.otp_challenges (phone_e164, created_at);
CREATE INDEX IF NOT EXISTS idx_otp_user_purpose ON public.otp_challenges (user_id, purpose);

CREATE TABLE IF NOT EXISTS public.auth_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE restrict,
  role_snapshot public.user_role NOT NULL,
  device_registration_id uuid REFERENCES public.device_registrations(id) ON DELETE set null,
  workstation_verified boolean DEFAULT false NOT NULL,
  workstation_id uuid REFERENCES public.accountant_workstations(id) ON DELETE set null,
  access_token_hash varchar(128) NOT NULL UNIQUE,
  refresh_token_hash varchar(128) NOT NULL UNIQUE,
  expires_at timestamp with time zone NOT NULL,
  refresh_expires_at timestamp with time zone NOT NULL,
  last_seen_at timestamp with time zone DEFAULT now() NOT NULL,
  revoked_at timestamp with time zone,
  revoked_by_user_id uuid REFERENCES public.user_profiles(id) ON DELETE set null,
  revoke_reason text,
  ip_address varchar(64),
  user_agent varchar(300),
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_user_active
  ON public.auth_sessions (user_id, revoked_at, expires_at);

CREATE TABLE IF NOT EXISTS public.mobile_number_change_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE restrict,
  old_mobile_e164 varchar(20) NOT NULL,
  new_mobile_e164 varchar(20) NOT NULL,
  status public.mobile_change_status DEFAULT 'requested' NOT NULL,
  reason text NOT NULL,
  requested_by_user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE restrict,
  approved_by_user_id uuid REFERENCES public.user_profiles(id) ON DELETE set null,
  completed_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT chk_mobile_change_distinct CHECK (old_mobile_e164 <> new_mobile_e164)
);
CREATE INDEX IF NOT EXISTS idx_mobile_change_user_status
  ON public.mobile_number_change_requests (user_id, status);

-- Attach updated_at triggers to mutable Phase 5 tables
DROP TRIGGER IF EXISTS trg_auth_sessions_updated_at ON public.auth_sessions;
CREATE TRIGGER trg_auth_sessions_updated_at
  BEFORE UPDATE ON public.auth_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_mobile_number_change_requests_updated_at ON public.mobile_number_change_requests;
CREATE TRIGGER trg_mobile_number_change_requests_updated_at
  BEFORE UPDATE ON public.mobile_number_change_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Enable RLS on all 3 new tables (53/53 tables now RLS-enabled)
ALTER TABLE public.otp_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mobile_number_change_requests ENABLE ROW LEVEL SECURITY;

-- 4. SECURITY DEFINER RLS helper functions (trusted DB state only — NEVER user_metadata)
CREATE OR REPLACE FUNCTION public.current_app_user_id()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  session_uid text := NULLIF(current_setting('app.current_user_id', true), '');
  supa_uid uuid;
  mapped_uid uuid;
BEGIN
  IF session_uid IS NOT NULL THEN
    RETURN session_uid::uuid;
  END IF;

  -- When running under Supabase Data API, resolve auth.uid() -> public.user_profiles.id
  IF to_regprocedure('auth.uid()') IS NOT NULL THEN
    EXECUTE 'SELECT auth.uid()' INTO supa_uid;
    IF supa_uid IS NOT NULL THEN
      SELECT id INTO mapped_uid
      FROM public.user_profiles
      WHERE supabase_auth_uid = supa_uid
      LIMIT 1;
      RETURN mapped_uid;
    END IF;
  END IF;

  RETURN NULL;
EXCEPTION WHEN invalid_text_representation THEN
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_active_app_user(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE id = p_user_id AND account_status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.has_active_role(p_user_id uuid, p_role public.user_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_role_assignments ura
    INNER JOIN public.user_profiles up ON up.id = ura.user_id
    WHERE ura.user_id = p_user_id
      AND ura.role = p_role
      AND ura.is_active = true
      AND up.account_status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_active_role(p_user_id, 'super_admin'::public.user_role);
$$;

CREATE OR REPLACE FUNCTION public.is_principal(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_active_role(p_user_id, 'principal'::public.user_role);
$$;

CREATE OR REPLACE FUNCTION public.user_has_college(p_user_id uuid, p_college_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_college_assignments uca
    WHERE uca.user_id = p_user_id
      AND uca.college_id = p_college_id
      AND uca.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.student_id_for_user(p_user_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT sp.id
  FROM public.student_profiles sp
  INNER JOIN public.user_profiles up ON up.id = sp.user_id
  WHERE sp.user_id = p_user_id
    AND up.account_status = 'active'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.faculty_id_for_user(p_user_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT fp.id
  FROM public.faculty_profiles fp
  INNER JOIN public.user_profiles up ON up.id = fp.user_id
  WHERE fp.user_id = p_user_id
    AND fp.is_active = true
    AND up.account_status = 'active'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.faculty_is_class_teacher_of_section(p_faculty_id uuid, p_section_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.class_teacher_assignments cta
    WHERE cta.faculty_id = p_faculty_id
      AND cta.section_id = p_section_id
      AND cta.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.faculty_teaches_course_in_class(p_faculty_id uuid, p_course_id uuid, p_section_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.faculty_course_assignments fca
    WHERE fca.faculty_id = p_faculty_id
      AND fca.course_id = p_course_id
      AND fca.is_active = true
      AND (fca.section_id IS NULL OR fca.section_id = p_section_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.student_enrolled_in_section(p_student_id uuid, p_section_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.student_enrollments se
    WHERE se.student_id = p_student_id
      AND se.section_id = p_section_id
      AND se.status = 'enrolled'
  );
$$;

-- 5. Privacy-preserving class attendance aggregate functions
-- Students receive ONLY aggregate percentages for their OWN enrolled section —
-- NEVER peer names, admission numbers, roll numbers, or individual percentages!
CREATE OR REPLACE FUNCTION public.get_class_subject_attendance_averages(p_section_id uuid)
RETURNS TABLE (
  course_id uuid,
  subject_id uuid,
  total_records bigint,
  present_equivalent numeric,
  avg_attendance_pct numeric(5,2)
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := public.current_app_user_id();
  v_student_id uuid;
  v_faculty_id uuid;
  v_authorized boolean := false;
BEGIN
  IF v_uid IS NULL OR NOT public.is_active_app_user(v_uid) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF public.is_super_admin(v_uid) OR public.is_principal(v_uid) THEN
    v_authorized := true;
  ELSE
    v_student_id := public.student_id_for_user(v_uid);
    IF v_student_id IS NOT NULL AND public.student_enrolled_in_section(v_student_id, p_section_id) THEN
      v_authorized := true;
    END IF;

    v_faculty_id := public.faculty_id_for_user(v_uid);
    IF v_faculty_id IS NOT NULL THEN
      IF public.faculty_is_class_teacher_of_section(v_faculty_id, p_section_id) THEN
        v_authorized := true;
      ELSIF EXISTS (
        SELECT 1 FROM public.faculty_course_assignments fca
        INNER JOIN public.attendance_sessions s ON s.course_id = fca.course_id
        WHERE fca.faculty_id = v_faculty_id
          AND fca.is_active = true
          AND s.section_id = p_section_id
          AND (fca.section_id IS NULL OR fca.section_id = p_section_id)
      ) THEN
        v_authorized := true;
      END IF;
    END IF;
  END IF;

  IF NOT v_authorized THEN
    RAISE EXCEPTION 'Forbidden: caller is not authorized for section attendance averages.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT
    s.course_id,
    s.subject_id,
    COUNT(sar.id)::bigint AS total_records,
    SUM(CASE WHEN sar.status IN ('present', 'late', 'excused') THEN 1 ELSE 0 END)::numeric AS present_equivalent,
    CASE
      WHEN COUNT(sar.id) = 0 THEN 0.00::numeric(5,2)
      ELSE ROUND((SUM(CASE WHEN sar.status IN ('present', 'late', 'excused') THEN 1 ELSE 0 END)::numeric / COUNT(sar.id)::numeric) * 100, 2)::numeric(5,2)
    END AS avg_attendance_pct
  FROM public.attendance_sessions s
  INNER JOIN public.student_attendance_records sar ON sar.session_id = s.id
  WHERE s.section_id = p_section_id
    -- Course teachers who are NOT class teacher/principal/super_admin/enrolled student see ONLY assigned courses
    AND (
      public.is_super_admin(v_uid)
      OR public.is_principal(v_uid)
      OR (v_student_id IS NOT NULL AND public.student_enrolled_in_section(v_student_id, p_section_id))
      OR (v_faculty_id IS NOT NULL AND public.faculty_is_class_teacher_of_section(v_faculty_id, p_section_id))
      OR (v_faculty_id IS NOT NULL AND public.faculty_teaches_course_in_class(v_faculty_id, s.course_id, s.section_id))
    )
  GROUP BY s.course_id, s.subject_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_class_overall_attendance_average(p_section_id uuid)
RETURNS TABLE (
  section_id uuid,
  total_records bigint,
  present_equivalent numeric,
  avg_attendance_pct numeric(5,2)
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := public.current_app_user_id();
  v_student_id uuid;
  v_faculty_id uuid;
  v_authorized boolean := false;
BEGIN
  IF v_uid IS NULL OR NOT public.is_active_app_user(v_uid) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF public.is_super_admin(v_uid) OR public.is_principal(v_uid) THEN
    v_authorized := true;
  ELSE
    v_student_id := public.student_id_for_user(v_uid);
    IF v_student_id IS NOT NULL AND public.student_enrolled_in_section(v_student_id, p_section_id) THEN
      v_authorized := true;
    END IF;
    v_faculty_id := public.faculty_id_for_user(v_uid);
    IF v_faculty_id IS NOT NULL AND (
      public.faculty_is_class_teacher_of_section(v_faculty_id, p_section_id)
      OR EXISTS (
        SELECT 1 FROM public.faculty_course_assignments fca
        INNER JOIN public.attendance_sessions s ON s.course_id = fca.course_id
        WHERE fca.faculty_id = v_faculty_id AND fca.is_active = true AND s.section_id = p_section_id
          AND (fca.section_id IS NULL OR fca.section_id = p_section_id)
      )
    ) THEN
      v_authorized := true;
    END IF;
  END IF;

  IF NOT v_authorized THEN
    RAISE EXCEPTION 'Forbidden: caller is not authorized for section overall average.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT
    p_section_id AS section_id,
    COUNT(sar.id)::bigint AS total_records,
    SUM(CASE WHEN sar.status IN ('present', 'late', 'excused') THEN 1 ELSE 0 END)::numeric AS present_equivalent,
    CASE
      WHEN COUNT(sar.id) = 0 THEN 0.00::numeric(5,2)
      ELSE ROUND((SUM(CASE WHEN sar.status IN ('present', 'late', 'excused') THEN 1 ELSE 0 END)::numeric / COUNT(sar.id)::numeric) * 100, 2)::numeric(5,2)
    END AS avg_attendance_pct
  FROM public.attendance_sessions s
  INNER JOIN public.student_attendance_records sar ON sar.session_id = s.id
  WHERE s.section_id = p_section_id;
END;
$$;

-- 6. Explicit least-privilege grants & authenticated RLS policies (guarded for Supabase/PGlite role presence)
DO $$
DECLARE
  has_anon boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon');
  has_auth boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated');
BEGIN
  IF has_anon THEN
    EXECUTE 'REVOKE ALL ON public.otp_challenges, public.auth_sessions, public.mobile_number_change_requests FROM anon;';
    EXECUTE 'REVOKE ALL ON FUNCTION public.get_class_subject_attendance_averages(uuid) FROM PUBLIC, anon;';
    EXECUTE 'REVOKE ALL ON FUNCTION public.get_class_overall_attendance_average(uuid) FROM PUBLIC, anon;';
  END IF;

  IF has_auth THEN
    -- Keep otp_challenges strictly server-only (no direct client access!)
    EXECUTE 'REVOKE ALL ON public.otp_challenges FROM authenticated;';

    -- Grant minimal SELECT on protected tables governed strictly by RLS policies below
    EXECUTE 'GRANT SELECT ON
      public.user_profiles,
      public.user_role_assignments,
      public.user_college_assignments,
      public.user_mobile_numbers,
      public.device_registrations,
      public.account_status_history,
      public.auth_sessions,
      public.mobile_number_change_requests,
      public.student_profiles,
      public.student_admissions,
      public.student_enrollments,
      public.faculty_profiles,
      public.faculty_course_assignments,
      public.class_teacher_assignments,
      public.attendance_sessions,
      public.student_attendance_records,
      public.attendance_corrections,
      public.fee_structures,
      public.fee_components,
      public.student_fee_assignments,
      public.fee_installments,
      public.payment_records,
      public.offline_payment_records,
      public.online_payment_references,
      public.receipts,
      public.fee_ledger_entries,
      public.refunds_and_adjustments,
      public.accountant_workstations,
      public.audit_logs,
      public.user_activity_records,
      public.admin_action_history
    TO authenticated;';

    EXECUTE 'GRANT EXECUTE ON FUNCTION public.get_class_subject_attendance_averages(uuid) TO authenticated;';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.get_class_overall_attendance_average(uuid) TO authenticated;';

    -- User profiles & access tables
    DROP POLICY IF EXISTS p_user_profiles_auth_select ON public.user_profiles;
    CREATE POLICY p_user_profiles_auth_select ON public.user_profiles
      FOR SELECT TO authenticated
      USING (
        id = public.current_app_user_id()
        OR public.is_super_admin(public.current_app_user_id())
        OR (public.is_principal(public.current_app_user_id()) AND is_protected_super_admin = false)
      );

    DROP POLICY IF EXISTS p_user_role_assignments_auth_select ON public.user_role_assignments;
    CREATE POLICY p_user_role_assignments_auth_select ON public.user_role_assignments
      FOR SELECT TO authenticated
      USING (
        user_id = public.current_app_user_id()
        OR public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
      );

    DROP POLICY IF EXISTS p_user_college_assignments_auth_select ON public.user_college_assignments;
    CREATE POLICY p_user_college_assignments_auth_select ON public.user_college_assignments
      FOR SELECT TO authenticated
      USING (
        user_id = public.current_app_user_id()
        OR public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
      );

    DROP POLICY IF EXISTS p_user_mobile_numbers_auth_select ON public.user_mobile_numbers;
    CREATE POLICY p_user_mobile_numbers_auth_select ON public.user_mobile_numbers
      FOR SELECT TO authenticated
      USING (
        user_id = public.current_app_user_id()
        OR public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
      );

    DROP POLICY IF EXISTS p_device_registrations_auth_select ON public.device_registrations;
    CREATE POLICY p_device_registrations_auth_select ON public.device_registrations
      FOR SELECT TO authenticated
      USING (
        user_id = public.current_app_user_id()
        OR public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
      );

    DROP POLICY IF EXISTS p_account_status_history_auth_select ON public.account_status_history;
    CREATE POLICY p_account_status_history_auth_select ON public.account_status_history
      FOR SELECT TO authenticated
      USING (
        public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
      );

    DROP POLICY IF EXISTS p_auth_sessions_auth_select ON public.auth_sessions;
    CREATE POLICY p_auth_sessions_auth_select ON public.auth_sessions
      FOR SELECT TO authenticated
      USING (
        user_id = public.current_app_user_id()
        OR public.is_super_admin(public.current_app_user_id())
      );

    DROP POLICY IF EXISTS p_mobile_change_auth_select ON public.mobile_number_change_requests;
    CREATE POLICY p_mobile_change_auth_select ON public.mobile_number_change_requests
      FOR SELECT TO authenticated
      USING (
        user_id = public.current_app_user_id()
        OR public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
      );

    -- Student records (strictly own row for students; assigned class/course for faculty; college for accountant; 3-college for principal; platform for super_admin)
    DROP POLICY IF EXISTS p_student_profiles_auth_select ON public.student_profiles;
    CREATE POLICY p_student_profiles_auth_select ON public.student_profiles
      FOR SELECT TO authenticated
      USING (
        id = public.student_id_for_user(public.current_app_user_id())
        OR public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
        OR (
          public.has_active_role(public.current_app_user_id(), 'accountant'::public.user_role)
          AND public.user_has_college(public.current_app_user_id(), college_id)
        )
        OR EXISTS (
          SELECT 1
          FROM public.student_enrollments se
          WHERE se.student_id = student_profiles.id
            AND se.status = 'enrolled'
            AND (
              public.faculty_is_class_teacher_of_section(public.faculty_id_for_user(public.current_app_user_id()), se.section_id)
              OR public.faculty_teaches_course_in_class(public.faculty_id_for_user(public.current_app_user_id()), se.course_id, se.section_id)
            )
        )
      );

    DROP POLICY IF EXISTS p_student_admissions_auth_select ON public.student_admissions;
    CREATE POLICY p_student_admissions_auth_select ON public.student_admissions
      FOR SELECT TO authenticated
      USING (
        student_id = public.student_id_for_user(public.current_app_user_id())
        OR public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
      );

    DROP POLICY IF EXISTS p_student_enrollments_auth_select ON public.student_enrollments;
    CREATE POLICY p_student_enrollments_auth_select ON public.student_enrollments
      FOR SELECT TO authenticated
      USING (
        student_id = public.student_id_for_user(public.current_app_user_id())
        OR public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
        OR (
          public.has_active_role(public.current_app_user_id(), 'accountant'::public.user_role)
          AND public.user_has_college(public.current_app_user_id(), college_id)
        )
        OR public.faculty_is_class_teacher_of_section(public.faculty_id_for_user(public.current_app_user_id()), section_id)
        OR public.faculty_teaches_course_in_class(public.faculty_id_for_user(public.current_app_user_id()), course_id, section_id)
      );

    -- Faculty records
    DROP POLICY IF EXISTS p_faculty_profiles_auth_select ON public.faculty_profiles;
    CREATE POLICY p_faculty_profiles_auth_select ON public.faculty_profiles
      FOR SELECT TO authenticated
      USING (
        user_id = public.current_app_user_id()
        OR public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
      );

    DROP POLICY IF EXISTS p_faculty_course_assignments_auth_select ON public.faculty_course_assignments;
    CREATE POLICY p_faculty_course_assignments_auth_select ON public.faculty_course_assignments
      FOR SELECT TO authenticated
      USING (
        faculty_id = public.faculty_id_for_user(public.current_app_user_id())
        OR public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
      );

    DROP POLICY IF EXISTS p_class_teacher_assignments_auth_select ON public.class_teacher_assignments;
    CREATE POLICY p_class_teacher_assignments_auth_select ON public.class_teacher_assignments
      FOR SELECT TO authenticated
      USING (
        faculty_id = public.faculty_id_for_user(public.current_app_user_id())
        OR public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
      );

    -- Attendance (CRITICAL PRIVACY: students see strictly own rows only!)
    DROP POLICY IF EXISTS p_attendance_sessions_auth_select ON public.attendance_sessions;
    CREATE POLICY p_attendance_sessions_auth_select ON public.attendance_sessions
      FOR SELECT TO authenticated
      USING (
        public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
        OR public.faculty_is_class_teacher_of_section(public.faculty_id_for_user(public.current_app_user_id()), section_id)
        OR public.faculty_teaches_course_in_class(public.faculty_id_for_user(public.current_app_user_id()), course_id, section_id)
        OR public.student_enrolled_in_section(public.student_id_for_user(public.current_app_user_id()), section_id)
      );

    DROP POLICY IF EXISTS p_student_attendance_records_auth_select ON public.student_attendance_records;
    CREATE POLICY p_student_attendance_records_auth_select ON public.student_attendance_records
      FOR SELECT TO authenticated
      USING (
        student_id = public.student_id_for_user(public.current_app_user_id())
        OR public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
        OR EXISTS (
          SELECT 1
          FROM public.attendance_sessions s
          WHERE s.id = student_attendance_records.session_id
            AND (
              public.faculty_is_class_teacher_of_section(public.faculty_id_for_user(public.current_app_user_id()), s.section_id)
              OR public.faculty_teaches_course_in_class(public.faculty_id_for_user(public.current_app_user_id()), s.course_id, s.section_id)
            )
        )
      );

    DROP POLICY IF EXISTS p_attendance_corrections_auth_select ON public.attendance_corrections;
    CREATE POLICY p_attendance_corrections_auth_select ON public.attendance_corrections
      FOR SELECT TO authenticated
      USING (
        public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
        OR EXISTS (
          SELECT 1
          FROM public.student_attendance_records sar
          INNER JOIN public.attendance_sessions s ON s.id = sar.session_id
          WHERE sar.id = attendance_corrections.attendance_record_id
            AND public.faculty_is_class_teacher_of_section(public.faculty_id_for_user(public.current_app_user_id()), s.section_id)
        )
      );

    -- Financial records (Student=own, Accountant=assigned college, Principal=3-college read, SuperAdmin=all, Faculty=DENY)
    DROP POLICY IF EXISTS p_fee_structures_auth_select ON public.fee_structures;
    CREATE POLICY p_fee_structures_auth_select ON public.fee_structures
      FOR SELECT TO authenticated
      USING (
        public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
        OR (public.has_active_role(public.current_app_user_id(), 'accountant'::public.user_role)
            AND public.user_has_college(public.current_app_user_id(), college_id))
        OR EXISTS (
          SELECT 1 FROM public.student_fee_assignments sfa
          WHERE sfa.fee_structure_id = fee_structures.id
            AND sfa.student_id = public.student_id_for_user(public.current_app_user_id())
        )
      );

    DROP POLICY IF EXISTS p_fee_components_auth_select ON public.fee_components;
    CREATE POLICY p_fee_components_auth_select ON public.fee_components
      FOR SELECT TO authenticated
      USING (
        EXISTS (SELECT 1 FROM public.fee_structures fs WHERE fs.id = fee_components.fee_structure_id)
      );

    DROP POLICY IF EXISTS p_sfa_auth_select ON public.student_fee_assignments;
    CREATE POLICY p_sfa_auth_select ON public.student_fee_assignments
      FOR SELECT TO authenticated
      USING (
        student_id = public.student_id_for_user(public.current_app_user_id())
        OR public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
        OR (public.has_active_role(public.current_app_user_id(), 'accountant'::public.user_role)
            AND public.user_has_college(public.current_app_user_id(), college_id))
      );

    DROP POLICY IF EXISTS p_fee_installments_auth_select ON public.fee_installments;
    CREATE POLICY p_fee_installments_auth_select ON public.fee_installments
      FOR SELECT TO authenticated
      USING (
        EXISTS (SELECT 1 FROM public.student_fee_assignments sfa WHERE sfa.id = fee_installments.assignment_id)
      );

    DROP POLICY IF EXISTS p_payment_records_auth_select ON public.payment_records;
    CREATE POLICY p_payment_records_auth_select ON public.payment_records
      FOR SELECT TO authenticated
      USING (
        student_id = public.student_id_for_user(public.current_app_user_id())
        OR public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
        OR (public.has_active_role(public.current_app_user_id(), 'accountant'::public.user_role)
            AND public.user_has_college(public.current_app_user_id(), college_id))
      );

    DROP POLICY IF EXISTS p_offline_payments_auth_select ON public.offline_payment_records;
    CREATE POLICY p_offline_payments_auth_select ON public.offline_payment_records
      FOR SELECT TO authenticated
      USING (
        EXISTS (SELECT 1 FROM public.payment_records pr WHERE pr.id = offline_payment_records.payment_id)
      );

    DROP POLICY IF EXISTS p_online_payments_auth_select ON public.online_payment_references;
    CREATE POLICY p_online_payments_auth_select ON public.online_payment_references
      FOR SELECT TO authenticated
      USING (
        EXISTS (SELECT 1 FROM public.payment_records pr WHERE pr.id = online_payment_references.payment_id)
      );

    DROP POLICY IF EXISTS p_receipts_auth_select ON public.receipts;
    CREATE POLICY p_receipts_auth_select ON public.receipts
      FOR SELECT TO authenticated
      USING (
        student_id = public.student_id_for_user(public.current_app_user_id())
        OR public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
        OR (public.has_active_role(public.current_app_user_id(), 'accountant'::public.user_role)
            AND public.user_has_college(public.current_app_user_id(), college_id))
      );

    DROP POLICY IF EXISTS p_fee_ledger_entries_auth_select ON public.fee_ledger_entries;
    CREATE POLICY p_fee_ledger_entries_auth_select ON public.fee_ledger_entries
      FOR SELECT TO authenticated
      USING (
        student_id = public.student_id_for_user(public.current_app_user_id())
        OR public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
        OR (public.has_active_role(public.current_app_user_id(), 'accountant'::public.user_role)
            AND public.user_has_college(public.current_app_user_id(), college_id))
      );

    DROP POLICY IF EXISTS p_refunds_auth_select ON public.refunds_and_adjustments;
    CREATE POLICY p_refunds_auth_select ON public.refunds_and_adjustments
      FOR SELECT TO authenticated
      USING (
        student_id = public.student_id_for_user(public.current_app_user_id())
        OR public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
        OR (public.has_active_role(public.current_app_user_id(), 'accountant'::public.user_role)
            AND public.user_has_college(public.current_app_user_id(), college_id))
      );

    DROP POLICY IF EXISTS p_workstations_auth_select ON public.accountant_workstations;
    CREATE POLICY p_workstations_auth_select ON public.accountant_workstations
      FOR SELECT TO authenticated
      USING (
        user_id = public.current_app_user_id()
        OR public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
      );

    -- Audit records (read-only for Principal & Super Admin; append-only triggers block mutations)
    DROP POLICY IF EXISTS p_audit_logs_auth_select ON public.audit_logs;
    CREATE POLICY p_audit_logs_auth_select ON public.audit_logs
      FOR SELECT TO authenticated
      USING (
        public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
      );

    DROP POLICY IF EXISTS p_user_activity_auth_select ON public.user_activity_records;
    CREATE POLICY p_user_activity_auth_select ON public.user_activity_records
      FOR SELECT TO authenticated
      USING (
        public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
      );

    DROP POLICY IF EXISTS p_admin_actions_auth_select ON public.admin_action_history;
    CREATE POLICY p_admin_actions_auth_select ON public.admin_action_history
      FOR SELECT TO authenticated
      USING (
        public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
      );
  END IF;
END;
$$;
