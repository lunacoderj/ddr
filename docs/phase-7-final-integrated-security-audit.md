# Phase 7 — Final Integrated Security & Integration Audit Report

**Date:** 2026-12-28
**Repository:** `C:\Users\user\Desktop\Projects\ddr-group-of-institutions`
**Audit Mode:** **READ-ONLY** (zero source files modified, zero external services contacted, zero secrets requested/printed, zero deploys/commits/pushes, Phase 8 not started)
**Base Commit Compared:** `f0fe48a` (`main...origin/main`)

---

## Executive Decision

**Final Recommendation: `BLOCKED` (1 quick `HIGH` staging blocker must be fixed before connecting external staging services)**

The codebase architecture, RBAC boundaries, database schema (`0000`–`0008`), RLS/grants, R2 fail-closed design, and client/server separation are overwhelmingly solid. However, static inspection uncovered **one real `HIGH` vulnerability (`H-1`)**: `devPreviewCode` (the live 6-digit email OTP) is suppressed only when `APP_ENV === "production"` / `NODE_ENV === "production"` — **not** when `APP_ENV === "staging"` — allowing any caller to read the live activation or password-reset email OTP directly from the JSON response in staging and take over any account with a verified email.

Fixing **`H-1`** (two lines in `apps/api/src/routes/auth-v2.ts` using `isHostedEnvironment(env)`) immediately unblocks external staging integration.

---

## 1. Total Findings Summary

| Severity | Count | Finding IDs | Staging Blockers |
|---|---|---|---|
| **CRITICAL** | **0** | — | 0 |
| **HIGH** | **1** | `H-1` | **1** (`H-1`) |
| **MEDIUM** | **6** | `M-1`, `M-2`, `M-3`, `M-4`, `M-5`, `M-6` | 0 *(verify `M-6` live role upon DB connect)* |
| **LOW** | **6** | `L-1`, `L-2`, `L-3`, `L-4`, `L-5`, `L-6` | 0 |
| **INFORMATIONAL** | **3** | `I-1`, `I-2`, `I-3` | 0 *(external resources listed under `I-2`)* |
| **Total** | **16** | — | **1** |

---

## 2. Task 1 — Complete Change Inventory (vs `f0fe48a`)

- **Total `git status --short` entries:** `75` (before creating this report)
  - **Modified tracked files:** `36` (`1985` insertions, `443` deletions vs `f0fe48a`)
  - **Deleted / renamed tracked files:** **`0`** (zero accidental deletions or renames)
  - **Untracked files:** `47` (inspected separately — **not** covered by `git diff`)
- **Untracked source files verified:**
  - `apps/api/src/`: `adapters/firebase-auth.ts`, `routes/{auth-v2,admin-credentials,feedback,payment-feedback}.ts`, `services/password-crypto.ts`, `phase6-security-remediation.test.ts`, `phase6-stages11-16-auth-feedback.test.ts`, `phase7-staging-hardening.test.ts`
  - `apps/admin/src/`: `app/(protected)/feedback/{page,[id]/page}.tsx` *(properly inside `(protected)` route group!)*, `components/administration/AccountProvisioningTab.tsx`, `components/feedback/{FeedbackConsoleView,FeedbackDetailView}.tsx`
  - `apps/web/src/`: `app/portal/support/page.tsx`, `components/PaymentFeedbackModal.tsx`
  - `packages/contracts/src/`: `auth-v2.ts`, `feedback.ts`
  - `packages/db/`: `migrations/{0006,0007,0008}_*.sql`, `migrations/rollback/{0006,0007,0008}_phase6_rollback.sql`, `src/schema/feedback.ts`, `src/repositories/{auth-v2-repository,feedback-repository}.ts`, `src/migrate-security.test.ts`
  - `docs/`: Phase 6 Stages 11–16 reports, architecture doc, security audit & remediation reports, Phase 7 reports, and 7 Stage 17 CDP PNG screenshots
