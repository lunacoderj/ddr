# Phase 6 — Auth V2 & Feedback Security Remediation Report

**Date:** 2026-12-27 *(final verification-only pass: 2026-12-28)*
**Repository:** `C:\Users\user\Desktop\Projects\ddr-group-of-institutions`
**Reference Audit:** `docs/phase-6-independent-security-audit-report.md`
**Status:** All **4 HIGH** (`F1-1`, `F1-2`, `F3-1`, `F4-1`), **9 MEDIUM** (`F1-3`, `F2-1`, `F2-2`, `F2-3`, `F2-4`, `F3-2`, `F5-1`, `F5-2`, `F5-3`), and **5 LOW** (`F2-5`, `F2-6`, `F5-4`, `F6-1`, `F7-1`) — **18 individual finding IDs** — remediated and verified locally on PGlite (**zero commits, zero pushes, zero deployments, zero live external connections**).

---

## 1. Finding-by-Finding Remediation Matrix

| ID | Severity | Status | Root Cause | Files Changed | Exact Fix | Regression Test Evidence |
|---|---|---|---|---|---|---|
| **F1-1** | HIGH | **RESOLVED** *(untested against live Firebase)* | `FirebaseIdentityToolkitAdapter.updatePassword()` threw unconditionally | `apps/api/src/adapters/firebase-auth.ts`, `apps/api/src/index.ts` | Added edge-safe Web Crypto `RSASSA-PKCS1-v1_5` Google OAuth2 JWT exchange calling Identity Toolkit Admin `accounts`, `accounts:update`, and `accounts:delete` when `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY` are configured; fails closed otherwise | `phase6-security-remediation.test.ts` verifies adapter rejects without service-account credentials (never fakes success) |
| **F1-2** | HIGH | **RESOLVED** | Ignored `updatePassword()` boolean return; `fb.createEmailUser()` executed before DB tx leaving orphan Firebase users | `apps/api/src/routes/auth-v2.ts`, `apps/api/src/routes/admin-credentials.ts`, `apps/api/src/adapters/firebase-auth.ts` | Strictly checks `updatePassword()` return (`502` + `auth.password_reset.provider_failed` audit log, sessions preserved); wraps DB writes after `createEmailUser()` with compensating `fb.deleteUser()` + `auth.firebase_orphan_cleanup` audit log | `phase6-security-remediation.test.ts` tests failed `updatePassword()` preserving active session and duplicate Principal DB `409` deleting orphaned Firebase user + audit log |
| **F1-3** | MEDIUM | **RESOLVED** *(minor residual network-latency variance on external Firebase HTTP)* | Unknown login identifiers skipped PBKDF2; roleless active account returned `403`; `activate/start` leaked linked email via `409` | `apps/api/src/routes/auth-v2.ts` | Dummy PBKDF2 verification on unknown identifiers / unverified emails; generic `401` on roleless active accounts; generic `400` on already-linked email in `activate/start` | `phase6-security-remediation.test.ts` verifies uniform `401` login and `400` linked email responses |
| **F2-1** | MEDIUM | **RESOLVED** | `activate/verify-email` did not bind `challenge.email === state.email` | `apps/api/src/routes/auth-v2.ts`, `packages/db/src/repositories/auth-v2-repository.ts` | Invalidates prior pending `activation` OTPs on `activate/start` and asserts `challenge.email === state.email` in `activate/verify-email` | `phase6-security-remediation.test.ts` verifies verifying session 2 with email-1 challenge fails `401` |
| **F2-2** | MEDIUM | **RESOLVED** | `verifyAndGetActivationCandidate()` ignored `account_status` and used `!==` | `packages/db/src/repositories/auth-v2-repository.ts` | Rejects `suspended`/`deactivated` accounts; compares `credentialHash` with constant-time `safeEqualStr()` | `phase6-security-remediation.test.ts` verifies suspended unactivated faculty cannot start activation (`401`) |
| **F2-3** | MEDIUM | **RESOLVED** | `password-reset/request` lacked per-email resend cooldown | `apps/api/src/routes/auth-v2.ts` | Checks `findLatestEmailOtpResendAt(email)` uniformly for known & unknown emails (`429` + `Retry-After`) | `phase6-security-remediation.test.ts` verifies immediate repeat reset from a second IP returns `429` + `Retry-After` |
| **F2-4** | MEDIUM | **RESOLVED** | `reissueActivationCredentialForProfile()` reset `activation_status` on already-active accounts | `packages/db/src/repositories/auth-v2-repository.ts` | Throws `CONFLICT` (`409`) when `activationStatus === "active"` or `accountStatus === "active"` | `phase6-security-remediation.test.ts` verifies active student reissue returns `409` without disturbing account/sessions |
| **F2-5** | LOW | **RESOLVED** *(reconciled below)* | Missing explicit pre-check for `challenge.attempts >= challenge.maxAttempts` | `apps/api/src/routes/auth-v2.ts` | Explicit `attempts >= maxAttempts` pre-check throws `429 RATE_LIMITED` (reachable only if `invalidated_at IS NULL` in a concurrent race); sequential 5th failed attempt sets `invalidated_at = now()` and returns `401`, so attempt 6 hits `invalidatedAt` guard and returns `401` | `phase6-security-remediation.test.ts` exhausts `max_attempts = 5` on dedicated IP (`10.20.0.77`): attempts 1–5 return `401`, attempt 6 returns `401` (invalidated) |
| **F2-6** | LOW | **RESOLVED** | 12-char activation credential ≈ 60 bits entropy | `apps/api/src/services/password-crypto.ts` | Increased to 16 chars (`DDR-XXXX-XXXX-XXXX-XXXX`, 32-char alphabet) ≈ **80 bits** entropy | `phase6-security-remediation.test.ts` asserts exact regex format |
| **F3-1** | HIGH | **RESOLVED** | Revoking an accountant's only workstation left `active === []`, skipping workstation check and allowing auto-active self-re-enrollment | `packages/db/src/repositories/auth-v2-repository.ts`, `apps/api/src/routes/auth-v2.ts` | Added `getAccountantWorkstationState()` checking ALL historical rows; blocks password-only login (`403`) whenever `active.length === 0 && totalHistoricalCount > 0`; `registerAccountantDeviceKey()` locks `user_profiles FOR UPDATE` and rejects self-enrollment (`409`) if ANY historical row exists | `phase6-security-remediation.test.ts` tests concurrent enrollment (`[201, 409]`), revoked-workstation login blocked (`403`), and self-re-enrollment blocked (`409`) |
| **F3-2** | MEDIUM | **RESOLVED** | Single `pendingChallenges` slot per `userId` enabled overwrite DoS | `packages/db/migrations/0008_phase6_auth_v2_security_hardening.sql`, `packages/db/src/repositories/auth-v2-repository.ts`, `apps/api/src/routes/auth-v2.ts` | Independent rows in `accountant_workstation_challenges` keyed by `challenge_hash` with atomic single-use `UPDATE ... WHERE consumed_at IS NULL AND expires_at > now()` | `phase6-security-remediation.test.ts` issues Challenge A then Challenge B, verifies Challenge A still succeeds and replay fails (`403`) |
| **F4-1** | HIGH | **RESOLVED** | Isolate-local `activationSessions` & `pendingChallenges` Maps broke multi-isolate Workers & lacked bounds | `packages/db/migrations/0008_phase6_auth_v2_security_hardening.sql`, `rollback/0008_phase6_rollback.sql`, `packages/db/src/schema/access.ts`, `apps/api/src/routes/auth-v2.ts` | Replaced both Maps completely with durable PostgreSQL tables (`auth_activation_sessions` and `accountant_workstation_challenges`), server-only RLS, atomic `consumed_at` transitions, zero paid deps | `phase6-security-remediation.test.ts` creates sessions/challenges on `isolateA` and completes/verifies on fresh `isolateB`; concurrent `activate/complete` returns `[200, 401]` |
| **F5-1** | MEDIUM | **RESOLVED** | Uploaded attachment MIME check trusted client-supplied `file.type` only | `apps/api/src/routes/feedback.ts` | Added `matchesMagicBytes()` validating PNG, JPEG, WebP, PDF, and NUL/control-byte-free plain text signatures | `phase6-security-remediation.test.ts` rejects HTML spoofed as `image/png` (`400`) and accepts valid PNG bytes (`201`) |
| **F5-2** | MEDIUM | **RESOLVED** | Missing `Cache-Control: private, no-store` on private attachment downloads | `apps/api/src/routes/feedback.ts` | Added `"Cache-Control": "private, no-store"` alongside `X-Content-Type-Options: nosniff` and `Content-Disposition: attachment` | `phase6-security-remediation.test.ts` asserts exact response headers |
| **F5-3** | MEDIUM | **RESOLVED** | Storage object could leak as orphan if `recordAttachment()` DB write failed | `apps/api/src/routes/feedback.ts` | Compensating `storage.delete(storageKey)` + `feedback.attachment_orphan_cleanup` audit log (recording `deleted: true/false`) | `phase6-security-remediation.test.ts` injects DB failure after `storage.put()`, asserts `deletedKeys.length === 1` and audit log written |
| **F5-4** | LOW | **RESOLVED** | `feedback_attachments` lacked `prevent_mutation()` trigger | `packages/db/migrations/0008_phase6_auth_v2_security_hardening.sql` | Attached `trg_feedback_attachments_append_only` (`BEFORE UPDATE OR DELETE`) | `phase6-security-remediation.test.ts` verifies SQL `UPDATE` rejected by trigger |
| **F6-1** | LOW | **RESOLVED** | `submitPaymentFeedback()` allowed linking to any captured payment, not strictly earliest | `packages/db/src/repositories/feedback-repository.ts` | Enforces `earliest.id === payment.id` (`ORDER BY paid_at ASC, created_at ASC LIMIT 1`) | `phase6-security-remediation.test.ts` rejects 2nd captured payment (`400`) and accepts 1st (`201`) |
| **F7-1** | LOW | **RESOLVED** | Migration `0006` had no explicit pre-check for duplicate `lower(email)` values | `packages/db/migrations/0006_phase6_firebase_auth_and_credentials.sql` | Added `DO $$` pre-check raising clear `unique_violation` error with duplicate group count | `phase6-security-remediation.test.ts` seeds case-insensitive duplicate emails and asserts pre-check error |

