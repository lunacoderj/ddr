# Phase 6 — Stage 10: Repository & Environment Inspection Report (Task 0)

- **Date:** 2026-12-27
- **Repository:** `C:\Users\user\Desktop\Projects\ddr-group-of-institutions`
- **Branch:** `main` (`## main...origin/main [ahead 1]`)
- **Stage 9 Commit Confirmed:** `fef2667` `feat: complete Phase 6 Stage 9 administration and audit`
- **Working Tree State Before Stage 10:** **Clean** (zero unexpected uncommitted changes)
- **Runtime Toolchain:** Node.js `v24.9.0`, pnpm `9.15.9`, 11 workspace projects (`apps/*`, `packages/*`)
- **Staging Boundary:** **LOCAL ONLY** — zero remote Supabase connections, zero Cloudflare deployments, zero live SMS/payment credentials, zero commits/pushes.

---

## 1. Existing Architecture Verification

- **Public Website (`apps/web`):** Next.js `15.5.31`, React `19`, TypeScript, Tailwind v4, Soft UI + Claymorphism (`22` routes including `/`, `/about`, `/colleges`, `/colleges/[slug]`, `/courses`, `/courses/[slug]`, `/faculty`, `/facilities`, `/notices`, `/events`, `/gallery`, `/admissions`, `/contact`, `/privacy`, `/terms`, `/fee-policy`, `/login`, `/portal/[role]`, `/api/enquiries`).
- **Super Admin Console (`apps/admin`):** Next.js `15.5.31`, React `19`, TypeScript, Tailwind v4, Soft UI (`33` routes; all `12/12` sidebar modules live).
- **Android Public App (`apps/mobile`):** Expo `~58.1.5`, Expo Router `~58.1.2`, React Native `0.89.1`, React `19.3.0`, TypeScript, Soft UI / Neumorphic (`src/app/` routes).
- **Backend API (`apps/api`):** Hono `^4.6.14`, Cloudflare Workers (`wrangler ^3.99.0`), TypeScript.
- **Database (`packages/db`):** Drizzle ORM + `pg.Pool` (Hyperdrive-ready) + embedded `@electric-sql/pglite@0.6.4` for offline verification.
- **Shared Packages:** `@ddr/contracts`, `@ddr/api-client`, `@ddr/db`, `@ddr/design-tokens`, `@ddr/utils`, `@ddr/config`.
- **Role Model:** Exactly **5** roles (`super_admin`, `principal`, `faculty`, `student`, `accountant`).
- **Colleges:** Single centralized PostgreSQL database for all 3 verified colleges (`paramedical`, `nursing`, `physiotherapy`).

---

## 2. Environment Variable Inventory (Names Only — Zero Values Printed)

