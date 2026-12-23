# Phase 1 — Design Tokens & Stitch Project Audit Report

**Date:** `2026-12-22`  
**Project:** DDR Unified Campus Platform (`ddr-group-of-institutions`)  
**Source Stitch Project:** `3113432204029017224` (`DDR Unified Campus Platform`)  
**Status:** Design token package **implemented & unit-tested**; full 20-screen HTML inspection & browser visual verification **BLOCKED by two tooling limits** (documented honestly below — zero fabricated verification claims).

---

## 1. Blockers Encountered (Honest Disclosure)

1. **`StitchMCP` `download_file` JSON-RPC Frame Limit:** Calling `download_file` on the 20 screen HTML files failed with `inbound JSON-RPC frame exceeded the configured maximum line length`, closing the `StitchMCP` stdio connection for the remainder of the session.
   - **What WAS inspected directly:** Complete 56 KB Design System payload (`designMd`, full light/dark color palettes, college accents, semantic status colors, 18 typography styles, spacing, radii, motion, and all 4 HTML component sticker sheets: `Badge`, `Button`, `Card`, `Table`) plus complete `get_project` and `list_screens` metadata for all 20 screens.
   - **What could NOT be read:** Individual raw HTML bodies of the 20 screen instances.
2. **Chrome DevTools Connection Unavailable:** Delegated `browser` subagent could not connect to Chrome (`DevToolsActivePort` missing at `C:\Users\user\AppData\Local\Google\Chrome\User Data\DevToolsActivePort`).
   - **Impact:** Neither `packages/design-tokens/preview.html` nor the live Stitch canvas (`https://stitch.google.com/projects/3113432204029017224`) could be visually rendered/screenshotted. **No visual verification is claimed.**
   - **To unblock visual verification:** Open Chrome → enable remote debugging at `chrome://inspect/#remote-debugging`, OR open `packages/design-tokens/preview.html` directly in your browser. To unblock HTML inspection of individual screens, either restart the IDE/MCP session and fetch 1–2 screens at a time or export the HTML/ZIP from Stitch manually into `docs/stitch-export/`.

---

## 2. Files Created / Modified in Phase 1

### Created
- `packages/design-tokens/src/tokens.ts` — Single source of truth (exact Stitch palette, college accents, semantic colors, dark semantic overrides, 18 typography tokens, spacing, layout, radii, elevation, motion).
- `packages/design-tokens/src/native.ts` — Typed React Native / Expo light & dark themes + `getCollegeAccent()`.
- `packages/design-tokens/src/tailwind-preset.ts` — Tailwind v3 preset mapped to `--ddr-*` CSS custom properties.
- `packages/design-tokens/scripts/generate-css.ts` — Generates `tokens.css` & `tailwind-theme.css` directly from `src/tokens.ts`.
- `packages/design-tokens/tokens.css` — Generated CSS custom properties (light, `[data-theme="dark"]`/`.dark`, `prefers-color-scheme: dark`, `prefers-reduced-motion`).
- `packages/design-tokens/tailwind-theme.css` — Generated Tailwind v4 `@theme inline` bridge.
- `packages/design-tokens/src/index.test.ts` — Automated tests for Stitch identity, exact hex values, WCAG AA (`>= 4.5:1`) contrast, native themes, and generated CSS outputs.
- `packages/design-tokens/preview.html` — Standalone light/dark token & component verification preview page.
- `docs/phase-1-design-audit-report.md` — This report.

### Modified
- `packages/design-tokens/package.json` — Added subpath exports (`./tokens`, `./native`, `./tailwind`, `./tokens.css`, `./tailwind-theme.css`), `build`, `generate`, and `test` scripts.
- `packages/design-tokens/tsconfig.json` — Added Node types for CSS generator and tests.
- `packages/design-tokens/src/index.ts` — Re-exports tokens, native themes, and Tailwind preset.
- `PROJECT_MEMORY/UI_STRUCTURE.md` — Full 20-screen audit matrix, component sticker-sheet findings, and missing screens/workflows list.
- `PROJECT_MEMORY/CHANGELOG.md`, `PROJECT_MEMORY/PROJECT_STATE.md`, `PROJECT_MEMORY/CURRENT_TASK.md`, `PROJECT_MEMORY/TEST_STATUS.md`, `PROJECT_MEMORY/BUGS_AND_FIXES.md`.

---

## 3. Exact Design Tokens Extracted (Preserved 1:1 from Stitch)

