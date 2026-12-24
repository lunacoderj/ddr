# Phase 5 — Authentication, Login, and Role-Based Access Control Report

**Project:** DDR Group of Institutions — DDR Unified Campus Platform  
**Date:** 2026-12-24  
**Scope:** Phase 5 only (Authentication, session management, RBAC middleware, attendance & fee visibility enforcement, authenticated PostgreSQL RLS policies, account provisioning foundations, and minimal web/mobile login & protected portal shells).  
**Live Supabase & Real SMS Status:** **NOT CONNECTED / NOT VERIFIED LIVE** — No Supabase credentials or TRAI DLT SMS provider credentials are present in this environment. All authentication flows, session lifecycles, multi-identity RLS policies, and API authorization rules were verified locally using **embedded PostgreSQL (`@electric-sql/pglite@0.6.4`)** and the isolated **development-only OTP simulator** (strictly blocked in production). Zero real SMS messages were sent, and zero fabricated student/faculty records were seeded into any real database.

---

## 1. Authentication Architecture

- **Primary Production Provider (target):** **Supabase Auth** (Phone OTP) bound via `user_profiles.supabase_auth_uid`, paired with server-side opaque session governance (`auth_sessions`) and trusted database RBAC tables (`user_role_assignments`, `user_college_assignments`).
- **Local Development / CI Adapter:** Isolated `dev_simulator` OTP provider (blocked in production by both `ServerEnvSchema` fail-closed validation and runtime guards).
- **Session Model:**
  - Cryptographically random opaque access & refresh tokens generated with Web Crypto API (`crypto.getRandomValues`).
  - Only **SHA-256 hashes** are stored in `auth_sessions` (`access_token_hash`, `refresh_token_hash`) and `otp_challenges` (`code_hash`). Plaintext OTPs and session tokens are never stored in the database.
  - Access token TTL: **1 hour**; refresh token TTL: **14 days** with **atomic refresh token rotation** (reusing an old refresh token immediately returns `401`).
  - **Instant server-side revocation:** Logging out, deactivating/suspending an account, completing a mobile number change, or revoking an accountant workstation invalidates active sessions immediately on the very next request.
- **Zero-Trust Identity Resolution:** Every protected request re-resolves `user_profiles.account_status`, active `user_role_assignments`, `user_college_assignments`, `student_enrollments`, `faculty_course_assignments`, and `class_teacher_assignments` from PostgreSQL. Client-supplied `X-Role` headers, request body `role` fields, and editable Supabase `user_metadata` are **never** used for authorization.

---

## 2. Login Flows by Approved Role (Exact 5 Roles)

| Role | Login Identifier | OTP Verification | Resolution & Restrictions | Portal Route |
| :--- | :--- | :--- | :--- | :--- |
| **`student`** | Admission number OR roll number **+** registered mobile (`+91`) | Confirms identifier and phone belong to the SAME active student account | Loads active enrollment; cannot self-change mobile number; no public registration | `/portal/student` |
| **`faculty`** | Registered mobile (`+91`) | Verifies active faculty account | Resolves college + course-teacher + class-teacher assignments; dual-role union merged cleanly | `/portal/faculty` |
| **`principal`** | Registered mobile (`+91`) | Provisioned by Super Admin only | Access across all 3 colleges; **cannot modify, deactivate, or revoke Super Admin** | `/portal/principal` |
| **`accountant`** | Registered mobile (`+91`) + optional server-issued workstation token | Verifies hashed credential in `accountant_workstations` (never browser MAC address!) | Scoped strictly to assigned college(s); Principal can revoke workstation & active sessions | `/portal/accountant` |
| **`super_admin`** | Registered mobile (`+91`) | Authorized provisioning only | Platform-wide authority with audited actions; DB triggers protect against deactivation/hijacking | `/portal/super-admin` |

**OTP Safeguards:** 60-second resend cooldown (`429` + `Retry-After`), IP rate limiting (`10 req / 10 min` request, `15 req / 10 min` verify), 5-minute TTL expiry, 5 max invalid attempts before challenge invalidation, constant-time hash comparison, single-use atomic consumption.

---

## 3. Role-Permission Matrix

