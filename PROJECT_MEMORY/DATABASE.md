# Database

## Technology
- Engine: PostgreSQL (Supabase Free for dev; Supabase Pro for prod)
- ORM: Drizzle ORM (`packages/db`, `drizzle-orm/node-postgres` + `pg.Pool`, matching Cloudflare Hyperdrive guidance)
- Connection strategy: Pooled URL (`DATABASE_URL` / Hyperdrive binding) for runtime Workers; direct URL (`DATABASE_DIRECT_URL`, port 5432) for migrations and seeds only.
- Local verification engine: Embedded PostgreSQL (`@electric-sql/pglite@0.6.4`) — zero Docker/cloud required for automated tests.

## Current Schema Status (Dynamic Academic Management — Migration 0010)
**Migration `0010_dynamic_academic_management.sql` added (+ standalone `rollback/0010_dynamic_academic_rollback.sql`, additive pending seed `packages/db/seeds/preliminary_ddr_courses_pending.sql`).**
- Total: **`76 tables, 28 enums, 76/76 RLS-enabled`**.
- Reuses existing `colleges`, `courses`, `subjects`, cohort `academic_years`, cohort `semesters`, and `syllabus_documents`.
- Adds 6 normalized tables (all RLS-enabled, `anon` revoked, `set_updated_at()` triggers): `college_images`, `course_images`, `course_academic_years`, `course_curriculum_semesters`, `course_training`, `subject_resources`.
- Extends `colleges` (profile, location, contact, branding URLs, `status`, `display_order`, `associated_hospital_name`, `associated_hospital_description`, `deleted_at`), `courses` (overview, admission info, `duration_value`/`duration_unit`, totals, internship, career, training overview, syllabus PDF, cover image, `status`, `verification_status`, `display_order`, `deleted_at`), and `subjects` (`course_academic_year_id`, `curriculum_semester_id`, description, `subject_type`, theory/practical/clinical hours, `syllabus_url`, `status`, `display_order`).
- Full rollback `0010` (`76 → 70` tables) verified on PGlite. **Preliminary seed `preliminary_ddr_courses_pending.sql` has NOT been executed against remote Supabase.**

### Previous Status (Attendance Rules & Role Architecture — Migration 0009)
**Migration `0009_attendant_role_and_attendance_rules.sql` added (+ standalone `rollback/0009_attendance_rules_rollback.sql`).**
- Total: **`70 tables, 28 enums, 70/70 RLS-enabled`**.
- Login roles strictly **`super_admin`, `principal`, `accountant`, `attendant`, `student`**. PostgreSQL retains historical `'faculty'` enum label for audit/feedback records, while `trg_block_new_faculty_login_role` blocks any new active `'faculty'` login-role assignment or reactivation.
- Added tables: `attendant_assignments` (1 active Attendant per college), `college_attendance_rules` (Option 1/2/3, default `Asia/Kolkata`), `attendance_rule_history` (append-only `prevent_mutation()`), `attendance_correction_requests` (partial unique open request per session).
- Extended: `faculty_profiles` (`gender`, `teaching_experience_years`, `experience_summary`) + `public_faculty_profiles` view (`WITH (security_invoker = true)`), `attendance_sessions` (10 workflow states, `morning`/`afternoon`, nullable `faculty_id`, `attendant_user_id`), `student_attendance_records` (`marked_by_user_id`), `attendance_corrections` (`corrected_by_user_id`, `correction_request_id`, `session_id`), `notifications` (`notification_type`, unique `idempotency_key`, `metadata`, `read_at`), and `chk_feedback_submitter_role` (`student`, `attendant`, preserved historical `faculty`).
- Full rollback `0009` (`70 → 66` tables) verified on PGlite. **Remote Supabase NOT yet connected.**

### Previous Status (Phase 7 — Hardened, Migration 0008, Staging Ready)
**No new migrations in Phase 7.** Reused Migration `0000`–`0008` (`66 tables, 24 enums, 66/66 RLS-enabled`). Hardened `auth-v2-repository.ts` (`expires_at > now()` directly in atomic SQL `UPDATE`s for `auth_activation_sessions` + `replaceAccountantWorkstationWithEcdsaKey()` serialized with `FOR UPDATE`). **Remote Supabase staging NOT yet connected — pending owner credentials.**