---

## 2. Full Post-Remediation Validation Evidence

| Check | Command | Result |
|---|---|---|
| TypeScript Typecheck | `pnpm -r typecheck` (`10/10` packages) | **PASS** |
| Non-API Tests | `@ddr/design-tokens` (`5/5`), `@ddr/utils` (`9/9`), `@ddr/db` (`7/7`, `66` tables + `0008`→`0000` rollback chain), `@ddr/admin` (`3/3`), `@ddr/web` (`4/4`), `@ddr/mobile` (`7/7`) | **PASS (`35/35`)** |
| Full API Suite (Sequential) | `node --experimental-strip-types --test --test-concurrency=1 apps/api/src/*.test.ts` | **PASS (`36/36`, `19/19` suites, zero OOM)** |
| **Combined Automated Tests** | Full monorepo | **PASS (`71/71`)** |
| API Build + Wrangler Dry-Run | `pnpm --filter @ddr/api build` + `wrangler deploy --dry-run` (`dist-dry-run` removed) | **PASS (`1680.58 KiB / gzip: 265.72 KiB`)** |
| Admin Production Build | `pnpm --filter @ddr/admin build` | **PASS (`32/32` routes)** |
| Web Production Build | `pnpm --filter @ddr/web build` | **PASS (`23/23` routes)** |
| Dependencies Changed? | None (`pnpm-lock.yaml` untouched) | N/A |

