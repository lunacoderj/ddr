# DDR Unified Campus Platform — Independent Security & Regression Audit Report

**Date:** 2026-12-27 22:55 IST
**Repository:** `C:\Users\user\Desktop\Projects\ddr-group-of-institutions`
**Audit Scope:** Static line-by-line review of Auth V2, Accountant Workstation Binding, Worker Isolate State, Feedback & Attachments, First-Payment Feedback, Migrations `0006`/`0007`, and fresh full regression test execution after the latest `apps/admin` Auth V2 login changes.
**Audit Verdict:** **PASS for local single-isolate development / NOT YET READY for multi-isolate staging/production** — **4 HIGH** (`F1-1`, `F1-2`, `F3-1`, `F4-1`), **9 MEDIUM** (`F1-3`, `F2-1`, `F2-2`, `F2-3`, `F2-4`, `F3-2`, `F5-1`, `F5-2`, `F5-3`), and **5 LOW** (`F2-5`, `F2-6`, `F5-4`, `F6-1`, `F7-1`) — **18 individual finding IDs** total.

---

## Executive Summary

| # | Audit Area | Verdict | Highest Severity |
|---|---|---|---|
| 1 | Firebase identity, username resolution & enumeration protection | **PARTIAL** | **HIGH** (`FirebaseIdentityToolkitAdapter.updatePassword` unimplemented + orphan Firebase user risk) |
| 2 | Student/faculty activation creds, email OTP expiry, replay & reset | **PARTIAL** | **MEDIUM** (`challenge.email` binding check, `account_status` check, reset cooldown, `reissue` on active users) |
| 3 | Accountant workstation crypto binding, replay & revocation | **FAIL (Post-Revocation Gap)** | **HIGH** (revoked workstation clears active count → skips check & allows self-re-enrollment with `status: 'active'`) |
| 4 | Worker in-memory `activationSessions` & `pendingChallenges` | **FAIL (Multi-Isolate)** | **HIGH** (cross-isolate failures, challenge overwrite/DoS, unbounded Map growth) |
| 5 | Feedback ownership, attachment access & append-only history | **PARTIAL** | **MEDIUM** (no magic-byte sniffing, missing `Cache-Control: private, no-store`, orphan R2 object on DB failure) |
| 6 | Mandatory first-payment feedback behavior | **PASS (Minor Note)** | **LOW** (`submitPaymentFeedback` allows any captured payment, not strictly earliest) |
| 7 | Migration `0006` / `0007` RLS, triggers & rollback integrity | **PASS (Minor Note)** | **LOW** (pre-check case-insensitive email uniqueness before staging apply; no `prevent_mutation()` on `feedback_attachments`) |
| 8 | Full regression tests after latest `apps/admin` changes | **PASS** | None (`10/10` typecheck, **`69/69`** tests passing) |

---

## 1. Firebase Identity, Username Resolution & Account-Enumeration Protection

**Inspected Files:** `apps/api/src/adapters/firebase-auth.ts`, `apps/api/src/routes/auth-v2.ts`, `apps/api/src/routes/admin-credentials.ts`, `packages/db/src/repositories/auth-v2-repository.ts`

### What Passed
- Immutable username enforced at **both** DB trigger (`prevent_username_mutation()`) and API (`POST /api/v1/admin/credentials/users/:userId/username` → `403`).
- `findUserByIdentifier()` matches strictly `lower(username) = norm OR (lower(email) = norm AND email_verified = true)` — unverified emails cannot authenticate.
- `LocalDevFirebaseAuthAdapter` stores salted PBKDF2-SHA256 hashes only and throws unconditionally if constructed when `APP_ENV === "production"` or `NODE_ENV === "production"`.
- `login` returns generic `"Invalid username/email or password."` on unknown identifier, inactive account, unverified email, invalid password, or `firebase_uid` mismatch.
- `password-reset/request` returns an identical `200` message and inserts an `email_otp_challenges` row even for unknown emails; `devPreviewCode` is withheld when `isProd || !userRec`.

### Findings
- **[HIGH] `F1-1` — `FirebaseIdentityToolkitAdapter.updatePassword()` throws unconditionally** (`apps/api/src/adapters/firebase-auth.ts:154–160`):
  - Password reset (`POST /api/v1/auth/v2/password-reset/confirm`) cannot succeed against live Firebase without an OAuth2 service-account Admin REST implementation.
