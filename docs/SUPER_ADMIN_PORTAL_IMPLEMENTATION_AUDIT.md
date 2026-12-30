# DDR Unified Campus Platform — Super Admin Portal Implementation Audit

- **Date:** 2026-12-29
- **Repository:** `https://github.com/lunacoderj/ddr.git`
- **Branch:** `main`
- **Verified `HEAD` & `origin/main`:** `60ac8c35a44d367fa8a3ccd2221c1e60cecbf351` (`60ac8c3` — `feat(mobile): implement scoped accountant portal with live workstation gate`)
- **Working Tree Status Before Audit:** Clean (`0` modified, `0` staged, `0` untracked)
- **Audit Scope:** Strict read-only audit across `apps/mobile`, `apps/admin`, `apps/web`, `apps/api`, `packages/db`, `packages/contracts`, `packages/api-client`, adapters, and test suites. **Zero source, backend, schema, migration, or config files modified.**

---

## 1. Executive Summary

- **Backend API & Web Admin (`apps/admin`) are remarkably mature:** Over **180 API routes** exist across 18 route modules, **76 PostgreSQL tables** are defined in `packages/db/src/schema/`, **11 SQL migrations** (`0000`–`0010`) exist, and the Next.js web portal (`apps/admin`) already implements **14** Super Admin navigation sections (`apps/admin/src/lib/navigation.ts`).
- **Mobile Super Admin Portal is MISSING:** `apps/mobile` currently renders only the minimal generic shell at `apps/mobile/src/app/portal/[role].tsx` for `super-admin` (showing notifications, Refresh, Public Campus, and Sign Out).
- **Can mobile implementation begin without backend changes?** **YES** for the already-built core administrative surface (Dashboard, Colleges, Accounts/Leadership/Attendants/Students/Faculty, Academic & Dynamic Academic Management, Fee & Attendance Configuration, Bulk Import Monitoring, Sessions/Devices/Mobile-Change Requests, Workstations, Audit History, Feedback Tickets, and Attendance Oversight). **NO** for unbuilt backend modules (live fee collections/assignments/refunds/Razorpay/receipts, CMS authoring for notices/events/gallery/facilities, admission enquiry admin triage, notification broadcasts/templates, and dynamic `system_settings`).
- **Organizational & Role Invariants Verified:**
  - Strictly **3** constituent colleges: `nursing` (DDR School of Nursing, `#0F766E`), `paramedical` (DDR Para Medical College, `#6D28D9`), `physiotherapy` (DDR Institute of Physiotherapy, `#1D4ED8`). **DDR Hospital** belongs to Physiotherapy and is **not** a fourth college.
  - Strictly **5** login roles: `super_admin`, `principal`, `accountant`, `attendant`, `student`. **Faculty** is a non-login public academic profile only (enforced with explicit `403` guards in `protected.ts:245`, `admin-credentials.ts:89,229`).
  - Zero public signup, zero Google sign-in, zero SMS OTP in hosted environments.

---

## 2. Classification Legend

- **COMPLETE** — Backend API, DB support, RBAC, and web/client contracts exist and are wired (mobile UI still to be built).
- **PARTIAL** — Core backend/API exists, but specific requested sub-features are missing or only accessible via separate endpoints.
- **MISSING** — Database tables may exist, but backend API routes and/or UI do not exist yet.
- **BLOCKED** — Depends on external provider onboarding or unconfigured credentials.
- **SECURITY ISSUE** — Verified authorization/hardening defect requiring attention (documented, NOT modified).

---

## 3. Feature-by-Feature Implementation Matrix

### A. Dashboard

