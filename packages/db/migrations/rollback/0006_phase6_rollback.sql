-- Standalone rollback for Migration 0006 only.
-- Preserves all 57 Phase 4-6 Stage 7 tables and data.

DROP TABLE IF EXISTS public.accountant_credentials;
DROP TABLE IF EXISTS public.email_otp_challenges;
DROP TABLE IF EXISTS public.account_activation_credentials;

DROP TRIGGER IF EXISTS trg_user_profiles_immutable_username ON public.user_profiles;
DROP FUNCTION IF EXISTS public.prevent_username_mutation();

DROP INDEX IF EXISTS public.uq_workstations_credential_id;
ALTER TABLE public.accountant_workstations
  DROP CONSTRAINT IF EXISTS chk_workstation_attestation_kind,
  DROP COLUMN IF EXISTS last_verified_at,
  DROP COLUMN IF EXISTS attestation_kind,
  DROP COLUMN IF EXISTS credential_id,
  DROP COLUMN IF EXISTS key_algorithm,
  DROP COLUMN IF EXISTS public_key_spki;

DROP INDEX IF EXISTS public.uq_user_profiles_email_lower;
DROP INDEX IF EXISTS public.uq_user_profiles_firebase_uid;
DROP INDEX IF EXISTS public.uq_user_profiles_username_lower;

ALTER TABLE public.user_profiles
  DROP CONSTRAINT IF EXISTS chk_user_profiles_username_format,
  DROP CONSTRAINT IF EXISTS chk_user_profiles_activation_status,
  DROP CONSTRAINT IF EXISTS chk_user_profiles_auth_provider,
  DROP COLUMN IF EXISTS must_change_password,
  DROP COLUMN IF EXISTS password_changed_at,
  DROP COLUMN IF EXISTS activation_status,
  DROP COLUMN IF EXISTS auth_provider,
  DROP COLUMN IF EXISTS email_verified_at,
  DROP COLUMN IF EXISTS email_verified,
  DROP COLUMN IF EXISTS firebase_uid,
  DROP COLUMN IF EXISTS username;