| Capability | Public | `student` | `faculty` | `accountant` | `principal` | `super_admin` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Public website & college/course/notice reads | Allow | Allow | Allow | Allow | Allow | Allow |
| Admission enquiry submit | Allow (rate-limited) | Allow | Allow | Allow | Allow | Allow |
| View own profile & session | Deny | Allow | Allow | Allow | Allow | Allow |
| Provision students / faculty | Deny | Deny | Deny | Deny | Deny | **Allow** |
| Activate/deactivate non-Super-Admin accounts | Deny | Deny | Deny | Deny | Allow | **Allow** |
| Modify/deactivate/revoke Super Admin | Deny | Deny | Deny | Deny | **Deny** | Guarded DB trigger |
| Initiate mobile number change | Deny | **Deny** | Deny | Deny | Allow (non-SA) | **Allow** |
| Complete mobile change & revoke sessions | Deny | Deny | Deny | Deny | Deny | **Allow** |
| Register/revoke accountant workstation | Deny | Deny | Deny | Deny | **Allow** | **Allow** |
| Revoke user sessions | Deny | Own logout | Own logout | Own logout | Allow (non-SA) | **Allow** |

---

## 4. Attendance Visibility Matrix (Critical DDR Requirement)

| Role | Own Attendance | Peer Individual Attendance | Subject Class Average | Overall Class Average | Scope |
| :--- | :---: | :---: | :---: | :---: | :--- |
| Public | Deny | Deny | Deny | Deny | None |
| **`student`** | **Allow** | **NEVER** (names, roll nos, admission nos, % blocked) | **Allow** (aggregate only) | **Allow** (aggregate only) | Own enrolled section only |
| **Course Teacher (`faculty`)** | N/A | **Allow** (assigned course/class only) | **Allow** (assigned course) | **Allow** (assigned section) | Assigned `(course_id, section_id)` only |
| **Class Teacher (`faculty`)** | N/A | **Allow** (all students in class) | **Allow** (all subjects in class) | **Allow** (assigned section) | Assigned `section_id` only |
| **Dual-Role Faculty** | N/A | **Union** (no duplicates) | **Union** | **Allow** | Combined assignments |
| **`accountant`** | Deny | Deny | Deny | Deny | None |
| **`principal`** | N/A | **Allow** (3 colleges) | **Allow** (3 colleges) | **Allow** (3 colleges) | `College → Course → Year → Section → Subject → Attendance` |
| **`super_admin`** | N/A | **Allow** (audited) | **Allow** | **Allow** | Platform-wide |

Class averages are computed inside PostgreSQL `SECURITY DEFINER` functions (`get_class_subject_attendance_averages`, `get_class_overall_attendance_average`) with `SET search_path = public` and **`EXECUTE` revoked from `PUBLIC` and `anon`**, guaranteeing zero peer leakage even if queried directly.

---

## 5. Fee & Financial Visibility Matrix

| Role | Own Fees/Receipts/Ledger | College Fee Overview | Cross-College Access |
| :--- | :---: | :---: | :---: |
| Public | Deny | Deny | Deny |
| **`student`** | **Allow** (own only) | Deny | Deny |
| **`faculty`** | Deny | **Deny (`403`)** | Deny |
| **`accountant`** | N/A | **Allow (assigned college only)** | **Deny (`403`)** |
| **`principal`** | N/A | **Allow (all 3 colleges)** | Allow (oversight read) |
| **`super_admin`** | N/A | **Allow (audited)** | Allow |

---

## 6. Database & RLS Changes (`0003_phase5_auth_sessions_and_rls.sql`)

- **New Tables (total: 53 public tables, 53/53 RLS-enabled):** `otp_challenges` (strictly server-only; revoked from `anon` and `authenticated`), `auth_sessions`, `mobile_number_change_requests`.
- **New Columns:** `user_profiles.supabase_auth_uid`, `accountant_workstations.workstation_token_hash`.
- **New Enums:** `otp_purpose`, `otp_provider`, `mobile_change_status`.
- **New `SECURITY DEFINER` RLS Helpers (`SET search_path = public`):** `current_app_user_id()`, `is_active_app_user()`, `has_active_role()`, `is_super_admin()`, `is_principal()`, `user_has_college()`, `student_id_for_user()`, `faculty_id_for_user()`, `faculty_is_class_teacher_of_section()`, `faculty_teaches_course_in_class()`, `student_enrolled_in_section()`.
- **Authenticated RLS Policies (`TO authenticated`):** Added scoped `SELECT` policies across user profiles/roles/colleges/mobiles/devices, students/admissions/enrollments, faculty/assignments, attendance sessions/records/corrections, fees/payments/receipts/ledger/refunds/workstations, and audit tables.
- **Aggregate Functions:** `get_class_subject_attendance_averages(uuid)` and `get_class_overall_attendance_average(uuid)` (`REVOKE ALL FROM PUBLIC, anon; GRANT EXECUTE TO authenticated;`).
- **Rollback updated:** `packages/db/migrations/rollback/0000_phase4_rollback.sql` cleans up all 53 tables, Phase 5 functions, and enums cleanly (verified rollback + re-apply).