- **`.env.example` / `.env.production.example` / `.env.test.example`:** `APP_ENV`, `NODE_ENV`, `APP_VERSION`, `API_BASE_URL`, `CORS_ALLOWED_ORIGINS`, `DATABASE_URL`, `DATABASE_DIRECT_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `STORAGE_PROVIDER`, `LOCAL_STORAGE_DIR`, `R2_BUCKET_NAME`, `R2_PUBLIC_BASE_URL`, `CACHE_PROVIDER`, `RATE_LIMIT_PROVIDER`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `OTP_PROVIDER`, `DEV_OTP_TTL_SECONDS`, `DEV_OTP_LOG_CODE`, `DLT_SMS_*`, `EMAIL_*`, `PAYMENT_PROVIDER`, `RAZORPAY_*`, `SESSION_SECRET`, `FCM_SERVICE_ACCOUNT_JSON`, `SENTRY_DSN`.
- **`apps/api/.dev.vars.example`:** Backend-only Worker secrets (`DATABASE_URL`, `SUPABASE_*`, adapters).
- **`apps/admin/.env.example`:** Public-only `NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_PUBLIC_WEB_URL`.
- **`apps/mobile/.env.example`:** Public-only `EXPO_PUBLIC_APP_ENV`, `EXPO_PUBLIC_API_BASE_URL`, `EXPO_PUBLIC_API_TIMEOUT_MS`.
- **Frontend secret-leak scan:** **`0`** matches for `SERVICE_ROLE`, `DATABASE_URL`, `RAZORPAY_KEY_SECRET`, `SESSION_SECRET`, or `UPSTASH_REDIS_REST_TOKEN` inside `apps/web`, `apps/admin`, or `apps/mobile`.

---

## 3. Migrations & Database Schema Inventory

1. `0000_phase4_initial_schema.sql`
2. `0001_phase4_triggers_and_views.sql`
3. `0002_phase4_rls_and_grants.sql`
4. `0003_phase5_auth_sessions_and_rls.sql`
5. `0004_phase6_imports_and_policies.sql`
6. `0005_phase6_fee_attendance_config.sql`
- Rollbacks present: `rollback/0000_phase4_rollback.sql`, `rollback/0004_phase6_rollback.sql`, `rollback/0005_phase6_rollback.sql`.
- Current schema count verified from `schema.test.ts`: **57 public tables, 21 enums, 57/57 RLS-enabled**.

---

## 4. Existing Test Coverage Baseline

From Stage 9 (`TEST_STATUS.md` + `git-stage9-commit-audit-report.md`):
- **`67/67` tests passing** (`design-tokens` 5, `utils` 9, `db` 7, `admin` 3, `web` 4, `mobile` 7, `api` 32).
- Known Windows environment caveat: running all `@ddr/api` PGlite files concurrently can trigger Node.js `Fatal process out of memory: Zone` on 8GB RAM laptops (`--test-concurrency=1` passes cleanly).

---

## 5. Known Issues & Integration Gaps Discovered During Task 0

| # | Area | Finding | Severity | Action Planned in Stage 10 |
| --- | --- | --- | --- | --- |
| 1 | **`apps/web` auth session re-validation** | `apps/web/src/lib/auth-context.tsx` restores `{ accessToken, refreshToken, user }` from `window.sessionStorage` on mount **without calling `GET /api/v1/auth/me`** (unlike `apps/admin`). A revoked/suspended/role-changed session appears logged in on `/portal/[role]` until manual logout. | **HIGH (Integration/Security)** | **Fix in Task 8** — mirror `apps/admin` live `/auth/me` verification + single atomic refresh rotation fallback + clear stale session on failure. |
| 2 | **Web token storage (`sessionStorage` vs `HttpOnly` cookies)** | Both `apps/web` and `apps/admin` store tokens in `window.sessionStorage` (better than `localStorage`, but still XSS-readable). Cross-origin `HttpOnly; Secure; SameSite` cookies require coordinated Workers/Pages domain + CSRF architecture. | **MEDIUM (Deferred hardening)** | Document trade-off & staging migration path accurately; do not break local cross-origin Bearer auth without coordinated cookie/CSRF backend redesign. |
| 3 | **Mobile token storage** | `apps/mobile/src/hooks/use-auth.tsx` keeps tokens in memory only; `expo-secure-store` is **not installed** in `apps/mobile/package.json`. | **MEDIUM (Deferred before prod APK)** | Document clearly in final report; keep in-memory (no insecure `AsyncStorage` fallback). |
| 4 | **Role-specific dashboards (`principal`, `faculty`, `student`, `accountant`)** | Web `/portal/[role]` and Mobile `/portal/[role]` are authenticated **portal shells** (no attendance recording UI, payment collection UI, or full student/faculty/principal/accountant dashboards yet). | **INFO (Expected scope)** | Classify accurately in Task 4 coverage table; do not invent fake features. |
| 5 | **OTP account-enumeration nuance** | `POST /api/v1/auth/otp/request` returns `401` on missing/mismatched phone vs `403` on inactive account. | **LOW (Security hardening note)** | Document explicitly in security findings (preserving existing test expectations). |
| 6 | **Next.js `next start` `app-paths-manifest.json`** | Both `apps/web/.next/server/app-paths-manifest.json` and `apps/admin/.next/server/app-paths-manifest.json` exist on disk (`True`). Previous `task-2283` timed out only because 5s wait was too short for `pnpm.cmd` startup. | **VERIFY** | Re-test `next start` directly with proper readiness wait in Task 8/9! |
| 7 | **`@ddr/api` parallel PGlite OOM** | Windows Node.js can hit V8 `Fatal process out of memory: Zone` when all `@ddr/api` PGlite files run in parallel. | **LOW (Test harness)** | Document + verify sequential execution cleanly (`--test-concurrency=1`). |
| 8 | **Stage 10 cross-role integration test matrix** | Need dedicated Stage 10 integration test validating `X-Role` header spoofing, manipulated body role/collegeId, wrong-college accountant isolation, revoked/expired/invalid tokens, refresh token reuse rejection, and all connected workflows A–H together. | **TASK 2/3** | Add `apps/api/src/phase6-stage10-integration.test.ts`! |

---

## 6. Stage 10 Implementation Plan

1. **Task 1–3:** Verify full authentication, 5-role RBAC matrix, spoofing defenses, and connected Workflows A–H end-to-end via a new Stage 10 PGlite integration test (`apps/api/src/phase6-stage10-integration.test.ts`).
2. **Task 4–5:** Audit all role portal shells, public website routes, and Android app routes (export + typecheck + tests).
3. **Task 6–7:** Inspect DB migrations (`0000`–`0005`), `SECURITY DEFINER` `search_path`, `EXECUTE` revocations, RLS coverage, pagination/N+1 queries, rate limiting, and Worker bundle limits.
4. **Task 8:** Fix the verified `apps/web/src/lib/auth-context.tsx` stale-session bug + re-verify `next start` behavior empirically (fixing only if a real root cause reproduces).
5. **Task 9:** Run full local validation suite (frozen install, `10/10` typecheck, sequential `@ddr/api` tests + all package tests, `admin`/`web`/`api` builds, Wrangler dry-run, Android export, live Chromium CDP responsive checks on `apps/web` & `apps/admin`).
6. **Task 10:** Write `docs/phase-6-stage-10-final-integration-report.md`, update `PROJECT_MEMORY/*`, verify zero secrets/artifacts, report `git status`, and **STOP** without committing or pushing.
