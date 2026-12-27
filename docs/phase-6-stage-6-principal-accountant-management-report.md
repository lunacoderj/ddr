# DDR Unified Campus Platform — Phase 6 Stage 6 Report: Principal & Accountant Management

**Date:** 2026-12-27  
**Environment Verified:** **LOCAL/OFFLINE PGlite only** — live Supabase and Indian DLT SMS are **NOT** connected.  
**Authorization Scope:** Strictly **`super_admin`** across all Stage 6 API routes and `apps/admin` UI screens.  
**Role Model:** Exactly five approved roles preserved (`super_admin`, `principal`, `faculty`, `student`, `accountant`).

---

## 1. Objective & Scope Delivered

Replaced `/principal` and `/accountants` Coming Soon stubs inside `apps/admin` with complete governance modules:

1. **Principal Management (`/principal`):**
   - Strictly **one active Principal group-wide** across all three constituent colleges (`paramedical`, `nursing`, `physiotherapy`).
   - Masked mobile display (`+91••••3301`), OTP access indicator, active session count, provisioning, **explicit replacement workflow** (warning + confirmation checkbox + reason + atomic role deactivation & session revocation), edit profile, status management, session revocation, admin mobile-number change requests/completion, account history, and audit history.
   - Protected Super Admin accounts cannot be modified, deactivated, or have sessions revoked from Principal scope or through leadership endpoints.
2. **Accountant & Workstation Management (`/accountants`):**
   - Three-college overview grid enforcing **strictly one active Accountant per college** (all 3 colleges may each hold 1 active Accountant simultaneously).
   - Provisioning, **explicit replacement workflow** (revokes prior sessions **and** all enrolled workstations in that college atomically, retaining full history), edit profile, status management, admin mobile change requests, and college-scoped audit history.
   - **Workstation Security Lifecycle (`pending_approval` → `active` → `revoked`):**
     - No browser MAC addresses collected.
     - Registration enrolls a workstation in `pending_approval` with SHA-256 fingerprint hash (`workstation_token_hash = null`).
     - Explicit Super Admin approval promotes `pending_approval` → `active` and returns a **single-use raw opaque `workstationToken`** (displayed strictly once; only SHA-256 hash stored in DB).
     - Revocation sets `status = 'revoked'`, `revoked_at = NOW()`, immediately revokes all active sessions bound to that `workstation_id`, and permanently blocks re-approval (`409 CONFLICT`).
     - Verified behavior on `POST /api/v1/auth/otp/verify` and `GET /api/v1/fees/college/:slug/overview`: revoked workstation tokens are rejected outright at OTP verify (`403`); unverified accountant sessions are denied (`403`) on college fee overviews; assigned-college verified accountants pass (`200`) and cross-college queries are denied (`403`); **Principal & Super Admin oversight are never blocked by accountant workstation requirements**.

**Zero real or fabricated records were seeded** into the database or repository. Synthetic `TEST_*` / `SAMPLE_*` records exist solely in isolated in-memory PGlite test runs and ephemeral screenshot verification.

---

## 2. Database Schema Reused (Zero New Migrations)

No new Drizzle schema changes or migrations were required in Stage 6 (`packages/db` remains at **56 public tables, 21 enums, 56/56 RLS-enabled** from migrations `0000`–`0004`). Reused tables:

- `user_profiles` (`is_protected_super_admin`, `account_status`)
- `user_role_assignments` (`uq_user_active_role`)
- `user_college_assignments` (`uq_user_college`)
- `user_mobile_numbers`
- `accountant_workstations` (`workstation_fingerprint_hash`, `workstation_token_hash`, `status`, `approved_by_user_id`, `revoked_at`)
- `auth_sessions` (`workstation_verified`, `workstation_id`, `revoked_at`, `revoke_reason`)
- `account_status_history`, `mobile_number_change_requests`, `audit_logs`

**Concurrency Protection (Zero Schema Risk):**
- Group-wide Principal provisioning locks all rows in `public.colleges ORDER BY id FOR UPDATE` inside a transaction — concurrent duplicate requests reliably yield `[201, 409]` with strictly `1` active Principal.
- Per-college Accountant provisioning locks the target `public.colleges` row `FOR UPDATE` inside a transaction.

---

## 3. Shared Contracts, Repository, API & Client

