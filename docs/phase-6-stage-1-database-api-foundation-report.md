# DDR Unified Campus Platform — Phase 6 Stage 1 Report

**Stage:** Phase 6 — Stage 1 (Database & API Foundation, Dependency Restoration, and Security Hardening)  
**Repository:** `C:\Users\user\Desktop\Projects\ddr-group-of-institutions`  
**Date:** 2026-12-27  
**Verification Mode:** **LOCAL/OFFLINE** (embedded `@electric-sql/pglite` — **live Supabase NOT connected**, **India DLT SMS NOT connected**)  
**Role Model:** Strictly **5 roles** (`super_admin`, `principal`, `faculty`, `student`, `accountant`)

---

## 1. Dependency Restoration Results (Task 1)

- **Environment verified:** `node v24.9.0`, `pnpm 9.15.9`, `.npmrc` (`shamefully-hoist=false`, `link-workspace-packages=true`, `auto-install-peers=true`), `pnpm-workspace.yaml` (`apps/*`, `packages/*`).
- **Command executed:** `pnpm install --frozen-lockfile`
- **Result:** **Exit `0`** — `Lockfile is up to date, resolution step is skipped`, `Packages: +32`, zero `pnpm-lock.yaml` modifications, zero dependency upgrades.
- **Restored links verified in `packages/db/node_modules`:** `.bin`, `@ddr`, `@electric-sql`, `@types`, `drizzle-kit`, `drizzle-orm`, `pg`, `typescript`.
- **Workspace links verified:** `@ddr/db` and `@ddr/api` both resolve cleanly across typecheck and test suites.

---

## 2. Initial (Baseline Post-Restore) and Final Typecheck Results

| Check | Scope | Exit | Result |
| --- | --- | --- | --- |
| Pre-restore (Stage 0) | `pnpm -r typecheck` | `2` | Failed at `@ddr/db` (missing `node_modules` links) |
| Post-restore baseline (Task 1) | `pnpm -r typecheck` | `0` | **8/8 TypeScript packages pass** |
| First Stage 1 run | `pnpm -r typecheck` | `2` | `@ddr/contracts` failed on `node:assert/strict` & `node:test` types in `phase6-contracts.test.ts` (fixed by moving test into `apps/api/src/` where `@types/node` already exists, keeping `@ddr/contracts` zero-Node-deps) |
| **Final Stage 1** | **`pnpm -r typecheck`** | **`0`** | **8/8 TypeScript packages pass** (`@ddr/contracts`, `@ddr/utils`, `@ddr/design-tokens`, `@ddr/api-client`, `@ddr/db`, `@ddr/api`, `@ddr/web`, `@ddr/mobile`) |

---

## 3. Initial (Baseline Post-Restore) and Final Test Results

| Package | Post-Restore Baseline | Final Stage 1 | Notes |
| --- | --- | --- | --- |
| `@ddr/design-tokens` | `5/5` | **`5/5`** | Unchanged |
| `@ddr/utils` | `5/5` | **`5/5`** | Unchanged |
| `@ddr/db` | `5/5` | **`6/6`** | +1 new Phase 6 Migration `0004` + RLS + standalone rollback test |
| `@ddr/web` | `4/4` | **`4/4`** | Unchanged |
| `@ddr/mobile` | `7/7` | **`7/7`** | Unchanged |
| `@ddr/api` | `15/15` | **`21/21`** | +4 Phase 6 contract tests, +2 Phase 6 Stage 1 security hardening tests |
| **Total** | **`41/41`** | **`48/48`** | **Exit `0` (`FINAL_TEST=0`)** |

*Note on first Stage 1 test run:* `apps/api/src/phase6-security.test.ts` hit `429` on back-to-back staff OTP re-login because the 60-second OTP resend cooldown worked as intended. The test now expires `resend_available_at` in the isolated PGlite DB before re-login checks.

---

## 4. Database Design Decisions (Task 2)

