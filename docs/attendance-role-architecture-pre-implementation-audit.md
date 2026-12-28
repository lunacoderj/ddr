# DDR Unified Campus Platform — Attendance Rules & Role Architecture Pre-Implementation Audit (Phase 1)

**Date:** 2026-12-28
**Repository:** `C:\Users\user\Desktop\Projects\ddr-group-of-institutions`
**Audit Mode:** **Phase 1 Read-Only Audit** *(zero source files, schemas, or migrations modified)*
**Next Available Migration Number:** **`0009`** *(confirmed: `0000`–`0008` exist; `_journal.json` latest `idx: 8`)*
 
---

## 1. Executive Summary

This pre-implementation audit inspects the live repository across database schemas, migrations `0000`–`0008`, contracts, repositories, API routes, `apps/admin`, `apps/web`, and `apps/mobile` before implementing the client-approved **Attendant role + non-login Faculty + 3-option Attendance Rules** update.

### Key Conflicts Discovered Between Current Code & New Client Specification

| Area | Current Implementation | New Client-Approved Requirement | Impact |
|---|---|---|---|
| **Login Roles (5)** | `super_admin`, `principal`, `faculty`, `student`, `accountant` (`user_role` PG enum + `UserRoleSchema`) | `super_admin`, `principal`, `accountant`, **`attendant`**, `student` — **Faculty is NOT a login role** | **Breaking role change** — requires additive Migration `0009` + updating contracts, RBAC, Auth V2, tests, Admin/Web/Mobile |
| **Faculty Profile & Public Directory** | `faculty_profiles` has `user_id`, `full_name`, `designation`, `qualification`, `photo_url` (missing `gender`, `experience`); `GET /api/v1/public/faculty` lacks `course`, `academicYear`, `subject` filters | Non-login academic profile ONLY; public directory must show photo, name, **gender**, qualifications, **teaching experience**, subjects handled, college/course/year/class assignments, and filter by college/course/year/subject | Additive columns on `faculty_profiles`, expanded `public_faculty_profiles` view (`WITH (security_invoker = true)`), expanded public API + web/mobile directory UI |
| **Attendance Marking Actors** | `attendance_sessions.faculty_id`, `student_attendance_records.marked_by_faculty_id`, `attendance_corrections.corrected_by_faculty_id` are all **`NOT NULL`** referencing `faculty_profiles(id)` | **Attendant** (assigned strictly 1 per college) marks, confirms/locks, and requests corrections on attendance | Additive `attendant_user_id` / `marked_by_user_id` / `corrected_by_user_id` columns + `ALTER COLUMN ... DROP NOT NULL` on legacy `*_faculty_id` columns (preserving historical rows!) |
| **Attendance Modes & Deadlines** | `attendance_policies` stores only `minimum_attendance_pct`, `late_attendance_weight`, `excused_counts_as_present`, `edit_window_hours` | **3 Principal-selectable modes** per college (1, 2, or 3 colleges at a time): Option 1 Flexible, Option 2 Fixed Deadlines (`12:00 PM` / `4:00 PM` `Asia/Kolkata`), Option 3 Principal-defined time-picker deadlines + auto-lock + `ATTENDANCE_NOT_GIVEN` (never marks students Absent!) | New college-level attendance rule config + rule-change history + morning/afternoon session state machine + Cron Trigger auto-locker |
| **Correction Approval Workflow** | `attendance_corrections` is append-only log only (no request/approve/reject workflow, no temporary single-session unlock, no relock) | Attendant requests correction (no OTP!) → Principal approves/rejects → unlocks **only** that college/date/session → Attendant edits & relocks → further edits require new approval | New `attendance_correction_requests` table + transactional state machine + single-use edit permission |
| **Notification Infrastructure** | `notifications` + `notification_delivery_logs` tables exist in `0000`, **with zero repository, zero API routes, zero UI, zero deduplication key, zero `read_at`** | Rule-change notifications to **only affected Attendants**; student **absence notifications** (never for `ATTENDANCE_NOT_GIVEN`, deduped, reconciled on correction) | Add `idempotency_key` (UNIQUE), `notification_type`, `metadata`, `read_at` to `notifications`; build `notification-repository.ts` + API routes + in-app UI |
| **Portal UIs** | `apps/admin` is **Super Admin ONLY** (`SuperAdminGuard`); `apps/web/src/app/portal/[role]/page.tsx` and `apps/mobile/src/app/portal/[role].tsx` are **minimal shells** | Dedicated **Attendant** dashboard, **Principal** Attendance Management section (settings, overview, Attendance Not Given, correction approvals, history), and **Student** morning/afternoon attendance + notifications | Must build clean functional portals (without breaking existing Super Admin console or Public site) |
| **Feedback Tickets (`0007`)** | `chk_feedback_submitter_role CHECK (user_role IN ('student', 'faculty'))` | Faculty can no longer log in to submit tickets | Preserve historical rows; keep `faculty` out of API auth; document/widen check constraint for `attendant` if desired |