### Contracts (`packages/contracts/src/leadership.ts`)
Exported via `packages/contracts/src/index.ts` (reuses `WorkstationStatusSchema` from `enums.ts` and uses `LeadershipProvisionPrincipalSchema` / `LeadershipProvisionAccountantSchema` to avoid symbol collision with Stage 1 `admin.ts`):
- `LeadershipAccountSummarySchema`, `LeadershipAuditItemSchema`, `LeadershipMobileChangeItemSchema`
- `PrincipalOverviewSchema`, `WorkstationRecordSchema`, `CollegeAccountantSlotSchema`
- `LeadershipProvisionPrincipalSchema`, `LeadershipProvisionAccountantSchema`
- `UpdateLeadershipProfileSchema`, `UpdateLeadershipStatusSchema`
- `RegisterPendingWorkstationSchema`, `RevokeWorkstationReasonSchema`

### Repository (`packages/db/src/repositories/leadership-repository.ts`)
Exported via `packages/db/src/index.ts` (`DB_SCHEMA_STATUS = "phase-6-stage-6-ready"`). Includes `LeadershipDomainError` (`NOT_FOUND`, `CONFLICT`, `FORBIDDEN`, `VALIDATION_ERROR`) mapped cleanly in `apps/api/src/services/database.ts`.

### Backend API (`apps/api/src/routes/admin-leadership.ts`)
Mounted at `/api/v1/admin/leadership` in `apps/api/src/index.ts` (strictly `createRequireAuth` + `requireRoles("super_admin")`; all existing Phase 5 routes preserved intact):
- Principal: `GET /principal`, `POST /principal/provision`, `PATCH /principal/:userId`, `POST /principal/:userId/status`, `POST /principal/:userId/sessions/revoke`, `POST /principal/:userId/mobile-change-requests`, `POST /principal/:userId/mobile-change-requests/:requestId/complete`
- Accountants: `GET /accountants`, `POST /accountants/provision`, `PATCH /accountants/:userId`, `POST /accountants/:userId/status`, `POST /accountants/:userId/sessions/revoke`, `POST /accountants/:userId/mobile-change-requests`, `POST /accountants/:userId/mobile-change-requests/:requestId/complete`
- Workstations: `POST /accountants/:userId/workstations`, `POST /accountants/:userId/workstations/:workstationId/approve`, `POST /accountants/:userId/workstations/:workstationId/revoke`

### API Client (`packages/api-client/src/index.ts`)
Added 17 typed methods covering Principal, Accountant, and Workstation governance.

---

## 4. Verification Results (LOCAL/OFFLINE)

### Typecheck & Tests
- **`pnpm -r typecheck`:** **PASS (`9/9` packages, exit `0`)**
  - Initial pass caught symbol reuse (`WorkstationStatusSchema`, `ProvisionPrincipalSchema`, `ProvisionAccountantSchema`) and 1 icon import (`MonitorPlus` → `Monitor`); fixed cleanly and re-verified `9/9` green.
- **`pnpm -r --if-present test` + Stage 6 test rerun:** **PASS (`57/57` tests)**
  - `@ddr/design-tokens`: `5/5`
  - `@ddr/utils`: `5/5`
  - `@ddr/db`: `6/6`
  - `@ddr/admin`: `3/3` (first 6 modules implemented; remaining 6 upcoming)
  - `@ddr/mobile`: `7/7`
  - `@ddr/web`: `4/4`
  - `@ddr/api`: `27/27` (includes new `apps/api/src/phase6-leadership.test.ts` verifying: concurrent Principal race `[201, 409]`, single active Principal group-wide, masked mobile, explicit replacement + session revocation + history + audits, Principal blocked from Super Admin modification/revocation & leadership routes, Principal NOT blocked by accountant workstation check, 3-college Accountant provisioning, duplicate same-college `409`, explicit replacement revoking sessions & workstations, pending/approved/revoked workstation lifecycle, revoked token rejected at OTP verify `403`, unverified session denied on fee overview `403`, cross-college fee overview denied `403`, and revoked workstation blocked from re-approval `409`).

### Production Builds
- `pnpm --filter @ddr/admin build`: **PASS (`28/28` routes: `/principal`, `/accountants` now full live pages + `/students/[id]` & `/faculty/[id]` dynamic)** — re-verified after `StatusBadge` single-line pill polish.
- `pnpm --filter @ddr/web build`: **PASS (`22/22` routes)**
- `pnpm --filter @ddr/mobile export:android --output-dir .tmp-dist-android`: **PASS (`3.3MB` Hermes `.hbc`, temp dir cleaned)**

