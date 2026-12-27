# Phase 6 — Stage 7: Fee & Attendance Configuration Report

- **Date:** 2026-12-27
- **Status:** **PASS** *(LOCAL/OFFLINE PGlite verified — live Supabase & DLT SMS NOT connected)*
- **Stage Scope:** Fee Configuration (`/fees`, `/fees/[id]`) and Attendance Policy Configuration (`/attendance`)
- **Database State:** **57 public tables, 21 enums, 57/57 RLS-enabled** (Migration `0005` + standalone rollback added; strictly additive)
- **Role Model:** Strictly 5 approved roles (`super_admin`, `principal`, `faculty`, `student`, `accountant`)

---

## 1. Initial Repository Findings

Inspection before coding confirmed:
1. `public.fee_installments` requires `assignment_id NOT NULL REFERENCES student_fee_assignments(id)`, meaning it stores **per-student assigned installment instances** — no reusable fee-structure installment template table existed.
2. `public.fee_structures` lacked optional `semester_id`, `description`, `effective_date`, and explicit lifecycle `status` (`draft | active | inactive | archived`).
3. `public.fee_components` lacked `description`, `is_active`, `display_order`, and a case-insensitive unique label index within a fee structure.
4. `public.fine_penalty_policies` lacked optional `academic_year_id`, `description`, `fine_type` (`fixed | percentage`), `percentage_rate`, `application_frequency`, `effective_date`, `default_due_date`, and `is_institution_confirmed`.
5. `public.attendance_policies` (created in Migration `0004`) already existed with `minimum_attendance_pct`, `late_attendance_weight`, `excused_counts_as_present`, `edit_window_hours`, and the coalesced partial unique index `uq_attendance_policies_active_scope` — it was **reused directly** (no duplicate table), with only 3 optional metadata columns added (`effective_date`, `notes`, `is_institution_confirmed`).
6. Existing repositories follow `createDrizzleXxxRepository(rawDb: unknown)` so both `node-postgres` and PGlite tests plug in cleanly.
7. `apps/admin/src/app/globals.css` lacked `.soft-btn-primary` and `.soft-btn-secondary` (present in `apps/web`), discovered during visual screenshot inspection and fixed.

---

## 2. Database Changes (Migration `0005`)

