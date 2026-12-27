# Phase 6 — `apps/web` UI/UX Enhancement Report (Soft UI + Claymorphism)

- **Date:** 2026-12-27
- **Scope:** Public Web Application (`apps/web`) visual upgrade only
- **Design System:** `@ddr/design-tokens` (Instrument Sans, Plus Jakarta Sans, Spline Sans Mono; royal purple primary, blue/violet secondary, teal/amber/rose semantics)
- **Status:** **COMPLETE** (Typecheck, unit tests, production build, 6-viewport CDP overflow/error checks, and 12-screenshot visual inspection complete)

---

## 1. Existing UI Audit

Prior to this enhancement, `apps/mobile` implemented a polished tactile Soft UI / Neumorphic visual language (`SoftSurface`, `SoftIconWell`, `DdrLogoMark`, and `CurvedHero` in `apps/mobile/src/components/`), while `apps/web` rendered comparatively flat `border-outline-variant` rectangles with plain backgrounds and minimal elevation or surface hierarchy.

Key gaps addressed:
- Flat rectangular cards instead of layered soft-clay elevated surfaces.
- Plain solid backgrounds lacking subtle ambient depth across light and dark modes.
- Flat header, footer, buttons, badges, and empty/error states lacking tactile hierarchy.
- Unstyled native-feeling form inputs and filter bars.
- College pages (`/colleges`, `/colleges/[slug]`) lacking visual distinction across Paramedical (purple), Nursing (teal), and Physiotherapy (blue).

No backend APIs, database schemas, SQL migrations, authentication logic, RBAC permissions, or `apps/mobile` code were altered.

---

## 2. Design Decisions

- **Selective Neumorphism + Claymorphism:** Dimensional depth (layered outer shadows, subtle specular top/left bevel borders, and gentle inset highlights) is applied selectively to cards, hero banners, buttons, 3D icon wells, badges, and modals. Main reading canvas, data-dense areas, and form inputs remain clean and high-contrast for readability.
- **Single Design-Token Source:** All surfaces, shadows, borders, and semantic colors derive from `@ddr/design-tokens` CSS variables (`--ddr-*`) via `@ddr/design-tokens/tailwind-theme.css` (`color-mix(in srgb, ...)`). No second token system or arbitrary brand palette was introduced.
- **Equal Light & Dark Mode Polish:** Dark mode uses deep purple-tinted charcoal surfaces, controlled specular highlights, darker recessed `.soft-inset` wells, and explicit dark-mode overrides for `.soft-hero-nursing` and `.soft-hero-physio` rather than inverting light-mode styles.
- **Zero Fabricated Institutional Data:** No fake student counts, faculty names, course durations, fee figures, or placement claims were added. The home hero displays only factual platform architecture tiles (`3 Colleges`, `Open Public Access`, `Unified OTP Portals`), and unpopulated sections retain honest empty states.
- **Reduced Motion & Accessibility:** Respects `prefers-reduced-motion: reduce`, maintains >=44px interactive targets (`min-h-[44px]` / `min-h-[48px]`), preserves visible focus rings, and keeps keyboard-accessible Escape dismissal on `SoftModal`.

---

## 3. Components Created

| File | Exports / Purpose |
| --- | --- |
| `apps/web/src/components/SoftUi.tsx` | Server- and Client-compatible primitives: `SoftIconWell`, `DdrLogoMark`, `SoftCard`, `ElevatedCard`, `softButtonClasses`, `SoftButton`, `DashboardStatCard`, `SectionContainer`, `SoftInput`, `SoftSelect`, `SoftTextarea`, `StatusBadge`, plus re-export of `SoftModal`. |
| `apps/web/src/components/SoftModal.tsx` | `"use client"` accessible modal dialog (`role="dialog"`, `aria-modal="true"`, Escape-to-close, backdrop click-to-close, circular soft-clay close button). |

> **RSC Boundary Note:** `softButtonClasses()` was kept inside `SoftUi.tsx` (without `"use client"`) so Next.js 15 Server Components can compose button classes during prerendering, while only interactive modal state lives in `SoftModal.tsx`.

---

## 4. Files Modified (15 source files, `910 insertions / 573 deletions` across `apps/web`)