- **Hygiene:** Zero duplicate route modules, zero incomplete stubs inside `(protected)/`, zero `.env` / `.dev.vars` / `.pem` / `node_modules` / `.next` / `dist-*` artifacts (`BAD_NAMES=0`, `SECRET_HITS=0`).

---

## 3. Detailed Findings

### HIGH Findings (Staging Blockers)

#### `H-1` — Live 6-Digit Email OTP (`devPreviewCode`) Returned in HTTP JSON Response in `APP_ENV="staging"`
- **Severity:** **HIGH**
- **Staging Blocked:** **YES**
- **File & Exact Location:**
  - `apps/api/src/routes/auth-v2.ts:477` & `534` (`POST /api/v1/auth/v2/activate/start`)
  - `apps/api/src/routes/auth-v2.ts:694` & `728` (`POST /api/v1/auth/v2/password-reset/request`)
- **Evidence:**
  ```ts
  // auth-v2.ts:477 & 534
  const isProd = env.APP_ENV === "production" || env.NODE_ENV === "production";
  ...
  ...(isProd ? {} : { devPreviewCode: code }),

  // auth-v2.ts:694 & 728
  const isProd = env.APP_ENV === "production" || env.NODE_ENV === "production";
  ...
  ...(isProd || !userRec ? {} : { devPreviewCode: code }),
  ```
- **Exploit / Failure Scenario:** When deployed with `APP_ENV="staging"` (and `NODE_ENV` unset in Cloudflare Workers), `isProd` evaluates to `false`. Any attacker who knows a staging user's verified email address (student, faculty, Principal, or Super Admin) can call `POST /api/v1/auth/v2/password-reset/request`, read `data.devPreviewCode` directly from the JSON response, and immediately call `POST /api/v1/auth/v2/password-reset/confirm` to reset the password and **take over the account without accessing email**. Same leak occurs during `activate/start` for email verification. (Also subtly creates a response-shape oracle distinguishing existing vs unknown emails in staging!)
- **Recommended Correction:** Import and reuse `isHostedEnvironment(env)` from `../adapters/index.ts` in both handlers so `devPreviewCode` is suppressed whenever `APP_ENV === "staging"`, `APP_ENV === "production"`, or `NODE_ENV === "production"`. Add a regression assertion in `phase7-staging-hardening.test.ts` verifying `devPreviewCode` is `undefined` under `APP_ENV: "staging"`.

---

### MEDIUM Findings

#### `M-1` — Legacy SMS OTP Router Still Mounted Without Accountant Workstation Check
- **Severity:** **MEDIUM** *(latent — currently blocked by `ServerEnvSchema` + `OTP_PROVIDER=dlt_sms` returning `503`)*
- **Staging Blocked:** **NO** *(must fix before enabling any SMS provider)*
- **File & Exact Location:** `apps/api/src/index.ts:201`, `apps/api/src/routes/auth.ts:91, 227–305, 471`
- **Evidence:** `createAuthRouter` is still mounted at `/api/v1/auth`. `auth.ts:91` and `auth.ts:471` check `isProd` (not `isHosted`), and `POST /api/v1/auth/otp/verify` treats `workstationToken` as optional (`if (parsed.data.workstationToken)`) without blocking accountant login when absent.
- **Exploit / Failure Scenario:** While `staging`/`production` configs keep `OTP_PROVIDER="dlt_sms"`, requests return `503`. However, if a live DLT SMS adapter is ever wired to `auth.ts` in the future without removing `/otp/*`, an accountant could authenticate via SMS OTP without workstation verification.
- **Recommended Correction:** Deprecate/unmount `/api/v1/auth/otp/*` and `/recovery/request` (keeping `/refresh`, `/logout`, `/me`), or explicitly reject `accountant` accounts and `isHosted` dev fallback inside `auth.ts`.