- **Up Migration:** `packages/db/migrations/0005_phase6_fee_attendance_config.sql`
- **Rollback Script:** `packages/db/migrations/rollback/0005_phase6_rollback.sql`
- **Journal Updated:** `packages/db/migrations/meta/_journal.json` (`idx: 5`)
- **Drizzle Schemas Updated:** `packages/db/src/schema/finance.ts`, `packages/db/src/schema/attendance.ts`
- **Summary:**
  - Added `public.fee_structure_installments` (`NUMERIC(14,2)` > 0, unique `(fee_structure_id, installment_number)` and `(fee_structure_id, sequence_order)`, `set_updated_at()` trigger, RLS enabled with `SELECT` strictly for `super_admin`, `principal`, or active `accountant` assigned to the structure's college via `public.has_active_role(..., 'accountant'::public.user_role)`; zero `anon` or direct Data API write grants).
  - Added additive columns/constraints/indexes to `fee_structures`, `fee_components`, `fine_penalty_policies`, and `attendance_policies` without modifying previously applied migrations `0000`–`0004`.
  - Rollback chain verified end-to-end: `0005` rollback leaves `56` tables → `0004` rollback leaves `53` tables → `0000` rollback leaves `0` tables → re-apply restores `57` tables (`57/57` RLS).
  - **Zero fabricated institutional data inserted.**

---

## 3. Fee Configuration & Attendance Configuration Features

### Shared Exact INR Arithmetic (`packages/contracts/src/config-modules.ts`)
- Implemented `parseInrToPaise(str): bigint`, `formatPaiseToInr(paise): string`, `normalizeInrString(str)`, and `sumInrStrings(values)` — **zero JavaScript floating-point math** anywhere in validation, repository logic, or UI calculators.
- Verified classic float traps: `0.10 + 0.20 = "0.30"`, `33333.33 + 33333.33 + 33333.34 = "100000.00"`, `100000.00 - 99999.99 = "0.01"`.

### Fee Configuration (`/fees`, `/fees/[id]`)
- **Overview Tab:** Live SQL counts (active/draft/inactive/archived structures, components, installment templates, policies, unconfirmed count) + 3-college breakdown cards.
- **Fee Structures:** Search, college filter, status filter, pagination, desktop table & mobile stacked cards, create modal, cross-college course/semester validation.
- **Fee Structure Detail (`/fees/[id]`):**
  - **Summary:** Edit metadata/total (blocked if archived or if active installment sum would mismatch); lifecycle transitions (`draft` → `active` → `inactive` → `archived`) with confirmation dialogs; archived structures cannot be edited or reactivated.
  - **Components:** Add/edit/activate/deactivate/delete with `displayOrder`, mandatory/optional flag, case-insensitive duplicate name/code rejection (`409`), and deletion blocked (`409 HAS_DEPENDENTS`) when referenced by `student_fee_assignments`.
  - **Installments:** Single payment or multi-installment schedule template editor with live BigInt paise sum/variance readout. **Strictly rejects (`400`)** when active sum ≠ structure total (never silently adjusts!).
  - **History:** Entity-scoped append-only audit trail.
- **Fee Policies:** Fixed (`flatAmount` / `dailyRateAmount`) and percentage (`percentageRate`) rules, `one_time | daily | weekly | monthly` frequency, `graceDays` (0–365), optional `maxPenaltyAmount`, effective/due dates, and explicit **Unconfirmed Default** badges when `isInstitutionConfirmed = false`.

### Attendance Policy Configuration (`/attendance`)
- Reuses `public.attendance_policies` directly (zero duplicate tables).
- **Overview Tab:** Active/inactive counts, college-wide defaults vs course overrides, unconfirmed count, and 3-college cards.
- **Policy Directory:** College & active-status filters, desktop table & mobile stacked cards, policy detail modal with audit history, create/edit modals, activate/deactivate confirmations.
- **Validation & Policy Clarity:** Minimum attendance (`0.00%`–`100.00%`), late attendance weight (`0.00`–`1.00`), excused absence treatment toggle (`Counts as present` vs `Excluded`), edit window (`0`–`720` hours), optional effective date & notes.
- **Concurrency Safety:** Serialized with `SELECT ... FROM public.colleges WHERE id = ... FOR UPDATE` plus DB partial unique index `uq_attendance_policies_active_scope` (concurrent creation returns `[201, 409]`).
- Schema defaults (`75.00%`, `1.00` late weight, excused = present, `24h` window) are explicitly labeled **Unconfirmed Default** until leadership marks them confirmed.

---

## 4. API Endpoints (`apps/api/src/routes/admin-config.ts`)

### Fee Configuration (`/api/v1/admin/fees`)
- **Reads** (`super_admin`, `principal` across all 3 colleges, `accountant` strictly assigned college(s) only):
  - `GET /configuration`
  - `GET /structures`
  - `GET /structures/:id`
  - `GET /structures/:id/components`
  - `GET /structures/:id/installments`
  - `GET /policies`
  - `GET /history`
- **Writes** (`super_admin` ONLY):
  - `POST /structures`
  - `PATCH /structures/:id`
  - `POST /structures/:id/status`
  - `POST /structures/:id/components`
  - `PATCH /components/:componentId`
  - `DELETE /components/:componentId`
  - `PUT /installments`
  - `POST /policies`
  - `PATCH /policies/:id`
  - `POST /policies/:id/status`

### Attendance Configuration (`/api/v1/admin/attendance`)
- **Reads** (`super_admin`, `principal` read-only oversight):
  - `GET /overview`
  - `GET /policies`
  - `GET /policies/:id`
  - `GET /history`
- **Writes** (`super_admin` ONLY):
  - `POST /policies`
  - `PATCH /policies/:id`
  - `POST /policies/:id/status`

Phase 5 `/api/v1/fees/*` and `/api/v1/attendance/*` endpoints remain untouched.

---

## 5. RBAC & Audit Verification

- **Server-enforced matrix verified in `apps/api/src/phase6-config.test.ts`:**
  - Unauthenticated → `401` on all endpoints.
  - `faculty` & `student` → `403` on all Fee & Attendance config endpoints.
  - `accountant` → read-only on assigned college's fee config (`403` on cross-college filter/detail, `403` on all writes, `403` on attendance policies).
  - `principal` → read-only oversight across all 3 colleges on both modules (`403` on all writes).
  - `super_admin` → full read/write across all 3 colleges.
- **Audit Logging:** All mutations write atomically inside DB transactions to append-only `public.audit_logs` with `actorUserId`, `actorRole`, `collegeId`, `action`, `entityType`, `entityId`, `previousState`, `newState`, `requestId`, `ipAddress`, and `userAgent` — zero OTPs, tokens, or secrets stored.

---

## 6. Verification Results

### Typecheck (`pnpm -r typecheck`)
- **PASS (`10/10` packages, `TYPECHECK_EXIT=0`):** `@ddr/design-tokens`, `@ddr/utils`, `@ddr/contracts`, `@ddr/api-client`, `@ddr/db`, `@ddr/api`, `@ddr/admin`, `@ddr/web`, `@ddr/mobile`.

### Tests (LOCAL/OFFLINE PGlite)
| Package | Passed / Total | Notes |
| --- | --- | --- |
| `@ddr/design-tokens` | `5 / 5` | PASS |
| `@ddr/utils` | `5 / 5` | PASS |
| `@ddr/db` | `7 / 7` | PASS (`schema.test.ts`, `auth-rls.test.ts`, `phase6-imports-policies.test.ts`, new `phase6-config-migration.test.ts`) |
| `@ddr/admin` | `3 / 3` | PASS (`8/12` nav modules implemented) |
| `@ddr/web` | `4 / 4` | PASS |
| `@ddr/mobile` | `7 / 7` | PASS |
| `@ddr/api` | `29 / 29` | PASS (`28/28` existing passed in full run + `2/2` new `phase6-config.test.ts` passed standalone after fixing `loginStudent` test helper to include `phone`) |
| **Total** | **`60 / 60`** | **ALL PASS** |

### Production Builds & Exports
- `pnpm --filter @ddr/admin build` — **PASS** (`29` routes incl. `/fees`, `ƒ /fees/[id]`, `/attendance`; rebuilt cleanly after `globals.css` Soft UI button polish)
- `pnpm --filter @ddr/web build` — **PASS** (`22/22` routes, `WEB_BUILD_EXIT=0`)
- `pnpm --filter @ddr/mobile export:android` — **PASS** (`3.3MB` Hermes `.hbc`, cleaned, `MOBILE_EXPORT_EXIT=0`)

### Live Chromium CDP Responsive Verification (`VERIFY_EXIT=0`)
- **Console errors:** `0` (`CONSOLE_ERRORS=[]`)
- **Page errors:** `0` (`PAGE_ERRORS=[]`)

| Viewport | `scrollWidth / clientWidth` | Overflow | Small Targets (<43px) |
| --- | --- | --- | --- |
| `1440 × 900` | `1440 / 1440` | `false` | `0` |
| `1280 × 800` | `1280 / 1280` | `false` | `0` |
| `1024 × 768` | `1009 / 1009` | `false` | `0` |
| `768 × 1024` | `768 / 768` | `false` | `0` |
| `390 × 844` | `390 / 390` | `false` | `0` |
| `360 × 800` | `360 / 360` | `false` | `0` |

### Screenshots Captured & Visually Inspected (`docs/design-audit/screenshots/phase6-stage7/`)
- `fees-overview-light.png` / `fees-overview-dark.png`
- `fees-structures-light.png`
- `fee-detail-installments-light.png` (exact `33333.33 + 33333.33 + 33333.34 = 100000.00` match bar)
- `attendance-policies-light.png` / `attendance-policies-dark.png` (`Active` + `Unconfirmed` pills)
- `fees-mobile-light.png` / `attendance-mobile-light.png`

> **Visual Polish Fixed:** First screenshot pass revealed `.soft-btn-primary` / `.soft-btn-secondary` were missing in `apps/admin/src/app/globals.css`. Added both tactile Soft UI button definitions (light & dark themes), re-captured, and visually confirmed crisp purple/lavender CTAs and pill tabs across desktop and mobile.

---

## 7. Known Issues & Security Limitations

1. **Live Services NOT Connected:** All verification used isolated in-memory **PGlite** and dev OTP simulator. Remote Supabase PostgreSQL, live RLS policies, Cloudflare Workers deployment, and TRAI DLT SMS OTP delivery remain unverified pending owner credentials.
2. **Existing `next start` Advisory:** Known Next.js `15.5.31` `app-paths-manifest.json` issue remains documented and unchanged.
3. **Unconfirmed Institutional Defaults:** Fee amounts, fine rules, `75.00%` minimum attendance, `1.00` late weight, excused rule, and `24h` edit window remain explicitly unconfirmed until approved by DDR leadership.
4. **Stage 8 Deferred Work:** Bulk Excel/CSV imports, import history execution, live payment gateway/Razorpay processing, student fee collection, and live attendance recording have **NOT** been started.

---

## 8. Files Created & Modified

### Created
- `packages/db/migrations/0005_phase6_fee_attendance_config.sql`
- `packages/db/migrations/rollback/0005_phase6_rollback.sql`
- `packages/contracts/src/config-modules.ts`
- `packages/db/src/repositories/config-repository.ts`
- `packages/db/src/phase6-config-migration.test.ts`
- `apps/api/src/routes/admin-config.ts`
- `apps/api/src/phase6-config.test.ts`
- `apps/admin/src/components/fees/FeeConfigurationView.tsx`
- `apps/admin/src/components/fees/FeeStructureDetailView.tsx`
- `apps/admin/src/app/(protected)/fees/[id]/page.tsx`
- `apps/admin/src/components/attendance/AttendanceConfigurationView.tsx`
- `docs/design-audit/screenshots/phase6-stage7/*.png` (8 screenshots)
- `docs/phase-6-stage-7-fee-attendance-configuration-report.md`

### Modified
- `packages/db/migrations/meta/_journal.json`
- `packages/db/src/schema/{finance,attendance}.ts`
- `packages/db/src/{index,schema.test,phase6-imports-policies.test}.ts`
- `packages/contracts/src/index.ts`
- `packages/api-client/src/index.ts`
- `apps/api/src/{index,services/database}.ts`
- `apps/admin/src/app/globals.css`
- `apps/admin/src/app/(protected)/{fees,attendance}/page.tsx`
- `apps/admin/src/components/students/student-ui.tsx`
- `apps/admin/src/lib/{navigation,admin.test}.ts`
- `PROJECT_MEMORY/{CHANGELOG,TEST_STATUS,DATABASE}.md`