### Styling & Design Surface System
- `apps/web/src/app/globals.css` (+361 lines) — ambient radial lavender/blue/purple-charcoal background canvas (light & dark) and reusable CSS classes:
  - `.soft-header`, `.soft-card`, `.soft-elevated`, `.soft-elevated-hover`, `.soft-inset`
  - `.soft-hero`, `.soft-hero-nursing`, `.soft-hero-physio` (with explicit `:root[data-theme="dark"]` overrides), `.soft-hero-tile`
  - `.soft-btn-primary`, `.soft-btn-secondary`, `.soft-btn-hero`, `.soft-btn-hero-ghost`
  - `.soft-icon-well` (with specular top gloss pseudo-element)
  - `.soft-input` (subtle inset focus ring)

### Shared Chrome & Interactive Components
- `apps/web/src/components/SiteHeader.tsx` — translucent blurred `.soft-header`, `DdrLogoMark`, soft inset navigation pill container, responsive header controls wrapped in `<div className="hidden items-center gap-2 sm:flex">`, and `"Enquire"` / `"Admission Enquiry"` breakpoint at `xl` to prevent horizontal overflow on compact tablets/phones.
- `apps/web/src/components/SiteFooter.tsx` — `DdrLogoMark`, refined typography hierarchy, and `.soft-inset` institutional verification notice.
- `apps/web/src/components/ThemeToggle.tsx` — circular tactile `.soft-btn-secondary` theme switcher.
- `apps/web/src/components/CollegeBadge.tsx` — clay-pill highlight border with `shrink-0 whitespace-nowrap`.
- `apps/web/src/components/StatusState.tsx` — `PageHeader` upgraded to curved `.soft-hero` (`default | nursing | physio` variants with translucent floating orbs), `EmptyState` upgraded to `.soft-inset` with amber 3D `SoftIconWell`, `ErrorState` upgraded to `.soft-elevated` with rose `SoftIconWell`.
- `apps/web/src/components/EnquiryForm.tsx` — `.soft-elevated` form card, `.soft-input` / `.soft-select` / `.soft-textarea` controls, and `.soft-btn-primary` submit button. Existing validation and API behavior preserved unchanged.
- `apps/web/src/components/FilterViews.tsx` — `.soft-card` filter bar, `.soft-input` search, tactile pill controls, and `ElevatedCard` result items.

### Pages Enhanced
- `apps/web/src/app/page.tsx` — curved royal-purple desktop hero with 3 factual architecture glass tiles, 3 elevated college cards (Paramedical purple, Nursing teal, Physiotherapy blue) with 3D icon wells, Quick Explore `.soft-card` grid, `.soft-inset` empty-state panels for Notices/Events, and curved purple Admissions CTA banner.
- `apps/web/src/app/colleges/page.tsx` — upgraded cards and college-accented styling.
- `apps/web/src/app/colleges/[slug]/page.tsx` — college-specific curved hero variants (purple/teal/blue) and elevated sections.
- `apps/web/src/app/about/page.tsx` — elevated Mission/Approvals cards and constituent college overview cards.
- `apps/web/src/app/contact/page.tsx` — 4 elevated icon-well contact cards and `.soft-inset` location/map container.
- `apps/web/src/app/login/page.tsx` — split desktop grid (`items-start` so the left OTP card matches natural content height instead of stretching), `.soft-elevated` OTP form container, segmented switcher, and `.soft-card` 5-role overview panel. Existing auth flow unchanged.
- `apps/web/src/app/portal/[role]/page.tsx` — `.soft-elevated` portal shell and `.soft-inset` tiles. Existing RBAC unchanged.
- All other public routes (`/admissions`, `/courses`, `/faculty`, `/facilities`, `/notices`, `/events`, `/gallery`, `/privacy`, `/terms`, `/fee-policy`, `404`, error) automatically inherit the upgraded `SiteHeader`, `SiteFooter`, `PageHeader`, `EmptyState`, `ErrorState`, `EnquiryForm`, and `FilterViews` components.

---

## 5. Issues Caught & Fixed During Verification

1. **Next.js 15 RSC Prerender Error:** Calling `softButtonClasses()` from a Server Component failed while `SoftUi.tsx` had `"use client"`. Fixed by keeping `SoftUi.tsx` server-compatible and extracting `SoftModal.tsx` as `"use client"`.
2. **Horizontal Overflow on Compact Viewports (`1024px`, `390px`, `360px`):** First CDP pass reported overflow (`1071/1009`, `512/390`, `512/360`) because Tailwind v4 `inline-flex` inside `softButtonClasses()` overrode `hidden` on responsive header buttons, and the 7-link nav pill bar was too wide at `1024px`. Fixed by wrapping header action buttons in `<div className="hidden items-center gap-2 sm:flex">`, shortening `"Admission Enquiry"` to `"Enquire"` below `xl`, and tightening `lg` nav padding.
3. **Dark-Mode College Hero Specificity:** `:root[data-theme="dark"] .soft-hero` previously overrode `.soft-hero-nursing` and `.soft-hero-physio`, turning Nursing/Physio heroes purple in dark mode. Fixed with explicit `:root[data-theme="dark"] .soft-hero-nursing` and `:root[data-theme="dark"] .soft-hero-physio` rules.
4. **Login Grid Stretching:** Left OTP card stretched vertically to match the taller 5-role overview card. Fixed by adding `items-start` on the desktop grid.