#### `M-2` — Missing Rate-Limiting Middleware on `activate/complete` and `auth/refresh`
- **Severity:** **MEDIUM**
- **Staging Blocked:** **NO**
- **File & Exact Location:** `apps/api/src/routes/auth-v2.ts:609` (`POST /api/v1/auth/v2/activate/complete`), `apps/api/src/routes/auth.ts:379` (`POST /api/v1/auth/refresh`)
- **Evidence:** Neither endpoint attaches `createRateLimitMiddleware(...)`, unlike `login`, `activate/start`, `activate/verify-email`, `password-reset/*`, and `/otp/*`.
- **Exploit / Failure Scenario:** Automated abuse could flood database lookups and Firebase `createEmailUser` / token rotation queries from a single IP against these unauthenticated endpoints.
- **Recommended Correction:** Attach `loginLimit` (or dedicated per-IP Upstash limiter) to both routes.

#### `M-3` — `mustChangePassword` Is Not Enforced Server-Side for Accountants
- **Severity:** **MEDIUM**
- **Staging Blocked:** **NO** *(recommended before issuing temporary accountant passwords to external testers)*
- **File & Exact Location:** `apps/api/src/routes/auth-v2.ts:331`, `apps/api/src/middleware/auth.ts:20–62`
- **Evidence:** `POST /api/v1/auth/v2/login` returns `mustChangePassword: userRec.mustChangePassword` in JSON, but `createRequireAuth` does not load or reject requests when `mustChangePassword === true`.
- **Exploit / Failure Scenario:** An accountant provisioned with `isTemporaryPassword: true` can bypass the password-change UI and directly call fee/protected endpoints using the temporary password token.
- **Recommended Correction:** Enforce `mustChangePassword` in `createRequireAuth` (or fee/accountant routers) so only `/auth/me`, `/auth/logout`, `/auth/v2/accountant/change-password`, and initial workstation registration succeed until the temporary password is changed.

#### `M-4` — Missing Cross-College Hierarchy Validation in `provisionStudentV2()` and `provisionFacultyV2()`
- **Severity:** **MEDIUM**
- **Staging Blocked:** **NO**
- **File & Exact Location:** `packages/db/src/repositories/auth-v2-repository.ts:1084–1137` (`provisionStudentV2`), `1216–1232` (`provisionFacultyV2`)
- **Evidence:** Inserts `studentAdmissions`/`studentEnrollments` (`courseId`, `classId`, `sectionId`, `academicYearId`) and `facultyProfiles.departmentId` after checking only `colleges.slug`. PostgreSQL foreign keys verify row existence, not that the course/class/section/department belongs to `college.id`.
- **Exploit / Failure Scenario:** A Super Admin API request (or client bug) could accidentally enroll a Paramedical student into a Nursing section or link a faculty member to another college's department.
- **Recommended Correction:** Verify `course.college_id = college.id`, `class.course_id = course.id`, `section.class_id = class.id`, `academicYear.college_id = college.id`, and `department.college_id = college.id` inside the transaction before inserting.

#### `M-5` — Browser Token Storage Uses `sessionStorage`; Mobile Tokens Are In-Memory Only
- **Severity:** **MEDIUM**
- **Staging Blocked:** **NO** *(accepted staging deferral; required before production)*
- **File & Exact Location:** `apps/admin/src/lib/admin-auth-context.tsx:34`, `apps/web/src/lib/auth-context.tsx:21`, `apps/mobile/src/hooks/use-auth.tsx:55`
- **Evidence:** Both web and admin store `accessToken` and `refreshToken` in `window.sessionStorage`. Mobile keeps tokens strictly in React state (zero `AsyncStorage` secret persistence).
- **Exploit / Failure Scenario:** Any XSS vulnerability on web/admin could exfiltrate bearer and refresh tokens from `sessionStorage`. On mobile, closing the app terminates the session (poor UX once dashboards launch).
- **Recommended Correction:** Complete the designed `HttpOnly; Secure; SameSite` + double-submit CSRF cookie migration for web/admin once staging custom domains share `eTLD+1`, and migrate mobile token storage to `expo-secure-store` (Android Keystore) during native staging builds.

