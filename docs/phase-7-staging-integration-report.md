# DDR Unified Campus Platform — Phase 7: Staging Infrastructure & Live Integration Report

**Date:** 2026-12-28
**Repository:** `C:\Users\user\Desktop\Projects\ddr-group-of-institutions`
**Staging Readiness Decision:** **CODE & CONFIG READY FOR STAGING — LIVE EXTERNAL VERIFICATION BLOCKED PENDING OWNER STAGING CREDENTIALS**
*(Zero production deployments, zero real institutional data, zero commits/pushes, zero fabricated external integrations.)*

---

## 1. Stage-by-Stage Summary

| Stage | Scope | Local Status | Live External Status |
|---|---|---|---|
| **Stage 1** | Staging readiness & env inspection | **PASS** — confirmed zero real `.env` / `.dev.vars` files or secret env vars exist locally (only `.example` templates) | **NOT CONNECTED** |
| **Stage 2** | Authentication & security hardening | **PASS** — atomic SQL `expires_at > now()`, strict Firebase UID check + `401` cache clear + per-isolate caching, global security headers + HSTS in staging, Super Admin ECDSA P-256 workstation replacement | Mocked fetch tested only (**NOT live Firebase**) |
| **Stage 3** | Isolated staging configuration | **PASS** — added `[env.staging]` / `[env.staging.vars]` to `apps/api/wrangler.toml`, created `.env.staging.example`, added server-only Firebase vars to `ServerEnvSchema` | Owner must populate secrets via `wrangler secret put --env staging` |
| **Stage 4** | Database staging validation (`0000`–`0008`) | **PASS (PGlite)** — `66` tables / `24` enums / `66/66` RLS-enabled, server-only credential tables revoked from `anon`/`authenticated`, full `0008`→`0000` rollback chain verified | **NOT APPLIED** to remote Supabase staging |
| **Stage 5** | Auth end-to-end testing (local PGlite) | **PASS** — all 5 roles, activation, email OTP, recovery, accountant ECDSA workstation binding/revocation/Super Admin replacement, RBAC & cross-college denial | **NOT LIVE** (pending Firebase/Resend staging) |
| **Stage 6** | Feedback, attachments & storage | **PASS (PGlite + local adapter)** — magic bytes, `Cache-Control: private, no-store`, compensating storage delete, append-only triggers, receipt independence | **NOT LIVE** (pending R2 `ddr-media-staging`) |
| **Stage 7** | Razorpay Test Mode boundaries | **PASS (unit + DB)** — `ServerEnvSchema` blocks `rzp_live_*` in test & `rzp_test_*` in live, `UnconfiguredPaymentProvider` fails closed, HMAC-SHA256 webhook verified, `idempotency_key` & `receipts.payment_id` UNIQUE | **NOT LIVE** (pending `rzp_test_*` keys) |
| **Stage 8** | Full validation suite | **PASS** — `10/10` typecheck, **`74/74`** automated tests (`39/39` `@ddr/api` sequential), `api` + Wrangler `dev` & `--env staging` dry-runs, `admin` `32/32`, `web` `23/23` | **PASS (local)** |

---

## 2. Code Hardening Implemented (Stage 2)

1. **Atomic SQL Expiry in Activation Sessions (`packages/db/src/repositories/auth-v2-repository.ts`):**
   - Added `sql\`${authActivationSessions.expiresAt} > ${nowIso}::timestamptz\`` directly inside the `WHERE` clauses of `markActivationSessionEmailVerified()` and `consumeActivationSession()`.
   - Verified directly against PGlite bypassing the router pre-check (`false` on expired row).
2. **Firebase Adapter Hardening (`apps/api/src/adapters/firebase-auth.ts`, `apps/api/src/index.ts`):**
   - Validated OAuth2 `expires_in` defensively (`> 120`, fallback `3600`).
   - On HTTP `401`, clears `cachedAccessToken` so the next request mints a fresh token.
   - `updatePassword()` strictly checks `json.localId === input.firebaseUid`.
   - Per-isolate caching of `FirebaseIdentityToolkitAdapter` inside `apps/api/src/index.ts` keyed by `apiKey:projectId:clientEmail` (reuses OAuth2 token across requests without mixing credentials).