---

## 6. Verification Results

### Automated Checks & Build
| Command | Result | Details |
| --- | --- | --- |
| `pnpm --filter @ddr/web typecheck` | **PASS** | `WEB_TC_EXIT=0` |
| `pnpm --filter @ddr/web test` | **PASS** | `WEB_TEST_EXIT=0` (`4/4` tests) |
| `pnpm --filter @ddr/web build` | **PASS** | `WEB_BUILD_EXIT=0` (`22/22` routes generated; `/` First Load JS `932 B` route bundle) |

### Live Chromium CDP Responsive & Runtime Verification (`VERIFY_EXIT=0`)
- **Console errors:** `0` (`CONSOLE_ERRORS=[]`)
- **Uncaught page errors:** `0` (`PAGE_ERRORS=[]`)

| Viewport | `scrollWidth / innerWidth` | Horizontal Overflow |
| --- | --- | --- |
| `1440 × 900` (Desktop) | `1425 / 1425` | `false` |
| `1280 × 800` (Laptop) | `1265 / 1265` | `false` |
| `1024 × 768` (Small Laptop / Tablet Landscape) | `1009 / 1009` | `false` |
| `768 × 1024` (Tablet Portrait) | `753 / 753` | `false` |
| `390 × 844` (Mobile) | `390 / 390` | `false` |
| `360 × 800` (Compact Mobile) | `360 / 360` | `false` |

### Visual Screenshots Inspected (`docs/design-audit/screenshots/phase6-web-ui/`)
| Screenshot | Size (bytes) | Verification Notes |
| --- | --- | --- |
| `home-desktop-light.png` | `729,791` | Light mode hero, 3-college elevated cards, ambient lavender canvas, header/footer verified |
| `home-desktop-dark.png` | `738,836` | Dark mode purple-charcoal depth, specular borders, readable contrast verified |
| `login-desktop-light.png` | `339,871` | Light mode split layout with `items-start` natural left-card height verified |
| `login-desktop-dark.png` | `420,311` | Dark mode OTP card + 5-role panel verified |
| `home-tablet.png` | `611,558` | Tablet responsive grid & header verified |
| `home-mobile-nav.png` | `68,340` | Light mode mobile drawer navigation verified |
| `home-mobile-dark.png` | `553,825` | Dark mode mobile stacked cards verified |
| `home-mobile-light.png` | `553,816` | Captured in dark mode due to persisted `localStorage` theme state in the verification script (see Known Limitations) |
| `colleges-desktop-light.png` | `364,397` | Captured in dark mode due to persisted `localStorage` theme state; layout/cards verified |
| `college-nursing-light.png` | `418,611` | Captured in dark mode due to persisted `localStorage` theme state; confirms teal dark-mode hero override works |
| `admissions-desktop-light.png` | `409,805` | Captured in dark mode due to persisted `localStorage` theme state; elevated form & inputs verified |
| `courses-desktop-light.png` | `328,531` | Captured in dark mode due to persisted `localStorage` theme state; filter bar & empty state verified |

---

## 7. Known Limitations

1. **Screenshot Script Theme Persistence:** In the CDP capture script, `localStorage` retained `dark` mode after `home-desktop-dark.png` / `login-desktop-dark.png`, so `home-mobile-light.png`, `colleges-desktop-light.png`, `college-nursing-light.png`, `admissions-desktop-light.png`, and `courses-desktop-light.png` rendered in dark theme despite their filenames. Light mode was visually verified directly in `home-desktop-light.png`, `login-desktop-light.png`, and `home-mobile-nav.png`.
2. **Existing `next start` Advisory:** Known `app-paths-manifest.json` issue on Next.js `15.5.31` remains documented and unchanged.
3. **Offline / Unconnected Live Services:** Live Supabase, Cloudflare Workers production deployment, and DLT SMS OTP delivery are not connected. All institutional content placeholders remain honestly empty pending owner-supplied data.
4. **Phase Boundary:** Phase 6 Stage 7 (Fee & Attendance Configuration) has **NOT** been started.
