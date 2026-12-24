# Database

## Technology
- Engine: PostgreSQL (Supabase Free for dev; Supabase Pro for prod)
- ORM: Drizzle ORM (`packages/db`, `drizzle-orm/node-postgres` + `pg.Pool`, matching Cloudflare Hyperdrive guidance)
- Connection strategy: Pooled URL (`DATABASE_URL` / Hyperdrive binding) for runtime Workers; direct URL (`DATABASE_DIRECT_URL`, port 5432) for migrations and seeds only.
- Local verification engine: Embedded PostgreSQL (`@electric-sql/pglite@0.6.4`) — zero Docker/cloud required for automated tests.

## Current Schema Status (Phase 5)
**Implemented and locally verified on PGlite (53 tables, 18 enums, 1 hardened view, 4 migrations, rollback script, idempotent verified colleges seed).**  
**Live Supabase NOT yet connected** — migrations have NOT been applied to any remote Supabase database.

### Migrations (`packages/db/migrations/`)
1. `0000_phase4_initial_schema.sql` — 15 enums, 50 tables, foreign keys, unique constraints, partial unique indexes, CHECK constraints.
2. `0001_phase4_triggers_and_views.sql` — `set_updated_at()`, `prevent_mutation()` (append-only on 7 tables), `protect_super_admin_profile()` / `protect_super_admin_role()` (`COALESCE`-guarded), `uq_attendance_sessions_slot`, and `public_faculty_profiles` view (`WITH (security_invoker = true)`).
3. `0002_phase4_rls_and_grants.sql` — RLS enabled on all 50 Phase 4 tables; explicit least-privilege `REVOKE`/`GRANT`; published-only `SELECT` policies on 9 public content tables.
4. `0003_phase5_auth_sessions_and_rls.sql` — 3 enums, `otp_challenges` (server-only), `auth_sessions`, `mobile_number_change_requests`, `user_profiles.supabase_auth_uid`, `accountant_workstations.workstation_token_hash`, `SECURITY DEFINER` RLS helpers, authenticated RLS policies across all protected tables, and privacy-preserving class attendance aggregate functions (`EXECUTE` revoked from `PUBLIC, anon`).
5. `rollback/0000_phase4_rollback.sql` — destructive dev/CI teardown script covering all 53 tables, functions, and enums (verified rollback + re-apply).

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