3. **Global API Security Headers (`apps/api/src/index.ts`):**
   - Emits `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Referrer-Policy: no-referrer` on every response.
   - Emits `Strict-Transport-Security: max-age=31536000; includeSubDomains` when `APP_ENV === "staging"` or `"production"`.
4. **Super Admin ECDSA P-256 Workstation Replacement (`packages/db/src/repositories/auth-v2-repository.ts`, `apps/api/src/routes/admin-leadership.ts`):**
   - Added `POST /api/v1/admin/leadership/accountants/:userId/workstations/replace-ecdsa` (`super_admin` ONLY).
   - Locks `user_profiles FOR UPDATE`, atomically revokes all prior active/pending workstations and active `auth_sessions`, inserts the new ECDSA P-256 keypair with `status: 'active'` and `approvedByUserId`, and records `workstation.replaced_ecdsa` in both `admin_action_history` and `audit_logs`.
   - Verified: accountant self-call returns `403`, old session revoked (`401`), old key signature rejected (`403`), new key signature succeeds (`200`).
5. **Isolated Staging Config (`apps/api/wrangler.toml`, `.env.staging.example`, `packages/contracts/src/env.ts`):**
   - Added `[env.staging]` / `[env.staging.vars]` targeting `ddr-group-api-staging` (zero secrets in repo).
   - Added `.env.staging.example` documenting every required staging variable & secret binding.
   - Added optional server-only Firebase vars (`FIREBASE_WEB_API_KEY`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`) to `ServerEnvSchema`.

---

## 3. Token Storage Migration Designs (Documented — Not Enabled Locally)

### A. Web & Admin (`apps/web`, `apps/admin`) — `HttpOnly` Cookie Migration Design
1. Set `ddr_access` (`HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=900`) and `ddr_refresh` (`HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth; Max-Age=604800`) on login/refresh responses from `apps/api` when a staging custom domain shares parent site (`eTLD+1`).
2. Pair state-changing requests with a double-submit CSRF token (`X-CSRF-Token` header matching non-HttpOnly `ddr_csrf` cookie) and keep strict `Origin` allowlist checks.
3. Remove `window.sessionStorage` token storage once staging domain/CORS cookies are verified end-to-end.

### B. Android Mobile (`apps/mobile`) — `expo-secure-store` Migration Design
1. Add `expo-secure-store` during staging native build preparation (currently excluded to keep Expo Go lightweight with zero extra native modules).
2. Store only `{ accessToken, refreshToken }` inside Android Keystore (`WHEN_UNLOCKED_THIS_DEVICE_ONLY` equivalent) — never in `AsyncStorage`.
3. Re-validate stored session via `GET /api/v1/auth/me` on app launch; wipe Keystore entries on logout or `401` refresh failure.

---

## 4. Exact Staging Credentials Required from Project Owner

Set server secrets strictly via `wrangler secret put <NAME> --env staging` (never in `.toml`, `NEXT_PUBLIC_*`, or `EXPO_PUBLIC_*`):

| Service | Required Secrets / Resources | Verification Status |
|---|---|---|
| **Supabase Staging** | `DATABASE_URL` (port `6543` pooled), `DATABASE_DIRECT_URL` (`5432` migrations only) | **PENDING CREDENTIALS** |

> **[CORRECTION NOTE — 2026-12-28 (L-6)]:** This table previously listed `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`. Static verification confirmed zero runtime references exist across `apps/` or `packages/` — the backend uses direct PostgreSQL (`drizzle-orm/node-postgres`), Firebase Auth, and Cloudflare R2. Do **not** configure `SUPABASE_SERVICE_ROLE_KEY` in Worker secrets.
| **Firebase Auth Staging** | `FIREBASE_WEB_API_KEY`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | **PENDING CREDENTIALS** |
| **Resend Staging** | `EMAIL_API_KEY`, `EMAIL_FROM` (verified domain) | **PENDING CREDENTIALS** |
| **Cloudflare R2 Staging** | Create bucket `ddr-media-staging`, uncomment `[[env.staging.r2_buckets]]` (`MEDIA_BUCKET`) | **PENDING PROVISIONING** |
| **Upstash Redis Staging** | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (Free tier) | **PENDING CREDENTIALS** |
| **Razorpay Test Mode** | `RAZORPAY_KEY_ID` (`rzp_test_*`), `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | **PENDING CREDENTIALS** |
| **Frontend Public URLs** | `NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_PUBLIC_WEB_URL`, `EXPO_PUBLIC_API_BASE_URL` | **PENDING DEPLOYMENT URL** |

---

## 5. Stage 4 Database Backup & Recovery Procedure (Staging)
- **Before applying migrations (`0000`–`0008`) to Supabase staging:** take a manual `pg_dump --format=custom --no-owner` snapshot using `DATABASE_DIRECT_URL` (port `5432`).
- **Pre-check `0006`:** run the built-in duplicate `lower(email)` pre-check (already enforced inside `0006_phase6_firebase_auth_and_credentials.sql`).
- **Apply forward:** execute `0000` through `0008` in ascending numeric order, then `seeds/0001_verified_colleges.sql` (strictly the 3 colleges — zero fake institutional data).
- **Rollback order (if needed):** execute standalone scripts in strict reverse order: `0008` → `0007` → `0006` → `0005` → `0004` → `0000`.

---

## 6. Stage 8 Final Validation Evidence (Local Only)

| Check | Result |
|---|---|
| `pnpm -r typecheck` (`10/10` packages) | **PASS** |
| `@ddr/design-tokens` | **PASS (`5/5`)** |
| `@ddr/utils` | **PASS (`9/9`)** |
| `@ddr/db` (`66` tables, `24` enums, `66/66` RLS, `0008`→`0000` rollback) | **PASS (`7/7`)** |
| `@ddr/admin` | **PASS (`3/3`)** |
| `@ddr/web` | **PASS (`4/4`)** |
| `@ddr/mobile` | **PASS (`7/7`)** |
| `@ddr/api` (sequential `--test-concurrency=1`, zero OOM) | **PASS (`39/39`, `20/20` suites — includes `phase7-staging-hardening.test.ts` `3/3`)** |
| **Combined Automated Tests** | **PASS (`74/74`)** |
| `@ddr/api` build + Wrangler `dev` & `--env staging` dry-run | **PASS (`1687.42 KiB / gzip: 266.71 KiB`, temp dirs removed)** |
| `@ddr/admin` production build | **PASS (`32/32` routes)** |
| `@ddr/web` production build | **PASS (`23/23` routes)** |
| Android staging export / browser tests | Not re-run in Phase 7 (no UI/mobile source changes since verified Phase 6 Stage 17 `3.4 MB` `.hbc` & CDP captures) |

---

## 7. Remaining Blockers Before Declaring Staging Live-Verified

1. Owner must provision and configure the 6 external staging services listed in Section 4.
2. Apply migrations `0000`–`0008` + `0001_verified_colleges.sql` to staging Supabase and verify RLS live.
3. Verify live Firebase Admin REST (`createEmailUser`, `verifyEmailPassword`, `updatePassword`, `deleteUser`), live Resend email OTP delivery, live R2 `MEDIA_BUCKET` upload/download/delete, live Upstash Redis rate limiting, and live Razorpay **Test Mode** order + webhook signature flow.
4. Schedule a Cloudflare Cron Trigger to prune expired rows from `auth_activation_sessions` and `accountant_workstation_challenges`.
5. Implement `HttpOnly` cookie session transport (web/admin) and `expo-secure-store` (mobile) once staging domains & EAS builds are ready.

*Stopped cleanly at the Phase 7 boundary. No production deployment, no real institutional data, no commit, no push, Phase 8 not started.*
