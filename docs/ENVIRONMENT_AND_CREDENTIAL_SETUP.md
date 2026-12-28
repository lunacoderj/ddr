# DDR Group of Institutions — Environment Variables & Credential Setup Inventory

**Date:** 2026-12-28
**Derived Directly From:** `packages/contracts/src/env.ts`, `apps/api/src/index.ts`, `apps/api/wrangler.toml`, `apps/api/src/services/database.ts`, `apps/api/src/adapters/*`, `packages/db/scripts/{migrate,seed}.ts`, `apps/admin/src/lib/admin-auth-context.tsx`, `apps/web/src/lib/auth-context.tsx`, `apps/web/src/app/api/enquiries/route.ts`, and `apps/mobile/src/lib/config.ts`.

> **ZERO real credential values appear anywhere in this document.** All examples use placeholders only.

---

## 1. Architecture Verification (No Render / Railway / Docker / Express)

| Layer | Application | Runtime / Hosting Target | Communicates With | Separate Hosting From API Worker? |
|---|---|---|---|---|
| **Backend API** | `apps/api` (`@ddr/api`) | **Hono + Cloudflare Workers** (`main = "src/index.ts"`, `ddr-group-api` / `ddr-group-api-staging`) | Supabase PostgreSQL (`pg` / Hyperdrive), Firebase Admin REST, Resend REST, Cloudflare R2, Upstash Redis REST, Razorpay REST | This **is** the API Worker |
| **Database** | `packages/db` (`@ddr/db`) | **Supabase PostgreSQL** + Drizzle ORM (`0000`–`0008`, 66 tables, 24 enums, 66/66 RLS) | Accessed directly via `DATABASE_URL` (runtime) & `DATABASE_DIRECT_URL` (CLI migrations/seed) | Managed database |
| **Public Website & Portals** | `apps/web` (`@ddr/web`) | **Next.js 15 App Router** (Cloudflare Pages / OpenNext / Vercel) | Calls Hono API via `NEXT_PUBLIC_API_BASE_URL` (and optional server-side `DDR_API_BASE_URL` in `/api/enquiries`) | **YES** — separate frontend deployment from `apps/api` |
| **Super Admin Console** | `apps/admin` (`@ddr/admin`) | **Next.js 15 App Router** (Cloudflare Pages / OpenNext / Vercel) | Calls Hono API via `NEXT_PUBLIC_API_BASE_URL`; links back to public web via `NEXT_PUBLIC_PUBLIC_WEB_URL` | **YES** — separate frontend deployment from `apps/api` |
| **Android Mobile App** | `apps/mobile` (`@ddr/mobile`) | **React Native + Expo** (Expo Go / EAS Build) | Calls Hono API via `EXPO_PUBLIC_API_BASE_URL` | **YES** — mobile binary / Expo |

**Confirmed:** No Render, Railway, Docker, or Express server is used or required anywhere in the approved architecture.

---

## 2. Complete Code-Derived Credential Placement Matrix