#### `M-6` — Runtime Worker Connects Without Per-Request RLS Role (`rolbypassrls` / Owner Risk)
- **Severity:** **MEDIUM** *(standard for backend-owned Drizzle APIs; requires live staging DB verification)*
- **Staging Blocked:** **Verify live role on staging connection** *(restricted `ddr_api_runtime` role recommended before production)*
- **File & Exact Location:** `packages/db/src/client.ts:22–28`, `apps/api/src/services/database.ts`
- **Evidence:** `apps/api` connects via `DATABASE_URL` / `HYPERDRIVE` (`pg.Pool max: 5`) without `SET LOCAL ROLE authenticated` or `SET LOCAL request.jwt.claims`.
- **Exploit / Failure Scenario:** If `DATABASE_URL` uses Supabase's default `postgres` user (`rolbypassrls = true` or table owner without `FORCE ROW LEVEL SECURITY`), RLS protects only PostgREST Data API (`anon`/`authenticated`), and any omitted `WHERE` clause or bug in Hono repositories bypasses PostgreSQL row isolation.
- **Recommended Correction:** Verify `SELECT current_user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user;` immediately upon staging connection. Before production, separate the migration owner role (`DATABASE_DIRECT_URL`) from a least-privilege runtime role (`ddr_api_runtime` with `NOBYPASSRLS`, DML-only, zero DDL, zero access to `__ddr_schema_migrations`).

---

### LOW Findings

#### `L-1` — `sql.raw()` Array Construction in `leadership-repository.ts`
- **Severity:** **LOW**
- **Staging Blocked:** **NO**
- **File & Exact Location:** `packages/db/src/repositories/leadership-repository.ts:223, 393`
- **Evidence:** Uses `.where(sql\`${mobileNumberChangeRequests.userId} = ANY(${sql.raw(\`ARRAY[${userIds.map((id) => \`'${id}'::uuid\`).join(",")}]\`)})\`)`.
- **Exploit / Failure Scenario:** Currently **not exploitable** because `userIds` / `colUserIds` come strictly from prior database UUID query results. Still violates parameterized-query best practice.
- **Recommended Correction:** Replace both occurrences with Drizzle's parameterized `inArray(mobileNumberChangeRequests.userId, userIds)`.

#### `L-2` — Multipart Attachment Upload Reads Full File Into Worker Memory Before Checking `Content-Length`
- **Severity:** **LOW**
- **Staging Blocked:** **NO**
- **File & Exact Location:** `apps/api/src/routes/feedback.ts:185–209`
- **Evidence:** Calls `await c.req.parseBody()` and `await file.arrayBuffer()` before checking size bounds against `FEEDBACK_MAX_ATTACHMENT_BYTES` (`5 MB`). No preliminary `Content-Length` header check exists.
- **Exploit / Failure Scenario:** Authenticated students/faculty sending oversized uploads could trigger Cloudflare Workers memory spikes / isolate termination.
- **Recommended Correction:** Reject requests where numeric `Content-Length` exceeds `FEEDBACK_MAX_ATTACHMENT_BYTES + 262_144` (256 KB multipart overhead) prior to calling `c.req.parseBody()`.

#### `L-3` — Unauthenticated Workstation Challenge Rows (`userId: null`) & Missing Cron Cleanup
- **Severity:** **LOW**
- **Staging Blocked:** **NO**
- **File & Exact Location:** `apps/api/src/routes/auth-v2.ts:378–395`, `packages/db/migrations/0008_phase6_auth_v2_security_hardening.sql`, `apps/api/wrangler.toml`
- **Evidence:** `POST /api/v1/auth/v2/accountant/workstation/challenge` inserts a row into `accountant_workstation_challenges` even when `identifier` does not match any accountant (`userId: null`). No `[triggers] crons` cleanup job is configured yet.
- **Exploit / Failure Scenario:** Distributed bot traffic rotating IPs can steadily grow `accountant_workstation_challenges` and expired `auth_activation_sessions` rows (correctness is unaffected because queries enforce `expires_at > now()`).
- **Recommended Correction:** Add a scheduled Cloudflare Cron Trigger (e.g., hourly/daily) deleting expired rows (`expires_at < now() - interval '1 hour'`) from `auth_activation_sessions`, `accountant_workstation_challenges`, `email_otp_challenges`, and `otp_challenges`.