| Feature | Status | Existing UI | Backend API & Exact Location | DB Support | Auth Requirement | Notes / Gaps |
|---|---|---|---|---|---|---|
| Total colleges, courses, years, classes, sections, subjects, students, faculty, principals, accountants | **PARTIAL** | Web: `apps/admin/src/app/(protected)/page.tsx`; Mobile: **None** | `GET /api/v1/admin/dashboard/summary` (`protected.ts:207`) | `admin-repository.ts` scalar SQL across `colleges`, `courses`, `academic_years`, `classes`, `sections`, `subjects`, `student_profiles`, `faculty_profiles`, `user_role_assignments`, `bulk_import_jobs`, `admin_action_history` | `super_admin` | **Omits `attendants` count** (`people` has only `students`, `faculty`, `principals`, `accountants`). Must also call `GET /api/v1/admin/credentials/attendants` for attendant slot count. |
| Enrollment statistics & academic activity | **PARTIAL** | Web: partial via `/students` & `/attendance`; Mobile: **None** | `GET /api/v1/admin/students/summary` (`admin-students.ts:63`), `GET /api/v1/attendance/workflow/overview` (`attendance-workflow.ts:106`), `GET /api/v1/attendance/principal/summary` (`protected.ts:109`) | `student_enrollments`, `attendance_sessions`, `student_attendance_records` | `super_admin` (plus `principal` on attendance) | No single unified dashboard rollup endpoint; mobile must aggregate from the 3 live endpoints without inventing numbers. |
| Financial overview | **PARTIAL** | Web: `/fees`; Mobile: **None** | `GET /api/v1/admin/fees/configuration` (`admin-config.ts:94`), `GET /api/v1/fees/college/:collegeSlug/overview` (`protected.ts:160`) | `fee_structures`, `fine_penalty_policies`, `student_fee_assignments`, `payment_records`, `receipts` | `super_admin` (also `principal`, scoped `accountant`) | Only aggregate counts & totals exist (no overdue aging, daily trend, or recent payment list). |
| System health & operational alerts | **COMPLETE** | Web: `/administration`; Mobile: **None** | `GET /api/v1/health` (`public.ts:48`), `GET /api/v1/admin/administration/overview` (`admin-administration.ts:75`), `GET /api/v1/admin/audit/overview` (`admin-audit.ts:46`), `GET /api/v1/notifications/me` (`notifications.ts:17`) | Runtime adapter posture + `audit_logs`, `notifications`, `bulk_import_jobs` | `super_admin` (health public; notifications owner-scoped) | `/api/v1/meta/adapters` disabled in production (`index.ts:182-186`). |

### B. College Management

| Feature | Status | Existing UI | Backend API & Exact Location | DB Support | Auth Requirement | Notes / Gaps |
|---|---|---|---|---|---|---|
| Three colleges listing & details | **COMPLETE** | Web: `CollegesManager.tsx`, `/academic/colleges`, `/administration`; Mobile: Public only | `GET /api/v1/admin/academic/colleges` (`admin-academics.ts:82`), `GET /api/v1/admin/administration/colleges` (`admin-administration.ts:285`), `GET /api/v1/admin/academic-content/colleges` & `/:id` (`dynamic-academics.ts:266,275`) | `public.colleges` (`institution.ts:19`), `college_images` | `super_admin` | DDR Hospital is associated with Physiotherapy (`physiotherapy`), never a 4th college. |
| College updates, activation/deactivation, archive/restore | **COMPLETE** | Web: `CollegesManager.tsx`, `AdministrationView.tsx`; Mobile: **None** | `PATCH /api/v1/admin/academic/colleges/:slug` (`admin-academics.ts:90`), `PATCH /api/v1/admin/administration/colleges/:collegeSlug` (`admin-administration.ts:293`), `PATCH /:id`, `GET /:id/dependencies`, `POST /:id/archive`, `POST /:id/restore` (`dynamic-academics.ts:286-322`) | `public.colleges` (`status IN ('draft','published','inactive')`), `audit_logs` | `super_admin` | Dependency checks prevent unsafe archival. |
| College gallery images | **COMPLETE** | Web: `/academic/images`; Mobile: **None** | `GET/POST/PATCH/DELETE/reorder /api/v1/admin/academic-content/college-images*` (`dynamic-academics.ts:335-391`) | R2 / local storage adapter + DB metadata | `super_admin` | Uses magic-byte upload validation (`POST /media/upload`, `dynamic-academics.ts:151`). |
| College attendance rules | **COMPLETE** | Web: `/attendance`; Mobile: Principal only | `GET/PUT /api/v1/attendance/workflow/rules`, `GET /rules/history` (`attendance-workflow.ts:67-89`) | `college_attendance_rules`, `attendance_rule_history` | `principal`, `super_admin` | Supports `flexible`, `fixed_deadlines`, `custom_deadlines`. |