| Variable | Service | Used By (Exact Source) | Local File | Cloudflare Secret or Variable | Sensitive? | Required When |
|---|---|---|---|---|---|---|
| `APP_ENV` | Runtime | `packages/contracts/src/env.ts` | `apps/api/.dev.vars` | **Variable** (`wrangler.toml` `[vars]` / `[env.staging.vars]`) | Public | Always (`development` / `staging` / `production`) |
| `NODE_ENV` | Runtime | `packages/contracts/src/env.ts`, `apps/web/src/app/api/enquiries/route.ts` | Auto-set by Node/Next | Variable (optional) | Public | Auto-set |
| `APP_VERSION` | Runtime | `packages/contracts/src/env.ts` | `apps/api/.dev.vars` | **Variable** (`wrangler.toml`) | Public | Always (defaults to `0.1.0`) |
| `CORS_ALLOWED_ORIGINS` | Cloudflare / API | `apps/api/src/index.ts` | `apps/api/.dev.vars` | **Variable** (`wrangler.toml` — replace placeholder before staging deploy!) | Public | Always (comma-separated exact origins) |
| `DATABASE_URL` | Supabase PostgreSQL | `apps/api/src/services/database.ts` (`pg.Pool max: 5`) | `apps/api/.dev.vars` | **Encrypted Secret** (`wrangler secret put`) or Hyperdrive binding | **YES (Secret)** | Live API persistence (port `6543` pooled); blank locally returns honest `503` |
| `DATABASE_DIRECT_URL` | Supabase PostgreSQL | `packages/db/scripts/migrate.ts`, `seed.ts` | Shell env only *(never Worker runtime!)* | **NEVER in Cloudflare Worker** (offline CLI only) | **YES (Secret)** | Running `db:migrate` / `db:seed` (port `5432` direct) |
| `HYPERDRIVE` *(binding)* | Cloudflare | `apps/api/src/services/database.ts` | Not used locally | **Wrangler Binding** `[[env.staging.hyperdrive]]` | Binding | Optional / deferred optimization |
| `STORAGE_PROVIDER` | Storage | `packages/contracts/src/env.ts`, `apps/api/src/adapters/index.ts` | `apps/api/.dev.vars` | **Variable** (`r2` in staging/prod; `local` in dev only) | Public | Always |
| `LOCAL_STORAGE_DIR` | Storage (Dev) | `packages/contracts/src/env.ts` | `apps/api/.dev.vars` | Not used in staging/prod | Public | Local dev only (defaults to `.local-storage`) |
| `MEDIA_BUCKET` *(binding)* | Cloudflare R2 | `apps/api/src/adapters/index.ts` (`R2StorageProvider`) | Not used locally | **Wrangler Binding** `[[env.staging.r2_buckets]]` | Binding | **Mandatory** when `STORAGE_PROVIDER=r2` (fails closed if missing!) |
| `R2_BUCKET_NAME` | Cloudflare R2 | `packages/contracts/src/env.ts` | `.env.staging.example` | Variable (informational; binding is `MEDIA_BUCKET`) | Public | Optional metadata |
| `R2_PUBLIC_BASE_URL` | Cloudflare R2 | `packages/contracts/src/env.ts` | Unused for private attachments | Unused for feedback attachments | Public | **Do NOT enable for feedback attachments** (strictly private!) |
| `CACHE_PROVIDER` | Upstash / Cache | `packages/contracts/src/env.ts` | `apps/api/.dev.vars` | **Variable** (`upstash` in staging/prod; `memory` in dev only) | Public | Always |
| `RATE_LIMIT_PROVIDER` | Upstash / Rate Limit | `packages/contracts/src/env.ts`, `apps/api/src/index.ts` | `apps/api/.dev.vars` | **Variable** (`upstash` in staging/prod; `memory` in dev only) | Public | Always |
| `UPSTASH_REDIS_REST_URL` | Upstash Redis | `apps/api/src/adapters/rate-limit.ts`, `cache.ts` | `apps/api/.dev.vars` | **Encrypted Secret** (`wrangler secret put`) | **YES (Secret)** | Mandatory when `CACHE_PROVIDER=upstash` or `RATE_LIMIT_PROVIDER=upstash` |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis | `apps/api/src/adapters/rate-limit.ts`, `cache.ts` | `apps/api/.dev.vars` | **Encrypted Secret** (`wrangler secret put`) | **YES (Secret)** | Mandatory when `CACHE_PROVIDER=upstash` or `RATE_LIMIT_PROVIDER=upstash` |
| `OTP_PROVIDER` | Legacy SMS OTP | `packages/contracts/src/env.ts`, `apps/api/src/routes/auth.ts` | `apps/api/.dev.vars` | **Variable** (`dlt_sms` in staging/prod — legacy SMS disabled `503`!) | Public | Always (`dev_simulator` blocked in staging/prod) |
| `DEV_OTP_TTL_SECONDS` | Legacy SMS OTP (Dev) | `apps/api/src/routes/auth.ts` | `apps/api/.dev.vars` | Not used in staging/prod | Public | Local dev only (default `300`) |
| `DEV_OTP_LOG_CODE` | Legacy SMS OTP (Dev) | `apps/api/src/adapters/sms.ts` | `apps/api/.dev.vars` | Not used in staging/prod | Public | Local dev only (`false` recommended) |
| `EMAIL_PROVIDER` | Email | `packages/contracts/src/env.ts`, `apps/api/src/adapters/index.ts` | `apps/api/.dev.vars` | **Variable** (`resend` in staging/prod; `console` in dev only) | Public | Always |
| `EMAIL_API_KEY` | Resend | `apps/api/src/adapters/email.ts` | `apps/api/.dev.vars` | **Encrypted Secret** (`wrangler secret put`) | **YES (Secret)** | Mandatory when `EMAIL_PROVIDER=resend` in staging/prod |
| `EMAIL_FROM` | Resend | `apps/api/src/adapters/email.ts` | `apps/api/.dev.vars` | **Encrypted Secret** or Variable | Config | Mandatory when `EMAIL_PROVIDER=resend` in staging/prod (verified sender) |
| `FIREBASE_WEB_API_KEY` | Firebase Auth | `apps/api/src/index.ts`, `adapters/firebase-auth.ts` | `apps/api/.dev.vars` | **Encrypted Secret** (`wrangler secret put`) | **Server-side key** | Staging/prod live Auth V2 (blank locally uses `LocalDevFirebaseAuthAdapter`) |
| `FIREBASE_PROJECT_ID` | Firebase Auth Admin | `apps/api/src/index.ts`, `adapters/firebase-auth.ts` | `apps/api/.dev.vars` | **Encrypted Secret** (`wrangler secret put`) | Config | Staging/prod privileged `createUser` / `updatePassword` / `deleteUser` |
| `FIREBASE_CLIENT_EMAIL` | Firebase Auth Admin | `apps/api/src/index.ts`, `adapters/firebase-auth.ts` | `apps/api/.dev.vars` | **Encrypted Secret** (`wrangler secret put`) | **YES (Secret)** | Staging/prod privileged Identity Toolkit Admin REST |
| `FIREBASE_PRIVATE_KEY` | Firebase Auth Admin | `apps/api/src/index.ts`, `adapters/firebase-auth.ts` | `apps/api/.dev.vars` | **Encrypted Secret** (`wrangler secret put`) | **YES (CRITICAL Secret)** | Staging/prod RS256 OAuth2 JWT signing — **NEVER expose to browser/mobile!** |
| `PAYMENT_PROVIDER` | Razorpay | `packages/contracts/src/env.ts`, `adapters/payment.ts` | `apps/api/.dev.vars` | **Variable** (`unconfigured` / `razorpay_test` in staging / `razorpay_live` in prod) | Public | Always (`razorpay_test` blocked in prod!) |
| `RAZORPAY_KEY_ID` | Razorpay | `apps/api/src/adapters/payment.ts` | `apps/api/.dev.vars` | **Encrypted Secret** (`wrangler secret put`) | **YES (Secret)** | Deferred to Phase 8 (`rzp_test_*` in staging, `rzp_live_*` in prod) |
| `RAZORPAY_KEY_SECRET` | Razorpay | `apps/api/src/adapters/payment.ts` | `apps/api/.dev.vars` | **Encrypted Secret** (`wrangler secret put`) | **YES (CRITICAL Secret)** | Deferred to Phase 8 |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay | `apps/api/src/adapters/payment.ts` | `apps/api/.dev.vars` | **Encrypted Secret** (`wrangler secret put`) | **YES (CRITICAL Secret)** | Deferred to Phase 8 (mandatory in `razorpay_live`) |
| `NEXT_PUBLIC_API_BASE_URL` | Frontend / Admin | `apps/web/src/lib/auth-context.tsx`, `apps/admin/src/lib/admin-auth-context.tsx` | `apps/web/.env.local`, `apps/admin/.env.local` | Frontend Host Env (Public) | **Public (no secrets!)** | Connecting Web/Admin UI to Hono API |
| `NEXT_PUBLIC_PUBLIC_WEB_URL` | Admin | `apps/admin/src/lib/admin-auth-context.tsx` | `apps/admin/.env.local` | Frontend Host Env (Public) | **Public (no secrets!)** | Return-to-public-website link in Admin console |
| `DDR_API_BASE_URL` | Web Server Route | `apps/web/src/app/api/enquiries/route.ts` | `apps/web/.env.local` (optional) | Frontend Host Env (Server-only) | Internal URL | Optional override for Next.js `/api/enquiries` proxy |
| `EXPO_PUBLIC_APP_ENV` | Mobile | `apps/mobile/src/lib/config.ts` | `apps/mobile/.env.local` | EAS Env (Public) | **Public (no secrets!)** | Optional (defaults to `development`) |
| `EXPO_PUBLIC_API_BASE_URL` | Mobile | `apps/mobile/src/lib/config.ts` | `apps/mobile/.env.local` | EAS Env (Public) | **Public (no secrets!)** | Connecting Android app to Hono API |
| `EXPO_PUBLIC_API_TIMEOUT_MS` | Mobile | `apps/mobile/src/lib/config.ts` | `apps/mobile/.env.local` | EAS Env (Public) | **Public (no secrets!)** | Optional (default `8000`, range `1000–30000`) |