#### `L-4` — Activation Email Reservation & Final Credential Expiry Re-Check
- **Severity:** **LOW**
- **Staging Blocked:** **NO**
- **File & Exact Location:** `packages/db/src/repositories/auth-v2-repository.ts:654–688` (`markEmailVerified`), `672–700` (`completeUserActivation`)
- **Evidence:**
  1. `markEmailVerified()` sets `user_profiles.email` and `email_verified = true` during Step 2 (`activate/verify-email`) before password creation in Step 3 (`activate/complete`). If abandoned, that email remains locked in `uq_user_profiles_email_lower`. (Security is intact: `firebase_uid` is `NULL`, so `password-reset/confirm` rejects with `400`.)
  2. `completeUserActivation()` atomically checks `consumed_at IS NULL AND revoked_at IS NULL` on `account_activation_credentials`, without repeating `expires_at > now()` (leaving at most the 15-minute `auth_activation_sessions` window after Step 1).
- **Recommended Correction:** Repeat `sql\`${accountActivationCredentials.expiresAt} > now()\`` inside `completeUserActivation()`, and allow clearing unactivated `email` binding if a user restarts activation.

#### `L-5` — Incomplete Auth V2 UI Parity & Unused Legacy Context Exports
- **Severity:** **LOW**
- **Staging Blocked:** **NO**
- **File & Exact Location:** `apps/web/src/app/login/page.tsx:338–351`, `apps/mobile/src/screens/login-info-screen.tsx`, `apps/admin/src/lib/admin-auth-context.tsx`, `apps/web/src/lib/auth-context.tsx`
- **Evidence:**
  - `apps/web` login supports manual `workstationToken` input, but lacks Web Crypto ECDSA P-256 device-key enrollment/challenge signing UI.
  - `apps/mobile` login lacks "Forgot Password" reset UI and accountant workstation ECDSA signing UI.
  - Both web and admin auth contexts still export unused `requestOtp`/`verifyOtp` methods (not rendered in UI).
- **Recommended Correction:** Add ECDSA Web Crypto UI flow (web) and password-reset UI (mobile) in the staging polish / Phase 7–8 cycle; remove unused legacy SMS OTP helpers from frontend contexts.

#### `L-6` — Documentation Drift in Earlier Staging Integration Report
- **Severity:** **LOW**
- **Staging Blocked:** **NO**
- **File & Exact Location:** `docs/phase-7-staging-integration-report.md` (Section 4)
- **Evidence:** Still lists `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` under "Required Secrets / Resources", contradicting the verified cleanup in `phase-7-staging-preflight-audit.md`, `phase-7-staging-preflight-remediation-report.md`, `.env.staging.example`, and `apps/api/wrangler.toml`.
- **Recommended Correction:** Update Section 4 of `docs/phase-7-staging-integration-report.md` to match the verified zero-Supabase-REST-key architecture (note: untouched during this read-only audit).

---

### INFORMATIONAL Items

- **`I-1` — Razorpay Payment & Webhook Routes (Phase 8 Scope):**
  - `RazorpayPaymentProvider` (`apps/api/src/adapters/payment.ts`) implements real Web Crypto HMAC-SHA256 webhook verification with constant-time comparison and `createOrder()` with integer-paise validation (`>= 100`). `UnconfiguredPaymentProvider` fails closed without mocking success.
  - Database schema (`packages/db/src/schema/finance.ts`, `0001_phase4_triggers_and_views.sql`) enforces `NUMERIC(14,2)`, `chk_payment_amount_pos`, `chk_payment_currency_inr`, unique `payment_reference`, `idempotency_key`, `provider_order_id`, `provider_payment_id`, `webhook_event_id`, `receipts.payment_id`, and append-only `fee_ledger_entries` via `prevent_mutation()`.
  - **Honest status:** HTTP routes for order creation, Razorpay webhook ingestion, refund processing, and receipt generation are **not yet implemented** (scheduled for Phase 8). Payment feedback (`payment_experience_feedback`) is properly decoupled so receipts never depend on feedback submission.
