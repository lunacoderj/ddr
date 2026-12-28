# Phase 7 — Staging Preflight Remediation Report

**Date:** 2026-12-28
**Repository:** `C:\Users\user\Desktop\Projects\ddr-group-of-institutions`
**Branch:** `main...origin/main` (base commit `f0fe48a`; **zero commits, zero pushes, zero deployments**)
**Source Audit:** [`docs/phase-7-staging-preflight-audit.md`](./phase-7-staging-preflight-audit.md)

---

## 1. Executive Summary & Remediation Status

All actionable code, configuration, and documentation findings from the Phase 7 staging preflight audit have been remediated locally and verified without contacting external services, creating secrets, editing applied migrations (`0000`–`0008`), or altering the approved five-role architecture (`super_admin`, `principal`, `faculty`, `student`, `accountant`).

| Preflight Audit Item | Before | After | Key Change |
|---|---|---|---|
| **Item 1 — Wrangler staging env & fail-closed validation** | **FAIL** | **PASS (local)** / **BLOCKED (external origins & secrets)** | `APP_ENV=staging` treated as hosted in `ServerEnvSchema` and all dev adapters; `OTP_PROVIDER` changed from `dev_simulator` to `dlt_sms` in `[env.staging.vars]`; placeholder `CORS_ALLOWED_ORIGINS` explicitly marked non-deployable |
| **Item 2 — PostgreSQL connection role & RLS review** | **BLOCKED** | **REVIEWED (live role check BLOCKED)** | Complete static role/RLS boundary analysis and restricted runtime role migration proposal documented (Section 6); live staging `rolsuper` / `rolbypassrls` / pooler checks remain pending real DB |
| **Item 3 — R2 staging binding & fail-closed storage** | **FAIL** | **PASS (fail-closed)** / **BLOCKED (bucket)** | `resolveStorage()` and `createAdapters()` share `resolveStorageAdapter()` — throws if `STORAGE_PROVIDER=r2` lacks `MEDIA_BUCKET` or if `local` is used in staging/production; `[[env.staging.r2_buckets]]` remains commented until real bucket exists |
| **Item 4 — Unused Supabase env vars (`SUPABASE_SERVICE_ROLE_KEY`)** | **PASS (not required)** | **PASS (cleaned up)** | Commented out as reserved/unused in `.env.staging.example`, `apps/api/.dev.vars.example`, and annotated in `packages/contracts/src/env.ts`; zero runtime imports |
| **Item 5 — Migration tracking table security** | **PASS (minor note)** | **PASS** | `packages/db/scripts/migrate.ts` idempotently enables RLS and revokes `ALL` from `anon` and `authenticated` on `public.__ddr_schema_migrations`; verified via `packages/db/src/migrate-security.test.ts` |

---

## 2. Task 1 — Staging Fail-Closed Environment Validation

**File modified:** `packages/contracts/src/env.ts`

- Introduced `const isHosted = isProd || env.APP_ENV === "staging";` alongside existing `isProd = env.APP_ENV === "production" || env.NODE_ENV === "production"`.
- In **both `staging` and `production`**, `ServerEnvSchema` now rejects:
  - `OTP_PROVIDER === "dev_simulator"`
  - `EMAIL_PROVIDER === "console"`
  - `STORAGE_PROVIDER === "local"`
  - `CACHE_PROVIDER === "memory"`
  - `RATE_LIMIT_PROVIDER === "memory"`
  - `EMAIL_PROVIDER === "resend"` when `EMAIL_API_KEY` or `EMAIL_FROM` is missing or whitespace-only (`.trim()` checked).
- **Production-only rules preserved:** `PAYMENT_PROVIDER === "razorpay_test"` remains **allowed in `staging`** and **forbidden in `production`**. `razorpay_live` key checks and `rzp_test_` / `rzp_live_` mismatch guards remain intact.
- Validation error messages report variable names and failure reason only — never secret values (verified by sentinel assertion in `phase7-staging-hardening.test.ts`).

---

## 3. Task 2 — R2 Storage Fail-Closed Behavior

**Files modified:** `apps/api/src/adapters/index.ts`, `apps/api/src/index.ts`

- Extracted a single shared `resolveStorageAdapter(env, bindings, localFallback?)` helper used by both `createAdapters()` and `index.ts`'s `resolveStorage()` so the two paths cannot drift:
  - When `STORAGE_PROVIDER === "r2"`: returns `R2StorageProvider(bindings.MEDIA_BUCKET)` **only** when `bindings.MEDIA_BUCKET` exists; otherwise **throws** `"R2 storage selected (STORAGE_PROVIDER=r2) but MEDIA_BUCKET binding is missing in wrangler.toml."`. Never falls back to `sharedLocalStorage`.
  - When `STORAGE_PROVIDER === "local"` in `staging` or `production`: **throws** `"SECURITY BLOCK: local storage adapter is forbidden in staging and production (use r2)."`.
  - In `development`/`test` only: continues returning the `localFallback` / `LocalDevStorageProvider`.
