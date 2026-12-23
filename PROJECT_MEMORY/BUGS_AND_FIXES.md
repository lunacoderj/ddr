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
- **Status**: Open minor advisory (Expo Android Hermes export succeeded cleanly; align React version before Expo Go device testing / Phase 10).