### C. Account Management

| Feature | Status | Existing UI | Backend API & Exact Location | DB Support | Auth Requirement | Notes / Gaps |
|---|---|---|---|---|---|---|
| Create & manage Student accounts & enrollments | **COMPLETE** | Web: `/students`, `/students/new`, `/students/[id]`, `AccountProvisioningTab.tsx`; Mobile: **None** | `GET/POST/PATCH /api/v1/admin/students*` (`admin-students.ts:63-207`), `POST /api/v1/admin/credentials/provision/student` (`admin-credentials.ts:70`), `POST /students/:studentId/activation-credential` (`admin-credentials.ts:216`), legacy `POST /api/v1/admin/provisioning/students` (`protected.ts:220`) | `user_profiles`, `user_role_assignments`, `user_college_assignments`, `student_profiles`, `student_admissions`, `student_enrollments`, `account_activation_credentials` | `super_admin` | Returns one-time activation credential shown once; student activates via email OTP. |
| Create & manage Faculty profiles (NON-LOGIN) | **COMPLETE** | Web: `/faculty`, `/faculty/new`, `/faculty/[id]`; Mobile: Public directory only | `GET/POST/PATCH /api/v1/admin/faculty*` (`admin-faculty.ts:65-292`); login provisioning explicitly blocked (`403`) at `protected.ts:245` & `admin-credentials.ts:89,229` | `faculty_profiles`, `faculty_course_assignments`, `class_teacher_assignments` | `super_admin` | Faculty cannot log in; no credentials issued. |
| Provision & govern Principal (1 active group-wide) | **COMPLETE** | Web: `/principal` (`PrincipalManagementView.tsx`); Mobile: **None** | `GET/POST/PATCH /api/v1/admin/leadership/principal*` (`admin-leadership.ts:67-143`), `POST /api/v1/admin/credentials/provision/principal` (`admin-credentials.ts:150`) | `user_profiles`, `user_role_assignments`, `auth_sessions` | `super_admin` | Compensating Firebase user deletion on DB failure (`admin-credentials.ts:170`). |
| Provision & govern Accountants (1 active/college) + reset password | **COMPLETE** | Web: `/accountants` (`AccountantsManagementView.tsx`); Mobile: **None** | `GET/POST/PATCH /api/v1/admin/leadership/accountants*` (`admin-leadership.ts:155-305`), `POST /api/v1/admin/credentials/provision/accountant` (`admin-credentials.ts:193`), `POST /accountants/:userId/reset-password` (`admin-credentials.ts:239`) | `user_profiles`, `accountant_credentials` (PBKDF2-SHA256, `email: null`), `accountant_workstations` | `super_admin` | Password reset revokes sessions and never bypasses workstation lock. |
| Provision & manage Attendants (1 active/college) | **PARTIAL** | Web: `/attendants` (`AttendantsManagementView.tsx`); Mobile: **None** | `GET /api/v1/admin/credentials/attendants`, `POST /api/v1/admin/credentials/provision/attendant` (`admin-credentials.ts:99-146`) | `attendant_assignments`, `user_profiles`, `user_role_assignments` | `super_admin` | Lifecycle status/session revoke works via `/api/v1/admin/administration/users/:userId/*`. No dedicated `PATCH /attendants/:userId` endpoint (uses generic administration endpoints). |
| Global user status, sessions & mobile-change requests | **COMPLETE** | Web: `/administration`; Mobile: **None** | `GET /users`, `GET /users/:userId`, `POST /users/:userId/status`, `GET /sessions`, `POST /sessions/:sessionId/revoke`, `POST /users/:userId/sessions/revoke`, `GET /mobile-change-requests`, `POST /mobile-change-requests/:requestId/process` (`admin-administration.ts:95-282`) | `user_profiles`, `auth_sessions`, `account_status_history`, `mobile_number_change_requests` | `super_admin` | Strictly enforces `assertTargetNotProtectedSuperAdmin()` (protects `isProtectedSuperAdmin`, peer Super Admins, and self). |
| Legacy session revoke route (`protected.ts`) | **SECURITY ISSUE** | N/A | `POST /api/v1/admin/users/:userId/sessions/revoke` (`protected.ts:292-336`) | `auth_sessions` | `super_admin`, `principal` | Blocks `principal` from touching `super_admin`, **but does NOT block a `super_admin` from revoking `isProtectedSuperAdmin`, peer `super_admin`, or self.** Mobile MUST use `/api/v1/admin/administration/users/:userId/sessions/revoke` instead. |
| Bulk Excel/CSV import (Students & Faculty) | **COMPLETE** | Web: `/bulk-import*`, `/import-history`; Mobile: **None** | 12 routes under `/api/v1/admin/imports/*` (`admin-imports.ts:69-229`) | `bulk_import_jobs`, `bulk_import_rows` | `super_admin` (read: also `principal`) | Chunked upload, mapping, validate, commit, retry, cancel, sanitized `errors.csv`. |

