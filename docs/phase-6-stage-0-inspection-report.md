# DDR Unified Campus Platform — Phase 6 Stage 0 Inspection Report

**Stage:** Phase 6 — Stage 0 (Repository Inspection & Implementation Readiness)  
**Target Portal:** Super Admin Portal (extending existing DDR Unified Campus Platform)  
**Repository:** `C:\Users\user\Desktop\Projects\ddr-group-of-institutions`  
**Git Branch / HEAD:** `main` (commit `31f5ede` — `feat: implement Phases 3, 3.1, 4, and 5 (mobile Soft UI, DB schema/RLS, API, auth & RBAC)`)  
**Inspection Mode:** Read-only analysis and documentation ONLY (zero application code, schema, migration, dependency, config, or existing report modifications)  
**Inspection Date:** 2026-12-27

---

## 1. Executive Summary

The DDR Unified Campus Platform has a solid, well-structured monorepo foundation covering **Phases 0–5**: design tokens (`@ddr/design-tokens`), shared contracts (`@ddr/contracts`), shared API client (`@ddr/api-client`), utilities (`@ddr/utils`), Drizzle ORM schema + 4 SQL migrations + PGlite tests (`@ddr/db`), a Hono + Cloudflare Workers API (`@ddr/api`), a Next.js public website with Phase 5 minimal login/portal shells (`@ddr/web`), and an Expo React Native mobile app with Soft UI / Neumorphic styling and Phase 5 minimal login/portal shells (`@ddr/mobile`).

### Headline Findings
1. **Architecture is fit for Phase 6 extension.** No architectural replacement or technology change is required.
2. **Database foundation is comprehensive for core entities:** **53 public tables**, **18 PostgreSQL enums**, **1 hardened view** (`public_faculty_profiles`), **4 SQL migrations (`0000`–`0003`)**, RLS enabled on all 53 tables, append-only audit/ledger triggers, and Super Admin protection triggers.
3. **Additional database migrations ARE required for Phase 6** (specifically for **Excel/CSV bulk import** tracking/errors and **attendance configuration policies**, plus verifying/indexing any admin query filters). Core institutional, student, faculty, fee, and audit tables already exist.
4. **Super Admin API and UI are mostly missing.** Only student/faculty provisioning, user status updates, session revocation, mobile-change request initiation/completion, and accountant workstation register/revoke endpoints exist today. There are **no admin list/search/pagination/update endpoints**, **no principal/accountant provisioning endpoints**, **no academic/fee/attendance CRUD endpoints**, **no audit-log query endpoints**, **no bulk-import engine**, and **`apps/admin` is still an empty `README.md` stub**.
5. **Immediate local verification blocker found:** On this Windows checkout, `packages/db/node_modules` only contains `.bin`, `@ddr`, and `typescript` — `drizzle-orm`, `pg`, `@electric-sql/pglite`, `@types/node`, and `@types/pg` are not installed/linked. Consequently, `@ddr/db` typecheck/tests and `@ddr/api` typecheck (cascading `@ddr/db` resolution) fail locally until `pnpm install` is approved and run. Meanwhile `@ddr/contracts`, `@ddr/utils`, `@ddr/design-tokens`, `@ddr/web`, and `@ddr/mobile` all pass locally.
6. **Three subtle backend security/correctness gaps** were identified in existing Phase 5 code (detailed in Sections 6 & 11) and should be resolved during Phase 6 hardening — without weakening existing authorization policies.

---

## 2. Repository Structure

| Path | Package / Purpose | Current State |
| --- | --- | --- |
| `package.json` | Root workspace (`pnpm@9.15.9`, `turbo@^2.3.3`, `typescript@^5.7.2`) | Active |
| `apps/web` | `@ddr/web` — Next.js `^15.1.7` (installed `15.5.31` per prior report) + React `19` + Tailwind v4 | Phase 2 public site + Phase 5 minimal `/login` & `/portal/[role]` |
| `apps/mobile` | `@ddr/mobile` — Expo `~58.1.5` + Expo Router `~58.1.2` + React Native `0.89.1` | Phase 3/3.1 public app + Soft UI + Phase 5 minimal `login-info` & `portal/[role]` |
| `apps/api` | `@ddr/api` — Hono `^4.6.14` + Cloudflare Workers (`wrangler@^3.99.0`) | Phase 4 public API + Phase 5 auth/RBAC/protected APIs |
| `apps/admin` | Planned internal role-gated Next.js portal host | **Stub only** (`README.md`, 11 lines) |
| `packages/contracts` | `@ddr/contracts` — Zod schemas, enums, role/college constants, API envelopes, auth contracts | Complete for Phases 0–5 |
| `packages/db` | `@ddr/db` — Drizzle ORM (`^0.45.4`) schemas, `pg` client, repositories, SQL migrations `0000`–`0003`, rollback, college seed | Complete for Phases 0–5; local `node_modules` incomplete |
| `packages/api-client` | `@ddr/api-client` — Typed `fetch` wrapper with timeout, auth header, error envelope parsing | Covers health, public, auth, student/faculty attendance reads |
| `packages/design-tokens` | `@ddr/design-tokens` — Stitch-extracted CSS vars, Tailwind theme, RN light/dark themes, college accents | Complete (5/5 tests pass) |
| `packages/utils` | `@ddr/utils` — INR formatting, pagination helper, IST timestamp formatting | Complete (5/5 tests pass) |
| `packages/config` | `@ddr/config` — Shared TypeScript base configs | Active |
| `docs/` | Phase 0–5 reports, design audit specs, visual previews | Present (not modified in Stage 0) |
| `PROJECT_MEMORY/` | Persistent engineering notes (`PROJECT_STATE.md`, `ARCHITECTURE.md`, `DATABASE.md`, `API_MAP.md`, `UI_STRUCTURE.md`, `BUGS_AND_FIXES.md`, `TEST_STATUS.md`, `DECISIONS.md`, `CHANGELOG.md`) | Present |

