-- Phase 6 Migration 0004: Bulk Import Tracking, Attendance Policies & Audit Read Indexes
--
-- Scope:
--   - 3 enums: bulk_import_entity, bulk_import_job_status, bulk_import_row_status
--   - 3 tables: bulk_import_jobs, bulk_import_rows, attendance_policies
--   - 2 lightweight read indexes on audit_logs (action+created_at, actor_user_id+created_at)
--   - NOTE: fee_categories intentionally NOT added (reuse fee_components code/label)
--   - NOTE: auth_sessions.workstation_id FK already exists from migration 0003
--   - Strict RLS:
--       * bulk_import_jobs & bulk_import_rows: SELECT only for active super_admin; zero anon/write grants
--       * attendance_policies: SELECT only for super_admin, principal, or assigned active college users; zero anon/write grants

-- 1. Phase 6 enums
DO $$ BEGIN
  CREATE TYPE public.bulk_import_entity AS ENUM (
    'students',
    'faculty',
    'departments',
    'academic_programs',
    'courses',
    'subjects',
    'classes',
    'sections',
    'fee_structures'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.bulk_import_job_status AS ENUM (
    'uploaded',
    'mapped',
    'validating',
    'preview_ready',
    'committing',
    'completed',
    'completed_with_errors',
    'failed',
    'cancelled'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.bulk_import_row_status AS ENUM (
    'pending',
    'valid',
    'invalid',
    'duplicate',
    'imported',
    'failed'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 2. Bulk Import tables
CREATE TABLE IF NOT EXISTS public.bulk_import_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  college_id uuid REFERENCES public.colleges(id) ON DELETE restrict,
  entity_type public.bulk_import_entity NOT NULL,
  original_filename varchar(255) NOT NULL,
  storage_key varchar(500),
  mime_type varchar(120),
  file_size_bytes integer DEFAULT 0 NOT NULL,
  status public.bulk_import_job_status DEFAULT 'uploaded' NOT NULL,
  column_mapping jsonb DEFAULT '{}'::jsonb NOT NULL,
  total_rows integer DEFAULT 0 NOT NULL,
  valid_rows integer DEFAULT 0 NOT NULL,
  invalid_rows integer DEFAULT 0 NOT NULL,
  imported_rows integer DEFAULT 0 NOT NULL,
  skipped_rows integer DEFAULT 0 NOT NULL,
  error_summary jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_by_user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE restrict,
  started_at timestamp with time zone,
  completed_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT chk_bulk_import_jobs_file_size CHECK (file_size_bytes >= 0),
  CONSTRAINT chk_bulk_import_jobs_total_rows CHECK (total_rows >= 0),
  CONSTRAINT chk_bulk_import_jobs_valid_rows CHECK (valid_rows >= 0),
  CONSTRAINT chk_bulk_import_jobs_invalid_rows CHECK (invalid_rows >= 0),
  CONSTRAINT chk_bulk_import_jobs_imported_rows CHECK (imported_rows >= 0),
  CONSTRAINT chk_bulk_import_jobs_skipped_rows CHECK (skipped_rows >= 0)
);
CREATE INDEX IF NOT EXISTS idx_bulk_import_jobs_status_created
  ON public.bulk_import_jobs (status, created_at);
CREATE INDEX IF NOT EXISTS idx_bulk_import_jobs_creator
  ON public.bulk_import_jobs (created_by_user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_bulk_import_jobs_college_entity
  ON public.bulk_import_jobs (college_id, entity_type);

CREATE TABLE IF NOT EXISTS public.bulk_import_rows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  job_id uuid NOT NULL REFERENCES public.bulk_import_jobs(id) ON DELETE restrict,
  row_number integer NOT NULL,
  raw_payload jsonb NOT NULL,
  normalized_payload jsonb,
  status public.bulk_import_row_status DEFAULT 'pending' NOT NULL,
  error_codes jsonb DEFAULT '[]'::jsonb NOT NULL,
  error_message text,
  created_entity_id uuid,
  idempotency_key varchar(128) NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT chk_bulk_import_rows_row_num_pos CHECK (row_number > 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_bulk_import_rows_job_row
  ON public.bulk_import_rows (job_id, row_number);
CREATE UNIQUE INDEX IF NOT EXISTS uq_bulk_import_rows_job_idemp
  ON public.bulk_import_rows (job_id, idempotency_key);
CREATE INDEX IF NOT EXISTS idx_bulk_import_rows_job_status
  ON public.bulk_import_rows (job_id, status, row_number);

-- 3. Attendance Policies table
CREATE TABLE IF NOT EXISTS public.attendance_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  college_id uuid NOT NULL REFERENCES public.colleges(id) ON DELETE restrict,
  course_id uuid REFERENCES public.courses(id) ON DELETE restrict,
  academic_year_id uuid NOT NULL REFERENCES public.academic_years(id) ON DELETE restrict,
  minimum_attendance_pct numeric(5, 2) DEFAULT 75.00 NOT NULL,
  late_attendance_weight numeric(4, 2) DEFAULT 1.00 NOT NULL,
  excused_counts_as_present boolean DEFAULT true NOT NULL,
  edit_window_hours integer DEFAULT 24 NOT NULL,
  is_active boolean DEFAULT true NOT NULL,
  created_by_user_id uuid REFERENCES public.user_profiles(id) ON DELETE set null,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT chk_att_policy_min_pct CHECK (minimum_attendance_pct >= 0 AND minimum_attendance_pct <= 100),
  CONSTRAINT chk_att_policy_late_weight CHECK (late_attendance_weight >= 0 AND late_attendance_weight <= 1),
  CONSTRAINT chk_att_policy_edit_window CHECK (edit_window_hours >= 0 AND edit_window_hours <= 720)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_attendance_policies_active_scope
  ON public.attendance_policies (
    college_id,
    COALESCE(course_id, '00000000-0000-0000-0000-000000000000'::uuid),
    academic_year_id
  )
  WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_attendance_policies_lookup
  ON public.attendance_policies (college_id, academic_year_id, is_active);

-- 4. Lightweight read indexes on existing audit_logs table for Super Admin history filters
CREATE INDEX IF NOT EXISTS idx_audit_logs_action_created
  ON public.audit_logs (action, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_created
  ON public.audit_logs (actor_user_id, created_at);

-- 5. Attach updated_at triggers
DROP TRIGGER IF EXISTS trg_bulk_import_jobs_updated_at ON public.bulk_import_jobs;
CREATE TRIGGER trg_bulk_import_jobs_updated_at
  BEFORE UPDATE ON public.bulk_import_jobs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_bulk_import_rows_updated_at ON public.bulk_import_rows;
CREATE TRIGGER trg_bulk_import_rows_updated_at
  BEFORE UPDATE ON public.bulk_import_rows
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_attendance_policies_updated_at ON public.attendance_policies;
CREATE TRIGGER trg_attendance_policies_updated_at
  BEFORE UPDATE ON public.attendance_policies
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. Enable RLS (56/56 tables now RLS-enabled)
ALTER TABLE public.bulk_import_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bulk_import_rows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_policies ENABLE ROW LEVEL SECURITY;

-- 7. Explicit least-privilege GRANT/REVOKE & RLS policies (deny-by-default)
DO $$
DECLARE
  has_anon boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon');
  has_authenticated boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated');
BEGIN
  IF has_anon THEN
    EXECUTE 'REVOKE ALL ON public.bulk_import_jobs, public.bulk_import_rows, public.attendance_policies FROM anon;';
  END IF;

  IF has_authenticated THEN
    EXECUTE 'REVOKE ALL ON public.bulk_import_jobs, public.bulk_import_rows, public.attendance_policies FROM authenticated;';
    EXECUTE 'GRANT SELECT ON public.bulk_import_jobs, public.bulk_import_rows, public.attendance_policies TO authenticated;';

    -- Bulk import jobs & raw rows: strictly Super Admin read-only via Data API (writes via Hono API only)
    DROP POLICY IF EXISTS p_bulk_import_jobs_super_admin_select ON public.bulk_import_jobs;
    CREATE POLICY p_bulk_import_jobs_super_admin_select ON public.bulk_import_jobs
      FOR SELECT TO authenticated
      USING (public.is_super_admin(public.current_app_user_id()));

    DROP POLICY IF EXISTS p_bulk_import_rows_super_admin_select ON public.bulk_import_rows;
    CREATE POLICY p_bulk_import_rows_super_admin_select ON public.bulk_import_rows
      FOR SELECT TO authenticated
      USING (public.is_super_admin(public.current_app_user_id()));

    -- Attendance policies: readable by Super Admin, Principal, or active users in that college
    DROP POLICY IF EXISTS p_attendance_policies_auth_select ON public.attendance_policies;
    CREATE POLICY p_attendance_policies_auth_select ON public.attendance_policies
      FOR SELECT TO authenticated
      USING (
        public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
        OR (
          public.is_active_app_user(public.current_app_user_id())
          AND public.user_has_college(public.current_app_user_id(), college_id)
        )
      );
  END IF;
END;
$$;
