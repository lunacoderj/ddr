# Phase 2 — Public Website (`apps/web`) Implementation Report

**Date:** `2026-12-22`  
**Status:** Implemented & verified via `typecheck`, unit tests, `next build`, and Playwright against `next dev` (`17/17` routes `200 OK`, `7/7` screenshots visually inspected). **One high-priority local `next start` manifest bug documented openly below.** **No production deployment or paid service initiated.**

---

## 1. Files Created & Modified

### Modified
- `packages/contracts/src/enums.ts` — removed unused `college_admin` role after full-repo search; preserved exact 5 roles (`super_admin`, `principal`, `faculty`, `student`, `accountant`).
- `packages/contracts/src/index.ts` — re-exported `public.ts`.
- `packages/contracts/src/public.ts` — created public DTOs, `filterPublished()`, and `AdmissionEnquirySchema`.
- `PROJECT_MEMORY/ARCHITECTURE.md` — updated RBAC role list to exact 5 roles.
- `PROJECT_MEMORY/` — `CHANGELOG.md`, `PROJECT_STATE.md`, `CURRENT_TASK.md`, `TEST_STATUS.md`, `BUGS_AND_FIXES.md`, `UI_STRUCTURE.md`, `API_MAP.md`.

### Created (`apps/web/`)
- **Config & Styles:** `package.json`, `tsconfig.json`, `next.config.ts` (with `outputFileTracingRoot`), `postcss.config.mjs`, `src/app/globals.css` (Tailwind v4 + `@ddr/design-tokens/tailwind-theme.css`).
- **Data Layer & Dev API:** `src/lib/public-data.ts`, `src/lib/public-data.test.ts`, `src/app/api/enquiries/route.ts` (Zod-validated, **fail-closed `503` in production**, ephemeral `201 received_dev_only` in dev).
- **Shared Components (`src/components/`):** `SiteHeader.tsx`, `SiteFooter.tsx`, `ThemeToggle.tsx`, `CollegeBadge.tsx`, `StatusState.tsx` (`PageHeader`, `EmptyState`, `ErrorState`, `OfflineBanner`), `Skeletons.tsx` (`CardGridSkeleton`), `EnquiryForm.tsx`, `FilterViews.tsx` (`CoursesExplorer`, `FacultyExplorer`, `NoticesExplorer`, `EventsExplorer`).
- **Routes (`src/app/`):** `layout.tsx`, `loading.tsx`, `error.tsx`, `not-found.tsx`, `/`, `/about`, `/colleges`, `/colleges/[slug]` (`paramedical`, `nursing`, `physiotherapy`), `/courses`, `/courses/[slug]`, `/faculty`, `/facilities`, `/notices`, `/events`, `/gallery`, `/admissions`, `/contact`, `/privacy`, `/terms`, `/fee-policy`.
- **Screenshots (`docs/design-audit/screenshots/phase2/`):** 7 full-page PNG captures.

---

## 2. Architecture & Routes Implemented

- Next.js `15.5.31` App Router + React `19` + TypeScript + Tailwind CSS v4 consuming `@ddr/design-tokens` directly (`Instrument Sans`, `Plus Jakarta Sans`, `Spline Sans Mono` via `next/font/google`).
- Completely independent of authenticated portals (no auth/RBAC portal code in `apps/web`).
- Single server-side data boundary (`src/lib/public-data.ts`) ready to connect to `apps/api` in Phase 4+.
- Strict `filterPublished()` guard ensures unpublished drafts cannot render publicly.
- Exact 17 public routes + `/api/enquiries` + branded `loading.tsx`, `error.tsx`, and `not-found.tsx`.

---

## 3. Completed Functionality

- Responsive sticky header (solid surface, zero `backdrop-blur`), mobile drawer, accessible skip-to-content link, light/dark toggle persisted via `localStorage` (`ddr-theme`).
- College-accented badges & detail pages for **DDR Paramedical College**, **DDR College of Nursing**, and **DDR College of Physiotherapy**.
- Interactive search + college filter chips on Courses, Faculty, Notices, and Events (stacked cards, zero overflow tables on mobile).
- Admission Enquiry form with client + server Zod validation, inline field errors, consent checkbox, loading state, honest dev-only confirmation banner, and production fail-closed `503` guard.
- Offline banner (`navigator.onLine`), skeleton loader, empty states, error boundary, and 404 page.
- Zero fabricated affiliations, approvals, course durations, intakes, fees, faculty names, facilities, achievements, or contact info.

---

## 4. Tests & Actual Results