- **[HIGH] `F1-2` — Unchecked `updatePassword()` return & non-atomic Firebase user creation** (`apps/api/src/routes/auth-v2.ts:600–614, 721–722`; `apps/api/src/routes/admin-credentials.ts:116–124`):
  - `await fb.updatePassword(...)` ignores its boolean return value; if it returns `false`, the DB still records `passwordChangedAt` and revokes sessions.
  - `fb.createEmailUser(...)` executes **before** the DB transaction in both `activate/complete` and `provision/principal`. If the DB transaction rolls back (e.g., duplicate/conflict/concurrent replay), an orphaned Firebase Auth user remains.
- **[MEDIUM] `F1-3` — Enumeration & timing leaks**:
  - `login` returns `403 "No valid institutional role assigned."` when an active account lacks roles, vs `401` on bad credentials (`auth-v2.ts:272–275`).
  - `login` skips PBKDF2/Firebase latency for unknown identifiers (timing differential).
  - `activate/start` returns `409 "This email address is already linked to another account."` (after valid activation cred) and `429` cooldown keyed by email (`auth-v2.ts:468–477`), leaking email registration/recent-send state.
  - `password-reset/request` adds email-provider send latency only for active matching accounts.

### Remediation
- Implement Google OAuth2 JWT-signed Firebase Identity Toolkit Admin `accounts:update` / `accounts:delete` for staging/prod, check `updatePassword()` return value, and delete orphaned Firebase users in a `catch` block if DB commit fails.
- Perform a dummy PBKDF2 verification on unknown identifiers in `login` to flatten timing, and return uniform error/status for unassignable role states.

---

## 2. Student/Faculty Activation Credentials, Email OTP Expiry, Replay Prevention & Password Reset

**Inspected Files:** `apps/api/src/routes/auth-v2.ts`, `packages/db/src/repositories/auth-v2-repository.ts`, `apps/api/src/services/password-crypto.ts`

### What Passed
- Activation credentials use CSPRNG (`globalThis.crypto.getRandomValues`), stored solely as SHA-256 hashes (`credential_hash`), with `expires_at`, `attempts`, `max_attempts = 5`, `consumed_at`, and `revoked_at`.
- `completeUserActivation()` atomically consumes the activation credential inside a DB transaction (`WHERE consumed_at IS NULL AND revoked_at IS NULL RETURNING id`).
- Email OTPs are 6-digit numeric codes stored hashed (`sha256(email:code)`), checked with `constantTimeEquals()`, expire after `OTP_DEFAULT_TTL_SECONDS`, invalidate at `max_attempts`, and consume atomically (`consumeEmailOtpChallenge()`).
- Password reset atomically revokes all active `auth_sessions` for the user.

### Findings
- **[MEDIUM] `F2-1` — `activate/verify-email` does not bind `challenge.email === state.email`** (`auth-v2.ts:547–556`):
  - Checks `challenge.userId !== state.userId` and `purpose === "activation"`, but does not assert `challenge.email === state.email`. Two overlapping activation starts with different emails could verify the newer session using the older email's OTP.
- **[MEDIUM] `F2-2` — `verifyAndGetActivationCandidate()` ignores `account_status` and uses `!==`** (`auth-v2-repository.ts:402–436`):
  - Does not reject `suspended`/`deactivated` users (only checks `activationStatus === "active"`).
  - Compares SHA-256 hex hashes via `!==` instead of `constantTimeEquals()`.
- **[MEDIUM] `F2-3` — `password-reset/request` does not enforce per-email resend cooldown** (`auth-v2.ts:640–675`):
  - Relies only on IP-based `emailOtpLimit`, allowing distributed email-OTP bombing of a single verified inbox.
- **[MEDIUM] `F2-4` — `reissueActivationCredentialForProfile()` resets `activation_status` on already-active accounts** (`auth-v2-repository.ts:1174–1231`):
  - Calling reissue on an active Student/Faculty sets `activation_status = 'pending_activation'` **without** revoking active sessions or handling the existing `firebase_uid`.
- **[LOW] `F2-5` — `password-reset/confirm` omits explicit pre-check for `challenge.attempts >= challenge.maxAttempts`** (`auth-v2.ts:703–716`):
  - Currently protected sequentially via `invalidatedAt` set on `attempts + 1 >= maxAttempts`, but adding an explicit pre-check prevents race-window attempts.
- **[LOW] `F2-6` — Activation credential entropy**:
  - 12 characters from a 32-char alphabet (`DDR-XXXX-XXXX-XXXX`) ≈ **60 bits** of entropy (adequate for online rate-limited + 5-attempt max credential, though 16 chars ≈ 80 bits is stronger).