---

## 2. Existing Database Schema & Migration Dependencies (`0000`–`0008`)

- **Current totals:** `66` public tables, `24` PostgreSQL enums, `66/66` tables with RLS enabled, `0000`–`0008` in `packages/db/migrations/meta/_journal.json` (+ `rollback/0000, 0004–0008`).
- **Migrations `0000`–`0008` must remain untouched.**
- **Critical PostgreSQL enum constraint:**
  - `public.user_role` is defined as `ENUM('super_admin', 'principal', 'faculty', 'student', 'accountant')` in `0000`.
  - PostgreSQL does **NOT** support `ALTER TYPE ... DROP VALUE 'faculty'`.
  - Dropping and recreating `user_role` would break `user_role_assignments`, `auth_sessions`, `feedback_tickets`, `feedback_messages`, `has_active_role()`, `is_super_admin()`, `is_principal()`, and historical `audit_logs` — **unsafe and unnecessary**.
  - **Safe Additive Solution for Migration `0009`:**
    1. Run `ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'attendant';` (outside a multi-statement transaction block if PG requires commit before referencing `'attendant'`).
    2. Add a PostgreSQL trigger/constraint on `public.user_role_assignments` preventing **new active assignments** of `role = 'faculty'` (preserving any pre-existing historical rows for audit integrity).
    3. Remove `'faculty'` from `LoginRole` / active RBAC / Auth V2 provisioning in application code so Faculty can **never** authenticate, hold activation credentials, or log in.
- **RLS & helper functions dependent on `faculty` (`0003_phase5_auth_sessions_and_rls.sql`):**
  - `public.faculty_id_for_user(uuid)`
  - `public.faculty_is_class_teacher_of_section(uuid, uuid)`
  - `public.faculty_teaches_course_in_class(uuid, uuid, uuid)`
  - `public.get_class_subject_attendance_averages(uuid)` and `public.get_class_overall_attendance_average(uuid)`
  - `p_student_profiles_auth_select` and related RLS policies in `0003` referencing `faculty_id_for_user()`.
  - *Migration `0009` strategy:* Add `public.is_attendant(uuid)` and college-scoped `attendant` RLS policies on all new/existing attendance tables; keep legacy helper functions intact (or replace cleanly with `CREATE OR REPLACE`) so `0000`–`0008` rollback compatibility is preserved.
- **Existing `attendance_sessions` uniqueness (`0001_phase4_triggers_and_views.sql`):**
  - `uq_attendance_sessions_slot` enforces `(section_id, course_id, COALESCE(subject_id, '000...'), session_date, period_label)`.
  - Notice `period_label` is free-text `varchar(40)` — new `session_slot` enum/check (`'morning' | 'afternoon'`) + partial unique index on `(section_id, session_date, session_slot) WHERE session_slot IS NOT NULL` guarantees strictly **one Morning and one Afternoon session per section per date** without breaking legacy rows.