### D. Academic Management

| Feature | Status | Existing UI | Backend API & Exact Location | DB Support | Auth Requirement | Notes / Gaps |
|---|---|---|---|---|---|---|
| Departments, Programs, Courses, Academic Years, Semesters, Subjects, Classes, Sections, Syllabus Docs | **COMPLETE** | Web: `/academic/*` (16 routes); Mobile: **None** | 40 routes under `/api/v1/admin/academic/*` (`admin-academics.ts:82-510`) | `colleges`, `departments`, `academic_programs`, `courses`, `academic_years`, `semesters`, `subjects`, `classes`, `sections`, `syllabus_documents` | `super_admin` | Includes `POST /academic-years/:id/set-current` and full CRUD. |
| Dynamic Academic Management (Courses, Curriculum Years/Semesters, Subjects, Training, Subject Resources, Images, Media Upload) | **COMPLETE** | Web: `/academic/*`; Mobile: Public read only | 56 admin routes under `/api/v1/admin/academic-content/*` + 5 public read routes (`dynamic-academics.ts:151-1069`) | Migration `0010` dynamic academic tables | `super_admin` (admin), public (published reads) | Includes reorder, dependencies check, archive/restore, magic-byte file upload to R2/local. |
| Faculty course & class-teacher assignments | **COMPLETE** | Web: `/faculty/[id]`; Mobile: **None** | `POST /:id/course-assignments`, `POST /:id/course-assignments/:assignmentId/deactivate`, `POST /:id/class-teacher-assignments`, `POST /:id/class-teacher-assignments/:assignmentId/deactivate`, `GET /class-teacher-lookup` (`admin-faculty.ts:74-249`) | `faculty_course_assignments`, `class_teacher_assignments` | `super_admin` | Enforces single active class teacher per section. |
| Student enrollment management | **COMPLETE** | Web: `/students/[id]`; Mobile: **None** | `POST /api/v1/admin/students/:id/enrollments` (`admin-students.ts:144`) | `student_enrollments`, `student_admissions` | `super_admin` | Linked to student profile & academic year/class/section. |
| Attendance configuration & threshold policies + cron sweep | **COMPLETE** | Web: `/attendance`; Mobile: Principal read-only | `GET /overview`, `GET/POST/PATCH /policies*`, `GET /history` (`admin-config.ts:367-450`); `POST /api/v1/attendance/workflow/cron/process-deadlines` (`attendance-workflow.ts:184`) | `attendance_policies`, `college_attendance_rules`, `attendance_rule_history` | `super_admin` (read: also `principal`) | Manual idempotent deadline sweep available to `super_admin`. |

