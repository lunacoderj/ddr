# Bugs & Fixes

## Active Bugs
None.

## Resolved Bugs

### 2026-12-22 — `corepack enable` EPERM in non-elevated Windows shell
- **Symptoms**: `corepack enable` failed with `EPERM: operation not permitted, open 'C:\Program Files\nodejs\pnpm'`.
- **Root Cause**: Non-admin PowerShell cannot write shim files into `C:\Program Files\nodejs\`.
- **Affected Files**: Environment setup (no repo files affected).
- **Fix**: Installed `pnpm@9` (`9.15.9`) via `npm install -g pnpm@9` into user-writable prefix `C:\Users\user\AppData\Roaming\npm` (already on `PATH`).
- **Testing**: `pnpm --version` returned `9.15.9`; `pnpm install` succeeded.
- **Status**: Fixed

### 2026-12-22 — `@ddr/api-client` missing DOM lib types during `tsc --noEmit`
- **Symptoms**: `TS2304: Cannot find name 'RequestInit'` / `'fetch'`, `TS2552: Cannot find name 'Headers'`.
- **Root Cause**: Inherited `tsconfig.base.json` only included `lib: ["ES2022"]`.
- **Affected Files**: `packages/api-client/tsconfig.json`.
- **Fix**: Added `"lib": ["ES2022", "DOM"]` to `packages/api-client/tsconfig.json`.
- **Testing**: `pnpm typecheck` passed `6/6`.
- **Status**: Fixed

### 2026-12-22 — Node 24 native ESM resolution error in `@ddr/api:test`
- **Symptoms**: `ERR_MODULE_NOT_FOUND` importing `packages/contracts/src/enums` from `packages/contracts/src/index.ts`.
- **Root Cause**: `node --experimental-strip-types` requires explicit `.ts` file extensions on relative ESM imports.
- **Affected Files**: `packages/config/tsconfig.base.json`, `packages/contracts/src/index.ts`, `packages/contracts/src/env.ts`.
- **Fix**: Added `"allowImportingTsExtensions": true` to `tsconfig.base.json` and updated relative imports in `packages/contracts` to explicit `.ts` extensions.
- **Testing**: `pnpm typecheck` passed `6/6` and `pnpm test` passed `15/15`.
- **Status**: Fixed

### 2026-12-22 — `StitchMCP` `download_file` JSON-RPC frame size exceeded
- **Symptoms**: Even a single sequential `download_file` call (`node_844198832552347332`) returned `inbound JSON-RPC frame exceeded the configured maximum line length`, closing the `StitchMCP` stdio connection (while `get_project` works).
- **Root Cause**: Returned HTML payload exceeds the MCP client's JSON-RPC line-length ceiling.
- **Affected Files**: External MCP tool transport (no repo code broken).
- **Status**: Active blocker for raw 20-screen HTML inspection (workaround: export HTML/ZIP from Stitch UI into `docs/stitch-export/`).

### 2026-12-22 — Chrome DevTools remote debugging unavailable for `browser` subagent
- **Symptoms**: `mcp_chrome_devtools_list_pages` failed with `Could not find DevToolsActivePort` (`ENOENT`).
- **Root Cause**: Chrome was running without remote debugging enabled (`chrome://inspect/#remote-debugging`).
- **Workaround / Status**: **Resolved for local previews** using Playwright headless Chromium (`4/4` screenshots captured & visually inspected). Still needed only if inspecting the private live Stitch web UI.

### 2026-12-22 — Undefined `--ddr-gold-container` / `--ddr-coral-container` CSS vars
- **Symptoms**: Visual inspection of `preview.html` screenshots showed `Gold Crest` and `Alert Accent` pills had no background color in light or dark mode.
- **Root Cause**: `generate-css.ts` (`tailwind-theme.css`), `tailwind-preset.ts`, and `preview.html` referenced `--ddr-gold-container` / `--ddr-coral-container`, while `tokens.css` defines `--ddr-gold-crest-container` / `--ddr-coral-rose-container`.
- **Affected Files**: `packages/design-tokens/scripts/generate-css.ts`, `tailwind-theme.css`, `src/tailwind-preset.ts`, `preview.html`, `src/index.test.ts`.
- **Fix**: Aligned all references to `--ddr-gold-crest-container` / `--ddr-on-gold-crest-container` / `--ddr-coral-rose-container` / `--ddr-on-coral-rose-container` (no hex values changed) and added an automated test asserting every `var(--ddr-*)` exists in `tokens.css`.
- **Testing**: `pnpm test` (`20/20`) + Playwright re-capture confirmed pills render cleanly in all 4 modes.
- **Status**: Fixed

