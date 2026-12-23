# DDR Group of Institutions — Digital Platform

Unified pnpm + Turborepo monorepo for **DDR Group of Institutions** covering three colleges:
- **Paramedical**
- **Nursing**
- **Physiotherapy**

## Current Status
**Phase 0 (Foundation — Free-First Strategy)**

No paid infrastructure subscriptions are required during development. External services run behind environment-driven adapters (`apps/api/src/adapters/`).

## Monorepo Layout
- `apps/api` — Hono + Cloudflare Workers (local dev via Wrangler)
- `apps/web` — Public website (Next.js + TS — Phase 2)
- `apps/admin` — Internal portals: Admin, Principal, Faculty, Student, Accountant (Next.js + TS — Phase 6–8)
- `apps/mobile` — Android app (React Native + Expo + Expo Router — Phase 3)
- `packages/config` — Shared TypeScript base configs
- `packages/contracts` — Shared Zod schemas, enums, and env safety validation
- `packages/design-tokens` — Shared UI tokens (Phase 1)
- `packages/utils` — Pure shared helpers (INR, IST, pagination)
- `packages/db` — Drizzle ORM setup (Phase 4)
- `packages/api-client` — Typed API client (Phase 4+)
- `docs/` — Inspection report, free-tier upgrade matrix, owner data checklist
- `PROJECT_MEMORY/` — Persistent engineering memory & changelog

## Quick Commands (Phase 0)
```powershell
pnpm install
pnpm typecheck
pnpm test
pnpm dev:api
```

See `docs/free-tier-and-upgrade-matrix.md` for free-tier limits and production upgrade instructions.