---

## 3. Final Verification-Only Pass Evidence (2026-12-28)

No production source files were modified during this verification-only pass.

### A. Super Admin Accountant Workstation Replacement Flow Trace
- **Accountant self-authorization blocked:**
  - `POST /api/v1/auth/v2/login` calls `getAccountantWorkstationState()`. When `active.length === 0 && totalHistoricalCount > 0`, returns `403 FORBIDDEN` and audits `workstation.revoked_login_blocked`.
  - `POST /api/v1/auth/v2/accountant/workstation/register` locks `user_profiles FOR UPDATE` and checks `COUNT(*)` across **all** rows (active, pending, revoked); returns `409 CONFLICT` whenever any historical row exists.
- **Super Admin authorized replacement works (two audited paths):**
  - **Two-step (`super_admin` ONLY):** `POST /api/v1/admin/leadership/accountants/:userId/workstations` inserts `status: 'pending_approval'` (`workstation.registered` audit) → `POST /api/v1/admin/leadership/accountants/:userId/workstations/:workstationId/approve` activates it, stores SHA-256 `workstation_token_hash`, records `approved_by_user_id`, and returns raw `workstationToken` once (`workstation.approved` audit). Revoked rows cannot be re-approved (`CONFLICT`).
  - **Single-step (`super_admin` or `principal`):** `POST /api/v1/admin/accountants/:userId/workstations` inserts directly as `status: 'active'` with `approvedByUserId` and once-shown `workstationToken`.
- **Gap noted honestly:** Both admin replacement paths issue `attestation_kind = 'server_token'` credentials. There is no dedicated Super Admin endpoint yet to authorize re-enrollment of a replacement **ECDSA P-256** device keypair after revocation.