### 2026-12-22 — Low contrast on `Accent Violet` swatch label in dark mode
- **Symptoms**: `"highlight"` text hardcoded `#FFFFFF` on dark-mode `#C4B5FD`.
- **Affected Files**: `packages/design-tokens/preview.html`.
- **Fix**: Switched label foreground to `var(--ddr-on-primary)`.
- **Testing**: Confirmed visually in `preview-desktop-dark.png` & `preview-mobile-dark.png`.
- **Status**: Fixed

### 2026-12-22 — `apps/web` `next start` missing routes in `app-paths-manifest.json` (Next.js `15.5.31`)
- **Symptoms**: Initial `next start` returned `500` (`ENOENT: required-server-files.json`). After adding `outputFileTracingRoot` to `apps/web/next.config.ts` and rebuilding cleanly, `required-server-files.json` was generated, **but** `next start` returned `404` on `/` because `.next/server/app-paths-manifest.json` only listed `"/_not-found/page"` even though all 21 HTML/RSC/JS files exist in `.next/server/app/`.
- **Status**: Open (workaround for local dev verification: `next dev` serves all `17/17` routes `200 OK`). Must resolve (e.g., pin compatible Next.js patch or test `output: "standalone"` / `@opennextjs/cloudflare`) before Phase 11 deployment.
- **Affected Files**: `apps/web/next.config.ts`, `apps/web/package.json` (`next: ^15.1.7` resolved `15.5.31`).

### 2026-12-22 — `PublicCollege` missing `id` required by `PublishableRecord`
- **Symptoms**: `tsc --noEmit` failed in `apps/web/src/lib/public-data.ts`.
- **Fix**: Extended `PublicCollege extends PublishableRecord` in `packages/contracts/src/public.ts` and added `id` to the 3 colleges in `apps/web/src/lib/public-data.ts`.
- **Status**: Fixed (`pnpm typecheck` `7/7`).

### 2026-12-23 — `@ddr/mobile` `MaterialIcons` `ColorValue` type error
- **Symptoms**: `tsc --noEmit` reported `Type '____ColorValue_Internal' is not assignable to type 'string | NativeColorValue | undefined'` in `apps/mobile/src/app/(public)/_layout.tsx`.
- **Fix**: Cast `color as string` on all 5 tab icons.
- **Testing**: `pnpm typecheck` (`8/8`) and `expo export --platform android` passed.
- **Status**: Fixed

### 2026-12-23 — `react-native 0.89.1` peer warning (`react@19.0.0` vs `^19.3.0`)
- **Symptoms**: `pnpm install` warned unmet peer `react@^19.3.0` (`found 19.0.0`) inside `apps/mobile`.
- **Fix**: Aligned `react` to `19.3.0` (matching Expo SDK 58 bundled `react` & `react-dom@19.3.0`).
- **Testing**: `pnpm install` completed cleanly with zero peer warnings; `pnpm -r typecheck` (`9/9`) and `export:android` passed.
- **Status**: Fixed

### 2026-12-23 — Linux `turbo run typecheck` `Exec format error (os error 8)`
- **Symptoms**: Running `pnpm typecheck` (`turbo run typecheck`) inside the remote Linux VM exited with `unable to spawn child process: Exec format error (os error 8)`.
- **Workaround / Status**: Open tooling advisory for `turbo@2.11.17` spawning in this Linux container; `pnpm -r typecheck` and `pnpm -r --if-present test` execute all workspace packages cleanly (`9/9`, `31/31`).

