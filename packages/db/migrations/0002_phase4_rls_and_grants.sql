-- Phase 4 Migration 0002: Row-Level Security (RLS) and explicit least-privilege GRANT/REVOKE
--
-- Aligned with Supabase 2026 security posture:
--   - Supabase stopped auto-granting anon/authenticated access to new tables in public schema
--     (May 30, 2026 for new projects; Oct 30, 2026 for existing projects).
--   - Every table in public schema MUST have RLS enabled.
--   - Protected tables are deny-by-default until Phase 5 introduces verified auth + role policies.
--   - NEVER use user_metadata for authorization in future policies; wrap auth.uid() as (select auth.uid()).
--   - Guarded DO blocks ensure clean execution on both Supabase PostgreSQL and vanilla PostgreSQL / PGlite.

-- 1. Enable Row-Level Security on ALL 50 tables
DO $$
DECLARE
  tbl text;
  all_tables text[] := ARRAY[
    'academic_programs',
    'academic_years',
    'account_status_history',
    'accountant_workstations',
    'achievements',
    'admin_action_history',
    'admission_enquiries',
    'attendance_corrections',
    'attendance_sessions',
    'audit_logs',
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
    'fee_ledger_entries',
    'fee_structures',
    'fine_penalty_policies',
    'gallery_items',
    'media_documents',
    'notices',
    'notification_delivery_logs',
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
    'user_activity_records',
    'user_college_assignments',
    'user_mobile_numbers',
    'user_profiles',
    'user_role_assignments',
    'website_pages'
  ];
BEGIN
  FOREACH tbl IN ARRAY all_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
  END LOOP;
END;
$$;

-- 2. Explicit REVOKE/GRANT & published-only SELECT policies for Supabase Data API roles (anon, authenticated)
-- All 41 private/operational/financial/enquiry/audit tables remain completely revoked & deny-by-default.
-- NOTE: Public enquiries are submitted via the rate-limited Hono API (apps/api), NOT direct Data API inserts.
-- NOTE: Public faculty directory is served via the Hono API reading public.public_faculty_profiles
--       (view uses security_invoker = true so direct anon queries cannot bypass faculty_profiles RLS).
DO $$
DECLARE
  tbl text;
  public_read_tables text[] := ARRAY[
    'academic_programs',
    'achievements',
    'colleges',
    'courses',
    'events',
    'facilities',
    'gallery_items',
    'notices',
    'website_pages'
  ];
  has_anon boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon');
  has_authenticated boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated');
BEGIN
  IF has_anon THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;';
    EXECUTE 'REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;';
    EXECUTE 'REVOKE ALL ON ALL ROUTINES IN SCHEMA public FROM anon;';
  END IF;

  IF has_authenticated THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;';
    EXECUTE 'REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM authenticated;';
    EXECUTE 'REVOKE ALL ON ALL ROUTINES IN SCHEMA public FROM authenticated;';
  END IF;

  IF has_anon AND has_authenticated THEN
    FOREACH tbl IN ARRAY public_read_tables LOOP
      EXECUTE format('GRANT SELECT ON public.%I TO anon, authenticated;', tbl);
      EXECUTE format('DROP POLICY IF EXISTS p_%I_public_published_select ON public.%I;', tbl, tbl);
      EXECUTE format(
        'CREATE POLICY p_%I_public_published_select ON public.%I FOR SELECT TO anon, authenticated USING (is_published = true);',
        tbl,
        tbl
      );
    END LOOP;
  ELSIF has_anon THEN
    FOREACH tbl IN ARRAY public_read_tables LOOP
      EXECUTE format('GRANT SELECT ON public.%I TO anon;', tbl);
      EXECUTE format('DROP POLICY IF EXISTS p_%I_public_published_select ON public.%I;', tbl, tbl);
      EXECUTE format(
        'CREATE POLICY p_%I_public_published_select ON public.%I FOR SELECT TO anon USING (is_published = true);',
        tbl,
        tbl
      );
    END LOOP;
  END IF;
END;
$$;
