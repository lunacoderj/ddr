# Project State

## Project Name
DDR Group of Institutions — Unified Digital Platform

## Description
Production-oriented digital platform for DDR Group of Institutions covering three colleges (**Paramedical**, **Nursing**, **Physiotherapy**):
1. Public institutional website (`apps/web`)
2. Android mobile application (`apps/mobile`)
3. Admin & Principal dashboard (`apps/admin`)
4. Faculty portal (role-scoped route group inside `apps/admin` & `apps/mobile`)
5. Student portal (role-scoped route group inside `apps/admin` & `apps/mobile`)
6. Accountant portal (role-scoped route group inside `apps/admin`)
7. Central backend API (`apps/api`) and PostgreSQL database (`packages/db`)

## Development Strategy
**Free-First / Dev-First:** No paid subscriptions purchased yet. Uses local development tools, free allowances, sandbox modes (Razorpay Test Mode), and clean environment-driven adapter interfaces so production upgrades require configuration changes only (no architectural rewrites).

## Tech Stack
- Public Website: Next.js + TypeScript (`apps/web` — scaffold stub in Phase 0)
- Admin & Portals Web: Next.js + TypeScript (`apps/admin` — scaffold stub in Phase 0)
- Android Mobile App: React Native + Expo + Expo Router + TypeScript (`apps/mobile` — scaffold stub in Phase 0)
- Backend API: Hono + Cloudflare Workers / Wrangler local dev (`apps/api`)
- Database: Supabase PostgreSQL Free (dev) / Supabase Pro (prod) via Drizzle ORM (`packages/db`)
- Storage: Local dev adapter / Cloudflare R2 Free (dev) / R2 Paid (prod)
- Cache & Rate Limiting: In-memory dev adapter / Upstash Redis Free (dev) / Upstash Paid (prod)
- Payments: Razorpay Test Mode adapter (dev) / Razorpay Live Mode (prod) — no mock payment success
- OTP / SMS: Isolated dev-only OTP simulator (`OTP_PROVIDER=dev_simulator`, blocked in prod) / DLT Indian SMS gateway (prod)
- Email: Console dev logger / production SMTP or Resend adapter
- Monorepo: pnpm workspaces + Turborepo

## Current Development Phase
Phase 5: Authentication, Login and Role-Based Access Control (`packages/db`, `packages/contracts`, `packages/api-client`, `apps/api`, `apps/web`, `apps/mobile`) (**complete & locally verified via `pnpm -r typecheck` `8/8`, `pnpm -r --if-present test` `41/41`, multi-identity PGlite RLS tests, Wrangler dry-run `953.20 KiB`, `apps/web` `next build` `22/22` static pages, and Android export `3.2MB`; live Supabase & India TRAI DLT SMS NOT yet connected — awaiting owner approval for Phase 6**)