- **`I-2` — External Staging Resources Pending Owner Action:**
  - `apps/api/wrangler.toml` keeps `CORS_ALLOWED_ORIGINS` as a non-deployable placeholder and `[[env.staging.r2_buckets]]` (`MEDIA_BUCKET`) commented out until real staging domains and `ddr-media-staging` bucket exist.
- **`I-3` — Uncommitted Working Tree (`75` paths):**
  - All Phase 6 Stages 11–17, security remediation, and Phase 7 changes remain uncommitted locally on `main` (`f0fe48a`), with clean `git diff --check`, zero generated artifacts, and zero secret hits.

---

## 4. Verified Components (Passed Static Audit)

| Domain | Verified Status | Key Evidence |
|---|---|---|
| **Role Architecture** | **PASS** | Strictly 5 roles (`super_admin`, `principal`, `faculty`, `student`, `accountant`) across contracts, DB, API, web, admin, and mobile. Zero public registration, zero Google sign-in, zero SMS OTP UI. |
| **API Route Guards** | **PASS** | Every non-public router attaches `createRequireAuth` + explicit `requireRoles(...)` (`admin-academics`, `admin-administration`, `admin-audit`, `admin-config`, `admin-credentials`, `admin-faculty`, `admin-imports`, `admin-leadership`, `admin-students`, `feedback`, `payment-feedback`, `protected`). Zero endpoints rely solely on frontend visibility. |
| **Admin `(protected)` Guard** | **PASS** | `apps/admin/src/app/(protected)/feedback/{page,[id]/page}.tsx` verified inside `SuperAdminGuard` route group; login page uses Auth V2 and immediately revokes non-Super Admin tokens server-side. |
| **Accountant Workstation Lock** | **PASS** | Revoked workstations never fall back to password-only login (`403`); self-re-enrollment blocked (`409`); independent `accountant_workstation_challenges` prevent overwrite DoS and enforce atomic single-use `consumed_at` + `expires_at > now()`; Super Admin `replace-ecdsa` atomically revokes prior devices and sessions. |
| **Immutable Usernames & Super Admin Protection** | **PASS** | `trg_user_profiles_immutable_username`, `trg_user_profiles_protect_super_admin`, `trg_user_role_assignments_protect_super_admin`, and explicit `403` on `/admin/credentials/users/:userId/username`. |
| **Migration Chain & Tracking Security** | **PASS** | `0000`–`0008` ordered cleanly in `_journal.json`; standalone rollbacks `0006`/`0007`/`0008` present; `66/66` tables RLS-enabled; server-only auth tables revoked from `anon`/`authenticated`; `migrate.ts` hardens `__ddr_schema_migrations` idempotently. |
| **Append-Only Audit & Ledger** | **PASS** | `prevent_mutation()` attached to `audit_logs`, `admin_action_history`, `account_status_history`, `attendance_corrections`, `fee_ledger_entries`, `notification_delivery_logs`, `user_activity_records`, `feedback_messages`, `feedback_attachments`, and `payment_experience_feedback`. |
| **R2 Storage & Feedback Privacy** | **PASS** | Shared `resolveStorageAdapter()` fails closed when `MEDIA_BUCKET` is missing or `local` is set in staging/prod; ownership checked before `storage.put()`; magic bytes + MIME + 5 MB limits enforced; `Cache-Control: private, no-store` + `nosniff` + `Content-Disposition: attachment`; compensating `storage.delete()` + audit log on DB failure. |
| **Secret Exposure Scan** | **PASS** | Zero server secrets (`SUPABASE_SERVICE_ROLE_KEY`, `FIREBASE_PRIVATE_KEY`, `RAZORPAY_KEY_SECRET`, `EMAIL_API_KEY`, `DATABASE_URL`) referenced in `apps/web`, `apps/admin`, or `apps/mobile`. `theme` only in `localStorage`. |
| **Fail-Closed Env Validation** | **PASS** | `ServerEnvSchema` blocks `dev_simulator`, `console`, `local`, `memory`, and missing `EMAIL_API_KEY`/`EMAIL_FROM` in both `staging` and `production`. `DevOtpSimulator`, `ConsoleEmailProvider`, and `LocalDevFirebaseAuthAdapter` constructors block `staging` and `production`. |
| **Mobile Routes** | **PASS** | `apps/mobile/src/app/portal/[role].tsx` matches `user.portalPath` and validates active role server-resolved state. |

