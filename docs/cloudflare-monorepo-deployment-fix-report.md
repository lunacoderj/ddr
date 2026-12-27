# Cloudflare Monorepo Deployment Fix Report

- **Date:** 2026-12-27
- **Target Worker:** `@ddr/api` (`apps/api`, Hono backend)
- **Wrangler Configuration:** `apps/api/wrangler.toml` (`name = "ddr-group-api"`, `main = "src/index.ts"`, `compatibility_date = "2024-12-01"`, `compatibility_flags = ["nodejs_compat"]`)
- **Deployment Executed Remotely?** **NO** *(local verification only — awaiting owner approval and credentials)*

---

## 1. Root Cause

Cloudflare Workers Builds ran from the **monorepo root (`/`)**, executed `pnpm install --frozen-lockfile` and `pnpm run build` (all 7 Turbo tasks incl. `apps/web`), and then ran `npx wrangler deploy` **from the repository root**.

Because the monorepo root contains `pnpm-workspace.yaml` (`apps/*`, `packages/*`) and intentionally has **no** root `wrangler.toml` / `wrangler.jsonc`, Wrangler aborted with:

> `"The Cloudflare application detection logic has been run in the root of a workspace instead of targeting a specific project."`

A secondary pnpm pitfall was also prevented: `pnpm --filter @ddr/api deploy` invokes pnpm's **built-in `deploy` subcommand**, NOT `package.json`'s `scripts.deploy`. Using **`pnpm --filter @ddr/api run deploy`** (with `run`) invokes `wrangler deploy` inside `apps/api` safely.

---

## 2. Files Modified

1. `apps/api/package.json` — added explicit Worker scripts:
   - `"deploy": "wrangler deploy"`
   - `"deploy:dry-run": "wrangler deploy --dry-run"`
2. `package.json` (root) — added workspace-safe shortcut scripts:
   - `"build:api": "pnpm --filter @ddr/api build"`
   - `"deploy:api": "pnpm --filter @ddr/api run deploy"`
   - `"deploy:api:dry-run": "pnpm --filter @ddr/api run deploy:dry-run"`

**Preserved unchanged:**
- Monorepo layout (`apps/*`, `packages/*`)
- `apps/api/wrangler.toml` (no secrets added; no auth/RBAC/security changed)
- `apps/api/src/index.ts` (Hono Module Worker entry point exporting `default createApp()`)
- `apps/web` and `apps/admin` deployment separation (NOT deployed as Workers)

---

## 3. Correct Cloudflare Workers Builds Settings

Use **Repository Root (`/`)** so pnpm has full access to `pnpm-workspace.yaml`, `pnpm-lock.yaml`, and all `workspace:*` packages (`@ddr/contracts`, `@ddr/db`, `@ddr/utils`):

| Setting | Exact Value |
| --- | --- |
| **Root directory** | `/` *(leave blank / repo root)* |
| **Build command** | `pnpm --filter @ddr/api build` |
| **Deploy command** | `pnpm --filter @ddr/api run deploy` *(or `pnpm run deploy:api`)* |
| **Wrangler config used** | `apps/api/wrangler.toml` *(auto-picked because `run deploy` executes inside `apps/api`)* |
| **Required build env var** | `PNPM_VERSION=9.15.9` |

### Why Shared Workspace Packages Work Without Pre-Building `dist/`
- `@ddr/contracts`, `@ddr/db`, and `@ddr/utils` export TypeScript source directly (`"./src/index.ts"`).
- Wrangler's built-in `esbuild` bundler resolves workspace symlinks from the pnpm root `node_modules` and compiles all imports directly from `apps/api/src/index.ts` into a single Worker bundle (`1423.94 KiB` / `228.23 KiB` gzip).

---

## 4. Local Validation Results (All Passed)

| Check | Command | Exit Code | Result |
| --- | --- | --- | --- |
| Lockfile install | `pnpm install --frozen-lockfile` | `0` | PASS (all 11 workspace projects, `pnpm v9.15.9`, 10.4s) |
| Full typecheck | `pnpm -r typecheck` | `0` | PASS (`10/10` packages) |
| Full API test suite | `pnpm --filter @ddr/api test` | `0` | PASS (`30/30` tests, `15/15` suites) |
| Direct Wrangler dry-run | `pnpm --filter @ddr/api exec wrangler deploy --dry-run` | `0` | PASS (`1423.94 KiB / gzip: 228.23 KiB`, Wrangler `3.114.17`) |
| Root script dry-run | `pnpm run deploy:api:dry-run` | `0` | PASS (`1423.94 KiB / gzip: 228.23 KiB`) |

---

## 5. Remaining Blockers Before Remote Production Deploy

1. **Top-level `[vars]` in `apps/api/wrangler.toml` are currently `development` defaults** (`APP_ENV = "development"`, `OTP_PROVIDER = "dev_simulator"`, `STORAGE_PROVIDER = "local"`, `CACHE_PROVIDER = "memory"`, `RATE_LIMIT_PROVIDER = "memory"`, `EMAIL_PROVIDER = "console"`).
   - For a **dev/staging** Worker deploy on Cloudflare Free, these defaults intentionally allow boot testing (returning `503 DATABASE_UNAVAILABLE` until `DATABASE_URL` is set).
   - For **production**, the Worker's boot guard rejects `dev_simulator`, `console`, `local`, and `memory`! You must configure production vars (`APP_ENV=production`, real DLT SMS, R2, Upstash, Resend) before deploying with `--env production`.
