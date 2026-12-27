-- ============================================================================
-- DDR UNIFIED CAMPUS PLATFORM — PHASE 6 (MIGRATION 0004) ROLLBACK SCRIPT
-- ============================================================================
-- WARNING: DESTRUCTIVE for Phase 6 import & attendance policy tables ONLY.
--          Does NOT touch Phases 4–5 tables, roles, auth, ledger, or audit logs.
--
-- DO NOT run on a populated or production database without a verified backup
-- and explicit written approval. Intended for local dev / CI teardown & recovery.
-- ============================================================================

-- Remove audit read indexes introduced in 0004
DROP INDEX IF EXISTS public.idx_audit_logs_actor_created;
DROP INDEX IF EXISTS public.idx_audit_logs_action_created;

-- Drop Phase 6 tables in reverse dependency order
DROP TABLE IF EXISTS public.bulk_import_rows CASCADE;
DROP TABLE IF EXISTS public.bulk_import_jobs CASCADE;
DROP TABLE IF EXISTS public.attendance_policies CASCADE;

-- Drop Phase 6 enums
DROP TYPE IF EXISTS public.bulk_import_row_status;
DROP TYPE IF EXISTS public.bulk_import_job_status;
DROP TYPE IF EXISTS public.bulk_import_entity;