| Topic | Decision | Rationale |
| --- | --- | --- |
| Bulk import tracking | **Added** `bulk_import_jobs` + `bulk_import_rows` | Required for resumable 25–50 row chunks, preview, row-level errors, idempotency, and history |
| Attendance configuration | **Added** `attendance_policies` | Scoped per `(college_id, course_id NULLABLE, academic_year_id)` with coalesced partial unique index for active scope |
| `fee_categories` | **NOT added** | Reuses `fee_components` (`code` + `label`) per Stage 1 decision #4 |
| `auth_sessions.workstation_id` FK | **Already present** | Verified in `0003_phase5_auth_sessions_and_rls.sql` line 66 (`REFERENCES public.accountant_workstations(id) ON DELETE set null`) — no duplicate FK added |
| `roll_number` uniqueness scope | **Deferred** | Requires explicit institutional rule (per-section vs per-course vs per-year) before adding DB constraint |
| `faculty_course_assignments` unique constraint | **Deferred** | Avoids blocking nullable `subject_id`/`section_id` assignment patterns before Stage 5 rule confirmation |
| Audit read indexes | **Added (2)** | `idx_audit_logs_action_created` and `idx_audit_logs_actor_created` support paginated Super Admin audit filters |

- **Total schema after Migration 0004:** **56 public tables** (`53` + `3`), **21 PostgreSQL enums** (`18` + `3`), **56/56 tables RLS-enabled**.
- **Drizzle schema files updated:** [`enums.ts`](file:///C:/Users/user/Desktop/Projects/ddr-group-of-institutions/packages/db/src/schema/enums.ts), [`imports.ts`](file:///C:/Users/user/Desktop/Projects/ddr-group-of-institutions/packages/db/src/schema/imports.ts), [`attendance.ts`](file:///C:/Users/user/Desktop/Projects/ddr-group-of-institutions/packages/db/src/schema/attendance.ts), [`index.ts`](file:///C:/Users/user/Desktop/Projects/ddr-group-of-institutions/packages/db/src/schema/index.ts).

---

## 5. Migration `0004` Details

File: [`0004_phase6_imports_and_policies.sql`](file:///C:/Users/user/Desktop/Projects/ddr-group-of-institutions/packages/db/migrations/0004_phase6_imports_and_policies.sql) (registered in [`_journal.json`](file:///C:/Users/user/Desktop/Projects/ddr-group-of-institutions/packages/db/migrations/meta/_journal.json) as `idx: 4`).

- **Enums (3):**
  - `bulk_import_entity`: `students`, `faculty`, `departments`, `academic_programs`, `courses`, `subjects`, `classes`, `sections`, `fee_structures`
  - `bulk_import_job_status`: `uploaded`, `mapped`, `validating`, `preview_ready`, `committing`, `completed`, `completed_with_errors`, `failed`, `cancelled`
  - `bulk_import_row_status`: `pending`, `valid`, `invalid`, `duplicate`, `imported`, `failed`
- **Tables (3):**
  - `bulk_import_jobs`: `college_id` (nullable `RESTRICT`), `entity_type`, `original_filename`, `storage_key` (nullable), `mime_type`, `file_size_bytes >= 0`, `status`, `column_mapping` jsonb, non-negative row counters (`total_rows`, `valid_rows`, `invalid_rows`, `imported_rows`, `skipped_rows`), `error_summary` jsonb, `created_by_user_id` (`RESTRICT`), `started_at`, `completed_at`, timestamps.
  - `bulk_import_rows`: `job_id` (`ON DELETE restrict` — jobs transition to `cancelled`, never hard-deleted), `row_number > 0`, `raw_payload` jsonb, `normalized_payload` jsonb, `status`, `error_codes` jsonb, `error_message`, `created_entity_id`, `idempotency_key`, unique `(job_id, row_number)` & `(job_id, idempotency_key)`.
  - `attendance_policies`: `college_id`, optional `course_id`, `academic_year_id`, `minimum_attendance_pct` (`NUMERIC(5,2)`, default `75.00`, `0..100`), `late_attendance_weight` (`NUMERIC(4,2)`, default `1.00`, `0..1`), `excused_counts_as_present` (default `true`), `edit_window_hours` (default `24`, `0..720`), `is_active`, `created_by_user_id`, timestamps, coalesced partial unique index `uq_attendance_policies_active_scope`.
- **Audit read indexes (2):** `idx_audit_logs_action_created`, `idx_audit_logs_actor_created`.
- **Triggers:** `set_updated_at()` attached to all 3 new tables.
- **RLS & Grants (deny-by-default):**
  - `REVOKE ALL` from `anon` and `authenticated` on all 3 tables.
  - `GRANT SELECT` to `authenticated` only (zero write grants; all mutations go through server-side Hono API).
  - `bulk_import_jobs` & `bulk_import_rows`: `SELECT` allowed **strictly for active `super_admin`** — `anon`, `principal`, `faculty`, `student`, and `accountant` see zero rows.
  - `attendance_policies`: `SELECT` allowed for `super_admin`, `principal`, or active users assigned to that `college_id`.

---

## 6. Rollback Details

File: [`0004_phase6_rollback.sql`](file:///C:/Users/user/Desktop/Projects/ddr-group-of-institutions/packages/db/migrations/rollback/0004_phase6_rollback.sql).

- **Standalone scope:** Drops only `idx_audit_logs_actor_created`, `idx_audit_logs_action_created`, `bulk_import_rows`, `bulk_import_jobs`, `attendance_policies`, and the 3 Phase 6 enums.
- **Preserves Phases 4–5:** Leaves all 53 existing tables, roles, auth sessions, ledger, and audit history untouched.
- Verified in both `schema.test.ts` (`56 -> 53 -> 0 -> 56`) and `phase6-imports-policies.test.ts` (`56 -> 53` with `academic_years` row intact `-> 56`).

---

## 7. API Contract Inventory (Task 3)

New shared Zod contract modules (zero Node deps, pure ESM `.ts`, exported via [`packages/contracts/src/index.ts`](file:///C:/Users/user/Desktop/Projects/ddr-group-of-institutions/packages/contracts/src/index.ts)):
- [`packages/contracts/src/admin.ts`](file:///C:/Users/user/Desktop/Projects/ddr-group-of-institutions/packages/contracts/src/admin.ts)
- [`packages/contracts/src/imports.ts`](file:///C:/Users/user/Desktop/Projects/ddr-group-of-institutions/packages/contracts/src/imports.ts)

### Planned Route Matrix (Zero Duplicate Auth/Provisioning Endpoints)

| Domain | Planned Endpoints (Phase 6 Stages 2–9) | Primary Schemas | Auth Scope |
| --- | --- | --- | --- |
| **Dashboard** | `GET /api/v1/admin/dashboard/summary` | `AdminDashboardSummarySchema` | `super_admin` |
| **Academic** | `PATCH /admin/colleges/:slug`; CRUD `/admin/{departments,academic-programs,courses,academic-years,semesters,subjects,classes,sections}` | `UpdateCollegeSchema`, `Create*`/`Update*` schemas | `super_admin` |
| **People** | `GET/PATCH /admin/students`, `POST/PATCH /admin/enrollments`; `GET/PATCH /admin/faculty`, `POST/DELETE /admin/faculty/course-assignments`, `POST /admin/faculty/class-teacher`; `POST /admin/provisioning/{principals,accountants}`; `PATCH /admin/users/:id/colleges` | `AdminStudentListQuerySchema`, `UpdateStudentSchema`, `CreateEnrollmentSchema`, `AdminFacultyListQuerySchema`, `AssignClassTeacherSchema`, `ProvisionPrincipalSchema`, `ProvisionAccountantSchema`, `UpdateUserCollegesSchema` *(existing `POST /provisioning/{students,faculty}` preserved)* | `super_admin` |
| **Config** | CRUD `/admin/{fine-policies,fee-structures,fee-structures/:id/components,attendance-policies}` | `InrDecimalStringSchema`, `CreateFeeStructureSchema`, `CreateFeeComponentSchema`, `CreateFinePenaltyPolicySchema`, `CreateAttendancePolicySchema` (exact decimal strings — zero floats) | `super_admin` (`GET` readable by `principal` where scoped) |
| **Imports** | `GET /admin/imports/templates/:entity`, `POST/GET /admin/imports/jobs`, `PATCH /admin/imports/jobs/:id/mapping`, `POST /admin/imports/jobs/:id/chunks`, `POST /admin/imports/jobs/:id/validate`, `POST /admin/imports/jobs/:id/commit`, `GET /admin/imports/jobs/:id/rows`, `GET /admin/imports/jobs/:id/errors.csv` | `CreateImportJobSchema`, `UpdateImportMappingSchema`, `UploadImportChunkSchema` (`max 50`), `CommitImportChunkSchema` (`default 25`, `max 50`), `sanitizeCsvCell()` | `super_admin` |
| **Admin & Audit** | `GET /admin/users`, `GET /admin/mobile-change-requests`, `GET /admin/audit-logs`, `GET /admin/admin-action-history`, `GET /admin/account-status-history` | `AdminUserListQuerySchema`, `AdminMobileChangeListQuerySchema`, `AdminAuditListQuerySchema`, `AdminAuditLogItemSchema` *(existing status/revoke/mobile-change/workstation endpoints preserved)* | `super_admin` (read-only audit) |

---

## 8. Security Fixes (Task 4)

1. **Accountant workstation role & college validation ([`auth-repository.ts`](file:///C:/Users/user/Desktop/Projects/ddr-group-of-institutions/packages/db/src/repositories/auth-repository.ts#L1139-L1217), [`protected.ts`](file:///C:/Users/user/Desktop/Projects/ddr-group-of-institutions/apps/api/src/routes/protected.ts#L471-L493)):**
   - Wrapped in a database transaction.
   - Verifies requesting actor holds `super_admin` or `principal`, target college exists, target user exists and is `active`, target user holds an active `accountant` role, **and** target user holds an active assignment to that exact college.
   - Maps failures cleanly: `FORBIDDEN` (`403`), `NOT_AN_ACCOUNTANT` (`403`), `COLLEGE_NOT_ASSIGNED` (`403`), `USER_INACTIVE` (`409`), `USER_NOT_FOUND`/`COLLEGE_NOT_FOUND` (`404`).
2. **Database error normalization ([`database.ts`](file:///C:/Users/user/Desktop/Projects/ddr-group-of-institutions/apps/api/src/services/database.ts#L122-L195)):**
   - Added `mapDatabaseError(err)` checking both `err` and Drizzle-wrapped `err.cause`:
     - `23505` → `409 CONFLICT`
     - `23503`, `23514`, `22P02` → `400 VALIDATION_ERROR`
     - `COLLEGE_NOT_FOUND`, `USER_NOT_FOUND` → `404 NOT_FOUND`
     - Unrecognized/connection failures → `503 DATABASE_UNAVAILABLE`
   - Never leaks SQL text, credentials, constraint internals, or raw PII values.
3. **Role-aware device registration approval** — detailed in Section 9.
4. **Accountant workstation enforcement on fee overview** — detailed in Section 10.

---

## 9. Device Approval Decision

Implemented in [`upsertDeviceRegistration`](file:///C:/Users/user/Desktop/Projects/ddr-group-of-institutions/packages/db/src/repositories/auth-repository.ts#L585-L621) and called with `roles: user.roles` in [`apps/api/src/routes/auth.ts`](file:///C:/Users/user/Desktop/Projects/ddr-group-of-institutions/apps/api/src/routes/auth.ts#L318-L328):
- **Privileged roles (`super_admin`, `principal`, `accountant`):** New devices are inserted with `status: "pending_approval"` — **never auto-approved**.
- **Students & faculty:** New devices retain `status: "active"` on OTP-verified first login to preserve frictionless institutional onboarding.
- **No silent promotion:** Returning devices update only `lastSeenAt`; `pending_approval` or `revoked` statuses are **never** overwritten to `active` by login.

---

## 10. Accountant Workstation Policy

Enforced on `GET /api/v1/fees/college/:collegeSlug/overview` ([`protected.ts`](file:///C:/Users/user/Desktop/Projects/ddr-group-of-institutions/apps/api/src/routes/protected.ts#L190-L203)):
- **`accountant` sessions** (without `super_admin`/`principal` oversight roles) **must** present `workstationVerified === true` (issued via enrolled server-side hashed token on login) to view college-wide financial records. Unverified sessions receive `403 FORBIDDEN`.
- **`principal` and `super_admin` sessions** are **never** blocked by accountant workstation verification.
- Future sensitive fee/payment/receipt mutation endpoints (Phase 8) should apply the exact same guard.

---

## 11. PGlite Verification (LOCAL/OFFLINE ONLY)

- **Not live Supabase verification.** All tests ran on isolated, ephemeral in-memory `@electric-sql/pglite` instances with synthetic `TEST_*` fixtures only (zero real institutional records created).
- Verified:
  - Migrations `0000`–`0004` apply cleanly in sequence; 56/56 tables have RLS enabled.
  - Standalone `0004_phase6_rollback.sql` removes only `0004` objects (56 → 53 tables, existing data preserved); re-applying restores 56 tables cleanly.
  - Full rollback `0000_phase4_rollback.sql` drops remaining 53 tables cleanly (53 → 0).
  - Exact 5 roles preserved in `public.user_role`.
  - Coalesced unique index prevents duplicate active college-wide attendance policies (`course_id IS NULL`).
  - `ON DELETE restrict` blocks hard-deleting `bulk_import_jobs` with child rows.
  - RLS denies `anon` completely, grants `bulk_import_jobs`/`bulk_import_rows` `SELECT` strictly to `super_admin`, blocks direct Data API writes for all roles.
  - Workstation role/college validation, privileged device `pending_approval` & revoked non-promotion, `workstationVerified` gate, and `409`/`400` provisioning error mapping all pass.

---

## 12. Existing Phase 2–5 Regression Results

All prior tests remained green with zero regressions:
- Phase 0 env safety guards, adapters, Hono routes — PASS
- Phase 2 public web data integrity & schema tests — PASS (`4/4`)
- Phase 3/3.1 mobile public data integrity & config tests — PASS (`7/7`)
- Phase 4 schema/trigger/financial/audit/RLS & API PGlite tests — PASS
- Phase 5 multi-identity RLS isolation & complete auth/RBAC/attendance-privacy/session-rotation/provisioning matrix — PASS

---

## 13. Files Changed in Stage 1

### Created
- `packages/db/src/schema/imports.ts`
- `packages/db/migrations/0004_phase6_imports_and_policies.sql`
- `packages/db/migrations/rollback/0004_phase6_rollback.sql`
- `packages/db/src/phase6-imports-policies.test.ts`
- `packages/contracts/src/admin.ts`
- `packages/contracts/src/imports.ts`
- `apps/api/src/phase6-contracts.test.ts`
- `apps/api/src/phase6-security.test.ts`
- `docs/phase-6-stage-1-database-api-foundation-report.md`

### Modified
- `packages/db/src/schema/enums.ts`, `attendance.ts`, `index.ts`
- `packages/db/migrations/meta/_journal.json`
- `packages/db/src/repositories/auth-repository.ts`
- `packages/db/src/schema.test.ts`
- `packages/contracts/src/index.ts`
- `apps/api/src/routes/auth.ts`, `protected.ts`
- `apps/api/src/services/database.ts`
- `PROJECT_MEMORY/CHANGELOG.md`, `PROJECT_MEMORY/TEST_STATUS.md`, `PROJECT_MEMORY/DATABASE.md`

*(Note: `apps/web/tsconfig.tsbuildinfo` is a build cache updated by `tsc --noEmit`; `pnpm-lock.yaml` was NOT modified.)*

---

## 14. Remaining Risks

1. **Live Supabase Auth & PostgreSQL RLS** verification remains pending (no live credentials configured yet).
2. **Indian TRAI DLT SMS OTP provider** remains pending (`dev_simulator` only in dev).
3. **Mobile `expo-secure-store`** persistent token storage pending before mobile production launch.
4. **Next.js `next start` `app-paths-manifest.json` issue** remains open (verify when scaffolding/building `apps/admin` and before Phase 11 prod).
5. **Web token storage (`sessionStorage`)** should move to `HttpOnly; Secure; SameSite=Lax` cookies or strict CSP before production launch (Phase 10).
6. **Institutional policy confirmations still open:** `roll_number` uniqueness scope and `faculty_course_assignments` duplicate-assignment rules before locking DB constraints.
7. **Admin UI host scaffold:** `apps/admin` is still a `README.md` stub — ready for Stage 2 foundation work.

---

## 15. Recommended Stage 2 Implementation Plan

1. **Scaffold `apps/admin` Next.js App Router workspace** (dedicated Super Admin & internal portal host, sharing `@ddr/design-tokens`, `@ddr/contracts`, `@ddr/api-client`, `@ddr/utils` — zero duplication of `apps/web` public routes; update stale `College Admin` line in `apps/admin/README.md`).
2. **Implement Stage 2 Backend Foundation:** `GET /api/v1/admin/dashboard/summary` (real DB counts, honest zero states, zero fabricated records) + `packages/api-client` typed method.
3. **Build Reusable Admin UI Primitives** aligned to `@ddr/design-tokens`: auth guard (`super_admin` only), collapsible sidebar + mobile drawer, `DataTable` (desktop table / mobile stacked cards), `Pagination`, `Modal` / `ConfirmDialog`, `Toast`, `FormField`, empty/loading/error states.
4. **Build Super Admin Dashboard overview page** with light/dark theme toggle, responsive verification via Playwright (`1440×900` & `390×844`), and screenshot review.

**STOPPED after Stage 1.** Stage 2 UI implementation has **NOT** started. Waiting for explicit approval.