## Completed Features
- Repository & local environment inspection completed
- Free-first, adapter-driven architecture established
- Monorepo foundation, shared packages (`config`, `contracts`, `design-tokens`, `utils`, `db`, `api-client`), `apps/api` adapter layer, `apps/admin` stub, and docs scaffolded
- Role model cleaned to exact 5 roles (`super_admin`, `principal`, `faculty`, `student`, `accountant`)
- Phase 1 & 1.1 `@ddr/design-tokens` implemented 1:1 from Stitch `3113432204029017224`, visually verified 4/4, shared component specs authored
- Phase 2 `apps/web` implemented (Next.js `15.5.31`, Tailwind v4, 17 public routes, dev-safe `/api/enquiries`, honest empty states, light/dark toggle, loading/error/404); verified via `typecheck`, `test`, `next build`, and Playwright (`7/7` screenshots)
- Phase 3 & 3.1 `apps/mobile` implemented & visually enhanced (Expo SDK 58, Expo Router, Colorful Neumorphic / Soft UI, curved heroes, floating rounded tab dock `Home`/`Colleges`/`Courses`/`Notices`/`More`, colorful `SoftIconWell` vectors, abstract 3D hero illustrations, college-specific hero accents, `Instrument Sans` & `Plus Jakarta Sans` subpath fonts, light/dark themes, responsive phone/tablet layouts, `>=44px` touch targets, `@ddr/api-client` integration layer + `.env.example`, shared Zod validation with `qualification` & dev-only non-persisted state, honest `"Information will be updated soon."` empty states); verified via Playwright (`23` screenshots, `0` errors/overflow/touch issues)
- Phase 4 `packages/db`, `packages/contracts`, `packages/api-client`, `apps/api`: 50 relational PostgreSQL tables across 8 domains (15 enums, `NUMERIC(14,2)` money, single active class teacher partial index, coalesced attendance uniqueness, append-only triggers, Super Admin protection triggers, `public_faculty_profiles` view), 3 migrations + rollback + idempotent 3-college seed, Hono v1 public API with honest `503 DATABASE_UNAVAILABLE`.
- **Phase 5 Auth, Login & RBAC:** Migration `0003` (`53` RLS-enabled tables, `otp_challenges`, `auth_sessions`, `mobile_number_change_requests`, `SECURITY DEFINER` RLS helpers, authenticated RLS policies across all protected tables, privacy-preserving aggregate attendance functions with `EXECUTE` revoked from `PUBLIC, anon`), opaque SHA-256 session tokens with atomic refresh rotation & instant revocation, `/api/v1/auth/*`, `/api/v1/attendance/*` (strict student privacy + class averages only; course/class teacher & dual-role union; principal 3-college drill-down), `/api/v1/fees/*` (faculty denied, accountant college-scoped), `/api/v1/admin/*` provisioning + mobile change + workstation credential registration/revocation, plus minimal web (`/login`, `/portal/[role]`) & mobile (`LoginInfoScreen`, `portal/[role]`) login/shell foundations.

## In Progress
- Awaiting Supabase Free project provisioning & India DLT SMS hook setup (for live Phase 4/5 verification), physical Android Expo Go visual verification, and owner approval before Phase 6.

## Known Limitations
- **Live Supabase project & TRAI DLT SMS provider NOT yet connected** (no credentials configured in repo/env; Phase 4 & 5 verified against embedded PGlite PostgreSQL + isolated `dev_simulator`).
- Mobile auth uses in-memory session storage (Expo Go compatible); migrate to `expo-secure-store` before production builds.
- No paid cloud accounts or credentials configured yet
- Host machine has `7.7 GB` RAM (EAS Build cloud builds recommended for native Android Gradle builds)
- No owner-supplied institutional data pack yet (logo, exact names, courses, fees, faculty, contacts)
- `apps/admin` remains an intentionally minimal stub pending later phases

## Known Bugs
- `apps/web` `next start` `app-paths-manifest.json` issue (Next.js `15.5.31`; `next dev` & `next build` work — tracked in `BUGS_AND_FIXES.md`)
- Linux `turbo run typecheck` `Exec format error (os error 8)` workaround: run `pnpm -r typecheck`

## Important Technical Decisions
- See `DECISIONS.md` for full ADR entries (separate repo folder, pnpm + Turborepo, adapter pattern for free-first strategy, isolated dev OTP simulator, unified `apps/admin` portal host, Web Crypto Razorpay verification).
- Phase 4 monetary columns use PostgreSQL `NUMERIC(14, 2)` in INR (`currency = 'INR'`).
- Cloudflare Workers Drizzle runtime uses `drizzle-orm/node-postgres` (`pg.Pool`, `max: 5`) matching Hyperdrive guidance.
- Phase 5 opaque SHA-256 session tokens allow instant revocation and live DB role resolution (never trusts frontend roles or Supabase `user_metadata`).

## Current Incomplete Work
- Live Supabase dev migration, auth, SMS hook & query verification
- Physical Android Expo Go check
- Phases 6–11 per master roadmap (**Phase 6 has NOT started**)