### Remediation
- Assert `challenge.email === state.email` in `activate/verify-email` and invalidate prior unconsumed `activation` challenges for the same user on `activate/start`.
- Use `constantTimeEquals()` for `credentialHash`, reject `suspended`/`deactivated` accounts in `verifyAndGetActivationCandidate()`, add per-email resend cooldown to `password-reset/request`, and block `reissueActivationCredentialForProfile()` when `activationStatus === "active"` (or explicitly revoke sessions + use reset flow).

---

## 3. Accountant Workstation Cryptographic Binding, Challenge Replay Protection & Revocation

**Inspected Files:** `apps/api/src/routes/auth-v2.ts`, `packages/db/src/repositories/auth-v2-repository.ts`, `packages/db/src/repositories/auth-repository.ts`, `apps/api/src/services/password-crypto.ts`

### What Passed
- Accountant accounts intentionally store `email = NULL` (no fake emails), authenticate via independent salted `PBKDF2-SHA256` (`100,000` iterations, random 16-byte salt, constant-time comparison).
- ECDSA P-256 signature verification uses Web Crypto (`SPKI` public key, `SHA-256` digest).
- Successful ECDSA login deletes the used challenge (`pendingChallenges.delete(userRec.userId)`), preventing replay within the same isolate.
- `revokeAccountantWorkstation()` atomically revokes all active `auth_sessions` linked to that workstation (`auth-repository.ts:1224–1236`).
- Admin password reset revokes active sessions and preserves active workstation bindings.

### Findings
- **[HIGH] `F3-1` — Revoked Workstation Causes Complete Lock Bypass & Unapproved Self-Re-Enrollment** (`auth-v2.ts:189–245`; `auth-v2-repository.ts:670–700`):
  - When Super Admin revokes an accountant's **only** workstation (`revoked_at IS NOT NULL`), `listAccountantActiveWorkstations()` returns `[]`.
  - In `auth-v2.ts:190`, `if (activeWorkstations.length > 0)` evaluates to `false`, allowing the accountant to **log in from ANY device with ONLY username + password**!
  - In `auth-v2-repository.ts:675`, `registerAccountantDeviceKey()` checks only rows with `isNull(accountantWorkstations.revokedAt)` and **auto-sets `status: "active"`** — so an accountant whose workstation was revoked can immediately bind a **new unauthorized device** without Super Admin approval!
- **[MEDIUM] `F3-2` — Single Challenge Slot per `userId` Allows DoS / Overwrite** (`auth-v2.ts:97, 361`):
  - `pendingChallenges` maps `userId → { challenge, expiresAtMs }`. Any unauthenticated caller knowing the accountant's username can hit `POST /accountant/workstation/challenge` to overwrite and break an in-flight legitimate login.
  - Also a failed signature attempt (`sigOk === false`) deletes the challenge (good against brute-force), **but** a successful login using the fallback `workstationToken` leaves any stale challenge intact.

### Remediation
- Require `workstation_status` policy check:
  - **Only** allow password-only first-login enrollment when the accountant has **zero historical rows** in `accountant_workstations` (or explicit Super Admin `allow_workstation_reenroll` flag).
  - If **any** workstation row was ever revoked (and none is active), **deny login (`403`)** until Super Admin explicitly approves/registers a replacement workstation!
  - Set `registerAccountantDeviceKey()` to `status: "pending_approval"` unless explicitly authorized by Super Admin.
- Store challenges keyed by `challengeId` (or hashed nonce) in Upstash Redis with `GETDEL` single-use consumption (eliminates overwrite DoS and cross-isolate failures).

---

## 4. Worker In-Memory Activation Sessions & Challenges (Cross-Isolate Safety)

**Inspected Files:** `apps/api/src/routes/auth-v2.ts:95–97, 361, 502–508, 535, 588, 621`, `apps/api/src/index.ts`

### Findings
- **[HIGH] `F4-1` — Non-Shared Isolate Memory Breaks Multi-Isolate Correctness & Enables Unbounded Memory Growth**:
  - `activationSessions` (`Map`) and `pendingChallenges` (`Map`) are instantiated inside `createAuthV2Router()`.
  - In Cloudflare Workers production (multiple POPs/isolates & cold restarts):
    1. **Auth failures:** An activation token or ECDSA challenge created on Isolate A returns `401` / `403` when the next HTTP request lands on Isolate B or after isolate eviction.
    2. **Replay boundary weakness:** Because deletion happens in isolate memory only, if a future change replicated state loosely without atomic `GETDEL` / SQL `UPDATE ... WHERE consumed_at IS NULL`, replay would be possible. (Currently it **fails closed** across isolates rather than bypassing verification — i.e., causes **availability failures**, not signature bypass.)
    3. **Memory exhaustion:** Neither `Map` evicts expired entries on write or enforces a max-size bound.
  - Note: `sharedLocalFirebase` (`LocalDevFirebaseAuthAdapter`) and `sharedMemoryRateLimiter` are similarly in-memory, which is properly blocked in production by `loadServerEnv` / constructor guards.