- **Existing `attendance_status` enum:** `('present', 'absent', 'late', 'excused')`.
  - Keep intact; add separate **`attendance_session_status`** enum covering all 10 required workflow states:
    `not_submitted`, `draft`, `submitted`, `locked`, `correction_requested`, `correction_approved`, `correction_rejected`, `reopened_for_correction`, `locked_after_correction`, `attendance_not_given`.
  - Crucial guarantee: **`attendance_not_given` lives on the session record — ZERO `absent` rows are ever generated for unsubmitted sessions!**

---

## 3. Existing Attendance, Faculty, Principal & Notification Implementations

### A. Existing Attendance Implementation
- **Schema:** `packages/db/src/schema/attendance.ts` (`attendance_sessions`, `student_attendance_records`, `attendance_corrections`, `attendance_policies`).
- **API:**
  - `apps/api/src/routes/protected.ts` — read-only endpoints only (`GET /api/v1/attendance/student/me`, `/student/:studentId`, `/faculty/my-classes`, `/faculty/records`, `/principal/summary`). **Zero write/submit/lock/correction endpoints exist yet.**
  - `apps/api/src/routes/admin-config.ts` — Super Admin policy CRUD (`/api/v1/admin/attendance/*`).
- **Repository:** `packages/db/src/repositories/rbac-repository.ts` (read-only queries) and `config-repository.ts` (policy CRUD).
- **UI:** `apps/admin/src/components/attendance/AttendanceConfigurationView.tsx` (Super Admin policy UI only; no session marking, no Option 1/2/3 deadlines, no correction approval queue).

### B. Existing Faculty Account Provisioning
- `apps/api/src/routes/admin-credentials.ts` (`POST /provision/faculty`, `POST /faculty/:facultyId/activation-credential`) — **must be disabled/removed** for login provisioning (Faculty must NOT get usernames, activation credentials, or `user_role_assignments` rows).
- `apps/api/src/routes/protected.ts` (`POST /provisioning/faculty`) — **must be disabled/removed** as login provisioning.
- `packages/db/src/repositories/faculty-repository.ts` & `apps/api/src/routes/admin-faculty.ts` — **preserve** academic profile CRUD, department/course/class-teacher assignments, and bulk faculty import (`07_ddr_faculty_import.xlsx`), decoupled from login accounts (`userId: null`).
- `apps/api/src/routes/public.ts` + `packages/db/src/repositories/public-repository.ts` + `apps/web/src/app/faculty/page.tsx` + `apps/mobile/src/screens/directory-screen.tsx` — **preserve & expand** public faculty directory (zero login required) with gender, experience, subjects, courses, academic years, classes, and filters.

### C. Existing Principal Permissions
- `packages/db/src/repositories/leadership-repository.ts` enforces **exactly ONE active Principal across all 3 colleges** (no per-college college assignments exist by default on Principal — `user_college_assignments` may be empty, granting all-3-college scope via `canAccessCollege()`).
- In the new Attendance Settings & Correction Approval APIs, enforce explicit **selected-college scope** (`collegeSlugs: 1..3`) validated against Principal's permitted colleges (all 3 if group-wide Principal, or strictly `user.collegeSlugs` if college-scoped rows exist — never trusting client-supplied IDs blindly!).

### D. Existing Notification Infrastructure
- Tables exist in `packages/db/src/schema/content.ts`: `notifications` and `notification_delivery_logs` (append-only via `prevent_mutation()`).
- **Missing today:** `idempotency_key`, `notification_type`, `metadata`, `read_at` columns; `notification-repository.ts`; API routes (`/api/v1/notifications/me`, mark-read); in-app notification views in Web/Mobile/Admin.

### E. Existing Cloudflare Cron Cleanup
- `apps/api/src/index.ts` already exports a Worker `scheduled()` handler calling `runScheduledCleanup(env)` (currently only purges expired auth artifacts).
- **Perfect hook** for Phase 7 Automatic Deadline Processing: extend `scheduled()` to also call `processDueAttendanceDeadlines()` idempotently across all 3 colleges using `Asia/Kolkata` timezone! *(Note: remote Cron Trigger remains commented/documented in `wrangler.toml` until deployed.)*

---