- **`college_admin` reference audit:** Found only in `packages/contracts/src/enums.ts` and docs; removed from `enums.ts` and updated `ARCHITECTURE.md`.
- **`pnpm install`:** PASS (`40` packages added for `apps/web`).
- **`pnpm typecheck`:** **PASS (`7/7` workspace packages)**.
- **`pnpm test`:** **PASS (`24/24` tests)** — `@ddr/design-tokens` (`5/5`), `@ddr/utils` (`5/5`), `@ddr/api` (`10/10`), `@ddr/web` (`4/4` data-integrity & Zod schema tests).
- **`pnpm --filter @ddr/web build`:** **PASS** (Next.js `15.5.31`, `21/21` pages generated, `103 kB` shared First Load JS; `required-server-files.json` generated after adding `outputFileTracingRoot`).
- **Playwright verification against `next dev` (`http://127.0.0.1:3011`):**
  - `17/17` public routes returned HTTP `200`.
  - `/does-not-exist` returned HTTP `404`; `/colleges/invalid-college` & `/courses/unpublished-course` rendered branded `Page not found` UI (streamed HTTP `200` under `loading.tsx`).
  - `console_errors=[]` and `overflow: False` at `1280×900` (light & dark), `768×1024` (light), and `390×844` (light).
  - Loaded fonts verified: `Instrument Sans` & `Plus Jakarta Sans`.
  - Interactive checks passed: dark mode toggle, mobile drawer open/close, course filter chips + `Clear filters`, admission form validation errors, and dev-only submission (`DEV-ENQ-7C90B6A5`, explicitly labeled `not persisted to production DB`).

---

## 5. Screenshots Visually Inspected

All 7 screenshots in `docs/design-audit/screenshots/phase2/` were opened and inspected directly:
- `home-desktop-light.png` (`1280×900`) — crisp `#FEF7FF` / `#340075` hierarchy, 3 college cards, honest empty states.
- `home-desktop-dark.png` (`1280×900`) — crisp `#151219` / `#D3BBFF` dark theme with accessible pill contrast.
- `home-tablet-light.png` (`768×1024`) — balanced 3-column colleges, 2×2 explore grid, hamburger menu.
- `home-mobile-light.png` (`390×844`) — clean stacked cards, zero overflow, `44px+` tap targets.
- `college-nursing-mobile.png` (`390×844`) — Nursing teal accent + clean stacked empty states.
- `admissions-dev-success.png` (`1280×900`) — dev-mode info banner + honest green validation confirmation. *(Header captured mid-page only because Playwright scrolled to click Submit prior to `full_page=True`.)*
- `not-found-404.png` (`1280×900`) — clean branded 404 screen.

---

## 6. Known Bugs & Limitations

1. **`next start` `app-paths-manifest.json` bug (HIGH — must resolve before Phase 11 deployment):** Next.js `15.5.31` `next build` exits `0` and emits all 21 HTML/RSC/JS files in `.next/server/app/`, **yet** `.next/server/app-paths-manifest.json` only contained `"/_not-found/page"`, causing `next start` to return `404` on `/` (while `next dev` serves all routes cleanly). Tracked in `PROJECT_MEMORY/BUGS_AND_FIXES.md`. Recommended investigation: test Next.js `15.3.x` / `15.4.x` pin or `output: "standalone"` / `@opennextjs/cloudflare` before production hosting setup.
2. **Streaming `notFound()` status code:** Dynamic routes with root `loading.tsx` stream HTTP `200` before `notFound()` renders the 404 UI in `next dev`. Consider segment-level `notFound()` / `dynamicParams = false` in Phase 10 SEO tuning.
3. **Minor mobile typography polish:** `"All notices →"` and `"All events →"` wrap the arrow onto a second line on `390px` width (add `whitespace-nowrap`).
4. **Unverified screen-by-screen Stitch parity:** Because raw HTML export of the 20 Stitch screens remains blocked by `StitchMCP`'s JSON-RPC line-length ceiling, visual comparison was performed against the **verified Stitch Design System** (`3113432204029017224`) and `docs/design-audit/shared-component-specs.md`, **not** against individual exported Stitch HTML pages.
5. **No production database persistence for enquiries:** `/api/enquiries` intentionally stores in-memory dev data only and fails closed (`503`) in production until Phase 4.

---

## 7. Remaining Institutional Data Required (Owner)

See `docs/owner-data-checklist.md`: official logo files, legal names/taglines/mission/vision, governance/leadership bios, verified regulatory approvals/affiliations, course catalog (names, durations, intake, eligibility, syllabi), approved faculty roster, verified facilities & consented gallery photos, official campus address/map/phone/email/office hours, and approved Privacy Policy, Terms & Conditions, and Fee/Refund Policy text.

---

## 8. Confirmation

- **No production deployment** was initiated.
- **No paid service or subscription** was purchased or configured.
- **No secrets or private records** were exposed.
- **No Phase 3 or authenticated portal code** was started.
