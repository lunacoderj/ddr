# DDR Group of Institutions — Future Cloudflare Staging Secret Setup Guide

> **DO NOT EXECUTE THESE COMMANDS YET.**
> This document records the exact future commands you will run **only after** local verification is signed off and you explicitly authorize staging deployment. Zero resources have been created and zero secrets have been uploaded.

---

## 1. Ordinary Worker Variables vs Encrypted Worker Secrets

| Type | Stored In | Visible in Git? | Examples |
|---|---|---|---|
| **Ordinary Worker Variables (`[env.staging.vars]`)** | `apps/api/wrangler.toml` | YES (non-secret mode flags only!) | `APP_ENV`, `APP_VERSION`, `STORAGE_PROVIDER`, `CACHE_PROVIDER`, `RATE_LIMIT_PROVIDER`, `OTP_PROVIDER`, `EMAIL_PROVIDER`, `PAYMENT_PROVIDER`, `CORS_ALLOWED_ORIGINS` |
| **Wrangler Bindings** | `apps/api/wrangler.toml` | YES (bucket/binding names only!) | `[[env.staging.r2_buckets]]` (`MEDIA_BUCKET` → `ddr-media-staging`), optional `[[env.staging.hyperdrive]]` |
| **Encrypted Worker Secrets** | Cloudflare Workers secret store (`wrangler secret put --env staging`) | **NO — NEVER commit or put in `wrangler.toml`!** | `DATABASE_URL`, `FIREBASE_WEB_API_KEY`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `EMAIL_API_KEY`, `EMAIL_FROM`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` |

> **IMPORTANT:** Do **NOT** configure `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, or `SUPABASE_URL` in Cloudflare Worker secrets — the runtime does not use Supabase REST APIs.

---

## 2. Pre-Deploy Manual Checklist (Edit `apps/api/wrangler.toml` First)

1. Provision an isolated **private** R2 bucket named `ddr-media-staging` (do **not** enable public access or `R2_PUBLIC_BASE_URL` for attachments).
2. Uncomment `[[env.staging.r2_buckets]]` in `apps/api/wrangler.toml`:
   ```toml
   [[env.staging.r2_buckets]]
   binding = "MEDIA_BUCKET"
   bucket_name = "ddr-media-staging"
   ```
3. Replace placeholder `CORS_ALLOWED_ORIGINS` in `[env.staging.vars]` with your **exact** staging web & admin URLs (no trailing slashes, no wildcards):
   ```toml
   CORS_ALLOWED_ORIGINS = "https://staging.YOUR-DOMAIN,https://admin-staging.YOUR-DOMAIN"
   ```
4. Uncomment the hourly Cron Trigger in `apps/api/wrangler.toml` so `scheduled()` purges expired auth challenges/sessions:
   ```toml
   [env.staging.triggers]
   crons = ["0 * * * *"]
   ```

---

## 3. Future Staging Database Migration Commands (Run From Your PC — NOT Worker!)

```powershell
# Use DIRECT connection (port 5432), NEVER the transaction pooler (6543)
$env:DATABASE_DIRECT_URL = "postgresql://USER:PASSWORD@HOST:5432/postgres?sslmode=require"

# 1. Take backup snapshot first (recommended)
# pg_dump --format=custom --no-owner "$env:DATABASE_DIRECT_URL" -f ddr-staging-pre-migrate.dump

# 2. Apply migrations 0000-0008 + harden __ddr_schema_migrations RLS/revokes
Set-Location "C:\Users\user\Desktop\Projects\ddr-group-of-institutions"
pnpm --filter @ddr/db db:migrate

# 3. Seed strictly the 3 verified colleges (ZERO fake institutional data!)
pnpm --filter @ddr/db db:seed

# 4. Clear secret from shell memory
Remove-Item Env:DATABASE_DIRECT_URL
```

---

## 4. Future Cloudflare Staging Secret Commands (Execute Manually When Authorized)

Run from `C:\Users\user\Desktop\Projects\ddr-group-of-institutions\apps\api`:

```powershell
Set-Location "C:\Users\user\Desktop\Projects\ddr-group-of-institutions\apps\api"

# Supabase PostgreSQL (pooled port 6543 for runtime — prefer dedicated restricted role once tested)
npx wrangler secret put DATABASE_URL --env staging

# Firebase Auth & Admin REST (server-only!)
npx wrangler secret put FIREBASE_WEB_API_KEY --env staging
npx wrangler secret put FIREBASE_PROJECT_ID --env staging
npx wrangler secret put FIREBASE_CLIENT_EMAIL --env staging
npx wrangler secret put FIREBASE_PRIVATE_KEY --env staging

# Resend Email OTP
npx wrangler secret put EMAIL_API_KEY --env staging
npx wrangler secret put EMAIL_FROM --env staging

# Upstash Redis (Free or Paid — distributed rate limiting & cache)
npx wrangler secret put UPSTASH_REDIS_REST_URL --env staging
npx wrangler secret put UPSTASH_REDIS_REST_TOKEN --env staging

# Razorpay TEST MODE ONLY (rzp_test_* — live keys strictly forbidden in staging!)
npx wrangler secret put RAZORPAY_KEY_ID --env staging
npx wrangler secret put RAZORPAY_KEY_SECRET --env staging
npx wrangler secret put RAZORPAY_WEBHOOK_SECRET --env staging
```

*(Wrangler prompts interactively for each value — paste carefully and never save secret values into shell scripts or Git.)*

---

## 5. Future Deploy & Verification Commands (Do NOT Run Yet)

```powershell
# Deploy staging Worker ONLY (after all secrets + R2 + CORS are set)
npx wrangler deploy --env staging

# List configured secret NAMES (values are never displayed)
npx wrangler secret list --env staging
```

---

## 6. Separate Frontend Hosting Variables (Public URLs ONLY)

Configure separately on Cloudflare Pages / Vercel / EAS Build:
- **`apps/web`:** `NEXT_PUBLIC_API_BASE_URL` = staging Worker URL (optional server-only `DDR_API_BASE_URL`)
- **`apps/admin`:** `NEXT_PUBLIC_API_BASE_URL` = staging Worker URL, `NEXT_PUBLIC_PUBLIC_WEB_URL` = staging Web URL
- **`apps/mobile`:** `EXPO_PUBLIC_APP_ENV` = `staging`, `EXPO_PUBLIC_API_BASE_URL` = staging Worker URL, `EXPO_PUBLIC_API_TIMEOUT_MS` = `8000`