### Remediation
- Before staging/production deployment, move **both** `activationSessions` and `pendingChallenges` into either:
  - **PostgreSQL** (`account_activation_sessions` / `workstation_challenges` with `consumed_at` atomic `UPDATE ... RETURNING`), **or**
  - **Upstash Redis** (atomic `SET EX` + Lua `GETDEL` single-use consumption) — works cleanly with the existing Upstash adapter!

---

## 5. Feedback Ownership, Attachment Access & Append-Only History

**Inspected Files:** `apps/api/src/routes/feedback.ts`, `packages/db/src/repositories/feedback-repository.ts`, `packages/db/migrations/0007_phase6_feedback_and_payment_feedback.sql`

### What Passed
- Role guards strictly enforce `student`/`faculty` on create, list-own, read-own, and reply-own; `super_admin` ONLY on `/admin/overview`, `/admin/tickets`, `/admin/tickets/:id`, `/reply`, `/status`. `principal` and `accountant` receive `403`.
- Owner checks (`user_id === actor.userId`) enforced in `getTicketDetailForActor()`, `addReply()`, `recordAttachment()`, and `getAttachmentForActor()`, **and** mirrored in PostgreSQL RLS policies.
- Ownership is verified **before** `storage.put()` on upload.
- `feedback_messages` has a `BEFORE UPDATE OR DELETE` `prevent_mutation()` trigger (verified rejecting `UPDATE` in PGlite).
- Filenames sanitized via `safeFilename()` (strips paths/special chars), size checked `1..5 MB` in both API and DB `CHECK`, `X-Content-Type-Options: nosniff`, `Content-Disposition: attachment`.

### Findings
- **[MEDIUM] `F5-1` — Client-Supplied MIME Type Only (No Magic-Byte Validation)** (`feedback.ts:138`):
  - Only checks `file.type`, which a client can spoof. An arbitrary binary or HTML payload could be uploaded claiming `image/png`.
- **[MEDIUM] `F5-2` — Missing `Cache-Control: private, no-store` on Attachment Download** (`feedback.ts:189–196`):
  - Private attachments downloaded via `GET /api/v1/feedback/attachments/:attachmentId` should emit `Cache-Control: private, no-store` to prevent intermediary/browser caching.
- **[MEDIUM] `F5-3` — Potential Orphaned Storage Object on DB Insert Failure** (`feedback.ts:156–164`):
  - `await storage.put(...)` runs before `feedbackRepo.recordAttachment(...)` without compensating `storage.delete(storageKey)` in a `catch` block.
- **[LOW] `F5-4` — `feedback_attachments` Lacks `prevent_mutation()` Trigger**:
  - `authenticated` only has `SELECT`, so Data API writes are blocked, but adding an append-only trigger hardens attachment metadata against accidental server-role mutation too.

---

## 6. Mandatory First-Payment Feedback Behavior

**Inspected Files:** `apps/api/src/routes/payment-feedback.ts`, `packages/db/src/repositories/feedback-repository.ts:640–805`, `apps/web/src/components/PaymentFeedbackModal.tsx`

### Verdict: **PASS (Minor Note)**
- Strictly triggered **only** when a student has at least one `payment_records` row with `status = 'captured'` and no row in `payment_experience_feedback`.
- `pending`, `initiated`, and `failed` payments never trigger the requirement (verified in PGlite test).
- Completely decoupled from payment capture and receipt issuance/viewing; `PaymentFeedbackModal.tsx` silently ignores check errors so it never blocks portal access.
- Derived from the database on every portal load — survives logout, refresh, and device switches until submitted once.
- `UNIQUE(student_id)` and `UNIQUE(payment_id)` prevent duplicates (`409 Conflict`), and `trg_payment_experience_feedback_append_only` prevents edits/deletes.
- Zero fabricated stats (`getPaymentFeedbackSummary()` returns `0` / `null` when empty).
- **[LOW] `F6-1` — Earliness Check on `submitPaymentFeedback()`**: Checks ownership and `status === 'captured'`, but does not enforce that `input.paymentId` is the chronologically earliest captured payment if multiple payments existed before submission.

---

## 7. Migration `0006` / `0007` RLS, Triggers & Rollback Integrity

**Inspected Files:** `packages/db/migrations/0006_phase6_firebase_auth_and_credentials.sql`, `0007_phase6_feedback_and_payment_feedback.sql`, `rollback/0006_phase6_rollback.sql`, `rollback/0007_phase6_rollback.sql`, `packages/db/src/schema.test.ts`