### Previous Status (Phase 6 — Security Remediation Verified, Migration 0008)
**Migration `0008_phase6_auth_v2_security_hardening.sql` added (+ standalone `rollback/0008_phase6_rollback.sql`), plus `DO $$` duplicate `lower(email)` pre-check added to `0006`.**
- `auth_activation_sessions` (server-only RLS, `anon`/`authenticated` revoked): durable activation handoff replacing isolate-local Map (`F4-1`).
- `accountant_workstation_challenges` (server-only RLS, `anon`/`authenticated` revoked): independent ECDSA challenges keyed by `challenge_hash` (`F3-2`/`F4-1`).
- `trg_feedback_attachments_append_only`: `BEFORE UPDATE OR DELETE` `prevent_mutation()` on `feedback_attachments` (`F5-4`).
- Total: **`66 tables, 24 enums, 66/66 RLS-enabled`**. Full rollback chain (`0008`→`0007`→`0006`→`0005`→`0004`→`0000`) verified on PGlite. **Live Supabase NOT connected.**

### Previous Status (Phase 6 — Stages 11–17 Verified)
**Migrations `0006` and `0007` added (+ standalone rollbacks `0006_phase6_rollback.sql` & `0007_phase6_rollback.sql`).**
- `0006_phase6_firebase_auth_and_credentials.sql`: Added immutable `username` (+ `prevent_username_mutation()` trigger), `firebase_uid`, `email_verified`, `auth_provider`, `activation_status`, `password_changed_at`, `must_change_password` on `user_profiles`; ECDSA P-256 workstation columns on `accountant_workstations`; server-only RLS tables `account_activation_credentials`, `email_otp_challenges`, and `accountant_credentials`.
- `0007_phase6_feedback_and_payment_feedback.sql`: Added enums `feedback_category`, `feedback_status`, `feedback_priority`; RLS tables `feedback_tickets`, `feedback_messages` (append-only `prevent_mutation()`), `feedback_attachments` (`<=5 MB`), and `payment_experience_feedback` (append-only, UNIQUE `student_id` & `payment_id`, rating `1..5`).
- Total: **`64 tables, 24 enums, 64/64 RLS-enabled`** (`DB_SCHEMA_STATUS = "phase-6-stage-17-ready"`). Full rollback chain (`0007`→`0006`→`0005`→`0004`→`0000`) verified on PGlite. **Live Supabase NOT connected.**

### Previous Status (Phase 6 — Stage 10 Verified)
**No new migrations in Stage 10.** Full migration chain (`0000`–`0005` + rollbacks `0000`/`0004`/`0005`), all `SECURITY DEFINER` `SET search_path = public` guards, all 7 append-only `prevent_mutation()` triggers, and cross-role RLS isolation re-verified locally on PGlite (`57 tables, 21 enums, 57/57 RLS-enabled`). **Live Supabase NOT yet connected — ready for controlled staging integration.**

### Previous Status (Phase 6 — Stage 9)
**No new migrations required in Stage 9** — reused existing Phase 4–6 access, security, college, and append-only audit tables (`user_profiles`, `user_role_assignments`, `user_college_assignments`, `user_mobile_numbers`, `account_status_history`, `auth_sessions`, `device_registrations`, `accountant_workstations`, `mobile_number_change_requests`, `colleges`, `audit_logs`, `admin_action_history`, `user_activity_records`). Added `packages/db/src/repositories/administration-repository.ts` (`AdministrationRepository`, `AdministrationDomainError`, `redactAuditPayload`, `maskMobile`, `maskEmail`, `classifyAuditModule`, `classifyAuditOutcome`, `DB_SCHEMA_STATUS = "phase-6-stage-9-ready"`). No `system_settings` table added (documented as deferred schema gap). **57 tables, 21 enums, 57/57 RLS-enabled.**  
**Live Supabase NOT yet connected** — migrations have NOT been applied to any remote Supabase database.