## 4. Existing Features That Must Remain Unchanged

- Public website & Android public campus browsing (colleges, courses, notices, events, gallery, facilities, admission enquiries, legal pages).
- Auth V2 Firebase/email authentication for `super_admin`, `principal`, `student` and salted PBKDF2-SHA256 + ECDSA P-256 workstation authentication for `accountant`.
- Accountant single-college isolation & `mustChangePassword` server-side enforcement (`M-3`).
- Super Admin protection triggers, immutable usernames, append-only `audit_logs` / `admin_action_history` / `fee_ledger_entries` / `feedback_messages` / `feedback_attachments` / `payment_experience_feedback`.
- Fee configuration, Bulk Import wizard (Students & Faculty academic profiles), Feedback & Support (student/attendant/super_admin), and Mandatory First Payment Feedback.
- All Phase 7 security remediations (`H-1` `isHostedEnvironment`, `M-1` legacy SMS block, `M-2` rate limits, `M-4` cross-college validation, `L-1`–`L-6`).
- All existing migrations `0000`–`0008` and standalone rollbacks `0000`, `0004`–`0008`.

---

## 5. Planned Migration `0009` & Files Requiring Modification

### New Additive Migration (`0009_attendant_role_and_attendance_rules.sql` + `rollback/0009_attendance_rules_rollback.sql`)
1. `ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'attendant';`
2. New enums: `attendance_mode` (`'flexible'`, `'fixed_deadlines'`, `'custom_deadlines'`), `attendance_session_slot` (`'morning'`, `'afternoon'`), `attendance_session_status` (all 10 states), `attendance_correction_status` (`'pending'`, `'approved'`, `'rejected'`, `'completed'`).
3. New trigger blocking **new active** `'faculty'` rows in `public.user_role_assignments` (preserves historical rows).
4. **Attendant uniqueness constraint:** one active `attendant` per college (enforced via repository `FOR UPDATE` on `colleges` + DB helper trigger/check).
5. Additive columns on `faculty_profiles`: `gender`, `teaching_experience_years`, `experience_summary`. Expand `public_faculty_profiles` view (`WITH (security_invoker = true)`).
6. Additive columns on `attendance_sessions` (`session_slot`, `session_status`, `attendant_user_id`, `deadline_at`, `submitted_at`, `confirmed_at`, `locked_at`, `locked_by`, `auto_locked`, `rule_mode_snapshot`, `correction_unlock_id`, `relocked_at`, `timezone`; relax `faculty_id` `DROP NOT NULL`; add partial unique index `(section_id, session_date, session_slot) WHERE session_slot IS NOT NULL`).
7. Additive columns on `student_attendance_records` (`marked_by_user_id`; relax `marked_by_faculty_id` `DROP NOT NULL`).
8. Additive columns on `attendance_corrections` (`corrected_by_user_id`, `correction_request_id`, `session_id`; relax `corrected_by_faculty_id` `DROP NOT NULL`).
9. New table `college_attendance_rules` (1 row per college: `college_id` UNIQUE, `mode`, `timezone` default `'Asia/Kolkata'`, `morning_deadline_time` default `'12:00'`, `afternoon_deadline_time` default `'16:00'`, `effective_from`, `updated_by_user_id`).
10. New table `attendance_rule_history` (append-only via `prevent_mutation()`).
11. New table `attendance_correction_requests` (`college_id`, `session_id`, `session_date`, `session_slot`, `requested_by_user_id`, `reason`, `status`, `decided_by_user_id`, `decided_at`, `decision_reason`, `unlocked_at`, `relocked_at`, `UNIQUE` partial index preventing duplicate pending requests per session!).
12. Additive columns on `notifications`: `notification_type`, `idempotency_key` (UNIQUE when non-null), `metadata` (`jsonb`), `read_at`.
13. RLS enabled + explicit `REVOKE`/`GRANT` on every new table (zero `anon` access; least-privilege `authenticated` policies).

