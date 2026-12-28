-- Phase 6 Migration 0006: Firebase Authentication, Immutable Usernames,
-- One-Time Activation Credentials, Email OTP Challenges, Accountant PBKDF2 Verifier,
-- and Cryptographic Workstation Binding Metadata.
--
-- Purely additive: preserves all 57 existing tables, 21 enums, and RLS policies.
-- Role model remains STRICTLY 5 roles: super_admin, principal, faculty, student, accountant.
-- ZERO plaintext passwords, ZERO fake emails for accountants, ZERO client-trusted roles.

-- 1. Additive columns on public.user_profiles
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS username varchar(64),
  ADD COLUMN IF NOT EXISTS firebase_uid varchar(128),
  ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS email_verified_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS auth_provider varchar(32) NOT NULL DEFAULT 'legacy_otp',
  ADD COLUMN IF NOT EXISTS activation_status varchar(32) NOT NULL DEFAULT 'pending_activation',
  ADD COLUMN IF NOT EXISTS password_changed_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false;

DO $$ BEGIN
  ALTER TABLE public.user_profiles
    ADD CONSTRAINT chk_user_profiles_auth_provider
    CHECK (auth_provider IN ('legacy_otp', 'firebase_email', 'firebase_custom', 'accountant_local'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE public.user_profiles
    ADD CONSTRAINT chk_user_profiles_activation_status
    CHECK (activation_status IN ('pending_activation', 'email_verified', 'active', 'password_reset_required'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE public.user_profiles
    ADD CONSTRAINT chk_user_profiles_username_format
    CHECK (username IS NULL OR username ~ '^[a-z0-9][a-z0-9._-]{2,63}$');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_profiles_username_lower
  ON public.user_profiles (lower(username))
  WHERE username IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_profiles_firebase_uid
  ON public.user_profiles (firebase_uid)
  WHERE firebase_uid IS NOT NULL;

-- Pre-check for legacy duplicate case-insensitive emails before creating unique index (F7-1)
DO $$
DECLARE
  dup_count integer;
BEGIN
  SELECT count(*) INTO dup_count
  FROM (
    SELECT lower(email)
    FROM public.user_profiles
    WHERE email IS NOT NULL
    GROUP BY lower(email)
    HAVING count(*) > 1
  ) d;
  IF dup_count > 0 THEN
    RAISE EXCEPTION 'Migration 0006 pre-check failed: found % duplicate case-insensitive email group(s) in public.user_profiles. Deduplicate before applying.', dup_count
      USING ERRCODE = 'unique_violation';
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_profiles_email_lower
  ON public.user_profiles (lower(email))
  WHERE email IS NOT NULL;

-- 2. Immutable username enforcement trigger (once set, username CANNOT be changed)
CREATE OR REPLACE FUNCTION public.prevent_username_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF OLD.username IS NOT NULL AND NEW.username IS DISTINCT FROM OLD.username THEN
    RAISE EXCEPTION 'Username is immutable once assigned and cannot be modified.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_profiles_immutable_username ON public.user_profiles;
CREATE TRIGGER trg_user_profiles_immutable_username
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_username_mutation();

-- 3. Additive cryptographic device-key columns on public.accountant_workstations
ALTER TABLE public.accountant_workstations
  ADD COLUMN IF NOT EXISTS public_key_spki text,
  ADD COLUMN IF NOT EXISTS key_algorithm varchar(32),
  ADD COLUMN IF NOT EXISTS credential_id varchar(256),
  ADD COLUMN IF NOT EXISTS attestation_kind varchar(32) NOT NULL DEFAULT 'server_token',
  ADD COLUMN IF NOT EXISTS last_verified_at timestamp with time zone;

DO $$ BEGIN
  ALTER TABLE public.accountant_workstations
    ADD CONSTRAINT chk_workstation_attestation_kind
    CHECK (attestation_kind IN ('server_token', 'ecdsa_p256_key', 'webauthn_passkey'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_workstations_credential_id
  ON public.accountant_workstations (credential_id)
  WHERE credential_id IS NOT NULL;

-- 4. One-time hashed activation credentials (Student & Faculty provisioning)
CREATE TABLE IF NOT EXISTS public.account_activation_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE restrict,
  credential_hash varchar(128) NOT NULL UNIQUE,
  expires_at timestamp with time zone NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 5,
  consumed_at timestamp with time zone,
  revoked_at timestamp with time zone,
  issued_by_user_id uuid REFERENCES public.user_profiles(id) ON DELETE set null,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT chk_activation_attempts_non_neg CHECK (attempts >= 0),
  CONSTRAINT chk_activation_max_attempts_pos CHECK (max_attempts > 0),
  CONSTRAINT chk_activation_expires_after_created CHECK (expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS idx_activation_cred_user_active
  ON public.account_activation_credentials (user_id, consumed_at, revoked_at);

-- 5. Hashed email OTP challenges (Student & Faculty activation & forgot-password recovery)
CREATE TABLE IF NOT EXISTS public.email_otp_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid REFERENCES public.user_profiles(id) ON DELETE restrict,
  email varchar(160) NOT NULL,
  purpose varchar(32) NOT NULL,
  provider varchar(32) NOT NULL,
  code_hash varchar(128) NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 5,
  resend_available_at timestamp with time zone NOT NULL,
  expires_at timestamp with time zone NOT NULL,
  consumed_at timestamp with time zone,
  invalidated_at timestamp with time zone,
  request_id varchar(64),
  ip_address varchar(64),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT chk_email_otp_purpose CHECK (purpose IN ('activation', 'password_reset', 'email_change')),
  CONSTRAINT chk_email_otp_provider CHECK (provider IN ('console', 'resend', 'smtp')),
  CONSTRAINT chk_email_otp_attempts_non_neg CHECK (attempts >= 0),
  CONSTRAINT chk_email_otp_max_attempts_pos CHECK (max_attempts > 0),
  CONSTRAINT chk_email_otp_expires_after_created CHECK (expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS idx_email_otp_email_created
  ON public.email_otp_challenges (lower(email), created_at);
CREATE INDEX IF NOT EXISTS idx_email_otp_user_purpose
  ON public.email_otp_challenges (user_id, purpose);

-- 6. Accountant server-side salted PBKDF2-SHA256 credential verifier (NO email, NO plaintext passwords)
CREATE TABLE IF NOT EXISTS public.accountant_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL UNIQUE REFERENCES public.user_profiles(id) ON DELETE restrict,
  password_hash varchar(256) NOT NULL,
  password_salt varchar(128) NOT NULL,
  iterations integer NOT NULL DEFAULT 100000,
  algorithm varchar(32) NOT NULL DEFAULT 'pbkdf2_sha256',
  is_temporary boolean NOT NULL DEFAULT true,
  last_reset_by_user_id uuid REFERENCES public.user_profiles(id) ON DELETE set null,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT chk_acc_cred_iterations CHECK (iterations >= 10000 AND iterations <= 1000000),
  CONSTRAINT chk_acc_cred_algorithm CHECK (algorithm IN ('pbkdf2_sha256'))
);

DROP TRIGGER IF EXISTS trg_accountant_credentials_updated_at ON public.accountant_credentials;
CREATE TRIGGER trg_accountant_credentials_updated_at
  BEFORE UPDATE ON public.accountant_credentials
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 7. Strict deny-by-default RLS (60/60 tables RLS-enabled)
ALTER TABLE public.account_activation_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_otp_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accountant_credentials ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  has_anon boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon');
  has_authenticated boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated');
BEGIN
  IF has_anon THEN
    EXECUTE 'REVOKE ALL ON public.account_activation_credentials, public.email_otp_challenges, public.accountant_credentials FROM anon;';
  END IF;
  IF has_authenticated THEN
    -- Server-only credential tables: zero authenticated Data API reads/writes (zero hash exposure!)
    EXECUTE 'REVOKE ALL ON public.account_activation_credentials, public.email_otp_challenges, public.accountant_credentials FROM authenticated;';
  END IF;
END;
$$;