### Live-Backed Chromium CDP Verification & Visual Inspection
Executed against ephemeral in-memory PGlite API (`http://127.0.0.1:8787`) + `apps/admin` (`http://127.0.0.1:3001`) (`VERIFY_EXIT=0`):

- **Console errors:** `[]`
- **Page / runtime errors:** `[]`
- **Responsive report across 5 viewports:**

| Viewport | Overflow | `scrollWidth / clientWidth` | `smallTargets (<43px)` |
| :--- | :--- | :--- | :--- |
| `1440×900` | `false` | `1425 / 1425` | `0` |
| `1280×800` | `false` | `1265 / 1265` | `0` |
| `768×1024` | `false` | `753 / 753` | `0` |
| `390×844` | `false` | `390 / 390` | `0` |
| `360×800` | `false` | `360 / 360` | `0` |

**8 Screenshots Captured & Visually Inspected** (`docs/design-audit/screenshots/phase6-stage6/`):
1. `principal-management-light.png` — Active Principal card, masked mobile (`+91••••3301`), `All 3 Colleges`, 5 action buttons, Account History, Audit History.
2. `principal-replace-modal.png` — Explicit replacement modal with amber warning, active session count, required checkbox, reason field.
3. `accountants-overview-light.png` — 3-college grid (`Nursing` active w/ approved workstation, `Physiotherapy` vacant, `Paramedical` active w/ pending workstation). Visual inspection caught `"Pending Approval"` badge wrapping inside the 1/3 card — fixed via `whitespace-nowrap shrink-0` on `StatusBadge`.
4. `accountants-overview-dark.png` — Dark mode 3-college overview with clean AA contrast.
5. `workstation-approved-token-modal.png` — One-time issued token modal with clear store-once warning and live approval toast.
6. `workstation-revoke-modal.png` — Revocation dialog with mandatory audit reason input.
7. `accountants-mobile.png` — `390×844` mobile stacked college cards, zero overflow.
8. `principal-mobile.png` — `390×844` dark mobile Principal view, zero overflow.

---

## 5. Files Created & Modified

### Created
- `packages/contracts/src/leadership.ts`
- `packages/db/src/repositories/leadership-repository.ts`
- `apps/api/src/routes/admin-leadership.ts`
- `apps/api/src/phase6-leadership.test.ts`
- `apps/admin/src/components/leadership/{PrincipalManagementView,AccountantsManagementView}.tsx`
- `docs/design-audit/screenshots/phase6-stage6/*.png` (8 screenshots)
- `docs/phase-6-stage-6-principal-accountant-management-report.md`

### Modified
- `packages/contracts/src/index.ts`, `packages/db/src/index.ts`, `packages/api-client/src/index.ts`
- `apps/api/src/{services/database,index}.ts`
- `apps/admin/src/{app/(protected)/principal/page.tsx,app/(protected)/accountants/page.tsx,lib/navigation.ts,lib/admin.test.ts,components/students/student-ui.tsx}`
- `PROJECT_MEMORY/{CHANGELOG,TEST_STATUS,DATABASE}.md`

---

## 6. Known Issues & Deferred Decisions

1. **Live Supabase / PostgreSQL RLS verification pending:** All Stage 6 verification ran on isolated PGlite (`LOCAL/OFFLINE`).
2. **Indian DLT SMS OTP provider pending:** Live SMS delivery for Principal/Accountant OTPs and mobile changes remains pending.
3. **Device approval UI (`device_registrations`):** Privileged-role `pending_approval` enforcement is active in backend (`auth-repository.ts`); full admin device queue UI belongs in Stage 9 (`Administration`).
4. **Unchanged prior advisories:** `apps/web` `next start` `app-paths-manifest.json` issue on Next.js `15.5.31`; mobile `expo-secure-store` pending; web `sessionStorage` Bearer token → `HttpOnly` cookie deferred to Phase 10; Wrangler v3→v4 advisory.

---

## 7. Phase Boundary

**STOP — Phase 6 Stage 6 is complete.** Fee configuration, attendance configuration, and Stage 7 have **NOT** been started. Awaiting explicit project-owner approval before proceeding.