### B. Migration `0008`, Rollback, Schema, Journal & RLS Inspection
- `packages/db/migrations/0008_phase6_auth_v2_security_hardening.sql`: defines `auth_activation_sessions`, `accountant_workstation_challenges` (nullable `user_id`, `challenge_hash` UNIQUE), `chk_activation_session_expiry`, `chk_ws_challenge_expiry`, `trg_feedback_attachments_append_only` (`BEFORE UPDATE OR DELETE` → `prevent_mutation()`), enables RLS on both tables, and executes `REVOKE ALL` from `anon` and `authenticated`.
- `packages/db/migrations/rollback/0008_phase6_rollback.sql`: drops trigger and both tables cleanly (leaves all `64` prior tables intact).
- `packages/db/src/schema/access.ts` defines both tables and `packages/db/src/schema/index.ts` re-exports `./access.ts`. *(Minor schema-mirror note: SQL `CHECK` constraints `chk_activation_session_expiry` and `chk_ws_challenge_expiry` are enforced in PostgreSQL but not mirrored as Drizzle `check()` declarations.)*
- `packages/db/migrations/meta/_journal.json`: `idx: 8`, tag `0008_phase6_auth_v2_security_hardening`, `when: 1798420000000`.

### C. Cross-Isolate Expiry & Atomic Single-Use Consumption Check
- `consumeWorkstationChallenge(userId, challengeHash)` enforces `consumed_at IS NULL AND expires_at > now()::timestamptz` atomically inside SQL `UPDATE ... RETURNING id`.
- `consumeActivationSession(id)` enforces `email_verified = true AND consumed_at IS NULL` atomically inside SQL `UPDATE ... RETURNING id`. *(Subtle note: `expires_at` is checked 15 lines earlier in `auth-v2.ts` via `getActivationSessionByTokenHash()`, not repeated inside the SQL `WHERE` clause of `consumeActivationSession()` or `markActivationSessionEmailVerified()`.)*

### D. `F2-5` HTTP Status Reconciliation
- Attempts `1..4` (bad code): `401 UNAUTHORIZED` (`"Invalid reset code."`).
- Attempt `5` (`attempts + 1 === maxAttempts`): sets `invalidated_at = now()`, returns `401 UNAUTHORIZED`.
- Attempt `6`: hits `challenge.invalidatedAt` guard *before* the `attempts >= maxAttempts` check, returning `401 UNAUTHORIZED` (`"Invalid or already used password reset code."`).
- `429 RATE_LIMITED` (`"Too many invalid reset attempts. Request a new code."`) triggers only in the edge race where `attempts >= maxAttempts` while `invalidated_at IS NULL`.

### E. `FirebaseIdentityToolkitAdapter` Static Inspection (No Live Verification Claimed)
- **OAuth scope:** `https://www.googleapis.com/auth/identitytoolkit` (valid for Identity Toolkit Admin REST).
- **JWT claims:** `alg: "RS256"`, `typ: "JWT"`, `iss: clientEmail`, `scope`, `aud: "https://oauth2.googleapis.com/token"`, `iat: nowSec`, `exp: nowSec + 3600`.
- **Caching / expiry caveats:** `cachedAccessToken` uses a 60s safety margin, but `resolveFirebaseAuth()` in `apps/api/src/index.ts` constructs a new adapter per request (no cross-request cache reuse inside a Worker isolate), has no `401` cache invalidation on revoked tokens, and accepts unvalidated `expires_in`.
- **Error handling & response validation caveats:** `updatePassword()` returns `Boolean(json.localId)` without asserting `json.localId === input.firebaseUid`; `deleteUser()` intentionally returns `false` on error so callers audit `deleted: false`; `verifyEmailPassword()` relies on TLS `200` + `localId` from Google. **No live Firebase API verification was performed.**

### F. Fresh Verification-Only Commands & Exact Results
- `pnpm -r typecheck` — **PASS (`10/10` packages)**
- `node --experimental-strip-types --test packages/db/src/schema.test.ts` — **PASS (`4/4`)**
- `node --experimental-strip-types --test packages/db/src/phase6-imports-policies.test.ts` — **PASS (`1/1`)**
- `node --experimental-strip-types --test apps/api/src/phase6-security-remediation.test.ts` — **PASS (`2/2`)**

---

## 4. Remaining Limitations (Honest Deferrals)

- **Live Firebase / Google OAuth2 end-to-end test not yet run:** `FirebaseIdentityToolkitAdapter` uses real edge-safe Web Crypto RS256 JWT signing and Identity Toolkit REST URLs, but live verification requires staging Firebase project & service-account secrets.
- **Periodic cleanup job for expired challenge/session rows:** Expired rows in `auth_activation_sessions` and `accountant_workstation_challenges` are safely ignored by `expires_at > now()`, and should be pruned periodically by a scheduled Cloudflare Cron Trigger during staging/production setup.
- **Residual timing difference in `login`:** Unknown identifiers run a dummy 100k PBKDF2 check, while live Firebase HTTP login carries network round-trip latency inherent to external IdP calls.
- **Token storage hardening:** `HttpOnly; Secure; SameSite` cookies (web/admin) and `expo-secure-store` (mobile) remain scheduled for staging/production cutover.
- **No commit, no push, no deployment, no live external services connected.**