2. **Wrangler v3 Notice:** Installed version is `wrangler 3.114.17` (`update available 4.177.0`). Works cleanly today; upgrading to Wrangler v4 is optional later.
3. **Secrets Not Yet Provisioned:** `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, etc. are not set in Cloudflare yet.

---

## 6. Step-by-Step Setup Guide: Supabase + Cloudflare Credentials

### Part A — Create & Configure Supabase (Free Plan for Dev/Testing)

1. Go to https://supabase.com and sign in → click **New project**.
2. Choose **Organization**, set **Project name** (e.g. `ddr-campus-dev`), generate a strong **Database password** (save it in your password manager), choose **Mumbai (`ap-south-1`)**, and select **Free** plan → **Create new project**.
3. Wait ~1–2 minutes for provisioning.
4. Copy your **API keys** from **Project Settings → API**:
   - `SUPABASE_URL` → *Project URL* (`https://<PROJECT_REF>.supabase.co`)
   - `SUPABASE_ANON_KEY` → *anon public* key
   - `SUPABASE_SERVICE_ROLE_KEY` → *service_role* key (**server-only — NEVER put in `NEXT_PUBLIC_*`, `apps/web`, `apps/admin`, or `apps/mobile`!**)
5. Copy your **PostgreSQL connection strings** from **Connect** (top bar):
   - **`DATABASE_URL` (for Worker runtime / pooled):** select **Transaction pooler (port `6543`)** → copy URI and add `?sslmode=require` (replace `[YOUR-PASSWORD]` with your DB password).
   - **`DATABASE_DIRECT_URL` (for migrations/seeds CLI only):** select **Direct connection (port `5432`)** → copy URI and add `?sslmode=require`.
6. *(When ready to apply migrations `0000`–`0005` + verified 3 colleges seed — do NOT run until you approve):*
   - In `packages/db`, set `DATABASE_DIRECT_URL` in your local shell (never commit it!), then run:
     - `pnpm --filter @ddr/db db:migrate`
     - `pnpm --filter @ddr/db db:seed` *(seeds ONLY the 3 verified colleges — zero fake students/faculty)*

### Part B — Configure Cloudflare Workers Builds (Free Plan)

1. Go to https://dash.cloudflare.com → **Workers & Pages** → select your connected `ddr` Worker (or **Create → Import a repository** → select `lunacoderj/ddr`).
2. Under **Settings → Builds → Build configuration**, set:
   - **Root directory:** `/` *(empty / repo root)*
   - **Build command:** `pnpm --filter @ddr/api build`
   - **Deploy command:** `pnpm --filter @ddr/api run deploy`
3. Under **Settings → Builds → Build variables**, add:
   - `PNPM_VERSION` = `9.15.9`
4. Under **Settings → Variables and Secrets**, add encrypted **Secrets** (Click **Add → Secret**):
   - `DATABASE_URL` = *(Supabase Transaction Pooler URI on port `6543` with `?sslmode=require`)*
   - `SUPABASE_URL` = `https://<PROJECT_REF>.supabase.co`
   - `SUPABASE_ANON_KEY` = *(anon key)*
   - `SUPABASE_SERVICE_ROLE_KEY` = *(service_role key — server-only)*
   - *(Do NOT add `DATABASE_DIRECT_URL` to Cloudflare Worker runtime — keep it only on your local machine for CLI migrations.)*
5. **For local Wrangler CLI testing** (optional):
   - Copy `apps/api/.dev.vars.example` → `apps/api/.dev.vars` (gitignored) and paste the same dev placeholders locally.
   - Authenticate CLI once: `pnpm --filter @ddr/api exec wrangler login`
   - Push a secret via CLI (alternative to dashboard UI):
     - `pnpm --filter @ddr/api exec wrangler secret put DATABASE_URL`
     - `pnpm --filter @ddr/api exec wrangler secret put SUPABASE_URL`
     - `pnpm --filter @ddr/api exec wrangler secret put SUPABASE_ANON_KEY`
     - `pnpm --filter @ddr/api exec wrangler secret put SUPABASE_SERVICE_ROLE_KEY`
6. **Before deploying to your real production domain later:**
   - Update `CORS_ALLOWED_ORIGINS` (comma-separated exact origins of your deployed `apps/web` and `apps/admin` domains — no trailing slashes).
   - Switch to real production providers (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, Cloudflare R2 bucket binding `MEDIA_BUCKET`, Indian DLT SMS gateway, Resend email, and Razorpay Live credentials) — never run `dev_simulator` in production.
7. **Deploying `apps/web` and `apps/admin` separately:**
   - Do **NOT** deploy `apps/web` or `apps/admin` through `apps/api`'s Worker build. Host them separately (e.g., Vercel or Cloudflare Pages Next.js integration) and set `NEXT_PUBLIC_API_BASE_URL` to your deployed Worker URL (`https://ddr-group-api.<subdomain>.workers.dev`).

---

## 7. Quick Local Reference Commands

```powershell
# Always verify from monorepo root before pushing:
pnpm install --frozen-lockfile
pnpm -r typecheck
pnpm --filter @ddr/api test
pnpm run deploy:api:dry-run

# Only run when explicitly ready to deploy remotely:
pnpm --filter @ddr/api run deploy
```
