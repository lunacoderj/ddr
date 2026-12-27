# `apps/admin` — DDR Super Admin Workspace

Dedicated Next.js App Router application for the **DDR Group of Institutions** Super Admin platform (Phase 6 Stage 2+).

- **Role scope:** Strictly **`super_admin`** (verified server-side through `apps/api` Phase 5 authentication & RBAC; zero client-side role trust).
- **Exact approved platform roles:** `super_admin`, `principal`, `faculty`, `student`, `accountant`.
- **Port:** `http://localhost:3001` (already allow-listed in `apps/api/wrangler.toml` `CORS_ALLOWED_ORIGINS`).
- **Shared packages:** `@ddr/api-client`, `@ddr/contracts`, `@ddr/design-tokens`, `@ddr/utils`, `@ddr/config`.
- **Stage 2 scope:** Application foundation, auth guard, responsive layout, reusable Soft UI components, and real database-connected Dashboard. Other modules are clearly marked as coming in upcoming Phase 6 stages.
