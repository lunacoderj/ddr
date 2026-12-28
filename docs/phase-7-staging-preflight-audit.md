# Phase 7 — Staging Configuration Preflight Audit

**Date:** 2026-12-28
**Repository:** `C:\Users\user\Desktop\Projects\ddr-group-of-institutions`
**Audit Type:** Read-only static configuration & runtime boundary preflight audit (zero external connections, zero secrets requested or printed, zero deploys, zero commits/pushes).

---

## Summary Table

| # | Preflight Check | Verdict | Key Finding |
|---|---|---|---|
| 1 | Wrangler staging environment variables & bindings | **FAIL** | Placeholder `CORS_ALLOWED_ORIGINS`, commented-out `[[env.staging.r2_buckets]]`, no `[[env.staging.hyperdrive]]`, `APP_ENV="staging"` bypasses `isProd` fail-closed checks in `ServerEnvSchema`, and `OTP_PROVIDER="dev_simulator"` enabled in `[env.staging.vars]` |
| 2 | PostgreSQL connection role & RLS enforcement | **BLOCKED** | Hono connects via `DATABASE_URL` / `HYPERDRIVE` (`pg.Pool max: 5`) without `SET LOCAL ROLE authenticated` or JWT claims; RLS protects Supabase Data API (`anon`/`authenticated`) while app RBAC enforces API isolation. Live staging DB role (`rolsuper` / `rolbypassrls`) cannot be verified without staging connection |
| 3 | R2 staging binding & private attachment access | **FAIL** | `[[env.staging.r2_buckets]]` (`MEDIA_BUCKET`) is commented out in `wrangler.toml`, AND `resolveStorage()` in `apps/api/src/index.ts:110` silently falls back to ephemeral in-memory `sharedLocalStorage` instead of failing closed like `createAdapters()`. Access control headers/magic-bytes/ownership checks **PASS** |
| 4 | Whether `SUPABASE_SERVICE_ROLE_KEY` is required | **PASS** | **NOT required.** Zero runtime references across `apps/api`, `packages/db`, or `packages/contracts`; backend uses direct `pg` (`DATABASE_URL` / `HYPERDRIVE`) + Firebase Auth. Do **not** store this secret in Worker staging/prod |
| 5 | Migration backup, application & rollback procedure | **PASS** *(live apply **BLOCKED**)* | `packages/db/scripts/migrate.ts` runs transactional per-file `0000`–`0008` via `DATABASE_DIRECT_URL` with `__ddr_schema_migrations` tracking; standalone rollbacks `0008`→`0000` verified locally on PGlite. Note: `__ddr_schema_migrations` lacks `ENABLE ROW LEVEL SECURITY` / `REVOKE ALL` |

---

## 1. Wrangler Staging Environment Variables & Bindings — **FAIL**

**Inspected:** `apps/api/wrangler.toml`, `apps/api/src/config/env.ts`, `packages/contracts/src/env.ts`, `.env.staging.example`, `apps/api/src/index.ts`

### Issues Blocking Staging Deploy
1. **Placeholder CORS origins (`apps/api/wrangler.toml:38`):**
   - `CORS_ALLOWED_ORIGINS = "https://staging-web.example.invalid,https://staging-admin.example.invalid"` must be replaced with the exact staging web/admin origins before deploy.
2. **Commented R2 binding (`apps/api/wrangler.toml:40–43`):**
   - `[[env.staging.r2_buckets]]` (`binding = "MEDIA_BUCKET"`, `bucket_name = "ddr-media-staging"`) is commented out, leaving `bindings.MEDIA_BUCKET === undefined` even though `STORAGE_PROVIDER = "r2"`.
3. **No staging `isProd`-style fail-closed guard (`packages/contracts/src/env.ts:89`):**
   - `ServerEnvSchema` checks `const isProd = env.APP_ENV === "production" || env.NODE_ENV === "production"`. When `APP_ENV = "staging"`, missing `EMAIL_API_KEY`, `R2`, or `OTP_PROVIDER = "dev_simulator"` are **not** rejected at validation time.
   - `resolveEmailProvider()` (`apps/api/src/index.ts:89–100`) silently falls back to `ConsoleEmailProvider` if `EMAIL_API_KEY` or `EMAIL_FROM` is unset in staging.