### E. Finance Management

| Feature | Status | Existing UI | Backend API & Exact Location | DB Support | Auth Requirement | Notes / Gaps |
|---|---|---|---|---|---|---|
| Fee structures, components, installment templates, fine policies & config history | **COMPLETE** | Web: `/fees`, `/fees/[id]`; Mobile: Principal read-only | 17 routes under `/api/v1/admin/fees/*` (`admin-config.ts:94-350`) | `fee_structures`, `fee_components`, `fee_structure_installments`, `fine_penalty_policies` | Write: `super_admin`; Read: `super_admin`, `principal`, scoped `accountant` | Exact `NUMERIC(14,2)` INR math. |
| `/api/v1/admin/fees/*` read guard for accountants | **SECURITY ISSUE** | N/A | `admin-config.ts:94-350` | N/A | `super_admin`, `principal`, `accountant` | Does not check `workstationVerified` for `accountant` callers (does not block `super_admin`). Pre-existing issue from Accountant audit. |
| Financial overview (per college) | **PARTIAL** | Web: `/fees`; Mobile: Principal & Accountant only | `GET /api/v1/fees/college/:collegeSlug/overview` (`protected.ts:160`) | `student_fee_assignments`, `payment_records`, `receipts` | `super_admin`, `principal`, assigned+verified `accountant` | Returns 6 aggregate fields only. |
| Student fee assignments, payment collection, Razorpay orders/webhooks, receipts/PDFs, refunds & adjustments | **MISSING** | **None** | **None** (`RazorpayPaymentProvider` in `apps/api/src/adapters/payment.ts` is unmounted) | Tables exist: `student_fee_assignments`, `fee_installments`, `payment_records`, `offline_payment_records`, `online_payment_references`, `receipts`, `fee_ledger_entries`, `refunds_and_adjustments` | N/A | **DB tables do NOT mean operational.** Zero API routes exist for these workflows yet. |
| Payment gateway credentials / live Razorpay | **BLOCKED** | Posture note only in `/administration` | Env-var only (`PAYMENT_PROVIDER`) | None (`DEFERRED_CONFIG_GAPS`) | N/A | Deferred to Phase 8 live onboarding (`administration-repository.ts:331-335`). |
| First-payment feedback summary | **COMPLETE** | Web: `/feedback`; Mobile: Principal only | `GET /api/v1/payment-feedback/admin/summary` (`payment-feedback.ts:61`) | `payment_experience_feedback` | `super_admin`, `principal` | Read-only aggregate summary. |

### F. System Administration