### Application Files to Create / Modify (Phases 2–13)
- **Contracts (`packages/contracts`):** `enums.ts`, `attendance-rules.ts` (new), `auth-v2.ts`, `faculty.ts`, `public.ts`, `index.ts`.
- **Database (`packages/db`):** `migrations/0009_*.sql`, `migrations/rollback/0009_*.sql`, `migrations/meta/_journal.json`, `schema/{enums,academics,attendance,content,index}.ts`, `repositories/{attendance-workflow-repository,notification-repository}.ts` (new), `repositories/{auth-repository,auth-v2-repository,faculty-repository,public-repository,rbac-repository}.ts`.
- **API Client (`packages/api-client`):** typed methods for Attendant provisioning, Principal attendance settings & correction approvals, Attendant session workflow, Student morning/afternoon attendance, Notifications, and expanded Public Faculty directory filters.
- **API (`apps/api`):** `routes/{attendance-workflow,notifications}.ts` (new), `routes/{admin-credentials,auth-v2,protected,public,feedback}.ts`, `index.ts` (mount routers + extend `scheduled()` deadline processor).
- **Web (`apps/web`):** expanded `/faculty` public directory (filters + detailed profile cards/pages), `/login` (remove Faculty login option, add Attendant), `/portal/[role]` (functional Student morning/afternoon attendance + notifications, Attendant dashboard, Principal attendance settings + correction approvals).
- **Admin (`apps/admin`):** Super Admin **Attendants** management (1 per college provisioning, replacing/revoking), update **Faculty** management (non-login academic profile fields: gender, experience, public listing), update **Attendance** page to include rule settings & correction oversight, remove Faculty login provisioning actions.
- **Mobile (`apps/mobile`):** update `login-info-screen.tsx` (remove Faculty login, add Attendant), functional Student morning/afternoon attendance + notifications + `Attendance Not Given` display, Attendant mobile attendance screen, Principal attendance settings/approvals access, expanded public faculty directory.
- **Tests:** preserve existing tests where compatible (updating strictly tests asserting removed `faculty` login role), add comprehensive tests covering Roles, Option 1, Option 2, Option 3, Rule Switching, Timezone (`Asia/Kolkata`), Auto-locking Cron idempotency, Correction Approvals/Relocking, Absence Notifications + Deduplication, and Cross-College Security.

---

## 6. Migration & Backward-Compatibility Risks

1. **PG `ALTER TYPE ... ADD VALUE` transaction rule:** In PostgreSQL / PGlite, a newly added enum value (`'attendant'`) cannot be referenced inside the same transaction where `ADD VALUE` ran. Keep `ALTER TYPE ... ADD VALUE` as its own statement before any `CREATE POLICY`/`CHECK` referencing `'attendant'`.
2. **Existing automated tests expecting `faculty` login:** Several Phase 5/6 tests (`auth.test.ts`, `phase6-faculty.test.ts`, `phase6-stage10-integration.test.ts`, `phase6-stages11-16-auth-feedback.test.ts`, `phase6-security-remediation.test.ts`, `admin.test.ts`) currently assert `faculty` as a login role or test Faculty feedback/RBAC. Those tests must be updated honestly to reflect the **new client-approved 5-role model** (never weakened — asserting `faculty` **cannot** log in and `attendant` enforces strict college scope!).
3. **Zero fake live Cron claim:** The Worker `scheduled()` deadline processor will be fully implemented and tested locally by invoking it directly against PGlite across simulated UTC/IST timestamps; remote Cloudflare Cron deployment remains unconfigured until deployment is approved.
4. **Timezone accuracy (`Asia/Kolkata` = UTC+05:30, no DST):** Use `Intl.DateTimeFormat` with explicit `timeZone` validation (default `'Asia/Kolkata'`) and pure UTC arithmetic for deadline calculation so tests verify exact boundaries cleanly regardless of server locale.
5. **No destructive changes:** Existing `student`, `principal`, `accountant`, `super_admin` accounts and all `faculty_profiles` rows and assignments remain preserved.

---

*Phase 1 Pre-Implementation Audit complete. Zero code or migration edits made. Ready to proceed to Phase 2 upon approval.*
