-- ============================================================================
-- DDR UNIFIED CAMPUS PLATFORM — PHASE 6 STAGE 7 (MIGRATION 0005) ROLLBACK SCRIPT
-- ============================================================================
-- WARNING: DESTRUCTIVE for Migration 0005 fee installment templates and
--          Stage 7 metadata columns ONLY.
--          Does NOT touch Phases 4–6 Stage 6 tables, auth, ledger, or audit logs.
-- ============================================================================

DROP TABLE IF EXISTS public.fee_structure_installments CASCADE;

ALTER TABLE public.attendance_policies
  DROP COLUMN IF EXISTS is_institution_confirmed,
  DROP COLUMN IF EXISTS notes,
  DROP COLUMN IF EXISTS effective_date;

DROP INDEX IF EXISTS public.idx_fine_policies_college_year;
ALTER TABLE public.fine_penalty_policies
  DROP CONSTRAINT IF EXISTS chk_fine_application_frequency,
  DROP CONSTRAINT IF EXISTS chk_fine_percentage_bounds,
  DROP CONSTRAINT IF EXISTS chk_fine_type,
  DROP COLUMN IF EXISTS is_institution_confirmed,
  DROP COLUMN IF EXISTS default_due_date,
  DROP COLUMN IF EXISTS effective_date,
  DROP COLUMN IF EXISTS application_frequency,
  DROP COLUMN IF EXISTS percentage_rate,
  DROP COLUMN IF EXISTS fine_type,
  DROP COLUMN IF EXISTS description,
  DROP COLUMN IF EXISTS academic_year_id;

DROP INDEX IF EXISTS public.idx_fee_components_struct_order;
DROP INDEX IF EXISTS public.uq_fee_components_struct_label;
ALTER TABLE public.fee_components
  DROP CONSTRAINT IF EXISTS chk_fee_component_display_order_non_neg,
  DROP COLUMN IF EXISTS display_order,
  DROP COLUMN IF EXISTS is_active,
  DROP COLUMN IF EXISTS description;

DROP INDEX IF EXISTS public.idx_fee_structures_course_year;
DROP INDEX IF EXISTS public.idx_fee_structures_college_status;
ALTER TABLE public.fee_structures
  DROP CONSTRAINT IF EXISTS chk_fee_struct_status,
  DROP COLUMN IF EXISTS status,
  DROP COLUMN IF EXISTS effective_date,
  DROP COLUMN IF EXISTS description,
  DROP COLUMN IF EXISTS semester_id;