- Verified existing attachment controls in `apps/api/src/routes/feedback.ts` remain untouched:
  - Ownership / `super_admin` check runs **before** `storage.put()`.
  - Magic-byte verification, MIME allowlist, size limit, and `safeFilename()` sanitization intact.
  - Private downloads serve strictly through `GET /api/v1/feedback/attachments/:attachmentId` with `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, and `Content-Disposition: attachment`.
  - Compensating `storage.delete()` + `feedback.attachment_orphan_cleanup` audit log remain intact.
  - When `resolveStorage()` throws in `staging` without `MEDIA_BUCKET`, Hono's `handleApiError` returns a safe `500 INTERNAL_ERROR` before any DB write or orphan object creation.

---

## 4. Task 3 — Email, SMS & Dev Firebase Adapter Fail-Closed Behavior

**Files modified:** `apps/api/src/adapters/email.ts`, `apps/api/src/adapters/sms.ts`, `apps/api/src/adapters/firebase-auth.ts`, `apps/api/src/adapters/index.ts`, `apps/api/src/index.ts`

- Extracted shared `resolveEmailAdapter(env)` used by both `createAdapters()` and `index.ts`'s `resolveEmailProvider()`:
  - When `EMAIL_PROVIDER === "resend"` and both `EMAIL_API_KEY` and `EMAIL_FROM` are non-empty after `.trim()`, returns a real **`ResendEmailProvider`** (fixing the prior `createAdapters()` bug that returned `UnconfiguredProductionEmailProvider`).
  - When `EMAIL_PROVIDER === "resend"` lacks `EMAIL_API_KEY` or `EMAIL_FROM` in `staging` or `production`, **throws** clearly (never silently substitutes `ConsoleEmailProvider`).
  - When `EMAIL_PROVIDER === "console"`, delegates to `new ConsoleEmailProvider(env.APP_ENV, env.NODE_ENV)`.
- Updated dev-only adapter constructors to throw `SECURITY BLOCK` in **`staging` as well as `production`**:
  - `ConsoleEmailProvider` (`apps/api/src/adapters/email.ts`)
  - `DevOtpSimulator` (`apps/api/src/adapters/sms.ts`)
  - `LocalDevFirebaseAuthAdapter` (`apps/api/src/adapters/firebase-auth.ts`)
- Local development (`development`/`test`) behavior is fully preserved.

---

## 5. Task 4 — Migration Tracking Table Security Hardening

**Files modified:** `packages/db/scripts/migrate.ts`
**Test added:** `packages/db/src/migrate-security.test.ts`

- Exported `MIGRATION_TRACKING_TABLE_SQL` and `MIGRATION_TRACKING_SECURITY_SQL` and guarded `main()` behind an `isMainModule` check so tests can execute the exact CLI SQL directly against PGlite.
- Immediately after `CREATE TABLE IF NOT EXISTS public.__ddr_schema_migrations`, `migrate.ts` now executes:
  - `ALTER TABLE public.__ddr_schema_migrations ENABLE ROW LEVEL SECURITY;`
  - Conditional `DO $$` block executing `REVOKE ALL ON TABLE public.__ddr_schema_migrations FROM anon;` and `FROM authenticated;` when those roles exist.
- **Idempotency:** Safe whether `public.__ddr_schema_migrations` is newly created or already existed with broad grants, and safe on bare PostgreSQL instances without Supabase roles.
- **Direct CLI access:** The migration owner / `DATABASE_DIRECT_URL` role retains full read/write access.
- **Rollback rationale:** No migration rollback file is needed — this DDL is idempotent access-control hardening executed outside `0000`–`0008` migration files (none of the already-applied migrations were edited). If a hypothetical rollback were ever needed, disabling RLS or re-granting `anon`/`authenticated` would weaken security and is not recommended.

---

## 6. Task 5 — Unused Supabase Environment Variables

**Files modified:** `.env.staging.example`, `apps/api/.dev.vars.example`, `packages/contracts/src/env.ts`

- Confirmed zero runtime imports or client instantiations for `SUPABASE_URL`, `SUPABASE_ANON_KEY`, or `SUPABASE_SERVICE_ROLE_KEY` anywhere in `apps/` or `packages/`.
- Commented out all three variables in `.env.staging.example` and `apps/api/.dev.vars.example` with explicit warnings not to configure `SUPABASE_SERVICE_ROLE_KEY` in Worker secrets.
- Kept optional fields in `ServerEnvSchema` (with a clear comment marking them reserved/unused by runtime) to preserve backward contract compatibility without breaking downstream consumers.
- Kept `DATABASE_URL` (pooled runtime port `6543`) and `DATABASE_DIRECT_URL` (direct CLI port `5432`). No Supabase REST client was introduced.

---

## 7. Task 6 — PostgreSQL Role & RLS Security Review (Design Analysis Only)

**Inspected:** `packages/db/src/client.ts`, `apps/api/src/services/database.ts`, `packages/db/migrations/0000`–`0008`, `apps/api/src/middleware/auth.ts`, `apps/api/src/middleware/error-handler.ts`, `apps/api/src/routes/feedback.ts`

### Current Architecture Reality
1. **Runtime Connection Pattern:** `createDb()` uses `drizzle-orm/node-postgres` (`pg.Pool`, `max: 5`, `idleTimeoutMillis: 10_000`, `connectionTimeoutMillis: 5_000`). `databaseService.resolve()` reads `bindings.HYPERDRIVE?.connectionString` first, then `env.DATABASE_URL`.
2. **RLS Coverage (`66/66` tables + `__ddr_schema_migrations`):**
   - `0002_phase4_rls_and_grants.sql` revokes `ALL` on tables/sequences/routines from `anon` and `authenticated`, granting published-only `SELECT` on public catalog tables.
   - `0003`–`0008` enable RLS on every table and revoke `ALL` from `anon`/`authenticated` on server-only tables (`otp_challenges`, `auth_sessions`, `mobile_number_change_requests`, `account_activation_credentials`, `email_otp_challenges`, `accountant_credentials`, `auth_activation_sessions`, `accountant_workstation_challenges`).
   - All `0003` helper functions use `SECURITY DEFINER` with fixed `SET search_path = public`.
3. **Why RLS Does NOT Enforce Hono API Request Isolation Today:**
   - `apps/api` does **not** issue `SET LOCAL ROLE authenticated` or `SET LOCAL request.jwt.claims`.
   - On Supabase, the default `postgres` connection role typically holds `rolbypassrls = true` (or owns the tables without `FORCE ROW LEVEL SECURITY`). Because table owners bypass RLS unless `FORCE ROW LEVEL SECURITY` is enabled, **all Hono API queries run with full table-owner privileges** if `DATABASE_URL` uses the default `postgres` user.
4. **Primary Enforcement Boundary Today:**
   - **Hono API routes:** Enforced by `createRequireAuth` (verifies SHA-256-hashed bearer token against live `auth_sessions`, re-resolves active role/status/assignments from DB — never trusts client headers or JWT `user_metadata`), `requireRoles(...)` (deny-by-default across strictly 5 roles), `canAccessCollege(...)`, and repository-level ownership/college filters.
   - **Supabase PostgREST Data API (`anon`/`authenticated`):** Protected by PostgreSQL RLS + explicit `REVOKE ALL` / least-privilege `GRANT SELECT`.
5. **Direct SQL Bypass Risks:**
   - A SQL injection bug, compromised `DATABASE_URL`, or accidental omission of a `WHERE` clause in a Hono repository could bypass RLS completely when connected as `postgres`/owner.
   - `public.prevent_mutation()` append-only triggers (`audit_logs`, ledger, `feedback_attachments`) still protect against `UPDATE`/`DELETE` even for owner roles, unless explicitly altered/dropped.
6. **Feasibility & Proposal: Restricted Runtime Database Role (NOT Implemented Here)**
   - **Recommended future hardening (Phase 8/10+ staging verification):** Create a dedicated `NOLOGIN`/least-privilege runtime role `ddr_api_runtime` (`NOBYPASSRLS`, `NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`, no DDL ownership):
     - Separate **migration role** (`DATABASE_DIRECT_URL` = owner) from **runtime role** (`DATABASE_URL` = `ddr_api_runtime`).
     - Grant `ddr_api_runtime` only DML (`SELECT`, `INSERT`, `UPDATE`, `DELETE` where allowed; `SELECT`/`INSERT` only on append-only audit/ledger tables — zero `UPDATE`/`DELETE` grant, zero `ALTER`/`DROP`/`TRUNCATE`, zero access to `public.__ddr_schema_migrations`).
     - Keep server-only auth tables accessible to `ddr_api_runtime` (with explicit policies or `SECURITY DEFINER` RPCs) while keeping `anon` and `authenticated` strictly revoked.
     - Note: moving to full **per-request RLS (`SET LOCAL ROLE authenticated` + `request.jwt.claims`)** would require wrapping every request in a DB transaction, keeping separate privileged connection paths for pre-auth login/activation/OTP flows, and verifying transaction-pooling (`6543`) compatibility — do **not** implement that redesign blindly before staging is live and benchmarked.
   - **Immediate verification step once staging DB exists:** Run `SELECT current_user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user;` via staging `DATABASE_URL` and confirm prepared-statement behavior on Supavisor port `6543`.

---

## 8. Task 7 — Wrangler Staging Configuration

**File modified:** `apps/api/wrangler.toml`

- `[env.staging]` and `[env.staging.vars]` preserved.
- Changed `OTP_PROVIDER` from `"dev_simulator"` to `"dlt_sms"` with comment noting Auth V2 uses Firebase Auth + Resend Email OTP while legacy SMS OTP remains unconfigured until Phase 9/11.
- Explicitly marked `CORS_ALLOWED_ORIGINS = "https://staging-web.example.invalid,https://staging-admin.example.invalid"` as a **NOT DEPLOYABLE PLACEHOLDER** to replace before remote deploy.
- Kept `[[env.staging.r2_buckets]]` (`binding = "MEDIA_BUCKET"`, `bucket_name = "ddr-media-staging"`) **commented out** until the real private bucket is provisioned, with a clear note that `resolveStorage()` fails closed without it.
- Documented optional/deferred `[[env.staging.hyperdrive]]` binding (current staging uses `DATABASE_URL` via `pg.Pool max: 5`).
- Listed all required staging secrets to set via `wrangler secret put <NAME> --env staging` and explicitly noted **not** to set `SUPABASE_SERVICE_ROLE_KEY`.

---

## 9. Task 8 — Verification Evidence & Remaining Blockers

### Local Verification Results (Zero External Services Contacted)

| Check | Command | Result |
|---|---|---|
| Workspace Typecheck | `pnpm -r typecheck` (`10/10` packages) | **PASS** |
| Non-API Package Tests | `design-tokens` (`5/5`), `utils` (`9/9`), `db` (`8/8` incl. `migrate-security.test.ts`), `admin` (`3/3`), `web` (`4/4`), `mobile` (`7/7`) | **PASS (`36/36`)** |
| Backend API Tests (Full Sequential Run) | `node --experimental-strip-types --test --test-concurrency=1 apps/api/src/*.test.ts` | `39/40` initially (caught stale `index.test.ts:159` fixture lacking `EMAIL_API_KEY`/`EMAIL_FROM` for `production` `resend`) |
| Updated `index.test.ts` Re-Run | `node --experimental-strip-types --test apps/api/src/index.test.ts` | **PASS (`10/10`)** — incl. new `500` fail-closed assertion for missing Resend credentials |
| Combined Monorepo Total | `36` non-API + `40` API (`20/20` suites) | **PASS (`76/76`)** |
| `@ddr/api` Build | `pnpm --filter @ddr/api build` (`tsc --noEmit`) | **PASS** |
| Wrangler `dev` Dry-Run | `npx wrangler deploy --dry-run` (temp outdir removed) | **PASS (`1688.92 KiB / gzip: 267.12 KiB`)** |
| Wrangler `staging` Dry-Run | `npx wrangler deploy --env staging --dry-run` (temp outdir removed) | **PASS (`1688.92 KiB / gzip: 267.12 KiB`, `OTP_PROVIDER: "dlt_sms"`)** |
| `@ddr/admin` Production Build | `pnpm --filter @ddr/admin build` | **PASS (`32/32` routes)** |
| `@ddr/web` Production Build | `pnpm --filter @ddr/web build` | **PASS (`23/23` routes)** |
| Diff & Secret Audit | `git diff --check`, artifact scan, secret regex scan | **PASS (`DIFF_CHECK_EXIT=0`, `BAD_NAMES=0`, `SECRET_HITS=0`)** |

### Remaining External Staging Blockers (Owner Action Required)
1. Provision isolated staging resources and set secrets via `wrangler secret put <NAME> --env staging` (`DATABASE_URL`, `FIREBASE_*`, `EMAIL_API_KEY`, `EMAIL_FROM`, `UPSTASH_REDIS_REST_*`, `RAZORPAY_*` test keys). Do **not** set `SUPABASE_SERVICE_ROLE_KEY`.
2. Provision private R2 bucket `ddr-media-staging` and uncomment `[[env.staging.r2_buckets]]` in `apps/api/wrangler.toml`.
3. Replace placeholder `CORS_ALLOWED_ORIGINS` with real staging web/admin domains.
4. Backup staging DB, run `DATABASE_DIRECT_URL=... pnpm --filter @ddr/db db:migrate` (which applies `0000`–`0008` and hardens `__ddr_schema_migrations`), verify live role attributes (`rolsuper`, `rolbypassrls`), and test port `6543` pooling.

### Git Status
- **Branch:** `main...origin/main` (base commit `f0fe48a`)
- **Commits / Pushes / Deploys Performed:** **NONE**
- **Note:** Existing pre-existing uncommitted work from Phase 6 Stages 11–17, security remediation, and Phase 7 preparation remains untouched alongside this task's files.
