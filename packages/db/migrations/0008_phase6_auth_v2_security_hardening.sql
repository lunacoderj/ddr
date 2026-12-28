-- Phase 6 Migration 0008: Auth V2 Security Hardening
-- Remediates independent security audit findings:
--   - F4-1 / F3-2: Durable PostgreSQL atomic tables for activation sessions and
--                  independent accountant workstation ECDSA challenges
--                  (eliminates Worker isolate-local Map failures, overwrite DoS,
--                  and cross-isolate memory state issues with zero paid dependencies).
--   - F5-4: Append-only protection trigger on public.feedback_attachments.
--
-- Purely additive: preserves all 64 existing tables, 24 enums, and RLS policies.
-- Role model remains STRICTLY 5 roles.

-- 1. Durable server-only activation handoff sessions (Student & Faculty activation)
CREATE TABLE IF NOT EXISTS public.auth_activation_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  token_hash varchar(128) NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE restrict,
  credential_id uuid NOT NULL REFERENCES public.account_activation_credentials(id) ON DELETE restrict,
  email varchar(160) NOT NULL,
  email_verified boolean NOT NULL DEFAULT false,
  expires_at timestamp with time zone NOT NULL,
  consumed_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT chk_activation_session_expiry CHECK (expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS idx_activation_sessions_user_active
  ON public.auth_activation_sessions (user_id, consumed_at, expires_at);

-- 2. Durable server-only independent accountant workstation ECDSA challenges
--    Keyed independently by challenge_hash (NO single slot per user_id -> prevents overwrite DoS).
--    Nullable user_id allows issuing indistinguishable challenges for unknown identifiers (anti-enumeration).
CREATE TABLE IF NOT EXISTS public.accountant_workstation_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid REFERENCES public.user_profiles(id) ON DELETE restrict,
  challenge_hash varchar(128) NOT NULL UNIQUE,
  expires_at timestamp with time zone NOT NULL,
  consumed_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT chk_ws_challenge_expiry CHECK (expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS idx_ws_challenges_user_expiry
  ON public.accountant_workstation_challenges (user_id, expires_at);

-- 3. Append-only immutability on feedback_attachments metadata (F5-4)
DROP TRIGGER IF EXISTS trg_feedback_attachments_append_only ON public.feedback_attachments;
CREATE TRIGGER trg_feedback_attachments_append_only
  BEFORE UPDATE OR DELETE ON public.feedback_attachments
  FOR EACH ROW EXECUTE FUNCTION public.prevent_mutation();

-- 4. Strict deny-by-default RLS (66/66 tables RLS-enabled, server-only)
ALTER TABLE public.auth_activation_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accountant_workstation_challenges ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  has_anon boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon');
  has_authenticated boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated');
BEGIN
  IF has_anon THEN
    EXECUTE 'REVOKE ALL ON public.auth_activation_sessions, public.accountant_workstation_challenges FROM anon;';
  END IF;
  IF has_authenticated THEN
    EXECUTE 'REVOKE ALL ON public.auth_activation_sessions, public.accountant_workstation_challenges FROM authenticated;';
  END IF;
END;
$$;