---

## 5. Unverified Assumptions (Cannot Verify Without Live Staging)

1. Live Firebase Admin REST (`createEmailUser`, `verifyEmailPassword`, `updatePassword`, `deleteUser`) and Google OAuth2 RS256 JWT token exchange against real Google endpoints.
2. Live Resend SMTP/HTTPS email OTP delivery, SPF/DKIM alignment, and bounce handling.
3. Live Cloudflare R2 `MEDIA_BUCKET` upload/download/delete latency and private bucket ACL policy.
4. Live Supabase PostgreSQL connection role attributes (`rolsuper`, `rolbypassrls`), Supavisor transaction pooler (`6543`) prepared-statement compatibility with `pg.Pool`, and `DATABASE_DIRECT_URL` (`5432`) migration execution.
5. Live Upstash Redis REST rate limiting across multiple Cloudflare Worker edge isolates.
6. Live Razorpay **Test Mode** checkout, order creation, webhook delivery, and signature verification (Phase 8).

---

## 6. Required Fixes Before Connecting External Staging

1. **Fix `H-1` (Mandatory Blocker):** Replace `isProd` with `isHostedEnvironment(env)` at `apps/api/src/routes/auth-v2.ts:477` and `694` so `devPreviewCode` is NEVER returned in `APP_ENV="staging"`, and add a regression test asserting `devPreviewCode === undefined` in `staging`.
2. **External Config Before Deploy (`I-2`):** Provision `ddr-media-staging` private R2 bucket and uncomment `[[env.staging.r2_buckets]]`, replace placeholder `CORS_ALLOWED_ORIGINS` with real staging web/admin origins, and configure all secrets via `wrangler secret put <NAME> --env staging` (excluding `SUPABASE_SERVICE_ROLE_KEY`).
3. **Strongly Recommended Quick Hardening (Non-Blocking):** Add rate limiters on `activate/complete` and `auth/refresh` (`M-2`), enforce `mustChangePassword` server-side (`M-3`), and update Section 4 of `docs/phase-7-staging-integration-report.md` (`L-6`).

---

## 7. Required Live Staging Tests (Once Unblocked)

1. **Supabase DB:** Backup snapshot → `db:migrate` (`0000`–`0008` + `__ddr_schema_migrations` RLS check) → `seeds/0001_verified_colleges.sql` → verify `current_user`, `rolsuper`, `rolbypassrls`, and port `6543` pooling.
2. **Auth V2 End-to-End:** Confirm `devPreviewCode` is **absent** in staging responses; verify live Resend email OTP activation & password reset for synthetic student/faculty, Firebase Admin `updatePassword` + orphan cleanup `deleteUser`, Principal verified-email login, Accountant ECDSA P-256 enrollment/revocation/Super Admin `replace-ecdsa`, and `403` isolation across all 5 roles.
3. **R2 Attachments:** Upload valid PNG/PDF to own ticket (`201`), verify spoofed HTML rejected (`400`), download with `Cache-Control: private, no-store` (`200`), verify cross-user access denied (`403`), verify no public URL exists.
4. **Upstash Rate Limiting:** Trigger rate limits across concurrent requests verifying `429` + `Retry-After` persist across edge isolates.
5. **Security Headers & CORS:** Verify HSTS, `nosniff`, `DENY`, `no-referrer`, allowed staging origins, and rejected unauthorized origins.
6. **Razorpay Test Mode (Phase 8):** Execute order creation, real `rzp_test_*` webhook HMAC validation, duplicate webhook idempotency, receipt uniqueness, and first-captured-payment feedback flow.

---

*Read-only final integrated security audit complete. Zero source files modified, zero external services contacted, zero commits/pushes/deployments, Phase 8 not started.*
