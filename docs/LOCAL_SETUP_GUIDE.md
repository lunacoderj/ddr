# DDR Group of Institutions — Local Setup & Testing Guide (Windows PowerShell 5.1)

This guide uses the **free-first, local-only** development strategy. No paid plans, Docker, Android emulators, or deployments are required.

---

## 1. Environment Files Prepared Locally

| App | File Location | Git Status | Purpose |
|---|---|---|---|
| **Backend API** | `apps/api/.dev.vars` | **GITIGNORED** | Local Wrangler dev variables (pre-created with safe blank placeholders!) |
| **Backend API Example** | `apps/api/.dev.vars.example` | Tracked template | Reference template |
| **Super Admin Console** | `apps/admin/.env.local.example` | Tracked template | Copy to `apps/admin/.env.local` (gitignored) |
| **Public Website** | `apps/web/.env.local.example` | Tracked template | Copy to `apps/web/.env.local` (gitignored) |
| **Android Mobile** | `apps/mobile/.env.example` | Tracked template | Copy to `apps/mobile/.env.local` (gitignored) |

To create your local frontend env files (optional when pointing at `http://localhost:8787`):

```powershell
Set-Location "C:\Users\user\Desktop\Projects\ddr-group-of-institutions"
Copy-Item "apps\admin\.env.local.example" "apps\admin\.env.local"
Copy-Item "apps\web\.env.local.example" "apps\web\.env.local"
Copy-Item "apps\mobile\.env.example" "apps\mobile\.env.local"
```

*(Keep `apps/api/.dev.vars` using `APP_ENV="development"` and local adapters until you want to test real free-tier external services.)*

---

## 2. Running Full Local Verification (Zero External Credentials Required!)

```powershell
Set-Location "C:\Users\user\Desktop\Projects\ddr-group-of-institutions"

# 1. Workspace typecheck (10/10 packages)
pnpm -r typecheck

# 2. Non-API automated tests (design-tokens, utils, db, admin, web, mobile)
pnpm --filter @ddr/design-tokens test
pnpm --filter @ddr/utils test
pnpm --filter @ddr/db test
pnpm --filter @ddr/admin test
pnpm --filter @ddr/web test
pnpm --filter @ddr/mobile test

# 3. Full sequential API test suite (recommended on 8 GB RAM Windows laptops)
node --experimental-strip-types --test --test-concurrency=1 apps/api/src/*.test.ts

# 4. Production builds & local Wrangler dry-runs (does NOT deploy!)
pnpm --filter @ddr/api build
pnpm --filter @ddr/admin build
pnpm --filter @ddr/web build
Set-Location "C:\Users\user\Desktop\Projects\ddr-group-of-institutions\apps\api"
npx wrangler deploy --dry-run
npx wrangler deploy --env staging --dry-run
```

---

## 3. Running Dev Servers Locally (Optional)

Run each in its own PowerShell window:

```powershell
# Terminal 1 — Hono API Worker locally on http://127.0.0.1:8787
Set-Location "C:\Users\user\Desktop\Projects\ddr-group-of-institutions\apps\api"
npx wrangler dev

# Terminal 2 — Public Website on http://localhost:3000
Set-Location "C:\Users\user\Desktop\Projects\ddr-group-of-institutions"
pnpm --filter @ddr/web dev

# Terminal 3 — Super Admin Console on http://localhost:3001
Set-Location "C:\Users\user\Desktop\Projects\ddr-group-of-institutions"
pnpm --filter @ddr/admin dev
```

*(When `DATABASE_URL` in `apps/api/.dev.vars` is blank, database-backed API routes honestly return `503 DATABASE_UNAVAILABLE` — zero mock persistence.)*

---

## 4. What Passes Offline vs What Is Blocked Pending Credentials

### Passes 100% Offline (No External Credentials Needed)
- All `78/78` automated tests (embedded PGlite PostgreSQL + isolated local adapters)
- Full `0000`–`0008` migration, RLS, trigger, and rollback chain verification
- `__ddr_schema_migrations` RLS & privilege revocation tests
- All Auth V2, RBAC, Accountant ECDSA P-256 workstation binding/replacement, Feedback magic-byte/header, Bulk Import, and Excel `.xlsx` roundtrip tests
- Full TypeScript typecheck (`10/10`) and production builds (`api`, `admin`, `web`, Wrangler `dev`/`staging` dry-runs)

### Blocked Until You Supply External Staging/Dev Credentials
- Live **Supabase PostgreSQL** connection, Supavisor port `6543` pooling, and remote `db:migrate` (`DATABASE_URL`, `DATABASE_DIRECT_URL`)
- Live **Firebase Auth** REST user creation, password reset, and Google OAuth2 RS256 token exchange (`FIREBASE_*`)
- Live **Resend** email OTP delivery (`EMAIL_API_KEY`, `EMAIL_FROM`)
- Live **Cloudflare R2** private attachment bucket upload/download (`MEDIA_BUCKET`)
- Live **Upstash Redis** cross-isolate rate limiting (`UPSTASH_REDIS_REST_*`)
- Live **Razorpay Test Mode** checkout & webhooks — **deferred to Phase 8** (`RAZORPAY_*`)

---

## 5. Verify Git Secret Protection Anytime

```powershell
Set-Location "C:\Users\user\Desktop\Projects\ddr-group-of-institutions"
git check-ignore -v apps/api/.dev.vars apps/admin/.env.local apps/web/.env.local apps/mobile/.env.local service-account-test.json firebase-admin-key.json
git ls-files | Select-String '(^|/)(\.env|\.dev\.vars)'
```

Expected: all secret files are reported as **ignored**, and `git ls-files` shows **only** `*.example` templates!