| Feature | Status | Existing UI | Backend API & Exact Location | DB Support | Auth Requirement | Notes / Gaps |
|---|---|---|---|---|---|---|
| Audit logs, admin actions & status history | **COMPLETE** | Web: `/audit-history` (`AuditHistoryView.tsx`); Mobile: **None** | `GET /overview`, `/events`, `/events/:id`, `/admin-actions`, `/status-history` (`admin-audit.ts:46-118`) | `audit_logs` (append-only), `admin_action_history`, `account_status_history` | `super_admin`, `principal` (IP/UA stripped for `principal`) | Strictly read-only, redacted payloads. |
| Device registrations & approvals | **COMPLETE** | Web: `/administration`; Mobile: **None** | `GET /devices`, `POST /devices/:deviceId/status` (`admin-administration.ts:207-243`) | `device_registrations` | `super_admin` | Approve/revoke devices. |
| Accountant workstation management (pending/approve/revoke/replace-ecdsa) | **COMPLETE** | Web: `/accountants`; Mobile: **None** | `POST /accountants/:userId/workstations*` (`admin-leadership.ts:243-318`, `protected.ts:412-520`) | `accountant_workstations`, `accountant_workstation_challenges` | `super_admin` (also `principal` on legacy `protected.ts:412,485`) | ECDSA P-256 replacement revokes prior workstations & sessions atomically. |
| Support & Feedback tickets console | **COMPLETE** | Web: `/feedback`, `/feedback/[id]`; Mobile: **None** | `GET /admin/overview`, `/admin/tickets`, `/admin/tickets/:id`, `POST /admin/tickets/:id/reply`, `PATCH /admin/tickets/:id/status`, attachment upload/download (`feedback.ts:184-380`) | `feedback_tickets`, `feedback_messages`, `feedback_attachments` | `super_admin` | Supports magic-byte validated attachments. |
| Role & custom permission management | **MISSING** (By Design) | **None** | **None** | Fixed PostgreSQL enum `user_role` (5 roles) | N/A | Intentionally locked to the 5 approved roles to prevent privilege escalation. |
| Dynamic `system_settings` table / editor | **MISSING** | Deferred notice in `/administration` | **None** | None (`DEFERRED_CONFIG_GAPS`) | N/A | Runtime config is environment-managed only. |
| Notification administration / broadcast / templates | **MISSING** | **None** | Only owner-scoped `GET /notifications/me`, `POST /:id/read`, `POST /read-all` (`notifications.ts`) | `notifications`, `notification_delivery_logs` | N/A | Explicitly deferred to Phase 9 (`administration-repository.ts:337-341`). |
| Notice / Event / Achievement / Gallery / Facility / Website Page CMS authoring | **MISSING** | **None** (public reads only) | **None** (only `GET /public/{notices,events}`) | Tables exist in `content.ts` | N/A | Zero admin write routes exist. |
| Admission enquiry admin triage | **MISSING** | **None** (public submit only) | Only `POST /public/enquiries` (`public.ts:231`) | `admission_enquiries` | N/A | No admin list/filter/status-update routes exist. |
| TRAI DLT SMS Gateway | **BLOCKED** | Deferred notice in `/administration` | Env-var only (`OTP_PROVIDER`) | None (`DEFERRED_CONFIG_GAPS`) | N/A | Hosted environments disable legacy SMS OTP (`auth.ts:101-107`). |

---

## 4. Security & Authorization Review

### Verified Strong Controls
- Centralized `createRequireAuth` (`apps/api/src/middleware/auth.ts:20-75`) verifies SHA-256 hashed Bearer tokens against `auth_sessions`, re-resolves live role/status/college assignments from DB (never trusts client headers or `user_metadata`), and enforces `mustChangePassword` server-side.
- All dedicated Super Admin routers (`admin-academics.ts`, `admin-administration.ts`, `admin-credentials.ts`, `admin-faculty.ts`, `admin-leadership.ts`, `admin-students.ts`, `dynamic-academics.ts` admin router) apply `router.use("*", createRequireAuth(...), requireRoles("super_admin"))`.
- Protected Super Admin accounts (`isProtectedSuperAdmin`), peer Super Admins, and self-revocation are enforced inside `administration-repository.ts:350-375`.
- Sensitive provisioning operations create compensating Firebase cleanup + audit logs on DB failure (`admin-credentials.ts:127-143, 170-186`).
- File uploads validate magic bytes, safe filenames, and MIME allowlists (`dynamic-academics.ts`, `feedback.ts`).
- Global security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, HSTS in staging/production) and explicit CORS origin allowlist (`apps/api/src/index.ts:142-167`).
- In-memory rate limiter & local storage adapters fail closed in staging/production (`apps/api/src/index.ts:128-130`, `apps/api/src/adapters/index.ts:43-45`).