- **Light Mode Core:** Primary `#340075` / `#4C1D95`, Secondary `#0051D5` / `#316BF3`, Tertiary `#330075` / `#4D00AC`, Accent `#7C3AED`, Error `#BA1A1A`, Background/Surface `#FEF7FF`, Surface Low `#F9F1FC`, Cards `#FFFFFF`, On-Surface `#1D1A22`, Outline Variant `#CCC3D4`.
- **Dark Mode Core:** Primary `#D3BBFF` / `#4C1D95`, Secondary `#B4C5FF` / `#0053DB`, Tertiary `#D2BBFF` / `#4D00AC`, Error `#FFB4AB`, Background/Surface `#151219`, Surface Low `#1D1A22`, Cards `#100D14`, On-Surface `#E7E0EB`, Outline Variant `#4A4452`.
- **College Accents:**
  - Paramedical: `#6D28D9` (container `#EDE9FE`, text `#4C1D95`) — dark override `#C4B5FD` / `#3B1E6E` / `#EDE9FE`
  - Nursing: `#0F766E` (container `#CCFBF1`, text `#134E4A`) — dark override `#5EEAD4` / `#11423E` / `#CCFBF1`
  - Physiotherapy: `#1D4ED8` (container `#DBEAFE`, text `#1E3A8A`) — dark override `#93C5FD` / `#1E3A8A` / `#DBEAFE`
- **Semantic Status:** `success` (`#15803D`), `warning` (`#B45309`), `info` (`#2563EB`), `gold-crest` (`#B45309`), `coral-rose` (`#BE123C`).
- **Typography:** `Instrument Sans` (display/headings), `Plus Jakarta Sans` (titles/body/labels), `Spline Sans Mono` (IDs, receipts, fee ledgers) — 18 exact styles.
- **Spacing / Layout / Radii / Motion:** `4, 8, 16, 24, 32, 48px` spacing; `16px` mobile margin; `44–48px` Android touch targets; `1280px` desktop max width; `260px` admin sidebar; radii `6/8/12/16/24/9999px`; motion `120ms / 220ms / 150ms` with reduced-motion override.

---

## 4. Audit Findings (Verified vs Pending HTML Export)

### Verified Issues Found in Stitch Design System Sticker Sheets
1. **Unverified institutional claim (`card-elevated`):** Text reads `"DDR College of Nursing — Government Recognised & Affiliated"`. Must NOT ship hardcoded until official owner verification is supplied.
2. **Unverified facility wording (`card-interactive`):** Text reads `"Explore allied health programs & labs."` — confirm actual lab facilities with owner.
3. **Hardcoded sample data in sticker sheets:** `badge-numeric` uses `"3"`, `table-interactive` uses `"DDR-REF-001"`. Replace with dynamic API data or honest empty states.
4. **Missing dark-mode semantic/college pill overrides:** Stitch YAML defined light containers only for college/semantic pills; resolved in `packages/design-tokens` via `darkSemanticOverrides` and verified `>= 4.5:1` contrast.
5. **Non-semantic Tailwind class names in sticker sheets:** Sticker sheets used `bg-light-primary` / `text-light-on-surface` which do not adapt automatically to dark mode. `tailwind-preset.ts` binds semantic names (`bg-primary`, `text-on-surface`) to CSS variables so both themes switch seamlessly.
6. **Only 4 component sticker sheets exist in Stitch DS** (`Badge`, `Button`, `Card`, `Table`). Missing canonical specs for inputs, OTP inputs, modals/bottom sheets, toasts, skeleton loaders, empty/error/offline states, navigation chrome, pagination, and file uploads.

### All 20 Screens — Metadata Audit Status
All 20 screens have valid device dimensions (`390px` mobile / `1280px` desktop) and role grouping. Full screen-by-screen table and missing workflows are recorded in `PROJECT_MEMORY/UI_STRUCTURE.md`. **Raw HTML content audit of individual screens remains pending** due to the `StitchMCP` `download_file` frame-size error.

---

## 5. Build & Test Verification (Empirical)

- `pnpm install` — **PASS** (`Done in 4.8s`)
- `pnpm --filter @ddr/design-tokens build` — **PASS** (generated `tokens.css` & `tailwind-theme.css`, `tsc --noEmit` clean)
- `pnpm typecheck` — **PASS (`6/6` workspace packages)**
- `pnpm test` — **PASS (`20/20` unit tests)**:
  - `@ddr/design-tokens` (`5/5`): identity, exact hex values, WCAG AA (`>= 4.5:1`) contrast across light/dark/college/semantic pairs, native theme helpers, generated CSS checks
  - `@ddr/utils` (`5/5`)
  - `@ddr/api` (`10/10`)

---

## 6. Recommended Next Steps (Before Phase 2)

1. Owner reviews this Phase 1 report and optionally previews `packages/design-tokens/preview.html` (light/dark + mobile width).
2. If you want a line-by-line HTML audit of all 20 Stitch screens before coding Phase 2, export their HTML or enable Chrome remote debugging (`chrome://inspect/#remote-debugging`) so the browser agent can visually inspect the live Stitch canvas.
3. Supply official branding/logo & college data checklist (`docs/owner-data-checklist.md`) when ready.
4. Approve **Phase 2: Public Website (`apps/web`)**.

---