---

## 3. Unused / Deferred / Legacy Variables (DO NOT Configure)

| Variable | Status | Explanation |
|---|---|---|
| `SUPABASE_URL` | **UNUSED BY RUNTIME** | Zero imports across `apps/` and `packages/`. Kept commented in templates for historical reference only. |
| `SUPABASE_ANON_KEY` | **UNUSED BY RUNTIME** | Zero imports across `apps/` and `packages/`. |
| `SUPABASE_SERVICE_ROLE_KEY` | **UNUSED BY RUNTIME — DO NOT SET** | Zero imports across `apps/` and `packages/`. Omitting it reduces Worker blast radius. |
| `SESSION_SECRET` | **RESERVED / UNUSED** | Present in `ServerEnvSchema` only; sessions currently use random 256-bit opaque tokens stored as SHA-256 hashes in PostgreSQL `auth_sessions`. |
| `DLT_SMS_*` / `FCM_SERVICE_ACCOUNT_JSON` / `SENTRY_DSN` | **DEFERRED** | Listed in legacy `.env.production.example` template only; not read by current runtime code. |
| Firebase Web SDK (`NEXT_PUBLIC_FIREBASE_*`) | **NOT USED** | Authentication goes exclusively through the Hono backend (`apps/api`) REST adapter — no client-side Firebase SDK is installed or needed. |
| Encryption / Cookie signing keys | **NOT YET USED** | `HttpOnly` cookie migration is deferred until shared `eTLD+1` staging domains exist (`M-5`). |

---

## 4. Quick Classification Summary

- **Needed for Offline Local Tests (`78/78` PASS):** **NONE** (PGlite + local dev adapters run 100% credential-free!).
- **Needed for Local Live-Service Testing (Optional):** `DATABASE_URL` + `DATABASE_DIRECT_URL` (Supabase Free), `FIREBASE_*` (Firebase Auth Free), `EMAIL_API_KEY` + `EMAIL_FROM` (Resend Free), `UPSTASH_REDIS_REST_*` (Upstash Free).
- **Deferred to Phase 8:** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (Test Mode first).
- **Never Exposed to Browser/Mobile (`NEXT_PUBLIC_*` / `EXPO_PUBLIC_*`):** `DATABASE_URL`, `DATABASE_DIRECT_URL`, `FIREBASE_PRIVATE_KEY`, `FIREBASE_CLIENT_EMAIL`, `EMAIL_API_KEY`, `UPSTASH_REDIS_REST_TOKEN`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`.
