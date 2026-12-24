-- Phase 4 Migration 0001: Database triggers, composite uniqueness, and safe public view
-- Preserves referential integrity, append-only audit/ledger guarantees, and Super Admin protection.

-- 1. Automatic updated_at maintenance trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Attach set_updated_at() to all 43 mutable tables with an updated_at column
DO $$
DECLARE
  tbl text;
  mutable_tables text[] := ARRAY[
    'academic_programs',
    'academic_years',
    'accountant_workstations',
    'achievements',
    'admission_enquiries',
    'attendance_sessions',
    'class_teacher_assignments',
    'classes',
    'colleges',
    'courses',
    'departments',
    'device_registrations',
    'events',
    'facilities',
    'faculty_course_assignments',
    'faculty_profiles',
    'fee_components',
    'fee_installments',
    'fee_structures',
    'fine_penalty_policies',
    'gallery_items',
    'media_documents',
    'notices',
    'notifications',
    'offline_payment_records',
    'online_payment_references',
    'payment_records',
    'receipts',
    'refunds_and_adjustments',
    'sections',
    'semesters',
    'student_admissions',
    'student_attendance_records',
    'student_enrollments',
    'student_fee_assignments',
    'student_profiles',
    'subjects',
    'syllabus_documents',
    'user_college_assignments',
    'user_mobile_numbers',
    'user_profiles',
    'user_role_assignments',
    'website_pages'
  ];
BEGIN
  FOREACH tbl IN ARRAY mutable_tables LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      tbl,
      tbl
    );
  END LOOP;
END;
$$;

-- 2. Append-only enforcement for audit, correction, status-history, delivery, and financial ledger tables
CREATE OR REPLACE FUNCTION public.prevent_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'Table %.% is append-only; % operations are prohibited.', TG_TABLE_SCHEMA, TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'integrity_constraint_violation';
END;
$$;

DO $$
DECLARE
  tbl text;
  append_only_tables text[] := ARRAY[
    'account_status_history',
    'admin_action_history',
    'attendance_corrections',
    'audit_logs',
    'fee_ledger_entries',
    'notification_delivery_logs',
    'user_activity_records'
  ];
BEGIN
  FOREACH tbl IN ARRAY append_only_tables LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_append_only ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_append_only BEFORE UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.prevent_mutation();',
      tbl,
      tbl
    );
  END LOOP;
END;
$$;

-- 3. Super Admin protection triggers (blocks Principal-level or accidental modification/deactivation/deletion)
CREATE OR REPLACE FUNCTION public.protect_super_admin_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  actor_is_super_admin boolean := COALESCE(current_setting('app.current_actor_is_super_admin', true) = 'true', false);
BEGIN
  IF OLD.is_protected_super_admin = true THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'Protected Super Admin profile cannot be deleted.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;

    IF NEW.is_protected_super_admin = false THEN
      RAISE EXCEPTION 'Protected Super Admin flag cannot be removed through normal workflows.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;

    IF NEW.account_status <> OLD.account_status AND NEW.account_status IN ('deactivated', 'suspended') THEN
      RAISE EXCEPTION 'Protected Super Admin profile cannot be deactivated or suspended.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;

    IF NOT actor_is_super_admin AND (
      NEW.full_name IS DISTINCT FROM OLD.full_name OR
      NEW.email IS DISTINCT FROM OLD.email OR
      NEW.primary_mobile IS DISTINCT FROM OLD.primary_mobile OR
      NEW.account_status IS DISTINCT FROM OLD.account_status
    ) THEN
      RAISE EXCEPTION 'Only an authorized Super Admin context may modify a protected Super Admin profile.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_profiles_protect_super_admin ON public.user_profiles;
CREATE TRIGGER trg_user_profiles_protect_super_admin
  BEFORE UPDATE OR DELETE ON public.user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_super_admin_profile();

CREATE OR REPLACE FUNCTION public.protect_super_admin_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  target_is_protected boolean := false;
BEGIN
  IF OLD.role = 'super_admin' THEN
    SELECT is_protected_super_admin INTO target_is_protected
    FROM public.user_profiles
    WHERE id = OLD.user_id;

    IF target_is_protected = true THEN
      IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Protected Super Admin role assignment cannot be deleted.'
          USING ERRCODE = 'insufficient_privilege';
      END IF;
      IF NEW.is_active = false OR NEW.role <> 'super_admin' THEN
        RAISE EXCEPTION 'Protected Super Admin role assignment cannot be revoked or downgraded.'
          USING ERRCODE = 'insufficient_privilege';
      END IF;
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_role_assignments_protect_super_admin ON public.user_role_assignments;
CREATE TRIGGER trg_user_role_assignments_protect_super_admin
  BEFORE UPDATE OR DELETE ON public.user_role_assignments
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_super_admin_role();

-- 4. Duplicate attendance session prevention (coalesces nullable subject_id)
CREATE UNIQUE INDEX IF NOT EXISTS uq_attendance_sessions_slot
  ON public.attendance_sessions (
    section_id,
    course_id,
    COALESCE(subject_id, '00000000-0000-0000-0000-000000000000'::uuid),
    session_date,
    period_label
  );

-- 5. Safe public faculty view (exposes NO employee_code, user_id, contact details, or unlisted staff)
-- Uses security_invoker = true so Supabase Data API never escalates privileges beyond the caller's role.
-- The Hono backend API reads this view using its server-side DATABASE_URL connection.
CREATE OR REPLACE VIEW public.public_faculty_profiles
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