### Previous Status (Phase 6 — Stage 7)
**Migration `0005_phase6_fee_attendance_config.sql` added (+ standalone `rollback/0005_phase6_rollback.sql`).** Added `public.fee_structure_installments` (reusable installment schedule templates distinct from per-student `public.fee_installments`), additive metadata/status columns on `fee_structures`, `fee_components` (+ case-insensitive unique label index), `fine_penalty_policies`, and reused `attendance_policies` (zero duplicate attendance policy table). Added `packages/db/src/repositories/config-repository.ts` (`ConfigRepository`, `ConfigDomainError`, `DB_SCHEMA_STATUS = "phase-6-stage-7-ready"`). **57 tables, 21 enums, 57/57 RLS-enabled.**  
**Live Supabase NOT yet connected** — migrations have NOT been applied to any remote Supabase database.

### Previous Status (Phase 6 — Stage 6)
**No new migrations required in Stage 6** — reused all existing access/workstation/audit tables (`user_profiles`, `user_role_assignments`, `user_college_assignments`, `user_mobile_numbers`, `accountant_workstations`, `auth_sessions`, `account_status_history`, `mobile_number_change_requests`, `audit_logs`). Added `packages/db/src/repositories/leadership-repository.ts` (`LeadershipRepository`, `LeadershipDomainError`, `DB_SCHEMA_STATUS = "phase-6-stage-6-ready"`). Group-wide single active Principal and per-college single active Accountant serialized cleanly via `FOR UPDATE` locking on `public.colleges`. **56 tables, 21 enums, 56/56 RLS-enabled.**  
**Live Supabase NOT yet connected** — migrations have NOT been applied to any remote Supabase database.

### Previous Status (Phase 6 — Stage 5)
**No new migrations required in Stage 5** — reused all existing faculty/user/auth/audit tables (`faculty_profiles`, `faculty_course_assignments`, `class_teacher_assignments` with `uq_active_class_teacher_per_section`, `user_profiles`, `user_role_assignments`, `user_college_assignments`, `user_mobile_numbers`, `account_status_history`, `mobile_number_change_requests`, `auth_sessions`, `audit_logs`). Added `packages/db/src/repositories/faculty-repository.ts` (`FacultyRepository`, `FacultyDomainError`, `DB_SCHEMA_STATUS = "phase-6-stage-5-ready"`). Strict `account_status` enum preserved (`pending`, `active`, `suspended`, `deactivated`). **56 tables, 21 enums, 56/56 RLS-enabled.**  
**Live Supabase NOT yet connected** — migrations have NOT been applied to any remote Supabase database.

### Previous Status (Phase 6 — Stage 4)
**No new migrations required in Stage 4** — reused all existing student/user/auth/audit tables (`student_profiles`, `student_admissions`, `student_enrollments`, `user_profiles`, `user_role_assignments`, `user_college_assignments`, `user_mobile_numbers`, `account_status_history`, `mobile_number_change_requests`, `auth_sessions`, `audit_logs`). Added `packages/db/src/repositories/student-repository.ts` (`StudentRepository`, `StudentDomainError`, `DB_SCHEMA_STATUS = "phase-6-stage-4-ready"`). Strict `account_status` enum preserved (`pending`, `active`, `suspended`, `deactivated`). **56 tables, 21 enums, 56/56 RLS-enabled.**  
**Roll-number uniqueness policy (deferred DB constraint):** Currently checked in `student-repository.ts` within `(section_id, lower(roll_number)) WHERE status = 'enrolled'`; confirm institutional rule before adding a DB-level unique index.  
**Live Supabase NOT yet connected** — migrations have NOT been applied to any remote Supabase database.

### Previous Status (Phase 6 — Stage 3)
**No new migrations required in Stage 3** — all 10 academic tables reused from `0000_phase4_initial_schema.sql`. Added `packages/db/src/repositories/academic-repository.ts` (`AcademicRepository`, `AcademicDomainError`, cross-college validation, atomic single current academic year switching, dependent-record deletion guards, atomic `audit_logs`). **56 tables, 21 enums, 56/56 RLS-enabled.**  
**Live Supabase NOT yet connected** — migrations have NOT been applied to any remote Supabase database.

