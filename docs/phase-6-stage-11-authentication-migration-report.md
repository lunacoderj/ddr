# Phase 6 — Stage 11: Authentication Migration Report

**Status:** PASS (local PGlite + workspace typecheck + integration test verified)
**Date:** 2026-12-27

## 1. Scope Implemented

- **Additive Migration:** `packages/db/migrations/0006_phase6_firebase_auth_and_credentials.sql`
- **Rollback Script:** `packages/db/migrations/rollback/0006_phase6_rollback.sql`
- **Journal Updated:** `packages/db/migrations/meta/_journal.json` (idx 6)
- **Drizzle Schema Updated:** `packages/db/src/schema/{enums,access,finance,index}.ts`
- **Shared Contracts:** `packages/contracts/src/auth-v2.ts` (exported from `packages/contracts/src/index.ts`)
- **Repository:** `packages/db/src/repositories/auth-v2-repository.ts`
- **Edge Crypto & Adapters:**
  - `apps/api/src/services/password-crypto.ts`
  - `apps/api/src/adapters/firebase-auth.ts`
  - `apps/api/src/adapters/email.ts` (`ResendEmailProvider`)
- **API Routers:**
  - `apps/api/src/routes/auth-v2.ts` (`/api/v1/auth/v2/**`)
  - `apps/api/src/routes/admin-credentials.ts` (`/api/v1/admin/credentials/**`)

## 2. Schema Changes (Migration 0006)

- Added to `user_profiles`:
  - `username` (case-insensitive UNIQUE index + `prevent_username_mutation()` trigger)
  - `firebase_uid` (UNIQUE)
  - `email_verified`, `email_verified_at`
  - `auth_provider` (`legacy_otp`, `firebase_email`, `firebase_custom`, `accountant_local`)
  - `activation_status` (`pending_activation`, `email_verified`, `active`, `password_reset_required`)
  - `password_changed_at`, `must_change_password`
  - Case-insensitive email UNIQUE index
- Added to `accountant_workstations`:
  - `public_key_spki`, `key_algorithm`, `credential_id` (UNIQUE), `attestation_kind` (`server_token`, `ecdsa_p256_key`, `webauthn_passkey`), `last_verified_at`
- Added server-only RLS tables (`anon` & `authenticated` revoked):
  - `account_activation_credentials`
  - `email_otp_challenges`
  - `accountant_credentials`

## 3. Fixes Applied During Verification

- Added missing `admissionNumber: input.admissionNumber` inside `auth-v2-repository.ts` `provisionStudentV2()` (`studentAdmissions` insert).
- Aligned `packages/api-client/src/index.ts` `authV2WorkstationChallenge(identifier)` payload with server route contract.
- Updated `packages/db/src/phase6-config-migration.test.ts` rollback count assertions (`56→63`, `57→64`) reflecting the 64-table schema.
- Fixed `apps/api/src/index.ts` R2 binding lookup (`bindings.MEDIA_BUCKET` matching `WorkerBindings`).

## 4. Verification Status

- `schema.test.ts` rollback chain (`0007`→`0006`→`0005`→`0004`→`0000`): **PASS**
- `phase6-config-migration.test.ts`: **PASS (1/1)**
- `phase6-stages11-16-auth-feedback.test.ts`: **PASS (1/1)**
