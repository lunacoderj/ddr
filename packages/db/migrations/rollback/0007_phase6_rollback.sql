-- Standalone rollback for Migration 0007 only.
-- Preserves all 60 Phase 4-6 Stage 11 tables and data.

DROP TABLE IF EXISTS public.payment_experience_feedback;
DROP TABLE IF EXISTS public.feedback_attachments;
DROP TABLE IF EXISTS public.feedback_messages;
DROP TABLE IF EXISTS public.feedback_tickets;

DROP TYPE IF EXISTS public.feedback_priority;
DROP TYPE IF EXISTS public.feedback_status;
DROP TYPE IF EXISTS public.feedback_category;
