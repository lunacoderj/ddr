# Architecture

## Overview
A pnpm + Turborepo TypeScript monorepo serving DDR Group of Institutions (Paramedical, Nursing, Physiotherapy) across web, admin portals, Android mobile, and a Cloudflare Workers edge API.

## Free-First Adapter Architecture
All external infrastructure is accessed behind typed provider interfaces configured purely via environment variables:

| Capability | Interface | Dev / Free-Tier Adapter | Production Upgrade Path |
| :--- | :--- | :--- | :--- |
| Database | `DATABASE_URL` | Supabase Free (PgBouncer port 6543, `prepare: false`) or local Postgres | Supabase Pro + optional Cloudflare Hyperdrive |
| Object Storage | `StorageProvider` | `local` (dev filesystem/stub) or Cloudflare R2 Free | Cloudflare R2 Paid (with signed URLs & CDN custom domain) |
| Cache | `CacheProvider` | `memory` (per-isolate TTL map for dev) | Upstash Redis Free → Upstash Redis Paid |
| Rate Limiting | `RateLimitProvider` | `memory` (sliding-window dev limiter) | Upstash Redis Free → Upstash Redis Paid (edge-distributed) |
| OTP / SMS | `SmsProvider` | `dev_simulator` (**strictly blocked in production**) | Indian DLT-compliant SMS gateway (e.g., MSG91 / Fast2SMS) |
| Email | `EmailProvider` | `console` (dev logger, blocked in production) | Resend / Postmark / SES / SMTP |
| Payments | `PaymentProvider` | `razorpay_test` (Test Mode only; **no mock success**) | `razorpay_live` (Live Mode, Web Crypto HMAC verification) |

## Frontend Architecture
- `apps/web`: Next.js + TypeScript public institutional website (SSR/ISR/static friendly).
- `apps/admin`: Single Next.js + TypeScript internal portal host with role-gated route groups for Admin, Principal, Faculty, Student, and Accountant.
- `apps/mobile`: React Native + Expo + Expo Router + TypeScript Android app. First screen always offers **Explore as Public** (no login) and **Login to Your Account**.

## Backend Architecture
- `apps/api`: Hono on Cloudflare Workers (local dev via Wrangler).
- Centralized Zod validation (`packages/contracts`), RBAC + college-scope middleware, audit logging, pagination, rate limiting, and provider adapters (`src/adapters/`).
- No Razorpay Node SDK dependency (uses `fetch` + Web Crypto `crypto.subtle` for Workers compatibility).

## Database Architecture
- `packages/db`: Drizzle ORM targeting PostgreSQL (Supabase Free in dev, Supabase Pro in prod).
- Multi-college isolation via `college_id` / `college_slug` (`paramedical`, `nursing`, `physiotherapy`) enforced at both Hono API and Postgres RLS layers (Phase 4/5).

## Authentication & Authorization
- Backend-enforced RBAC with exact five roles: `super_admin`, `principal`, `faculty`, `student`, `accountant`.
- Dev OTP simulator is strictly isolated by environment guard (`NODE_ENV !== 'production' && OTP_PROVIDER === 'dev_simulator'`) and refuses to boot if enabled in production.

## Performance Targets
- 1,000–2,000 active students; occasional spikes of ~500 concurrent users.
- Strategy: edge CDN caching for public content, Redis/in-memory read caching with short TTL, cursor/limit pagination on every list endpoint, indexed relational queries, and pooled Postgres connections.
