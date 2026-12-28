-- Standalone rollback for Migration 0008 only.
-- Preserves all 64 Phase 4-6 Stage 17 tables and data.

DROP TRIGGER IF EXISTS trg_feedback_attachments_append_only ON public.feedback_attachments;
DROP TABLE IF EXISTS public.accountant_workstation_challenges;
DROP TABLE IF EXISTS public.auth_activation_sessions;
