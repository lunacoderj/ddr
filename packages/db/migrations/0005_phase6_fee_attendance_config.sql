-- Phase 6 Migration 0005: Fee Configuration Enhancements, Installment Templates & Attendance Policy Metadata
--
-- Scope (strictly additive — zero breaking changes to Phases 4–6 Stage 6):
--   1. New table: public.fee_structure_installments (reusable schedule templates per fee structure;
--      distinct from per-student public.fee_installments which requires assignment_id NOT NULL).
--   2. Additive columns on public.fee_structures: semester_id, description, effective_date, status.
--   3. Additive columns on public.fee_components: description, is_active, display_order
--      + case-insensitive unique index on (fee_structure_id, lower(label)).
--   4. Additive columns on public.fine_penalty_policies: academic_year_id, description, fine_type,
--      percentage_rate, application_frequency, effective_date, default_due_date, is_institution_confirmed.
--   5. Additive columns on public.attendance_policies: effective_date, notes, is_institution_confirmed
--      (reuses existing table — NO second attendance policy table).
--   6. Strict RLS on public.fee_structure_installments (57/57 public tables RLS-enabled).
--   7. Zero fabricated institutional data. Exact NUMERIC(14,2) INR precision.

-- 1. Additive columns on fee_structures
ALTER TABLE public.fee_structures
  ADD COLUMN IF NOT EXISTS semester_id uuid REFERENCES public.semesters(id) ON DELETE restrict,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS effective_date date,
  ADD COLUMN IF NOT EXISTS status varchar(24) NOT NULL DEFAULT 'active';

DO $$ BEGIN
  ALTER TABLE public.fee_structures
    ADD CONSTRAINT chk_fee_struct_status
    CHECK (status IN ('draft', 'active', 'inactive', 'archived'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

UPDATE public.fee_structures
  SET status = CASE WHEN is_active THEN 'active' ELSE 'inactive' END
  WHERE status = 'active' AND is_active = false;

CREATE INDEX IF NOT EXISTS idx_fee_structures_college_status
  ON public.fee_structures (college_id, status);
CREATE INDEX IF NOT EXISTS idx_fee_structures_course_year
  ON public.fee_structures (course_id, academic_year_id);

-- 2. Additive columns on fee_components
ALTER TABLE public.fee_components
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS display_order integer NOT NULL DEFAULT 0;

DO $$ BEGIN
  ALTER TABLE public.fee_components
    ADD CONSTRAINT chk_fee_component_display_order_non_neg
    CHECK (display_order >= 0);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_fee_components_struct_label
  ON public.fee_components (fee_structure_id, lower(label));
CREATE INDEX IF NOT EXISTS idx_fee_components_struct_order
  ON public.fee_components (fee_structure_id, display_order, code);

-- 3. New table: fee_structure_installments (template installment schedules per fee structure)
CREATE TABLE IF NOT EXISTS public.fee_structure_installments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  fee_structure_id uuid NOT NULL REFERENCES public.fee_structures(id) ON DELETE restrict,
  installment_number integer NOT NULL,
  name varchar(120) NOT NULL,
  amount numeric(14, 2) NOT NULL,
  due_date date,
  sequence_order integer NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT chk_fsi_installment_num_pos CHECK (installment_number > 0),
  CONSTRAINT chk_fsi_sequence_order_pos CHECK (sequence_order > 0),
  CONSTRAINT chk_fsi_amount_pos CHECK (amount > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_fsi_struct_installment_num
  ON public.fee_structure_installments (fee_structure_id, installment_number);
CREATE UNIQUE INDEX IF NOT EXISTS uq_fsi_struct_sequence_order
  ON public.fee_structure_installments (fee_structure_id, sequence_order);
CREATE INDEX IF NOT EXISTS idx_fsi_struct_active
  ON public.fee_structure_installments (fee_structure_id, is_active, sequence_order);

DROP TRIGGER IF EXISTS trg_fee_structure_installments_updated_at ON public.fee_structure_installments;
CREATE TRIGGER trg_fee_structure_installments_updated_at
  BEFORE UPDATE ON public.fee_structure_installments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Additive columns on fine_penalty_policies
ALTER TABLE public.fine_penalty_policies
  ADD COLUMN IF NOT EXISTS academic_year_id uuid REFERENCES public.academic_years(id) ON DELETE restrict,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS fine_type varchar(24) NOT NULL DEFAULT 'fixed',
  ADD COLUMN IF NOT EXISTS percentage_rate numeric(5, 2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS application_frequency varchar(24) NOT NULL DEFAULT 'one_time',
  ADD COLUMN IF NOT EXISTS effective_date date,
  ADD COLUMN IF NOT EXISTS default_due_date date,
  ADD COLUMN IF NOT EXISTS is_institution_confirmed boolean NOT NULL DEFAULT false;

DO $$ BEGIN
  ALTER TABLE public.fine_penalty_policies
    ADD CONSTRAINT chk_fine_type
    CHECK (fine_type IN ('fixed', 'percentage'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE public.fine_penalty_policies
    ADD CONSTRAINT chk_fine_percentage_bounds
    CHECK (percentage_rate >= 0 AND percentage_rate <= 100);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE public.fine_penalty_policies
    ADD CONSTRAINT chk_fine_application_frequency
    CHECK (application_frequency IN ('one_time', 'daily', 'weekly', 'monthly'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_fine_policies_college_year
  ON public.fine_penalty_policies (college_id, academic_year_id, is_active);

-- 5. Additive columns on existing attendance_policies (NO duplicate table)
ALTER TABLE public.attendance_policies
  ADD COLUMN IF NOT EXISTS effective_date date,
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS is_institution_confirmed boolean NOT NULL DEFAULT false;

-- 6. Enable RLS on new table (57/57 public tables now RLS-enabled)
ALTER TABLE public.fee_structure_installments ENABLE ROW LEVEL SECURITY;

-- 7. Explicit least-privilege GRANT/REVOKE & RLS policies (deny-by-default)
DO $$
DECLARE
  has_anon boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon');
  has_authenticated boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated');
BEGIN
  IF has_anon THEN
    EXECUTE 'REVOKE ALL ON public.fee_structure_installments FROM anon;';
  END IF;

  IF has_authenticated THEN
    EXECUTE 'REVOKE ALL ON public.fee_structure_installments FROM authenticated;';
    EXECUTE 'GRANT SELECT ON public.fee_structure_installments TO authenticated;';

    -- Readable by Super Admin, Principal, or active Accountant assigned to the structure's college.
    -- Zero direct Data API writes (all mutations go through Hono API with Super Admin RBAC + audit logs).
    DROP POLICY IF EXISTS p_fee_structure_installments_auth_select ON public.fee_structure_installments;
    CREATE POLICY p_fee_structure_installments_auth_select ON public.fee_structure_installments
      FOR SELECT TO authenticated
      USING (
        public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
        OR EXISTS (
          SELECT 1
          FROM public.fee_structures fs
          WHERE fs.id = fee_structure_installments.fee_structure_id
            AND public.has_active_role(public.current_app_user_id(), 'accountant'::public.user_role)
            AND public.user_has_college(public.current_app_user_id(), fs.college_id)
        )
      );
  END IF;
END;
$$;
