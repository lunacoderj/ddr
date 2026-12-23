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
Phase 3: Android Public Application (`apps/mobile`) (**implemented & verified via `typecheck` `8/8`, `test` `28/28`, and Hermes Android export `3.1MB`; physical Expo Go device test pending — awaiting owner approval for Phase 4**)

## Completed Features
- Repository & local environment inspection completed
- Free-first, adapter-driven architecture established
- Monorepo foundation, shared packages (`config`, `contracts`, `design-tokens`, `utils`, `db`, `api-client`), `apps/api` adapter layer, `apps/admin` stub, and docs scaffolded
- Role model cleaned to exact 5 roles (`super_admin`, `principal`, `faculty`, `student`, `accountant`)
- Phase 1 & 1.1 `@ddr/design-tokens` implemented 1:1 from Stitch `3113432204029017224`, visually verified 4/4, shared component specs authored
- Phase 2 `apps/web` implemented (Next.js `15.5.31`, Tailwind v4, 17 public routes, dev-safe `/api/enquiries`, honest empty states, light/dark toggle, loading/error/404); verified via `typecheck`, `test`, `next build`, and Playwright (`7/7` screenshots)
- Phase 3 `apps/mobile` implemented (Expo SDK 58, Expo Router, pnpm Metro config, Welcome entry gate, 5 public tabs, college & 10 info routes, light/dark toggle, shared Zod enquiry validation, honest empty states); verified via `typecheck` (`8/8`), `test` (`28/28`), and `expo export --platform android` (`3.1MB` Hermes `.hbc`)

## In Progress
- Awaiting owner approval before Phase 4 (Backend & Database)

## Known Limitations
- No paid cloud accounts or credentials configured yet
- Host machine has `7.7 GB` RAM and `jdk-25` (local Android Gradle builds may require JDK 17; EAS Build cloud builds recommended)
- No Docker installed locally (use remote Supabase Free dev project for Postgres)
- No owner-supplied institutional data pack yet (logo, exact names, courses, fees, faculty, contacts)
- `apps/web`, `apps/admin`, and `apps/mobile` are intentionally minimal stubs pending Phase 1 design system approval and version pinning

## Known Bugs
- None

## Important Technical Decisions
- See `DECISIONS.md` for full ADR entries (separate repo folder, pnpm + Turborepo, adapter pattern for free-first strategy, isolated dev OTP simulator, unified `apps/admin` portal host, Web Crypto Razorpay verification).

## Current Incomplete Work
- Phase 1: Design system & UI/UX (Stitch MCP exploration + owner branding inputs)
- Phase 2: Public website (`apps/web`)
- Phase 3: Android public app (`apps/mobile`)
- Phase 4: Backend & database schema (`apps/api` + `packages/db`)
- Phases 5–11 per master roadmap
