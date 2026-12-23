# Technical Decisions

## 2026-12-22 — Dedicated Monorepo Root (`ddr-group-of-institutions/`)
- **Decision**: Create the entire DDR platform inside `c:\Users\user\Desktop\Projects\ddr-group-of-institutions\` with its own Git repo and `PROJECT_MEMORY/`.
- **Reason**: `c:\Users\user\Desktop\Projects` holds 70+ unrelated projects and has a root `PROJECT_RULES.md` belonging to `My_Portfolio`.
- **Alternatives Considered**: Placing files at workspace root (rejected — breaks isolation).
- **Impact**: Clean repository boundary, independent CI/CD and Git history.

## 2026-12-22 — Free-First, Environment-Driven Adapter Strategy
- **Decision**: Abstract Storage, Cache, Rate Limiting, SMS/OTP, Email, and Payments behind clean TypeScript interfaces in `apps/api/src/adapters/`. Default to free/local implementations during dev.
- **Reason**: No paid infrastructure subscriptions purchased yet; must develop/test without blocking while keeping production upgrades config-only.
- **Alternatives Considered**: Hardcoding local mocks directly in routes (rejected — risky and hard to replace).
- **Impact**: Seamless upgrade path to Cloudflare Workers Paid, Supabase Pro, R2 Paid, Upstash Paid, Razorpay Live, and DLT SMS.

## 2026-12-22 — Isolated Dev-Only OTP Simulator
- **Decision**: Implement `DevOtpSimulator` strictly gated by `APP_ENV !== 'production'` and `OTP_PROVIDER === 'dev_simulator'`. Refuse to initialize in production.
- **Reason**: No paid SMS/DLT provider exists yet, while OTP login flows must be testable locally without creating a production backdoor.
- **Alternatives Considered**: Hardcoded magic OTP in auth handler (rejected — severe security risk).
- **Impact**: Fail-closed production guard verified by automated unit tests.

## 2026-12-22 — No Mock Payment Success
- **Decision**: `PaymentProvider` only supports unconfigured (throws explicit error) or Razorpay (`razorpay_test` / `razorpay_live`). Never return fake "payment succeeded" responses.
- **Reason**: Project security mandate and real financial integrity.
- **Impact**: Payment UI/flows must use Razorpay Test Mode credentials in dev/staging.

## 2026-12-22 — Minimal Stubs for `web`, `admin`, `mobile` in Phase 0
- **Decision**: Keep `apps/web`, `apps/admin`, and `apps/mobile` as documented minimal scaffolds in Phase 0 rather than installing full Next.js + Expo dependency trees immediately.
- **Reason**: Host has `7.7 GB` RAM and `jdk-25`; full framework installation belongs to their dedicated phases (Phase 2 Web, Phase 3 Mobile via `@expo/agent-cli`, Phase 6 Admin) after Phase 1 design system approval.
- **Impact**: Fast, lean, verifiable Phase 0 foundation with zero wasted disk/RAM or premature version lock-in.

## 2026-12-22 — Single `apps/admin` Next.js Portal Host
- **Decision**: Host Admin, Principal, Faculty, Student, and Accountant web portals in one `apps/admin` Next.js app with role-guarded route groups, backed by strict Hono RBAC.
- **Reason**: Lower maintenance, shared auth/UI components, fewer deployments, ideal for 1,000–2,000 students.
- **Impact**: Can be split into separate apps later if organizational needs grow.

## 2026-12-22 — Direct Razorpay REST + Web Crypto Verification on Workers
- **Decision**: Avoid the Node-only `razorpay` npm SDK inside Cloudflare Workers; use `fetch` + Web Crypto `crypto.subtle` HMAC-SHA256.
- **Reason**: Native Workers compatibility and smaller bundle size.
- **Impact**: Clean edge execution when Phase 8 is built.
