# Free-First Strategy & Production Upgrade Matrix

DDR Group of Institutions is currently in **development & testing** with **no paid subscriptions purchased**. All infrastructure runs behind environment-driven adapters (`apps/api/src/adapters/`) so upgrading to production tiers requires **config/secret updates only** — no application rewrite.

| Service / Layer | Dev / Free-First Option | Known Free-Tier / Local Limitations | Production Upgrade Path | Config Keys to Switch |
| :--- | :--- | :--- | :--- | :--- |
| **Backend API** (`apps/api`) | Local Hono + `wrangler dev --local` / Cloudflare Workers Free | Workers Free: `100,000` req/day, `10 ms` CPU time per request, no Paid Queues/Durable Objects guarantees; cold/burst limits under 500 concurrent users | Cloudflare Workers Paid | Deploy `--env production`, enable Hyperdrive if needed |
| **Database** (`packages/db`) | **Supabase Free** (Postgres) or local Postgres | Supabase Free: `500 MB` DB storage, pauses after ~7 days inactivity, limited concurrent connections, no PITR backups, max 2 active free projects | Supabase Pro (8 GB+, no auto-pause, daily/PITR backups, higher pooler limits) | `DATABASE_URL`, `DATABASE_DIRECT_URL`, `SUPABASE_*` |
| **File / Media Storage** | `STORAGE_PROVIDER=local` (ephemeral in-memory dev adapter) or **Cloudflare R2 Free** | Local adapter resets on restart & is NOT persistent across runs. R2 Free: `10 GB` storage, limited Class A/B ops/month | Cloudflare R2 Paid + custom CDN domain + lifecycle rules | `STORAGE_PROVIDER=r2`, `MEDIA_BUCKET` binding, `R2_PUBLIC_BASE_URL` |
| **Cache & Rate Limiting** | `memory` adapter (single-isolate TTL map & window counter) | **Not shared** across multiple Cloudflare Workers isolates; resets on restart; unsafe for production traffic spikes (500 concurrent users) | **Upstash Redis Free** (limited commands/day) → **Upstash Redis Paid** | `CACHE_PROVIDER=upstash`, `RATE_LIMIT_PROVIDER=upstash`, `UPSTASH_REDIS_REST_*` |
| **OTP / SMS** | `OTP_PROVIDER=dev_simulator` (**strictly blocked in production**) | No real SMS delivered; logs 6-digit code in dev terminal & returns `devPreviewCode` only in non-prod. **Never** usable for real users | Indian **DLT-compliant SMS gateway** (e.g., MSG91, Fast2SMS, Kaleyra) with registered Entity ID & templates | `OTP_PROVIDER=dlt_sms`, `DLT_SMS_*` |
| **Email** | `EMAIL_PROVIDER=console` (dev terminal log only; **blocked in prod**) | No real email delivered | Resend / Postmark / SES / SMTP (free starter quotas exist for dev testing) | `EMAIL_PROVIDER=resend` (or `smtp`), `EMAIL_API_KEY`, `EMAIL_FROM` |
| **Payments** | `PAYMENT_PROVIDER=unconfigured` (fails closed) → **Razorpay Test Mode** (`razorpay_test`) | Test Mode accepts test cards/UPI only; no real settlement. **No mock payment success** is implemented | **Razorpay Live Mode** (`razorpay_live`) after KYC & webhook setup | `PAYMENT_PROVIDER=razorpay_live`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` |
| **Mobile Builds & Simulator** | Expo Go (free) on physical Android device + **EAS Build Free** | EAS Free has monthly build quota & shared queue wait times. Host `7.7 GB` RAM & `jdk-25` limit local emulator/Gradle builds | EAS Production / Starter plan + Google Play Console developer account | `EXPO_TOKEN`, `extra.eas.projectId`, EAS Secrets |
| **Design Exploration** | Existing connected **Stitch MCP** (free allowance) | Rate/generation limits apply on free allowance | Paid Stitch plan only if owner desires | No app env keys needed |
| **Local Tooling** | `pnpm 9.15.9`, `git`, Node `v24.9.0`, Wrangler local | No Docker installed (cannot run local Supabase container); `jdk-25` incompatible with most AGP local builds | CI/CD on GitHub Actions | N/A |

## Production Safety Guarantees Built Into Phase 0
`packages/contracts/src/env.ts` **refuses to boot** when `APP_ENV=production` or `NODE_ENV=production` if ANY of the following are set:
- `OTP_PROVIDER=dev_simulator`
- `EMAIL_PROVIDER=console`
- `STORAGE_PROVIDER=local`
- `CACHE_PROVIDER=memory`
- `RATE_LIMIT_PROVIDER=memory`
- `PAYMENT_PROVIDER=razorpay_test`
- `RAZORPAY_KEY_ID` starting with `rzp_test_` while `PAYMENT_PROVIDER=razorpay_live`
- `RAZORPAY_KEY_ID` starting with `rzp_live_` while `PAYMENT_PROVIDER=razorpay_test`