## Phase 1.1 Verification Addendum (`2026-12-22 22:57`)

### 1. Visual Verification — **PASS** (Playwright Headless Chromium)
Rendered `packages/design-tokens/preview.html` via Playwright Chromium (`0` console errors, all 3 Google Fonts loaded: `Instrument Sans`, `Plus Jakarta Sans`, `Spline Sans Mono`, `minBtnHeight: 44px`, `overflow: False` at both `1280px` and `390px`) and **visually inspected all 4 PNG screenshots**:
- `docs/design-audit/screenshots/preview-desktop-light.png` (`1280×900`, light `#FEF7FF`)
- `docs/design-audit/screenshots/preview-desktop-dark.png` (`1280×900`, dark `#151219`, button clicked → `"Switch to Light Theme"`)
- `docs/design-audit/screenshots/preview-mobile-light.png` (`390×844`, light, `tableScrollable: True`)
- `docs/design-audit/screenshots/preview-mobile-dark.png` (`390×844`, dark, `tableScrollable: True`)

**Real Bugs Caught & Fixed via Visual Inspection:**
1. **`--ddr-gold-container` / `--ddr-coral-container` undefined CSS variable mismatch:** `Gold Crest` and `Alert Accent` pills rendered transparent in all 4 initial screenshots because `generate-css.ts` (for `tailwind-theme.css`), `tailwind-preset.ts`, and `preview.html` referenced `--ddr-gold-container` / `--ddr-coral-container` while `tokens.css` defines `--ddr-gold-crest-container` / `--ddr-coral-rose-container`. **Fixed in all 3 files without changing any approved hex values**, and added an automated regression test in `src/index.test.ts` verifying every `var(--ddr-*)` reference exists in `tokens.css`.
2. **`Accent Violet` dark-mode swatch contrast:** Hardcoded `#FFFFFF` label text on dark `#C4B5FD` was unreadable. Updated `preview.html` to `var(--ddr-on-primary)`.
3. **Preview polish:** Balanced 6-swatch desktop grid (`minmax(180px, 1fr)`), `white-space: nowrap` on status pills. Re-captured & re-inspected all 4 screenshots — confirmed clean rendering.

**Mobile UX observation for Phases 2–3:** On `390px`, the horizontally scrollable table clips the right edge of `"Awaiting Official Data"` until scrolled; real mobile views should render **stacked cards** instead of wide multi-column tables.

### 2. StitchMCP 20-Screen HTML Download — **STILL BLOCKED (Root Cause Confirmed)**
- Confirmed `StitchMCP` recovered for lightweight metadata (`get_project` succeeded).
- Confirmed even a **single** sequential `download_file` call (`node_844198832552347332`) fails with `inbound JSON-RPC frame exceeded the configured maximum line length`, closing the MCP stdio connection.
- Per guidelines, we did **not** fetch credentialed `download_url` endpoints directly or recreate/redesign screens.
- **Supported workaround:** Export HTML/ZIP manually from https://stitch.google.com/projects/3113432204029017224 into `docs/stitch-export/` (or enable Chrome remote debugging at `chrome://inspect/#remote-debugging` if you want the browser agent to inspect the live authenticated Stitch canvas).
- Because raw HTML bodies of the 20 screens could not be downloaded, **we explicitly do NOT claim all 20 screens are purged of fabricated sample data yet** — only the 4 Stitch DS sticker sheets (`Badge`, `Button`, `Card`, `Table`) have been audited in full (unverified `"Government Recognised & Affiliated"` claim, lab wording, sample `"3"` and `"DDR-REF-001"` flagged).

### 3. Shared Component Inventory Completed
Authored `docs/design-audit/shared-component-specs.md` covering all 10 required reusable component groups (`TextField`/`Select`, `OtpInput`, `Dialog`/`ConfirmDialog`/`BottomSheet`, `Toast`, `Skeleton`, `EmptyState`/`ErrorState`/`OfflineBanner`, `Navigation`/`Sidebar`/`BottomTabs`, `Pagination`, `FileDropzone`, `SearchBar`/`FilterChip`).

### 4. Role Model Preserved & Missing Screens Triaged
- Removed unapproved separate `College Admin` portal proposal from `PROJECT_MEMORY/UI_STRUCTURE.md` (preserving `super_admin`, `principal`, `faculty`, `student`, `accountant`).
- Flagged for owner decision: Phase 0 `packages/contracts/src/enums.ts` still contains an unused `college_admin` enum string (left unchanged pending explicit owner instruction).
- Classified every missing screen/workflow into: **A. Required before initial implementation**, **B. Required in a later development phase**, **C. Optional enhancement**.

### 5. Post-Fix Automated Checks (Empirical)
- `pnpm --filter @ddr/design-tokens build` — **PASS**
- `pnpm typecheck` — **PASS (`6/6`)**
- `pnpm test` — **PASS (`20/20`, now including CSS var integrity assertion)**