### Security Issues / Hardening Gaps Found (NOT Modified)
1. **Medium/High — Legacy `POST /api/v1/admin/users/:userId/sessions/revoke` (`apps/api/src/routes/protected.ts:292-336`):** Missing `isProtectedSuperAdmin`, peer `super_admin`, and self-revocation checks when called by a `super_admin` (whereas `/api/v1/admin/administration/users/:userId/sessions/revoke` enforces all three).
2. **Medium (Pre-existing) — `/api/v1/admin/fees/*` read routes (`apps/api/src/routes/admin-config.ts:94-350`):** Do not check `user.workstationVerified` for `accountant` callers.
3. **Low/Medium (Pre-existing) — `POST /api/v1/auth/refresh` (`apps/api/src/routes/auth.ts:403-460`):** Does not re-join `accountant_workstations.status = 'active'`.
4. **Low/Medium (Pre-existing) — `registerAccountantDeviceKey` (`packages/db/src/repositories/auth-v2-repository.ts:910-974`):** First enrollment sets `status: "active"` immediately without proof-of-possession signature.
5. **Observation — Duplicate route surfaces:** Both `admin-academics.ts` (`/api/v1/admin/academic/*`) and `dynamic-academics.ts` (`/api/v1/admin/academic-content/*`) manage colleges, courses, and subjects, and both `protected.ts` (`/api/v1/admin/accountants/*`) and `admin-leadership.ts` (`/api/v1/admin/leadership/accountants/*`) manage workstations. Mobile should standardize on the newer v2 endpoints (`administration`, `leadership`, `credentials`, `academic-content`).

---

## 5. Existing Mobile Assets Reusable for Super Admin Portal

- **Auth & Session:** `useAuth`, `createSessionManager`, `createPlatformSecureStorage` (`expo-secure-store`), `executeWithAuthRetry`.
- **Guards & Patterns:** `PrincipalPortalGuard`, `AccountantPortalGuard` (recommended live `GET /api/v1/auth/me` verification pattern!), `usePrincipalApi`, `useAccountantApi`.
- **UI Primitives:** `ScreenContainer`, `CurvedHero`, `SoftThemeToggle`, `SoftIconWell`, `AppCard` (with `onPress`), `AppButton` (incl. `destructive`), `EmptyState`, `FadeInView`, `InfoRow`, `CollegeBadge`, `StatusPill`, `LoadingSkeleton`, `StatusBanner`, `FloatingTabBar`, `FilterBar`, `PrincipalStatCard`, `AttendanceProgressBar`, `CollegeSelector`, `confirmPrincipalAction`.
- **Pure Helpers:** `parseInrToPaise`, `formatPaiseInr`, `formatInrString`, `formatDisplayDate`, `formatDisplayDateTime`, `getNotificationCategoryMeta`, `mergeItemsById`, `getFeeStructureStatusMeta`, `formatFinePolicyRule`, `describeAttendanceRule`, `isValidHHMM`.
- **API Client (`@ddr/api-client`):** Full typed wrappers already exist for `/admin/dashboard/summary`, `/admin/students/*`, `/admin/faculty/*`, `/admin/leadership/*`, `/admin/credentials/*`, `/admin/fees/*`, `/admin/attendance/*`, `/admin/imports/*`, `/admin/administration/*`, `/admin/audit/*`, `/admin/academic/*`, `/admin/academic-content/*`, `/attendance/workflow/*`, and `/payment-feedback/admin/summary`. *(Verify `/api/v1/feedback/admin/*` wrappers before building mobile Feedback screens.)*

---

## 6. Recommended Mobile Navigation & Implementation Phases

### Recommended Expo Router Structure (`apps/mobile/src/app/super-admin/`)
- `super-admin/_layout.tsx` — wrapped in live-verified `SuperAdminPortalGuard` (checking `isLiveVerified`, `accountStatus === "active"`, `roles.includes("super_admin")`).
- `super-admin/(tabs)/_layout.tsx` — 5-tab `FloatingTabBar`:
  1. `home` — Executive Dashboard (live `/admin/dashboard/summary` + attendant slots + 3-college fee overview + runtime posture)
  2. `people` — People & Accounts (Students, Faculty, Principal, Accountants & Workstations, Attendants, Users & Sessions)
  3. `academics` — Colleges & Academics (3 Colleges, Courses, Years/Semesters/Subjects/Classes/Sections, Attendance Rules & Overview)
  4. `finance` — Finance & Config (3-College INR aggregates, Fee Structures/Components/Installments/Fine Policies, Payment Feedback summary; explicit unavailable notes for live collections/Razorpay/receipts/refunds)
  5. `more` — System & Security (Audit History, Sessions & Devices, Mobile-Change Requests, Bulk Import Status/History, Support Tickets, Notifications, Profile & Sign Out)