### Migrations (`packages/db/migrations/`)
1. `0000_phase4_initial_schema.sql` — 15 enums, 50 tables, foreign keys, unique constraints, partial unique indexes, CHECK constraints.
2. `0001_phase4_triggers_and_views.sql` — `set_updated_at()`, `prevent_mutation()` (append-only on 7 tables), `protect_super_admin_profile()` / `protect_super_admin_role()` (`COALESCE`-guarded), `uq_attendance_sessions_slot`, and `public_faculty_profiles` view (`WITH (security_invoker = true)`).
3. `0002_phase4_rls_and_grants.sql` — RLS enabled on all 50 Phase 4 tables; explicit least-privilege `REVOKE`/`GRANT`; published-only `SELECT` policies on 9 public content tables.
4. `0003_phase5_auth_sessions_and_rls.sql` — 3 enums, `otp_challenges` (server-only), `auth_sessions` (includes `workstation_id` FK), `mobile_number_change_requests`, `user_profiles.supabase_auth_uid`, `accountant_workstations.workstation_token_hash`, `SECURITY DEFINER` RLS helpers, authenticated RLS policies across all protected tables, and privacy-preserving class attendance aggregate functions (`EXECUTE` revoked from `PUBLIC, anon`).
5. `0004_phase6_imports_and_policies.sql` — 3 enums (`bulk_import_entity`, `bulk_import_job_status`, `bulk_import_row_status`), 3 tables (`bulk_import_jobs`, `bulk_import_rows`, `attendance_policies` with coalesced active-scope unique index), 2 read indexes on `audit_logs`, `set_updated_at()` triggers, and strict RLS (`bulk_import_*` `SELECT` strictly for `super_admin`; zero anon/write grants). Reuses `fee_components` (no `fee_categories` table added).
6. `rollback/0004_phase6_rollback.sql` — standalone rollback for migration `0004` only (leaves all 53 Phases 4–5 tables intact).
7. `rollback/0000_phase4_rollback.sql` — destructive dev/CI teardown script covering the 53 Phases 4–5 tables, functions, and enums (verified rollback + re-apply).

### Core Domains (50 Tables)
- **Institution & Academic Structure (10):** `colleges`, `departments`, `academic_programs`, `courses`, `academic_years`, `semesters`, `subjects`, `classes`, `sections`, `syllabus_documents`
- **Users & Access Foundation (6):** `user_profiles`, `user_role_assignments` (exact 5 roles), `user_college_assignments`, `user_mobile_numbers`, `device_registrations`, `account_status_history`
- **Admission Enquiries (1):** `admission_enquiries` (consent CHECK, 5 statuses)
- **Faculty & Student Records (6):** `faculty_profiles`, `faculty_course_assignments`, `class_teacher_assignments` (partial unique: 1 active per section), `student_profiles`, `student_admissions`, `student_enrollments`
- **Attendance (3):** `attendance_sessions`, `student_attendance_records`, `attendance_corrections` (append-only)
- **Fees & Accounting (12):** `fine_penalty_policies`, `fee_structures`, `fee_components`, `student_fee_assignments`, `fee_installments`, `accountant_workstations`, `payment_records`, `offline_payment_records`, `online_payment_references`, `receipts`, `fee_ledger_entries` (append-only central ledger), `refunds_and_adjustments`
- **Website Content & Notifications (9):** `media_documents`, `notices`, `events`, `achievements`, `gallery_items`, `facilities`, `website_pages`, `notifications`, `notification_delivery_logs` (append-only)
- **Security & Auditing (3):** `audit_logs`, `user_activity_records`, `admin_action_history` (all append-only)

## Data Integrity Rules
- Never seed fabricated student records, faculty names, courses, durations, syllabi, fee amounts, placements, or achievements (`seeds/0001_verified_colleges.sql` inserts strictly the 3 verified colleges).
- Monetary amounts use PostgreSQL `NUMERIC(14, 2)` in INR (`currency = 'INR'` CHECK) — never floats/doubles. *(Supersedes Phase 0 provisional integer-paise note per Phase 4 directive; `formatInrFromPaise` remains in `@ddr/utils`.)*
- Timestamps use timezone-aware `timestamptz` stored in UTC (displayed in IST `Asia/Kolkata`).
- Never silently delete financial history (`ON DELETE RESTRICT`).
- Never use `user_metadata` for authorization in future RLS policies.