### Notable Documentation Drift Observed (Not Modified in Stage 0)
- [`README.md`](file:///C:/Users/user/Desktop/Projects/ddr-group-of-institutions/README.md) still references Phase 0 status.
- [`apps/admin/README.md`](file:///C:/Users/user/Desktop/Projects/ddr-group-of-institutions/apps/admin/README.md#L7) still lists `/admin — Super Admin & College Admin`. The `college_admin` role was removed in Phase 2 and **must NOT** be reintroduced.
- `PROJECT_MEMORY/UI_STRUCTURE.md` retains Phase 1.1 text flagging unused `college_admin`.
- `@ddr/utils` exposes `formatInrFromPaise` (integer paise), while `@ddr/db` uses PostgreSQL `NUMERIC(14, 2)` in INR rupees. Phase 6 fee configuration must use exact decimal string / `NUMERIC(14, 2)` handling and avoid floating-point arithmetic.

---

## 3. Architecture Verification

| Layer | Approved Stack | Verified Implementation | Status |
| --- | --- | --- | --- |
| Public Web | Next.js + React + TypeScript | `@ddr/web` (`next: ^15.1.7`, `react: ^19.0.0`, `tailwindcss: ^4.0.9`) | Verified |
| Admin / Super Admin Web | Next.js + React + TypeScript | `apps/admin` is a `README.md` stub; minimal portal shell lives in `apps/web/src/app/portal/[role]/page.tsx` | **Decision needed in Stage 1/2** (`apps/admin` vs route group in `apps/web`) |
| Android Mobile | React Native + Expo + TypeScript | `@ddr/mobile` (`expo: ~58.1.5`, `expo-router: ~58.1.2`, `react-native: 0.89.1`) | Verified |
| Backend API | Hono + TypeScript + Cloudflare Workers | `@ddr/api` (`hono: ^4.6.14`, `wrangler: ^3.99.0`, `nodejs_compat` in `wrangler.toml`) | Verified (note Wrangler 4 upgrade advisory) |
| Database | Supabase PostgreSQL | Compatible SQL migrations `0000`–`0003` + RLS; local tests use embedded `@electric-sql/pglite` | Verified offline only (no live Supabase yet) |
| ORM | Drizzle ORM | `drizzle-orm: ^0.45.4`, `drizzle-kit: ^0.31.11`, `pg: ^8.23.1` | Verified |
| Shared Packages | Contracts, API client, DB, design tokens, utils | All 5 workspace packages present and wired via `workspace:*` | Verified |
| Infrastructure Adapters | Free-first, env-driven (`storage`, `cache`, `rateLimit`, `sms`, `email`, `payment`) | Implemented in `apps/api/src/adapters/*`; defaults in `apps/api/wrangler.toml` are safe dev-only (`local`, `memory`, `dev_simulator`, `console`, `unconfigured`) | Verified |

---

## 4. Database Schema Analysis

Inspected directly across `packages/db/src/schema/*.ts` and SQL migrations:
- [`0000_phase4_initial_schema.sql`](file:///C:/Users/user/Desktop/Projects/ddr-group-of-institutions/packages/db/migrations/0000_phase4_initial_schema.sql) (50 tables, 15 enums)
- `0001_phase4_triggers_and_views.sql` (triggers, partial/coalesced indexes, hardened view)
- `0002_phase4_rls_and_grants.sql` (RLS + read-only grants for `anon`/`authenticated`)
- `0003_phase5_auth_sessions_and_rls.sql` (3 tables, 3 enums, Super Admin trigger hardening, privacy-preserving aggregate SQL functions)

### Summary Counts
- **Total public tables:** **53** (`50` in `0000` + `3` in `0003`)
- **Total PostgreSQL enums:** **18** (`15` in `0000` + `3` in `0003`)
- **Views:** **1** (`public_faculty_profiles`, `security_invoker = true`)
- **Rollback script:** `packages/db/rollback/0000_phase4_rollback.sql`
- **Seed script:** `packages/db/seeds/0001_verified_colleges.sql` (3 colleges only: Paramedical, Nursing, Physiotherapy)

### PostgreSQL Enums (18)
- **From `0000` (15):** `account_status`, `attendance_status`, `college_slug` (`paramedical`, `nursing`, `physiotherapy`), `device_status`, `enquiry_source`, `enquiry_status`, `ledger_entry_type`, `notification_channel`, `notification_status`, `payment_mode`, `payment_status`, `refund_kind`, `refund_status`, `user_role` (`super_admin`, `principal`, `faculty`, `student`, `accountant`), `workstation_status`.
- **From `0003` (3):** `mobile_change_status`, `otp_provider`, `otp_purpose`.

### Domain Table Inventory (53)

#### Institutional Structure (`packages/db/src/schema/institution.ts` — 10 tables)
| Table | Key Columns & Constraints | Notable FKs / Indexes |
| --- | --- | --- |
| `colleges` | `id` PK, `slug` UNIQUE enum, `code` UNIQUE, `name`, `short_name`, `established_year` (`CHECK 1900..2100`), `is_published` | Root tenant entity |
| `departments` | `id` PK, `college_id`, `code`, `name`, `is_active` | `uq_departments_college_code` |
| `academic_programs` | `id` PK, `college_id`, `department_id` (set null), `code`, `name`, `level`, `is_published` | `uq_programs_college_code` |
| `courses` | `id` PK, `college_id`, `program_id`, `department_id`, `slug` UNIQUE, `code`, `title`, `duration_text`, `intake_text`, `eligibility_text`, `syllabus_highlights` jsonb, `is_published` | `uq_courses_college_code` |
| `academic_years` | `id` PK, `label` UNIQUE, `starts_on`, `ends_on` (`CHECK ends_on > starts_on`), `is_current` | Partial unique `uq_academic_years_single_current` (`WHERE is_current = true`) |
| `semesters` | `id` PK, `academic_year_id`, `course_id`, `semester_number` (`> 0`), `label`, date range check | `uq_semesters_year_course_num` |
| `subjects` | `id` PK, `course_id`, `semester_number` (`> 0`), `code`, `title`, `credits` `NUMERIC(4,1)` (`>= 0`), `is_elective` | `uq_subjects_course_code` |
| `classes` | `id` PK, `college_id`, `course_id`, `academic_year_id`, `semester_id`, `code`, `name` | `uq_classes_college_year_code` |
| `sections` | `id` PK, `class_id`, `label`, `capacity` (`> 0` or null) | `uq_sections_class_label` |
| `syllabus_documents` | `id` PK, `course_id`, `semester_id`, `subject_id`, `title`, `storage_key`, `mime_type`, `file_size_bytes` (`>= 0`), `is_published` | `idx_syllabus_course_published` |

#### People, Access & Authentication (`access.ts` — 9 tables, `academics.ts` — 6 tables)
- **Access & Auth (`access.ts`):**
  - `user_profiles` (`supabase_auth_uid` UNIQUE nullable, `primary_mobile` UNIQUE, `account_status`, `is_protected_super_admin`)
  - `user_role_assignments` (partial unique `uq_user_active_role` on `(user_id, role) WHERE is_active = true`)
  - `user_college_assignments` (`uq_user_college` on `(user_id, college_id)`, `is_primary`, `is_active`)
  - `user_mobile_numbers` (`mobile_e164` UNIQUE, `is_primary`, `is_verified`)
  - `device_registrations` (`uq_device_user_fingerprint`, `status` default `pending_approval`)
  - `account_status_history` (**append-only**)
  - `otp_challenges` (`0003`: hashed `code_hash`, `attempts`, `max_attempts`, `resend_available_at`, `expires_at`, `consumed_at`, `invalidated_at`; **strictly revoked from `anon` and `authenticated`**)
  - `auth_sessions` (`0003`: `access_token_hash` UNIQUE, `refresh_token_hash` UNIQUE, `role_snapshot` informational only, `workstation_verified`, `workstation_id`, `revoked_at`)
  - `mobile_number_change_requests` (`0003`: `CHECK old_mobile_e164 <> new_mobile_e164`, `status`, `requested_by_user_id`, `approved_by_user_id`)
- **People (`academics.ts`):**
  - `faculty_profiles` (`user_id` UNIQUE, `college_id`, `department_id`, `employee_code` UNIQUE, `is_active`, `is_public_listed`)
  - `faculty_course_assignments` (`faculty_id`, `course_id`, `subject_id`, `section_id`, `academic_year_id`, `is_active`)
  - `class_teacher_assignments` (**partial unique `uq_active_class_teacher_per_section` on `(section_id) WHERE is_active = true`**)
  - `student_profiles` (`user_id` UNIQUE, `college_id`, `admission_number` UNIQUE, `full_name`, `date_of_birth`, `gender`, `guardian_name`, `status`)
  - `student_admissions` (`student_id`, `college_id`, `course_id`, `academic_year_id`, `enquiry_id`, `admission_number` UNIQUE, `admitted_on`, `quota_category`)
  - `student_enrollments` (`uq_student_enrollment_year_course` on `(student_id, academic_year_id, course_id)`, `class_id`, `section_id`, `roll_number`, `status`)
- **Note on Principal & Accountant:** Neither has a dedicated profile table; both cleanly use `user_profiles` + `user_role_assignments` + `user_college_assignments` (+ `accountant_workstations` for accountants). Avoid adding unnecessary `principal_profiles` or `accountant_profiles` tables unless extra domain fields are required.

#### Academic Attendance (`attendance.ts` — 3 tables)
- `attendance_sessions` (coalesced unique index `uq_attendance_sessions_slot` in `0001` on `(section_id, course_id, COALESCE(subject_id, nil_uuid), session_date, period_label)`)
- `student_attendance_records` (`uq_attendance_session_student_course`, `status` enum, `marked_by_faculty_id`, `remarks`)
- `attendance_corrections` (**append-only**, `is_class_teacher_correction`, `reason`)

#### Financial (`finance.ts` — 11 tables, all monetary columns `NUMERIC(14,2)` INR)
- `fine_penalty_policies` (college-scoped flat/daily/grace/max non-negative checks)
- `fee_structures` (`uq_fee_structures_scope_name`, `currency = 'INR'`)
- `fee_components` (`uq_fee_components_struct_code`)
- `student_fee_assignments` (`uq_sfa_student_structure`, `chk_sfa_net_exact`: `net = gross - concession`)
- `fee_installments` (`uq_installment_assignment_num`, `paid_amount <= amount`)
- `accountant_workstations` (`workstation_fingerprint_hash` UNIQUE, `workstation_token_hash` UNIQUE, `status`, `approved_by_user_id`)
- `payment_records` (`payment_reference` UNIQUE, `idempotency_key` UNIQUE, `mode`, `status`, `amount > 0`, `currency = 'INR'`)
- `offline_payment_records` (`payment_id` UNIQUE)
- `online_payment_references` (`payment_id` UNIQUE, `provider IN ('razorpay_test', 'razorpay_live')`, `provider_order_id` UNIQUE, `provider_payment_id` UNIQUE, `webhook_event_id` UNIQUE)
- `receipts` (`payment_id` UNIQUE, `receipt_number` UNIQUE, `chk_receipt_void_reason`)
- `fee_ledger_entries` (**append-only**, `idempotency_key` UNIQUE, `amount > 0`, `currency = 'INR'`)
- `refunds_and_adjustments` (`kind`, `status`, `amount > 0`)

*(Total in `finance.ts`: 12 tables.)*

#### Admissions, Audit & Content (`admissions.ts` — 1, `audit.ts` — 3, `content.ts` — 9)
- **Admissions:** `admission_enquiries` (`reference_code` UNIQUE, `chk_enquiry_consent_true`, `status`, `source`).
- **Audit (all 3 append-only except `user_activity_records`? All 3 are append-only in `0001`):** `audit_logs`, `user_activity_records`, `admin_action_history`.
- **Content & Notifications:** `media_documents`, `notices`, `events`, `achievements`, `gallery_items`, `facilities`, `website_pages`, `notifications`, `notification_delivery_logs` (**append-only**).

*(Count verification: `10 + 9 + 6 + 3 + 12 + 1 + 3 + 9 = 53` tables.)*

### Triggers, Functions & Safety Mechanisms (`0001`–`0003`)
- **Append-only `prevent_mutation()`** blocks `UPDATE`/`DELETE` on 7 tables: `account_status_history`, `admin_action_history`, `attendance_corrections`, `audit_logs`, `fee_ledger_entries`, `notification_delivery_logs`, `user_activity_records`.
- **`set_updated_at()`** attached to mutable tables across `0001` and `0003`.
- **Super Admin protection triggers:** `protect_super_admin_profile()` (hardened with `COALESCE(..., false)` in `0003`) and `protect_super_admin_role()`.
- **Privacy-preserving aggregate functions (`0003`):** `get_class_subject_attendance_averages(uuid)` and `get_class_overall_attendance_average(uuid)` (`SECURITY DEFINER`, `SET search_path = public`, `REVOKE ALL FROM PUBLIC, anon`, `GRANT EXECUTE TO authenticated`).
- **RLS model (`0002`–`0003`):** Enabled on all 53 tables; Data API grants are `SELECT`-only for `authenticated` (no client `INSERT`/`UPDATE`/`DELETE` grants). All mutations go through server-side Hono API (`DATABASE_URL`). `otp_challenges` is revoked from both `anon` and `authenticated`.

---

## 5. Database Relationship Overview

```mermaid
erDiagram
    colleges ||--o{ departments : has
    colleges ||--o{ academic_programs : offers
    colleges ||--o{ courses : offers
    colleges ||--o{ user_college_assignments : scopes
    departments ||--o{ academic_programs : groups
    departments ||--o{ courses : owns
    academic_programs ||--o{ courses : contains
    academic_years ||--o{ semesters : contains
    courses ||--o{ semesters : structured_by
    courses ||--o{ subjects : includes
    courses ||--o{ classes : instantiates
    academic_years ||--o{ classes : spans
    classes ||--o{ sections : divides_into

    user_profiles ||--o{ user_role_assignments : holds
    user_profiles ||--o{ user_college_assignments : assigned_to
    user_profiles ||--o{ user_mobile_numbers : verifies
    user_profiles ||--o{ auth_sessions : owns
    user_profiles ||--o{ otp_challenges : challenges
    user_profiles ||--o{ mobile_number_change_requests : requests
    user_profiles ||--o{ accountant_workstations : operates
    user_profiles ||--o| student_profiles : links
    user_profiles ||--o| faculty_profiles : links

    student_profiles ||--o{ student_admissions : admitted_via
    student_profiles ||--o{ student_enrollments : enrolled_in
    admission_enquiries ||--o{ student_admissions : converts_to
    sections ||--o{ student_enrollments : seats

    faculty_profiles ||--o{ faculty_course_assignments : teaches
    faculty_profiles ||--o{ class_teacher_assignments : leads
    sections ||--o| class_teacher_assignments : "one active teacher"

    sections ||--o{ attendance_sessions : hosts
    attendance_sessions ||--o{ student_attendance_records : records
    student_attendance_records ||--o{ attendance_corrections : corrected_by

    colleges ||--o{ fee_structures : configures
    fee_structures ||--o{ fee_components : itemized_by
    fee_structures ||--o{ student_fee_assignments : assigned_as
    fine_penalty_policies ||--o{ student_fee_assignments : governs
    student_fee_assignments ||--o{ fee_installments : split_into
    student_fee_assignments ||--o{ payment_records : paid_by
    payment_records ||--o| offline_payment_records : offline_detail
    payment_records ||--o| online_payment_references : online_detail
    payment_records ||--o| receipts : issues
    student_profiles ||--o{ fee_ledger_entries : ledger_history
    payment_records ||--o{ refunds_and_adjustments : adjusted_by
```

### Missing Schema Elements / Relationships for Phase 6
1. **No fee category master table** (`fee_categories`): `fee_components` currently stores free-text `code` + `label`. Optional for Stage 1/7 (a lightweight `fee_categories` lookup improves standardization across 3 colleges, or `fee_components` can suffice for MVP).
2. **No attendance configuration/policy table** (`attendance_policies` / `attendance_settings`): No table stores institutional minimum attendance percentage thresholds (e.g., per college/course/academic year), late-entry weightings, edit/lock windows, or holiday/working-day flags.
3. **No bulk-import tracking tables** (`bulk_import_jobs`, `bulk_import_rows` or `bulk_import_errors`): Required for resumable Excel/CSV processing, preview state, row-level errors, progress tracking, rejected-row downloads, and import history.
4. **No FK on `auth_sessions.workstation_id`:** Currently a bare `uuid` column in `access.ts` (intentional or minor gap; adding a `REFERENCES accountant_workstations(id) ON DELETE SET NULL` is optional and clean in Stage 1).
5. **Minor uniqueness gap on `student_enrollments`:** Consider whether `roll_number` should be unique per `(section_id, roll_number)` where non-null (check institutional rule before adding constraint).
6. **Minor uniqueness gap on `faculty_course_assignments`:** Currently has non-unique indexes only; duplicate active `(faculty_id, course_id, COALESCE(subject_id), COALESCE(section_id), academic_year_id)` assignments are not blocked at DB level.

---

## 6. Authentication and RBAC Assessment

### Verified Role Model (Exact 5 Approved Roles)
`super_admin`, `principal`, `faculty`, `student`, `accountant` — verified in `packages/contracts/src/enums.ts`, `packages/db/src/schema/enums.ts`, and `0000_phase4_initial_schema.sql`. Zero references to any 6th runtime role exist in code (only stale doc text in `apps/admin/README.md` and `PROJECT_MEMORY/UI_STRUCTURE.md`).

### Existing Controls Verified in Code
- **Server-side identity resolution:** `createRequireAuth` ([`apps/api/src/middleware/auth.ts`](file:///C:/Users/user/Desktop/Projects/ddr-group-of-institutions/apps/api/src/middleware/auth.ts#L19-L60)) hashes the Bearer token with SHA-256, checks `auth_sessions` (`revoked_at IS NULL`, `expires_at > now()`), and re-resolves live role, status, colleges, and teaching assignments from DB. Never trusts client role headers or Supabase `user_metadata`.
- **Deny-by-default guards:** `requireRoles(...allowedRoles)` and `canAccessCollege(user, slug)` in `apps/api/src/middleware/auth.ts`.
- **Principal vs Super Admin separation:** Status update, session revocation, and mobile change request endpoints explicitly block `principal` from modifying `super_admin` accounts.
- **OTP & session crypto:** `apps/api/src/services/auth-crypto.ts` uses Web Crypto API only (`sha256Hex`, `randomOpaqueToken`, `generateNumericOtp`, `constantTimeEquals`). `auth/otp/request` enforces cooldown (`60s`), rate limit (`10 / 10 min`), and fails closed (`503`) if `OTP_PROVIDER === "dlt_sms"` or if `dev_simulator` is used in production.
- **Refresh rotation:** Atomic SQL update on `auth_sessions` rotating both `access_token_hash` and `refresh_token_hash`.
- **Accountant workstation:** Server-issued opaque token returned once; SHA-256 hash stored; no MAC address dependency.
- **Student attendance privacy:** `GET /api/v1/attendance/student/me` returns only own records + DB-side aggregate averages via `SECURITY DEFINER` SQL functions; `GET /api/v1/attendance/student/:studentId` returns `403` for peer IDs.

### Specific Security / Correctness Gaps Found in Phase 5 Code (Fix in Phase 6)
1. **Workstation registration lacks role check:** [`registerAccountantWorkstation`](file:///C:/Users/user/Desktop/Projects/ddr-group-of-institutions/packages/db/src/repositories/auth-repository.ts#L1106-L1142) verifies `colleges` and `user_profiles` existence, but does **not** verify that `accountantUserId` holds an active `accountant` role assignment (or is assigned to that college).
2. **Device auto-activation bypasses approval state:** [`upsertDeviceRegistration`](file:///C:/Users/user/Desktop/Projects/ddr-group-of-institutions/packages/db/src/repositories/auth-repository.ts#L590-L600) inserts new devices directly with `status: "active"`, bypassing the table's `default("pending_approval")` policy. Confirm whether auto-activation is intentional for students/staff or should require approval for privileged roles.
3. **Raw DB/domain errors mapped to HTTP `503`:** [`provisionStudent`](file:///C:/Users/user/Desktop/Projects/ddr-group-of-institutions/packages/db/src/repositories/auth-repository.ts#L738-L820) and `provisionFaculty` throw plain `Error("COLLEGE_NOT_FOUND")` or raw Postgres duplicate/FK errors; [`withRepos`](file:///C:/Users/user/Desktop/Projects/ddr-group-of-institutions/apps/api/src/services/database.ts#L121-L152) catches any non-`ApiError` and returns generic `503 DATABASE_UNAVAILABLE` instead of `400 VALIDATION_ERROR`, `404 NOT_FOUND`, or `409 CONFLICT`.
4. **No role-management or self-escalation guard in `auth_sessions` / `user_role_assignments` UI yet:** Stage 6 (Principal & Accountant provisioning) must ensure only `super_admin` can assign/revoke `super_admin`/`principal` roles and must preserve `protect_super_admin_role()`.
5. **Unverified `workstation_verified` enforcement on accountant fee overview:** `GET /api/v1/fees/college/:collegeSlug/overview` checks `requireRoles` + `canAccessCollege`, not whether `workstationVerified === true` (document policy decision before Phase 8).
6. **Recovery endpoint timing / enumeration check:** `POST /api/v1/auth/recovery/request` only includes `devPreviewCode` when `userMatch` is truthy (dev-only); keep strictly disabled in production (already enforced).

---

## 7. Frontend Assessment

### `apps/web` (Next.js App Router + Tailwind v4 + `@ddr/design-tokens`)
- **Existing routes (21+ pages + 1 API route):** Public pages (`/`, `/about`, `/colleges`, `/colleges/[slug]`, `/courses`, `/courses/[slug]`, `/faculty`, `/facilities`, `/notices`, `/events`, `/gallery`, `/admissions`, `/contact`, `/privacy`, `/terms`, `/fee-policy`, `loading`, `error`, `not-found`), `/api/enquiries`, plus Phase 5 minimal `/login` and `/portal/[role]`.
- **Reusable components (`apps/web/src/components/`):**
  - `SiteHeader.tsx` — responsive nav + mobile drawer + `ThemeToggle`
  - `SiteFooter.tsx` — shared institutional footer
  - `CollegeBadge.tsx` — college-scoped accent badge (Paramedical / Nursing / Physiotherapy)
  - `EnquiryForm.tsx` — validated client form pattern with Zod + field errors
  - `FilterViews.tsx` — reusable client search/college filter pattern
  - `StatusState.tsx` — `PageHeader`, `EmptyState`, `ErrorState`, `OfflineBanner` (already built with accessible roles and `min-h-[44px]` targets!)
  - `Skeletons.tsx` — `CardGridSkeleton`
  - `ThemeToggle.tsx` — light/dark mode switch
- **Auth provider:** `apps/web/src/lib/auth-context.tsx` stores opaque session tokens in `window.sessionStorage` (`ddr.auth.session.v1`). Suitable for dev; evaluate HttpOnly secure cookies or hardened session lifecycle before production.
- **Missing UI primitives for Super Admin:** No reusable `DataTable` (with server pagination, sorting, mobile stacked-card fallback), `Modal`/`ConfirmDialog`, `Toast`, `Drawer`/`AdminSidebar`, `Stepper`/`Wizard` (for bulk import), `FileDropzone`, `Tabs`, `Select`/`Combobox`, `DatePicker`, `FormField`, or `AuditDiffViewer`.

### `apps/admin`
- Currently a **stub directory** containing only `README.md`.
- **Stage 1/2 Architectural Choice:** Either (a) scaffold `apps/admin` as a dedicated Next.js app sharing `@ddr/design-tokens`, `@ddr/contracts`, `@ddr/api-client`, and `@ddr/utils` (matches approved monorepo architecture), OR (b) build `/portal/super-admin/*` route groups inside `apps/web` temporarily to avoid duplicating `next` setup until deployment. Recommendation: **Scaffold `apps/admin` cleanly** OR keep shared UI in a lightweight internal package only if actually reused by both `apps/web` and `apps/admin` — decide explicitly in Stage 1.

### `apps/mobile` (Expo + React Native + Soft UI)
- Reusable Soft UI components (`soft-surface.tsx`, `app-button.tsx`, `app-card.tsx`, `college-badge.tsx`, `empty-state.tsx`, `filter-bar.tsx`, `floating-tab-bar.tsx`, `info-row.tsx`, `safe-image.tsx`, `screen-container.tsx`, `status-states.tsx`, `fade-in-view.tsx`) and responsive/theme/network hooks.
- Auth provider (`apps/mobile/src/hooks/use-auth.tsx`) stores tokens **in-memory only** — requires `expo-secure-store` before production.
- **Phase 6 Scope Note:** Super Admin Portal is primarily a web operational workspace (tables, bulk Excel/CSV import, configuration). Mobile Super Admin screens are not required for initial Phase 6 unless explicitly requested; existing `portal/[role].tsx` summary shell remains intact.

---

## 8. Backend API Assessment

### Existing Endpoints (Verified in `apps/api/src/index.ts`, `routes/public.ts`, `routes/auth.ts`, `routes/protected.ts`)
| Group | Method & Path | Role / Access |
| --- | --- | --- |
| Legacy | `GET /health` | Public |
| Meta | `GET /api/v1/meta/adapters` | Dev/staging only (`404` in prod) |
| Public | `GET /api/v1/health`, `/public/colleges`, `/public/colleges/:slug`, `/public/courses`, `/public/courses/:slug`, `/public/notices`, `/public/events`, `/public/faculty`, `POST /api/v1/public/enquiries` | Public (enquiry rate-limited `5 / 10m`) |
| Auth | `POST /api/v1/auth/otp/request`, `/otp/verify`, `/refresh`, `/logout`, `/recovery/request`, `GET /api/v1/auth/me` | Public / Bearer auth |
| Attendance | `GET /api/v1/attendance/student/me`, `/student/:studentId`, `/faculty/my-classes`, `/faculty/records`, `/principal/summary` | Strict role-scoped RBAC |
| Fees | `GET /api/v1/fees/student/me`, `/college/:collegeSlug/overview` | Student / Accountant+Principal+Super Admin |
| Admin (existing) | `POST /api/v1/admin/provisioning/students`, `POST /api/v1/admin/provisioning/faculty` | `super_admin` |
| Admin (existing) | `POST /api/v1/admin/users/:userId/status`, `/users/:userId/sessions/revoke`, `/users/:userId/mobile-change-requests` | `super_admin`, `principal` (Principal blocked from Super Admin) |
| Admin (existing) | `POST /api/v1/admin/mobile-change-requests/:requestId/complete` | `super_admin` |
| Admin (existing) | `POST /api/v1/admin/accountants/:userId/workstations`, `/:workstationId/revoke` | `super_admin`, `principal` |

### Missing Admin APIs Required for Phase 6
- **Dashboard summary:** `GET /api/v1/admin/dashboard/summary` (counts per college, pending enquiries/mobile changes, recent imports, recent admin actions).
- **Institutional & Academic CRUD (list/detail/create/update/archive):** `colleges` (update metadata/publish toggle), `departments`, `academic-programs`, `courses`, `academic-years` (set current atomically), `semesters`, `subjects`, `classes`, `sections`, `syllabus-documents`.
- **Students:** `GET /admin/students` (search, filter by college/course/year/section/status, paginate), `GET /admin/students/:id`, `PATCH /admin/students/:id`, admissions & enrollment assignment/transfer endpoints.
- **Faculty:** `GET /admin/faculty`, `GET /admin/faculty/:id`, `PATCH /admin/faculty/:id`, course-teacher assignment CRUD, class-teacher assignment/handover endpoint (handling `uq_active_class_teacher_per_section` transactionally).
- **Principals & Accountants:** `POST /admin/provisioning/principals`, `POST /admin/provisioning/accountants`, `GET /admin/staff` (filtered by role/college), `PATCH /admin/users/:id/colleges`, `GET /admin/accountants/:id/workstations`.
- **Fees Configuration:** CRUD for `fine_penalty_policies`, `fee_structures`, `fee_components`, and (later/if needed) `student_fee_assignments` / `fee_installments` view & bulk generation.
- **Attendance Configuration:** CRUD for attendance policies (minimum %, late weight, lock window, per college/course/year).
- **Account Administration & Audit:** `GET /admin/users`, `GET /admin/users/:id/sessions`, `GET /admin/mobile-change-requests`, `GET /admin/audit-logs`, `GET /admin/admin-action-history`, `GET /admin/account-status-history` (all paginated, read-only, non-PII safe filters).
- **Bulk Import Engine:** Template download (`GET /admin/imports/templates/:entity`), upload/create job (`POST /admin/imports/jobs`), parse/preview/map (`POST /admin/imports/jobs/:id/validate`), commit chunk (`POST /admin/imports/jobs/:id/commit`), job status/list (`GET /admin/imports/jobs`, `/:id`), rejected-rows CSV download (`GET /admin/imports/jobs/:id/errors.csv`).

---

## 9. Super Admin Module Gap Analysis

| # | Module | Classification | Existing Foundation | Missing Functionality | DB Changes | Reusable Components |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Dashboard** | **Missing** | `apps/web/src/app/portal/[role]/page.tsx` shell; `GET /attendance/principal/summary` | Live KPI cards (real DB counts, honest zero states), quick actions, recent audit/import feed, admin nav shell | None | `PageHeader`, `EmptyState`, `CardGridSkeleton`, `CollegeBadge` |
| 2 | **Student management** | **Partially complete** | `POST /admin/provisioning/students`; DB tables `student_profiles`, `student_admissions`, `student_enrollments` | List/search/filter/pagination, detail view, edit profile, enrollment transfer/promotion, clean `400`/`409` error mapping | Optional partial unique roll index | `EmptyState`, `ErrorState`, `EnquiryForm` patterns |
| 3 | **Faculty management** | **Partially complete** | `POST /admin/provisioning/faculty`; DB tables `faculty_profiles`, `faculty_course_assignments`, `class_teacher_assignments` | List/detail/edit, `is_public_listed` approval toggle, course assignment CRUD, transactional class-teacher handover | Optional duplicate-assignment unique index | `EmptyState`, `CollegeBadge` |
| 4 | **Principal management** | **Missing** | `user_profiles`, `user_role_assignments`, `user_college_assignments` (`principal` role exists) | Provisioning API, list/view/edit, cross-college confirmation, status/session UI (accountant provisioning shares this stage) | None | Auth/status guards |
| 5 | **Academic management** | **Missing** | All 10 `institution.ts` DB tables + public read endpoints for `colleges`/`courses` | Admin CRUD APIs & UI for colleges, departments, programs, courses, academic years, semesters, subjects, classes, sections, syllabus docs | None | `CollegeBadge`, `FilterViews` pattern |
| 6 | **Fee configuration** | **Missing** | `fine_penalty_policies`, `fee_structures`, `fee_components`, `student_fee_assignments`, `fee_installments` + `GET /fees/college/:slug/overview` | Config CRUD APIs & UI, exact decimal validation, INR preview, optional `fee_categories` lookup | Optional `fee_categories` table | `CollegeBadge`, `EmptyState` |
| 7 | **Attendance configuration** | **Missing** | `attendance_sessions`, `student_attendance_records`, `attendance_corrections` | Policy table + CRUD API & UI (min %, late weight, edit/lock window, college/course override) | **New migration required** (`attendance_policies`) | `CollegeBadge`, `StatusState` |
| 8 | **Manual data entry** | **Partially complete** | Student & faculty provisioning endpoints exist (no UI forms yet) | Unified validated web forms for academic entities, students, faculty, principals, accountants, fee structures, attendance policies | None beyond #7 | `EnquiryForm` validation pattern |
| 9 | **Excel/CSV bulk import** | **Missing** | Storage adapter abstraction (`local` / `r2`) in `apps/api/src/adapters/storage.ts` | Templates, upload, header detection, column mapping, validation, FK checks, dedup, preview, chunked commit, progress, error CSV export | **New migration required** (`bulk_import_jobs`, `bulk_import_rows`) | `StatusState`, `Skeletons` |
| 10 | **Import history** | **Missing** | None | Job history list, status filter, summary counts, downloadable rejected-row CSV, actor/timestamp metadata | Covered by #9 migration | `EmptyState`, `StatusState` |
| 11 | **Account administration** | **Partially complete** | Status update, session revoke, mobile-change request/complete, workstation register/revoke APIs | Read/list APIs (users, sessions, mobile requests, workstations), role-check fix in workstation registration, full admin UI, optional device approval toggle | Optional `auth_sessions.workstation_id` FK | `ErrorState`, `EmptyState` |
| 12 | **Audit history** | **Partially complete** | Append-only `audit_logs`, `admin_action_history`, `account_status_history`, `user_activity_records` populated by API | Read/filter/paginate APIs + Super Admin viewer UI with JSON diff preview and non-PII export | Optional composite index on `(action, created_at)` | `EmptyState`, `FilterViews` pattern |

---

## 10. Excel/CSV Bulk-Import Technical Assessment

### Cloudflare Workers Constraints (Free & Paid)
- **CPU time limit:** Cloudflare Workers **Free tier allows 10 ms CPU per request** (Paid allows up to 30 s HTTP / higher in queues/cron); memory limit **128 MB**; request payload/wall-clock constraints make synchronous parsing + inserting thousands of rows in a single Worker request unsafe.
- **Database connection pooling:** `apps/api` uses `pg.Pool({ max: 5 })` (Hyperdrive-ready). Large single transactions hold locks and risk Worker timeout.

### Recommended Architecture (Bounded, Resumable, Free-First)
1. **Parse on client (Web browser) OR bounded streaming chunks:**
   - Upload raw `.xlsx`/`.csv` via storage adapter (`local` in dev, `R2` free tier in staging/prod) **or** parse `.xlsx` in-browser to normalized JSON chunks for upload — offloading heavy XML/ZIP decompression from Cloudflare Workers' 10 ms Free CPU budget!
   - **Recommended server-side validation:** Never trust client parsing alone. Every uploaded chunk passes strict Zod schema validation, type validation, FK resolution, and duplicate checks on the Hono API.
2. **Database tables (new migration in Stage 1/8):**
   - `bulk_import_jobs`: `id`, `college_id`, `entity_type` (`students`, `faculty`, `courses`, `subjects`, `sections`, `fee_structures`), `file_name`, `storage_key`, `status` (`uploaded`, `mapped`, `validating`, `preview_ready`, `committing`, `completed`, `completed_with_errors`, `failed`, `cancelled`), `column_mapping` jsonb, `total_rows`, `valid_rows`, `invalid_rows`, `imported_rows`, `skipped_rows`, `error_summary` jsonb, `created_by_user_id`, `started_at`, `completed_at`, timestamps.
   - `bulk_import_rows`: `id`, `job_id`, `row_number`, `raw_payload` jsonb, `normalized_payload` jsonb, `status` (`pending`, `valid`, `invalid`, `duplicate`, `imported`, `failed`), `error_codes` jsonb, `error_message` text, `created_entity_id` uuid, `idempotency_key`.
3. **14 Required Capability Mapping:**
   1. *Uploads:* Accept `.csv` / `.xlsx` (size/MIME limit, formula-injection sanitization on export).
   2. *Templates:* Server-generated `.csv` / `.xlsx` headers matching Zod schemas (zero fake student rows — headers + optional comment guide only).
   3. *Header detection:* Read row 1, trim/normalize case & whitespace, strip BOM.
   4. *Column mapping:* Interactive UI auto-matching known aliases + manual dropdown override saved to `column_mapping`.
   5. *Required-field validation:* Zod per-entity strict schemas.
   6. *Data-type validation:* Dates (`YYYY-MM-DD`), Indian phones (`normalizeIndianPhoneE164`), exact INR decimals (`/^\d+(\.\d{1,2})?$/`), enums.
   7. *FK validation:* Batch-preload `colleges`, `courses`, `academic_years`, `classes`, `sections`, `departments` into lookup maps per chunk (avoid N+1 queries).
   8. *Duplicate detection:* Check both **within-file** duplicates and **existing DB** keys (`admission_number`, `employee_code`, `primary_mobile`, `uq_courses_college_code`, etc.).
   9. *Import preview:* Show first N rows + counts (`valid` / `invalid` / `duplicate`) before any institutional table write.
   10. *Row-level error reporting:* Stored in `bulk_import_rows` with `row_number`, field name, and actionable message.
   11. *Safe transactional processing:* Commit in bounded chunks (e.g., **25–50 rows per DB transaction** / request) with per-row savepoints or valid-only batch inserts so bad rows don't poison valid chunks and retries remain idempotent.
   12. *Import progress & status:* Client drives sequential chunk calls (`POST /jobs/:id/commit?offset=0&limit=50`) with resumable cursor and live progress bar; ready to move to Cloudflare Queues on Paid tier later.
   13. *Rejected-row downloads:* `GET /jobs/:id/errors.csv` streams only `invalid`/`duplicate`/`failed` rows with appended `error_reason` column (sanitize leading `=`, `+`, `-`, `@` against CSV formula injection!).
   14. *Import history:* Paginated `bulk_import_jobs` list with actor, entity type, timestamps, and immutable `audit_logs` summary entry.

### Candidate Libraries (Recommend Only — NOT Installed in Stage 0)
- **CSV:** `papaparse` (lightweight, streaming-capable, zero native deps, works in browser & Workers) or a small strict RFC-4180 parser for server chunks.
- **Excel (`.xlsx`):** `exceljs` or **SheetJS (`xlsx` — pin verified non-vulnerable tarball from CDN / official source, note npm registry lag)** in browser/admin client, or `read-excel-file` (very small footprint for read-only `.xlsx` parsing). Avoid large native bindings. Evaluate bundle size & Workers compatibility in Stage 8 before installing.

---

## 11. Security Assessment

1. **Maintain backend-enforced RBAC on every new `/api/v1/admin/*` route:** Deny-by-default (`requireAuth` + `requireRoles("super_admin")`, with `principal` granted strictly scoped read/status/workstation actions only where already approved).
2. **Fix workstation role-check gap:** Verify target user holds active `accountant` role and college assignment before issuing a workstation token.
3. **Preserve Super Admin protection:** Never bypass `protect_super_admin_profile()` or `protect_super_admin_role()`. Keep `app.current_actor_is_super_admin` session-local (`set_config(..., true)`) inside transactions.
4. **Sanitize CSV/Excel exports (formula injection):** Prefix cells beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'` when generating rejected-row CSV downloads.
5. **Audit log non-PII hygiene:** Record entity IDs, action names, changed field keys/diffs, and actor/request IDs — never raw OTP codes, tokens, or unnecessary raw phone/email strings in public-facing audit views.
6. **File upload safety:** Enforce strict max file size (e.g., 5 MB dev), MIME + extension validation, randomized storage keys, and never serve uploaded import files publicly.
7. **Input error normalization:** Map Postgres unique/FK/check errors (`23505`, `23503`, `23514`) explicitly to `409 CONFLICT` / `400 VALIDATION_ERROR` instead of leaking raw messages or collapsing into `503`.
8. **Zero client-side role trust:** Never gate security by UI route visibility alone; UI hiding is UX convenience only.
9. **CSRF / Token Storage (Web):** Current `sessionStorage` Bearer token strategy has XSS exposure risk for high-privilege `super_admin` accounts; plan migration to `HttpOnly; Secure; SameSite=Lax` cookies or strict CSP headers before production launch (Phase 10).
10. **Rate limiting:** Keep OTP and write-heavy admin/import endpoints behind `createRateLimitMiddleware`.

---

## 12. Known Technical Risks

| # | Risk | Current Evidence | Blocks Phase 6? | Impact & Mitigation |
| --- | --- | --- | --- | --- |
| 1 | **Live Supabase Auth & PostgreSQL RLS verification pending** | All DB/RLS tests run against embedded `@electric-sql/pglite` only; no live `DATABASE_URL` configured | **No (for dev)** — **Yes (before prod)** | Continue local dev on PGlite; verify `0000`–`0003` + new Phase 6 migrations on a real Supabase Free project before Phase 10/11 |
| 2 | **Indian SMS OTP provider & TRAI DLT pending** | `OTP_PROVIDER=dlt_sms` intentionally returns `503` in `apps/api/src/routes/auth.ts` | **No (for dev)** — **Yes (before prod)** | Isolated `dev_simulator` unblocks local Phase 6 RBAC testing; never enable in production |
| 3 | **Mobile persistent secure token storage pending** | `apps/mobile/src/hooks/use-auth.tsx` stores tokens in-memory only | **No** (Phase 6 is Web Super Admin Portal) — **Yes (before mobile prod)** | Add `expo-secure-store` before Phase 7/11 mobile release |
| 4 | **Next.js `next start` `app-paths-manifest.json` issue** | Documented in `PROJECT_MEMORY/BUGS_AND_FIXES.md` on Next.js `15.5.31` (`next dev` serves all routes `200 OK`) | **Partially (affects prod build smoke checks)** | Do not treat `next dev` as production start verification; test cleanly in Stage 2/11 (check Next.js patch/config or Cloudflare OpenNext/Pages target) |
| 5 | **Local testing ≠ live-service verification** | PGlite, memory rate limiter, local storage, and `dev_simulator` differ from Supabase/Upstash/R2/DLT | **No** (if honestly reported) | Maintain strict labeling in all Phase 6 reports and test logs |
| 6 | **Incomplete local `packages/db/node_modules` (NEW)** | Confirmed in Stage 0: only `.bin`, `@ddr`, `typescript` exist in `packages/db/node_modules`; `@ddr/db` typecheck/tests & `@ddr/api` typecheck fail locally | **YES — must resolve first** | Run `pnpm install` (after approval, before Stage 1 DB/API verification) to restore workspace links |
| 7 | **Cloudflare Workers Free 10 ms CPU limit** | Bulk Excel/CSV parsing exceeds 10 ms easily | **Architectural constraint** | Use client-side `.xlsx` parse + bounded 25–50 row server validation/commit chunks |
| 8 | **Wrangler v3 → v4 advisory** | `apps/api/package.json` specifies `wrangler: ^3.99.0` | **No** | Schedule controlled upgrade outside Stage 0/feature PRs |

---

## 13. Files Likely to Change During Phase 6

### Existing Packages & Backend (Extensions Only — Preserve Working Code)
- `packages/contracts/src/` — new `admin.ts`, `academics.ts`, `imports.ts` (+ exports in `index.ts`, error code additions if needed in `api.ts`)
- `packages/db/src/schema/` — new `imports.ts` (`bulk_import_jobs`, `bulk_import_rows`), new `attendance.ts` addition (`attendance_policies`), optional `fee_categories` in `finance.ts`, optional FK/index refinements
- `packages/db/migrations/` — new `0004_phase6_imports_and_policies.sql` (and RLS/triggers)
- `packages/db/src/repositories/` — new `admin-repository.ts`, `imports-repository.ts`; targeted fixes in `auth-repository.ts` (workstation role check, typed domain errors)
- `packages/api-client/src/index.ts` — typed admin/academic/config/audit/import methods
- `apps/api/src/routes/` — new modular routers mounted under `/api/v1/admin` (e.g., `admin-academics.ts`, `admin-people.ts`, `admin-config.ts`, `admin-audit.ts`, `admin-imports.ts`), updating `apps/api/src/index.ts` and `apps/api/src/services/database.ts` (Postgres error mapping)
- `apps/api/src/routes/protected.ts` — route delegation/cleanup without breaking existing endpoints

### Frontend (`apps/admin` OR `apps/web/src/app/portal/super-admin/*` — Finalized in Stage 1/2)
- Layout/sidebar shell, auth guard redirecting non-`super_admin` roles, reusable `DataTable`, `Modal`, `Toast`, `FormField`, `FileDropzone`, `Pagination`, `AuditDiffViewer`
- Pages for Dashboard, Academic Management, Students, Faculty, Principals & Accountants, Fee Configuration, Attendance Configuration, Bulk Import Wizard, Import History, Account Administration, Audit History

### Tests & Documentation
- Isolated synthetic fixture tests in `packages/db/src/*.test.ts` and `apps/api/src/*.test.ts` (PGlite)
- `apps/web` / `apps/admin` unit + Playwright responsive/a11y verification tests
- Stage-wise reports under `docs/` and updates to `PROJECT_MEMORY/*`

---

## 14. Stage-Wise Implementation Roadmap (Stages 0–11)

| Stage | Objectives | Reuse | Key Changes / New Work | API & DB Reqs | Security & Tests | Completion Criteria |
| --- | --- | --- | --- | --- | --- | --- |
| **0** *(Current)* | Inspection & readiness | Full repo | `docs/phase-6-stage-0-inspection-report.md` | None (read-only) | Read-only checks only | Report delivered; approval pending |
| **1** | DB & API gap design + local env restore | `packages/db`, `packages/contracts`, `apps/api` | Run `pnpm install` (approved); decide `apps/admin` vs `apps/web`; finalize `0004` SQL & OpenAPI-style contract matrix; fix `auth-repository.ts` error mapping | Design `bulk_import_jobs`, `bulk_import_rows`, `attendance_policies` (+ optional `fee_categories`, FKs/indexes) | Fix workstation role check plan; baseline PGlite suite green | All Stage 1–11 contracts frozen, baseline `pnpm -r typecheck` + tests green |
| **2** | Super Admin UI foundation | `@ddr/design-tokens`, `StatusState`, `Skeletons`, `CollegeBadge`, `auth-context` | Admin layout, collapsible sidebar, auth guard, `DataTable` (desktop table / mobile cards), `Modal`, `Toast`, `Pagination`, `FormField`, KPI dashboard shell | `GET /api/v1/admin/dashboard/summary` | Deny non-`super_admin` in UI + API; desktop/mobile screenshot checks | Shell navigable, zero fabricated counts, a11y + responsive pass |
| **3** | Academic management | `institution.ts` tables, `FilterViews` pattern | CRUD for colleges (metadata/publish), departments, programs, courses, academic years (atomic `is_current`), semesters, subjects, classes, sections, syllabus docs | `/api/v1/admin/{colleges,departments,programs,courses,academic-years,semesters,subjects,classes,sections,syllabus-documents}` | `super_admin` guard, `409` duplicate checks, audit logs, PGlite CRUD tests | Full academic hierarchy manageable end-to-end |
| **4** | Student management | `POST /provisioning/students`, `student_*` tables | Student list/search/filter/pagination, detail view, edit profile, admission/enrollment assignment & transfer, manual creation form | `GET/PATCH /api/v1/admin/students`, enrollment endpoints | Typed `400`/`404`/`409`, preserve admission history (`RESTRICT`), audit log tests | Create/list/edit/enroll/status tested with isolated synthetic fixtures |
| **5** | Faculty management | `POST /provisioning/faculty`, `faculty_*`, `class_teacher_assignments` | Faculty list/detail/edit, `is_public_listed` toggle, course assignment CRUD, transactional class-teacher handover | `GET/PATCH /api/v1/admin/faculty`, assignment & handover endpoints | Atomic handover respecting `uq_active_class_teacher_per_section`, public view privacy test | Single-active-class-teacher rule verified |
| **6** | Principal & Accountant provisioning | `user_profiles`, `user_role_assignments`, `accountant_workstations` | Provisioning forms/APIs for `principal` (3-college scope) & `accountant` (college-scoped + workstation management UI); fix workstation role check | `POST /provisioning/{principals,accountants}`, `GET /admin/staff`, `PATCH /users/:id/colleges`, `GET /accountants/:id/workstations` | Prevent non-`super_admin` role grant, verify workstation role check, token shown once | Cross-college Principal + college-scoped Accountant verified |
| **7** | Fee & Attendance configuration | `finance.ts`, `attendance.ts` | CRUD UI/APIs for `fine_penalty_policies`, `fee_structures`, `fee_components` (exact `NUMERIC(14,2)` INR), `attendance_policies` | `/api/v1/admin/{fine-policies,fee-structures,fee-components,attendance-policies}` | Decimal validation (no floats), non-negative checks, audit logs | Exact decimal round-trip & policy override tests pass |
| **8** | Excel/CSV bulk import engine | Storage adapter (`local`/`r2`), `bulk_import_*` tables | Templates, upload, header detection, column mapping, Zod/FK/dup validation, preview, chunked commit (`25–50` rows), progress UI, rejected-row CSV | `/api/v1/admin/imports/{templates/:entity,jobs,jobs/:id/validate,jobs/:id/commit,jobs/:id/errors.csv}` | Formula-injection sanitization, size/MIME limits, Workers CPU-safe chunking, idempotency | 100+ synthetic rows import with partial errors isolated & downloadable |
| **9** | Import history & audit | `audit_logs`, `admin_action_history`, `account_status_history`, `bulk_import_jobs` | Paginated history views, JSON diff viewer, filters (entity/actor/action/date), account status/session/mobile-change admin console | `GET /api/v1/admin/{audit-logs,admin-action-history,account-status-history,users,mobile-change-requests}` | Strictly read-only audit APIs, non-PII masking, immutable trigger regression tests | Full traceability of Phase 6 actions |
| **10** | Security & integration | All Phase 5–6 routers | Error normalization audit, CSRF/cookie review, rate limits, cross-role negative test matrix (`student`/`faculty`/`accountant`/`principal` blocked from Super Admin) | Hardening across all `/api/v1/admin/*` | Full RBAC negative tests, CSV injection test, Super Admin protection trigger tests | Zero critical/high security gaps |
| **11** | Complete testing & final verification | All workspaces | Full typecheck, PGlite DB/API tests, web unit + Playwright E2E/responsive/a11y, screenshots, check Next.js prod start issue, final report | None (fixes only) | Isolated synthetic fixtures only; honest live-service pending checklist | Approval gate before Phase 7 |

---

## 15. Testing Strategy

- **Data protection rule:** Zero real or fake-looking institutional records persisted in seeds/migrations. All test records live exclusively in **isolated, ephemeral PGlite test instances** or **mocked API test fixtures**.
- **Unit & contract tests:** Zod validation (exact INR decimals, Indian phone E.164, duplicate column mapping, formula-injection escaping).
- **Database / migration tests (PGlite):** Apply `0000`–`0004`, verify constraints, triggers, RLS, append-only blocks, atomic class-teacher handover, and idempotent chunked imports.
- **API & RBAC tests:** Verify every new endpoint returns `401` unauthenticated, `403` for disallowed roles, `400`/`404`/`409` for invalid/duplicate inputs, and writes audit log entries.
- **Frontend & E2E tests:** Typecheck + component tests + Playwright desktop (`1440×900`) and mobile (`390×844`) layout/overflow/empty-state/error-state/a11y checks + visual screenshot review.
- **Honest verification label:** All local PGlite / `dev_simulator` results must be reported explicitly as offline/local verification — never as live Supabase or DLT SMS verification.

---

## 16. Blockers and Dependencies

### Hard Blocker Before Stage 1 Execution
- **Local `packages/db/node_modules` incomplete:** Must run `pnpm install` (once approved) so `drizzle-orm`, `pg`, `@electric-sql/pglite`, `@types/node`, and `@types/pg` link correctly and `@ddr/db` + `@ddr/api` typecheck/tests run on Windows.

### Design / Architectural Decisions Required Before Stage 2
1. **Portal host location:** Scaffold `apps/admin` as a dedicated Next.js app (matching monorepo plan) vs route group under `apps/web/src/app/portal/super-admin/*`.
2. **Device approval policy:** Keep `device_registrations` auto-active on first OTP verification, or require admin approval for privileged roles (`super_admin`, `principal`, `accountant`).
3. **Accountant workstation enforcement:** Whether `GET /fees/college/:slug/overview` should require `workstationVerified === true` for `accountant` sessions (or defer to Phase 8).
4. **Fee categories master table:** Confirm whether `fee_categories` lookup table is desired in `0004` or `fee_components` text `code`/`label` is sufficient.
5. **Import library choice:** Confirm browser-side `.xlsx` parsing (recommended for Workers Free 10 ms CPU limit) + lightweight server CSV/JSON chunk validation.

### External Dependencies (Pending — Do NOT Block Dev Stages)
- Live Supabase Free/Pro project (`DATABASE_URL` + Auth + RLS live verification).
- Indian TRAI DLT SMS provider + Supabase Send SMS Hook.
- Cloudflare R2 bucket (Free/Paid) for real bulk-import file storage.
- Upstash Redis (Free/Paid) for distributed rate limiting.

---

## 17. Recommended Stage 1 Starting Point

1. **Approve `pnpm install`** in the root workspace to repair `packages/db/node_modules` and re-establish green baseline `pnpm -r typecheck` + `pnpm -r --if-present test` on Windows.
2. **Confirm the 5 Stage 1/2 decisions** listed in Section 16 (especially `apps/admin` vs `apps/web`, `fee_categories`, and `attendance_policies` defaults).
3. **Execute Stage 1 (DB & API Gap Design):**
   - Freeze exact Zod contracts and API route map for Modules 1–12.
   - Author (without applying to prod) migration `0004_phase6_imports_and_policies.sql` (`bulk_import_jobs`, `bulk_import_rows`, `attendance_policies`, optional `fee_categories`, optional `auth_sessions.workstation_id` FK & indexes).
   - Fix the 3 Phase 5 gaps flagged in Section 6 (workstation role check, typed Postgres `400`/`404`/`409` error mapping, device policy confirmation).
   - Verify everything against embedded PGlite with isolated synthetic fixtures.

---

## Appendix A — Exact Read-Only Verification Commands Executed in Stage 0

1. File inventory & SQL migration counts (`Get-ChildItem`, regex `CREATE TABLE` / `CREATE TYPE` over `0000` and `0003`, `git status --short`):
   - Result: Exit `0`. `0000` = 50 tables, 15 enums; `0003` = 3 tables, 3 enums; total = **53 tables, 18 enums**. Working tree clean prior to creating this report.
2. `pnpm -r typecheck`:
   - `packages/contracts`: **Done (pass)**
   - `packages/utils`: **Done (pass)**
   - `packages/design-tokens`: **Done (pass)**
   - `packages/api-client`: started, halted when `@ddr/db` failed
   - `packages/db`: **FAIL (exit 2)** — missing `drizzle-orm`, `pg`, `@electric-sql/pglite`, `@types/node`, `@ddr/contracts` type resolution in `packages/db/node_modules`
3. `pnpm -r --if-present test`:
   - `packages/design-tokens`: **5/5 pass**
   - `packages/utils`: **5/5 pass**
   - `packages/db`: **FAIL (exit 1)** — `ERR_MODULE_NOT_FOUND: Cannot find package '@electric-sql/pglite'`
4. Individual package checks (`apps/api`, `apps/web`, `apps/mobile`):
   - `pnpm --filter @ddr/api typecheck`: **FAIL (exit 2)** — cascading missing `@ddr/db` & `@electric-sql/pglite` types
   - `pnpm --filter @ddr/web typecheck`: **PASS (exit 0)**
   - `pnpm --filter @ddr/mobile typecheck`: **PASS (exit 0)**
   - `pnpm --filter @ddr/web test`: **4/4 pass (exit 0)**
   - `pnpm --filter @ddr/mobile test`: **7/7 pass (exit 0)**
5. `Get-ChildItem packages\db\node_modules`:
   - Confirmed only `.bin`, `@ddr`, and `typescript` junction exist — `drizzle-orm`, `pg`, `@electric-sql/pglite`, `@types/node`, `@types/pg`, `drizzle-kit` are absent from `packages/db/node_modules`.