---

## 7. API Endpoints Added (`apps/api`)

| Method | Endpoint | Access | Notes |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/otp/request` | Public (rate-limited) | Student (`identifier` + `phone`) or Staff (`phone`); 60s cooldown; `dev_simulator` blocked in prod |
| `POST` | `/api/v1/auth/otp/verify` | Public (rate-limited) | Verifies hashed OTP, expiry, max attempts, optional workstation token; issues opaque tokens |
| `POST` | `/api/v1/auth/refresh` | Public (refresh token) | Atomic rotation; rejects reused/revoked tokens |
| `POST` | `/api/v1/auth/logout` | Authenticated | Revokes active session + audit log |
| `GET` | `/api/v1/auth/me` | Authenticated | Returns fresh DB-resolved role, college, and assignment context |
| `POST` | `/api/v1/auth/recovery/request` | Public (rate-limited) | Dev-only recovery challenge; honest `503` until live DLT configured |
| `GET` | `/api/v1/attendance/student/me` | `student` | Own subject/course/overall + secure aggregate class averages only |
| `GET` | `/api/v1/attendance/student/:studentId` | `student` (self only) | Blocks peer access (`403`) |
| `GET` | `/api/v1/attendance/faculty/my-classes` | `faculty` | Course-teacher & class-teacher assignments |
| `GET` | `/api/v1/attendance/faculty/records` | `faculty` | Scoped strictly by assignment (`403` otherwise) |
| `GET` | `/api/v1/attendance/principal/summary` | `principal` / `super_admin` | 3-college drill-down hierarchy |
| `GET` | `/api/v1/fees/student/me` | `student` | Own assignments, payments, receipts, ledger |
| `GET` | `/api/v1/fees/college/:collegeSlug/overview` | `accountant` (assigned) / `principal` / `super_admin` | `faculty` & unassigned college return `403` |
| `POST` | `/api/v1/admin/provisioning/students` | `super_admin` | Atomic user + role + college + mobile + student + admission + enrollment + audit |
| `POST` | `/api/v1/admin/provisioning/faculty` | `super_admin` | Atomic user + role + college + mobile + faculty + course/class-teacher assignments |
| `POST` | `/api/v1/admin/users/:userId/status` | `super_admin` / `principal` (non-SA) | Status change + history + auto-revoke sessions on deactivation |
| `POST` | `/api/v1/admin/users/:userId/sessions/revoke` | `super_admin` / `principal` (non-SA) | Audited session revocation |
| `POST` | `/api/v1/admin/users/:userId/mobile-change-requests` | `super_admin` / `principal` (non-SA) | Students blocked (`403`) |
| `POST` | `/api/v1/admin/mobile-change-requests/:requestId/complete` | `super_admin` | Atomically updates phone, logs history, revokes old sessions |
| `POST` | `/api/v1/admin/accountants/:userId/workstations` | `super_admin` / `principal` | Registers hashed workstation credential (returns raw token once; no MAC address) |
| `POST` | `/api/v1/admin/accountants/:userId/workstations/:id/revoke` | `super_admin` / `principal` | Revokes workstation + terminates active sessions |

---

## 8. Web & Mobile Integration (Minimal Protected Foundations)

- **Web (`apps/web`):** `AuthProvider` (`src/lib/auth-context.tsx`), `/login` (`src/app/login/page.tsx`), `/portal/[role]` (`src/app/portal/[role]/page.tsx`), `Login` link in `SiteHeader.tsx`. All 17 existing public pages continue working untouched without login.
- **Mobile (`apps/mobile`):** `AuthProvider` (`src/hooks/use-auth.tsx` — Expo Go compatible in-memory storage; migrate to `expo-secure-store` before production builds), updated Neumorphic `LoginInfoScreen` (`src/screens/login-info-screen.tsx`), and protected shell `src/app/portal/[role].tsx`. Welcome screen retains `Explore as Public` and `Login to Your Account`.
- Both apps honestly report "Backend Not Connected" (zero mock login!) when `NEXT_PUBLIC_API_BASE_URL` / `EXPO_PUBLIC_API_BASE_URL` is unset.

---

## 9. India Phone OTP Provider Requirements (Supabase Research — Dec 2026)

1. **TRAI DLT Compliance:** Commercial SMS OTP delivery to `+91` numbers in India requires DLT entity registration, approved Sender ID (header), and approved OTP content template.
2. **Supabase Send SMS Auth Hook:** Supported on **both Supabase Free and Pro plans**. Supabase generates, stores, expires, and verifies the OTP; the HTTPS hook (signed via Standard Webhooks `v1,whsec_...`, 5-second timeout) forwards delivery to an Indian DLT provider (**MSG91**, **Fast2SMS**, etc.).
3. **Free Development Testing:** Supabase Auth supports test phone numbers with fixed OTPs (zero SMS cost) before procuring DLT templates.

---

## 10. Exact Verification & Test Results

| Command | Result | Details |
| :--- | :---: | :--- |
| `pnpm -r typecheck` | **PASS** | `8/8` TypeScript packages (`contracts`, `design-tokens`, `utils`, `api-client`, `db`, `api`, `mobile`, `web`) |
| `pnpm -r --if-present test` | **PASS** | `41/41` tests (`@ddr/design-tokens` 5/5, `@ddr/utils` 5/5, `@ddr/db` 5/5, `@ddr/web` 4/4, `@ddr/mobile` 7/7, `@ddr/api` 15/15) |
| `wrangler deploy --dry-run` | **PASS** | `Total Upload: 953.20 KiB / gzip: 170.39 KiB` (output removed) |
| `pnpm --filter @ddr/web build` | **PASS** | Next.js `15.5.31`, compiled `9.0s`, `22/22` static pages generated |
| `pnpm --filter @ddr/mobile export:android` | **PASS** | `entry-d9f915760e409028deacbb5aa0f71497.hbc` (`3.2MB`, output removed) |

**All 20 Security Test Requirements Covered** (using strictly synthetic `TEST_*` isolated fixtures in PGlite): valid/invalid OTP, expired OTP, resend cooldown (`429`), student identifier+mobile mismatch, account activation/deactivation, student-to-student denial, student attendance privacy & class-average-only visibility, course-teacher restrictions, class-teacher restrictions, dual-role union, Principal 3-college drill-down, Accountant college restrictions & workstation revocation, Super Admin protection, privilege escalation (`X-Role` ignored), session rotation & revocation, unauthorized `401`/`403`, real multi-identity PostgreSQL RLS enforcement, public routes without auth, cross-college isolation, and existing web/mobile regression tests.

**Real Bugs Caught & Fixed During Phase 5 Testing:**
1. Hardened `get_class_subject_attendance_averages` & `get_class_overall_attendance_average` by revoking default PostgreSQL `PUBLIC` execute privilege (`FROM PUBLIC, anon`).
2. Fixed `subjects.name` → `subjects.title` SQL column bug in `rbac-repository.ts` (`getStudentOwnAttendance`).
3. Added shared `ROLE_LABELS` export to `@ddr/contracts` and fixed `soft.surfaceInset` token name in mobile `login-info-screen.tsx`.
4. Fixed `newMobileE164` shorthand typo in `auth-repository.ts` and widened `ApiContext` in `error-handler.ts`.

---

## 11. Known Limitations & Phase 6 Prerequisites

1. **Live Supabase & DLT SMS NOT verified:** No live Supabase project or TRAI DLT provider credentials are configured. Local verification used PGlite + isolated `dev_simulator`.
2. **Mobile Token Storage:** Uses in-memory session storage to preserve Expo Go compatibility without extra native deps; switch to `expo-secure-store` (Android Keystore) before production builds.
3. **Prior Tooling Advisories:** `turbo run typecheck` Linux `Exec format error (os error 8)` (`pnpm -r typecheck` works); `apps/web` `next start` `app-paths-manifest.json` issue remains tracked in `PROJECT_MEMORY/BUGS_AND_FIXES.md`.
4. **Phase 6 Prerequisites:** Provision Supabase Free dev project, run `db:migrate` (0000–0003) + `db:seed`, configure Supabase Auth test numbers / Send SMS Hook (MSG91 or Fast2SMS with TRAI DLT when ready for real SMS), and verify live auth + RLS end-to-end.
5. **Phase 6 has NOT started.** No full dashboards, Excel/CSV import UIs, Razorpay integration, or production deployment were implemented.