4. **Legacy `OTP_PROVIDER = "dev_simulator"` in `[env.staging.vars]` (`apps/api/wrangler.toml:35`):**
   - Keep `dev_simulator` disabled or clearly isolated before external staging testers use legacy routes (Auth V2 uses Firebase + Resend Email OTP).
5. **No `[[env.staging.hyperdrive]]` binding declared:**
   - Runtime falls back to `env.DATABASE_URL` (`pg.Pool max: 5`, new pool created and closed per request via `withRepos()`). Acceptable for low-volume staging, though Hyperdrive is recommended before production load.

### Required Before Staging Deploy
- Create `ddr-media-staging` R2 bucket and uncomment `[[env.staging.r2_buckets]]`.
- Replace placeholder `CORS_ALLOWED_ORIGINS`.
- Populate secrets via `wrangler secret put <NAME> --env staging` (never in `wrangler.toml`).
- Make `resolveStorage()` and `resolveEmailProvider()` fail closed in `staging` when configured providers lack their bindings/keys.

---

## 2. PostgreSQL Connection Role & RLS Enforcement — **BLOCKED**

**Inspected:** `packages/db/src/client.ts`, `apps/api/src/services/database.ts`, `packages/db/migrations/0000`–`0008`

### Verified Local Facts
- `createDb()` uses `drizzle-orm/node-postgres` + `pg.Pool` (`max: 5`, `idleTimeoutMillis: 10_000`, `connectionTimeoutMillis: 5_000`).
- `databaseService.resolve()` reads `bindings.HYPERDRIVE?.connectionString` first, then `env.DATABASE_URL`.
- All `66/66` public tables have `ENABLE ROW LEVEL SECURITY` in migrations `0000`–`0008`.
- Server-only credential/session tables (`otp_challenges`, `account_activation_credentials`, `email_otp_challenges`, `accountant_credentials`, `auth_activation_sessions`, `accountant_workstation_challenges`) revoke ALL privileges from `anon` and `authenticated`.

### Critical Architecture Note
- `apps/api` does **not** issue `SET LOCAL ROLE authenticated` or `SET LOCAL request.jwt.claims` on queries.
- Therefore, the Worker runtime connection role must be able to read/write server-only tables directly, and **API-layer RBAC / ownership / college-scope checks** are the primary enforcement boundary for Hono routes.
- PostgreSQL RLS protects against **Supabase PostgREST Data API (`anon` / `authenticated`)** access and accidental direct client queries.

### Why `BLOCKED`
- Cannot verify the live staging Supabase connection role (`rolsuper`, `rolbypassrls`, `sslmode=require`, pooler port `6543` compatibility with `pg.Pool` prepared statements) until the staging database is provisioned and connected.

---

## 3. R2 Staging Binding & Private Attachment Access — **FAIL**

**Inspected:** `apps/api/wrangler.toml`, `apps/api/src/index.ts`, `apps/api/src/adapters/index.ts`, `apps/api/src/adapters/storage.ts`, `apps/api/src/routes/feedback.ts`