### Verdict: **PASS (Minor Note)**
- **RLS Coverage:** `64/64` public tables have `ENABLE ROW LEVEL SECURITY`.
  - `account_activation_credentials`, `email_otp_challenges`, and `accountant_credentials`: `REVOKE ALL` from both `anon` and `authenticated` (server-only — zero hash exposure).
  - `feedback_tickets`, `feedback_messages`, `feedback_attachments`: `REVOKE ALL` from `anon`, `SELECT`-only for `authenticated` strictly matching ticket owner or `super_admin`.
  - `payment_experience_feedback`: `REVOKE ALL` from `anon`, `SELECT`-only for `authenticated` matching `user_id`, `super_admin`, or `principal`.
- **Triggers:** `prevent_username_mutation()` sets `SET search_path = public` (safe against search_path hijacking) and blocks changes once `OLD.username IS NOT NULL`. `trg_accountant_credentials_updated_at`, `trg_feedback_tickets_updated_at`, `trg_feedback_messages_append_only`, and `trg_payment_experience_feedback_append_only` are all properly attached.
- **Constraints & FKs:** Proper `ON DELETE RESTRICT` on financial/audit/credential/feedback records, `CHECK` bounds on rating (`1..5`), attachment size (`<= 5 MB`), PBKDF2 iterations (`10,000..1,000,000`), attempt counters, and expiry ordering (`expires_at > created_at`).
- **Rollback Integrity:** Standalone `0007` and `0006` rollbacks drop tables, triggers, functions, indexes, constraints, columns, and enums cleanly in dependency order; verified live in PGlite (`schema.test.ts`: `0007`→`0006`→`0005`→`0004`→`0000` chain + `phase6-config-migration.test.ts`: `63`→`64`).
- **[LOW] `F7-1` — Pre-apply Check for Legacy Email Case Collisions**: `uq_user_profiles_email_lower` (`WHERE email IS NOT NULL`) will fail migration cleanly if any legacy environment contains duplicate case-insensitive emails; verify with a `GROUP BY lower(email) HAVING count(*) > 1` query before applying to staging/production.

---

## 8. Fresh Full Regression Test Results (Post-Admin Auth V2 Changes)

Executed fresh after updating `apps/admin/src/lib/admin-auth-context.tsx` and `apps/admin/src/app/login/page.tsx`:

| Command / Package | Result | Duration / Details |
|---|---|---|
| `pnpm -r typecheck` | **PASS (`10/10`)** | Zero TS errors across all 10 workspace packages |
| `@ddr/design-tokens` | **PASS (`5/5`)** | 1 suite |
| `@ddr/utils` | **PASS (`9/9`)** | 2 suites |
| `@ddr/db` | **PASS (`7/7`)** | 4 suites (migrations `0000`–`0007`, rollbacks, RLS isolation) |
| `@ddr/admin` | **PASS (`3/3`)** | 1 suite (`13/13` nav modules, `super_admin`-only helper) |
| `@ddr/web` | **PASS (`4/4`)** | 1 suite |
| `@ddr/mobile` | **PASS (`7/7`)** | 2 suites |
| `@ddr/api` (sequential `--test-concurrency=1`) | **PASS (`34/34`)** | 18 suites, zero OOM (`163s`) |
| **Combined Total** | **PASS (`69/69`)** | **Zero failures, zero skipped, zero cancelled** |

---

## Priority Remediation Checklist (Before Staging / Production)

1. **[HIGH / F3-1]** Fix accountant post-revocation bypass & auto-active re-enrollment (`auth-v2.ts` + `auth-v2-repository.ts`).
2. **[HIGH / F4-1]** Move `activationSessions` & `pendingChallenges` to Upstash Redis (`GETDEL`) or PostgreSQL atomic tables.
3. **[HIGH / F1-1 & F1-2]** Implement Firebase Admin OAuth2 `accounts:update` / `accounts:delete`, check `updatePassword()` return value, and clean up orphaned Firebase users on DB rollback.
4. **[MEDIUM / F2-1..F2-4]** Enforce `challenge.email === state.email`, `account_status` check + `constantTimeEquals` on activation creds, per-email reset cooldown, and block `reissue` on already-active accounts.
5. **[MEDIUM / F5-1..F5-3]** Add magic-byte check, `Cache-Control: private, no-store`, and compensating `storage.delete()` on attachment DB failure.
6. **[MEDIUM / F1-3]** Flatten timing & role-missing status differences in `login` and `activate/start`.

*Note: Zero production source code was modified during this independent audit; no commit, push, or deployment was performed.*