### 2026-12-23 — `@ddr/mobile` touch targets, tablet card alignment, and font asset bloat
- **Symptoms**: `See all` (`36px`), clear search button (`36×36`), filter/college chips (`40px`) fell below `44px`; barrel `@expo-google-fonts/*` imports bundled ~22 unused font files; tablet college cards had unequal heights; horizontal filter chips clipped labels on narrow screens.
- **Fix**: Raised all interactive targets to `>= 44px`, switched tab bar to `useSafeAreaInsets().bottom`, switched font imports to weight-specific subpaths (6 `.ttf` files), set `alignItems: "stretch"` + `flex: 1` on tablet college cards, and wrapped `FilterBar` chips cleanly.
- **Testing**: Visually verified across 16 Playwright screenshots (`0` overflow, `0` errors).
- **Status**: Fixed

### 2026-12-24 — Phase 3.1 `FloatingTabBar` SDK 58 props, `MoreScreen` overlap, and hero CTA wrap
- **Symptoms**: (1) `tsc --noEmit` reported missing `navigation` prop on custom `tabBar` in Expo SDK 58 / React Navigation 8 (uses `emitter`, `navigateToTab`, `insets`); (2) `"INSTITUTION"` heading overlapped the bottom purple curved hero edge on `MoreScreen`; (3) `"Admission Enquiry"` / `"Explore Courses"` wrapped to 2 lines on `360px`–`390px` phone widths.
- **Fix**: Updated `FloatingTabBar` to match the SDK 58 `emitter`/`navigateToTab`/`insets` signature with guarded `defaultPrevented` check; added `overlapHero={false}` on `MoreScreen`; used single-line `"Enquiry"` / `"Courses"` on phones (keeping full labels on tablets).
- **Testing**: `pnpm -r typecheck` (`9/9`), `pnpm -r test` (`31/31`), `export:android` (`3.2MB`), and 23 Playwright screenshots (`0` errors, `0` overflow, `0` touch issues `< 44px`).
- **Status**: Fixed

### 2026-12-24 — Phase 4 `protect_super_admin_profile()` NULL-boolean bypass & rollback/route fixes
- **Symptoms**: (1) PGlite test caught that `UPDATE user_profiles SET full_name = 'Hijacked'` succeeded when `app.current_actor_is_super_admin` was unset (`current_setting(..., true)` returned `NULL`, so `NOT (NULL = 'true')` evaluated falsy in PL/pgSQL); (2) `rollback/0000_phase4_rollback.sql` omitted `DROP TYPE IF EXISTS public.refund_kind;`; (3) `apps/api/src/routes/public.ts` had an unused direct `zod` import failing `tsc --noEmit`.
- **Fix**: Wrapped GUC comparison with `COALESCE(current_setting('app.current_actor_is_super_admin', true) = 'true', false)`; added `refund_kind` drop to rollback SQL; removed direct `zod` import and used structural `issues` type.
- **Testing**: `@ddr/db` (`4/4` on PGlite), `@ddr/api` (`14/14`), `pnpm -r typecheck` (`8/8`), `wrangler deploy --dry-run` (`856.41 KiB`).
- **Status**: Fixed

### 2026-12-24 — Phase 5 SQL column, PUBLIC function grant, and shared token fixes
- **Symptoms**: (1) `getStudentOwnAttendance` returned `503` because query referenced `subjects.name` instead of `subjects.title`; (2) `get_class_*_attendance_average*` functions relied only on `REVOKE ... FROM anon` without revoking default PostgreSQL `PUBLIC` execute grant; (3) `auth-repository.ts` shorthand `newMobileE164`, missing `ROLE_LABELS` export in `@ddr/contracts`, mobile `soft.surfaceSunken` token typo, and `ApiContext` rejecting `AuthVariables`.
- **Fix**: Switched to `sub.title`; added explicit `REVOKE ALL ON FUNCTION ... FROM PUBLIC, anon;`; fixed `newMobileE164: newPhoneE164`; exported `ROLE_LABELS` from `@ddr/contracts`; switched mobile input to `soft.surfaceInset`; widened `ApiContext` `Variables` to `any`.
- **Testing**: `pnpm -r typecheck` (`8/8`), `pnpm -r --if-present test` (`41/41`), Wrangler dry-run (`953.20 KiB`), `next build` (`22/22`), Android export (`3.2MB`).
- **Status**: Fixed