### What Passed
- `R2StorageProvider` (`apps/api/src/adapters/storage.ts`) wraps `R2Bucket.put()`, `.get()`, and `.delete()` with **no public URL exposure** (`R2_PUBLIC_BASE_URL` is unused for attachments).
- `feedback.ts` verifies ticket ownership / `super_admin` **before** `storage.put()`, validates MIME + magic bytes, limits size (`1..5 MB`), sanitizes filenames, serves downloads strictly via authenticated `GET /api/v1/feedback/attachments/:attachmentId` with `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, and `Content-Disposition: attachment`, and performs compensating `storage.delete()` + audit logging on DB failure.
- `trg_feedback_attachments_append_only` prevents `UPDATE`/`DELETE` on attachment metadata.

### Failure Found
- `apps/api/wrangler.toml:40–43`: `[[env.staging.r2_buckets]]` is commented out.
- `apps/api/src/index.ts:110–113`:
  ```ts
  if (env.STORAGE_PROVIDER === "r2" && bindings.MEDIA_BUCKET) {
    return new R2StorageProvider(bindings.MEDIA_BUCKET);
  }
  return sharedLocalStorage; // <-- silent fallback to ephemeral isolate RAM!
  ```
- Unlike `createAdapters()` (`apps/api/src/adapters/index.ts:34–35`), which **throws** when `STORAGE_PROVIDER === "r2"` and `bindings.MEDIA_BUCKET` is missing, `resolveStorage()` silently falls back to ephemeral in-memory `sharedLocalStorage`. In multi-isolate staging/production, forgetting the binding would silently lose uploaded attachments.

---

## 4. Is `SUPABASE_SERVICE_ROLE_KEY` Actually Required? — **PASS (Not Required)**

**Searched:** `apps/api/src/**`, `packages/db/src/**`, `packages/contracts/src/**`

### Evidence
- `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, and `SUPABASE_URL` appear **only** in:
  - `packages/contracts/src/env.ts:56–58` (optional Zod schema fields)
  - `.env.staging.example`, `apps/api/.dev.vars.example` (template placeholders)
- **Zero** runtime imports, client instantiations, or references exist anywhere in `apps/api`, `packages/db`, `apps/web`, `apps/admin`, or `apps/mobile`.
- The platform connects directly to PostgreSQL via `drizzle-orm/node-postgres` (`DATABASE_URL` / `HYPERDRIVE`), authenticates users via **Firebase Auth** (`FIREBASE_*`) + PostgreSQL `auth_sessions` + `PBKDF2-SHA256`, and stores attachments in **Cloudflare R2** (`MEDIA_BUCKET`).

### Recommendation
- **Do NOT set `SUPABASE_SERVICE_ROLE_KEY` in Cloudflare Worker staging/production secrets.** Omit unused Supabase REST keys from runtime environments to minimize secret surface area. Only `DATABASE_URL` (pooled runtime) and `DATABASE_DIRECT_URL` (offline migration CLI) are required from Supabase.

---

## 5. Migration Backup, Application & Rollback Procedure — **PASS** *(Live Apply **BLOCKED**)*

**Inspected:** `packages/db/package.json`, `packages/db/scripts/migrate.ts`, `packages/db/migrations/0000`–`0008`, `packages/db/migrations/rollback/0000`–`0008`

### What Passed
- `packages/db/scripts/migrate.ts` requires `DATABASE_DIRECT_URL` (port `5432`, fails closed if unset), tracks applied files in `public.__ddr_schema_migrations`, sorts ascending (`0000`–`0008`), splits on `--> statement-breakpoint`, and wraps each file in an atomic `BEGIN` / `COMMIT` / `ROLLBACK` transaction.
- `0006_phase6_firebase_auth_and_credentials.sql` includes an explicit `DO $$` pre-check blocking legacy duplicate `lower(email)` values with a clear error message.
- Standalone reverse rollback chain (`0008` → `0007` → `0006` → `0005` → `0004` → `0000`) is verified locally on PGlite (`66` tables, `24` enums, `66/66` RLS-enabled).
- Backup procedure documented in `docs/phase-7-staging-integration-report.md` Section 5 (`pg_dump --format=custom --no-owner` before running `db:migrate`).

### Minor Hardening Note
- `packages/db/scripts/migrate.ts:24–29` creates `public.__ddr_schema_migrations` **without** `ENABLE ROW LEVEL SECURITY` or `REVOKE ALL FROM anon, authenticated`. On Supabase, revoke Data API access or enable RLS on `__ddr_schema_migrations` so migration filenames are not readable via PostgREST `anon`.
- Live staging backup/migration execution remains **BLOCKED** pending Supabase staging `DATABASE_DIRECT_URL`.

---

## Next Actions Recommended Before Running Live Staging
1. Fix `resolveStorage()` in `apps/api/src/index.ts` to throw when `STORAGE_PROVIDER === "r2"` and `bindings.MEDIA_BUCKET` is missing (and `resolveEmailProvider()` to throw when `EMAIL_PROVIDER === "resend"` lacks key/from in `staging`).
2. Add `ALTER TABLE public.__ddr_schema_migrations ENABLE ROW LEVEL SECURITY; REVOKE ALL ...` in `packages/db/scripts/migrate.ts`.
3. Remove unused `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, and `SUPABASE_URL` from `.env.staging.example` (or mark explicitly unused/reserved).
4. Uncomment `[[env.staging.r2_buckets]]` and replace placeholder `CORS_ALLOWED_ORIGINS` once staging resources exist.

*Read-only preflight audit complete — no source files modified, no tests re-run, no external services contacted, no deploy/commit/push performed.*