### Recommended Implementation Phases
1. **Phase 2 (Mobile Core — Zero Backend Changes):** `SuperAdminPortalGuard` (live `/auth/me`), `useSuperAdminApi`, Home Dashboard, 3-College Overview & Status, Profile & Security, Notifications, System Health / Runtime Posture, and Audit History (read-only).
2. **Phase 3 (People, Leadership & Sessions — Zero Backend Changes):** Principal, Accountants (incl. workstation approve/revoke/replace), Attendants, Global Users/Sessions/Devices/Mobile-Change Requests (strictly using `/api/v1/admin/administration/*` — NOT legacy `protected.ts` revoke).
3. **Phase 4 (Students, Faculty & Academics — Zero Backend Changes):** Paginated Student Directory & Detail/Enrollments/Activation Credential, Faculty Directory & Assignments (non-login), Academic Structure & Dynamic Academic Content browser/editor, Attendance Rules & Monitoring, Fee Configuration (structures/components/installments/fine policies), Bulk Import read-only monitor, and Support Feedback console.
4. **Phase 5 (Separate Backend Approval Required):** Harmonize `protected.ts:313` SA protection & `admin-config.ts` `workstationVerified`, add `attendants` count to `/admin/dashboard/summary`, and build operational fee/payment/Razorpay/receipt/refund routes, CMS authoring, admission enquiry admin triage, and notification broadcasts.

---

## 7. Test Coverage & Known Issues

- **Existing automated tests:** 32 test files across the monorepo:
  - `apps/api`: 20 test suites (`attendance-role-architecture.test.ts`, `auth.test.ts`, `dynamic-academic-management.test.ts`, `phase6-*.test.ts`, `phase7-*.test.ts`, `public.test.ts`, `index.test.ts`).
  - `packages/db`: 5 test suites (`auth-rls.test.ts`, `migrate-security.test.ts`, `phase6-config-migration.test.ts`, `phase6-imports-policies.test.ts`, `schema.test.ts`).
  - `apps/mobile`: 6 test suites (`61/61` tests passing in prior verified runs).
  - `apps/admin`: 1 test suite (`admin.test.ts`).
- **Known pre-existing issues / open risks:**
  - `apps/mobile` currently has **no** Super Admin routes, guard, helpers, or unit tests.
  - Physical Android testing and live Supabase/Firebase/R2/Upstash/Resend/Razorpay end-to-end verification remain pending across mobile portals.
  - Duplicate route families (`admin-academics` vs `dynamic-academics`; `protected.ts` vs `admin-leadership.ts` / `admin-administration.ts`) require consistent client selection to avoid bypassing newer safeguards.

---

## 8. Unresolved Questions for Approval Before Phase 2

1. Should mobile Super Admin be built as a **full management portal** (Phases 2–4) or an **executive oversight + urgent-governance portal** (Phases 2–3, keeping heavy bulk CSV uploads & full curriculum CRUD on `apps/admin` web)?
2. Should the backend hardening fixes (`protected.ts:313` SA protection, `admin-config.ts` `workstationVerified`, adding `attendants` count to `/admin/dashboard/summary`) be done in a separate approved backend task before or after Phase 2 mobile?
3. Should Super Admin mobile keep `apps/mobile/src/app/portal/[role].tsx` redirecting `super-admin` to `/super-admin/home` only after live `GET /api/v1/auth/me` confirmation (matching the Accountant Portal pattern)?
