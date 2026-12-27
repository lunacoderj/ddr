# DDR Unified Campus Platform — Phase 6 Stage 5 Report: Faculty Management

**Date:** 2026-12-27  
**Environment Verified:** **LOCAL/OFFLINE PGlite only** — live Supabase, R2 storage, and Indian DLT SMS are **NOT** connected.  
**Authorization Scope:** Strictly **`super_admin`** across all Stage 5 API routes and `apps/admin` UI screens.  
**Role Model:** Exactly five approved roles preserved (`super_admin`, `principal`, `faculty`, `student`, `accountant`).

---

## 1. Objective & Scope Delivered

Replaced the `/faculty` Coming Soon stub inside `apps/admin` with a complete, centralized, database-backed Faculty Management module supporting:

1. **6-Step Faculty Registration Wizard** (`/faculty/new`): Personal → Contact → Employment → College & Department → Initial Academic Assignments (queued Course Teacher duties + optional Class Teacher with live occupied-section lookup) → Review & Confirm inside one atomic PostgreSQL transaction.
2. **Faculty Directory & Real DB Dashboard** (`/faculty`): Live SQL KPIs (`Total Faculty`, `Active`, `Inactive / Pending`, `Course Teachers`, `Class Teachers`, plus `Faculty by College`), search (name / employee code / designation), filters (college, department, assigned course, assignment type: `course_teacher` / `class_teacher` / `dual` / `unassigned`, status), Clear Filters, server-side SQL pagination, desktop table (`DataTable`), mobile cards (`MobileDataList`), and honest loading/empty/error states.
3. **Faculty Detail Profile & Lifecycle Workflows** (`/faculty/[id]`): 8 sections/tabs (`Overview`, `Personal Information`, `Employment Information`, `College & Department`, `Teaching Assignments`, `Class Teacher`, `Assignment History`, `Activity History`) plus modals for **Edit Profile**, **Update Affiliation** (blocks silent cross-college relocation while active teaching assignments exist), **Assign Course Teacher**, **Assign / Replace Class Teacher** (live lookup + explicit replacement confirmation), **Update Status** (with confirmation dialog and immediate session revocation on `suspended` / `deactivated`), **Deactivate Course / Relieve Class Teacher** (history preserved), and **Admin Mobile-Number Change** (request + complete with session revocation).

**Zero real or fabricated faculty records were seeded** into the database or repository. Synthetic `TEST_*` / `SAMPLE_*` records exist solely inside isolated in-memory PGlite test runs and ephemeral screenshot verification.

---

## 2. Database Schema Reused (Zero New Migrations)

No new Drizzle schema changes or migrations were required in Stage 5 (`packages/db` remains at **56 public tables, 21 enums, 56/56 RLS-enabled** from migrations `0000`–`0004`). Reused tables:

- `faculty_profiles` (`employee_code` unique, `designation`, `qualification`, `photo_url`, `is_active`, `is_public_listed`)
- `faculty_course_assignments`
- `class_teacher_assignments` (**partial unique index `uq_active_class_teacher_per_section` ON `(section_id) WHERE is_active = true`**)
- `user_profiles`, `user_role_assignments`, `user_college_assignments`, `user_mobile_numbers`
- `account_status_history`, `mobile_number_change_requests`, `auth_sessions`, `audit_logs`

**Schema Fidelity Note:** No `joining_date` column exists on `faculty_profiles`; no synthetic joining date field was invented (UI displays `Record Created` from `created_at`). Status strictly uses existing `account_status` enum (`pending`, `active`, `suspended`, `deactivated`). No silent `DELETE /faculty/:id` endpoint exists.

---

## 3. Assignment Rules & Concurrency Protection

- **Course Teacher:** Supports multiple active assignments across courses, subjects, academic years, and optional sections within the faculty member's college. Blocks exact duplicate active assignments (`409 CONFLICT`). Preserves existing Phase 5 attendance visibility rules intact.
- **Class Teacher:**
  - Enforces **strictly one active Class Teacher per class/section** via **both** `SELECT ... FOR UPDATE` row locking on `public.sections` inside a transaction **and** the database partial unique index `uq_active_class_teacher_per_section`.
  - Concurrent duplicate assignments (`Promise.all`) reliably yield `[201, 409]` with strictly `1` active row in PostgreSQL.
  - Occupied sections return `409 CONFLICT` unless `replaceExisting: true` is explicitly supplied. Replacement atomically archives the previous appointment (`is_active = false`, `assigned_to = CURRENT_DATE`), inserts the new appointment, and writes both `faculty.class_teacher_replaced` and `faculty.class_teacher_assigned` audit entries.
  - Dual responsibility (simultaneous Course Teacher + Class Teacher) is explicitly supported.
- **Cross-College Safeguards:** Department affiliation, Course Teacher assignments, and Class Teacher assignments all reject cross-college mismatches (`400 VALIDATION_ERROR`). Relocating a faculty member to another college while active teaching duties exist is blocked (`409 CONFLICT`).

---

## 4. Shared Contracts, Repository, API & Client

### Contracts (`packages/contracts/src/faculty.ts`)
Exported via `packages/contracts/src/index.ts` (avoided symbol clash with existing `admin.ts` `AssignClassTeacherSchema` by naming the Stage 5 route schema `FacultyClassTeacherAssignSchema`):
- `FacultyAssignmentTypeFilterSchema`, `FacultyListQuerySchema`, `FacultySummarySchema`
- `FacultyCourseAssignmentDetailSchema`, `ClassTeacherAssignmentDetailSchema`
- `FacultyListItemSchema`, `FacultyDetailSchema`
- `RegisterFacultySchema`, `UpdateFacultyProfileSchema`, `UpdateFacultyAffiliationSchema`
- `AssignCourseTeacherSchema`, `FacultyClassTeacherAssignSchema`, `UpdateFacultyStatusSchema`

### Repository (`packages/db/src/repositories/faculty-repository.ts`)
Exported via `packages/db/src/index.ts` (`DB_SCHEMA_STATUS = "phase-6-stage-5-ready"`):
- `FacultyDomainError`, `FacultyRepository`, `createDrizzleFacultyRepository`
- Uses SQL aggregates and `LEFT JOIN LATERAL` counts (zero N+1 queries)
- Reuses existing `authSessions.revokeReason`, `accountStatusHistory.changedAt`, and `mobileNumberChangeRequests.approvedByUserId` columns cleanly

### Backend API (`apps/api/src/routes/admin-faculty.ts`)
Mounted at `/api/v1/admin/faculty` in `apps/api/src/index.ts` (preserving Phase 5 `POST /api/v1/admin/provisioning/faculty`). Every route enforces `createRequireAuth(databaseService)` + `requireRoles("super_admin")`:

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/v1/admin/faculty/summary` | Real SQL aggregate summary |
| `GET` | `/api/v1/admin/faculty/class-teacher-lookup?sectionId=...` | Live lookup of active Class Teacher for section |
| `GET` | `/api/v1/admin/faculty` | Paginated search & filter list |
| `POST` | `/api/v1/admin/faculty` | Atomic 6-step registration |
| `GET` | `/api/v1/admin/faculty/:id` | Detailed profile + assignments + histories |
| `PATCH` | `/api/v1/admin/faculty/:id` | Edit personal/employment metadata |
| `PATCH` | `/api/v1/admin/faculty/:id/affiliation` | Update college/department affiliation |
| `POST` | `/api/v1/admin/faculty/:id/course-assignments` | Assign Course Teacher |
| `POST` | `/api/v1/admin/faculty/:id/course-assignments/:assignmentId/deactivate` | Deactivate Course Teacher (keeps history) |
| `POST` | `/api/v1/admin/faculty/:id/class-teacher-assignments` | Assign or explicitly replace Class Teacher |
| `POST` | `/api/v1/admin/faculty/:id/class-teacher-assignments/:assignmentId/deactivate` | Relieve Class Teacher (keeps history) |
| `POST` | `/api/v1/admin/faculty/:id/status` | Transition status + revoke sessions on suspend/deactivate |
| `POST` | `/api/v1/admin/faculty/:id/mobile-change-requests` | Request admin mobile change |
| `POST` | `/api/v1/admin/faculty/:id/mobile-change-requests/:requestId/complete` | Apply mobile change + revoke sessions |

### API Client (`packages/api-client/src/index.ts`)
Added 14 typed methods (`adminFacultySummary`, `adminListFaculty`, `adminLookupActiveClassTeacher`, `adminGetFaculty`, `adminRegisterFaculty`, `adminUpdateFacultyProfile`, `adminUpdateFacultyAffiliation`, `adminAssignCourseTeacher`, `adminDeactivateCourseAssignment`, `adminAssignClassTeacher`, `adminDeactivateClassTeacherAssignment`, `adminUpdateFacultyStatus`, `adminCreateFacultyMobileChangeRequest`, `adminCompleteFacultyMobileChangeRequest`).

---

## 5. Verification Results (LOCAL/OFFLINE)

### Typecheck & Tests
- **`pnpm -r typecheck`:** **PASS (`9/9` workspace TypeScript packages, exit `0`)**
  - Initial pass caught `AssignClassTeacherSchema` name clash with `admin.ts` and 3 Drizzle property names (`changedAt`, `revokeReason`, `approvedByUserId`); fixed cleanly and re-verified `9/9` green.
- **`pnpm -r --if-present test`:** **PASS (`56/56` tests, exit `0`)**
  - `@ddr/design-tokens`: `5/5`
  - `@ddr/utils`: `5/5`
  - `@ddr/db`: `6/6`
  - `@ddr/admin`: `3/3` (`dashboard`, `academic`, `students`, `faculty` implemented; remaining `8` upcoming)
  - `@ddr/mobile`: `7/7`
  - `@ddr/web`: `4/4`
  - `@ddr/api`: `26/26` (includes new `apps/api/src/phase6-faculty.test.ts` verifying ALL 22 assertions: registration, duplicate employee code `409` + rollback, profile update, cross-college dept/course/class/section rejections, multiple Course Teachers + duplicate `409`, concurrent Class Teacher race `[201, 409]` + strictly 1 DB row, explicit replacement + archived history, dual Course + Class Teacher responsibility, blocked cross-college transfer with active duties, status transitions + immediate `401` session revocation, `401` unauth, `403` for all 4 non-`super_admin` roles incl. `student` & `faculty`, search/filters/pagination, assignment/status/audit history, empty DB responses, and full Stage 3–4 + Phase 4–5 regression)

### Production Builds
- `pnpm --filter @ddr/admin build`: **PASS (`28/28` routes: 26 static + dynamic `ƒ /students/[id]` + dynamic `ƒ /faculty/[id]`)**
- `pnpm --filter @ddr/web build`: **PASS (`22/22` routes)**
- `pnpm --filter @ddr/mobile export:android --output-dir .tmp-dist-android`: **PASS (`3.3MB` Hermes `.hbc`, temp dir cleaned)**

### Live-Backed Chromium CDP Verification & Visual Inspection
Executed against ephemeral in-memory PGlite API (`http://127.0.0.1:8787`) + `apps/admin` (`http://127.0.0.1:3001`) using real OTP login and end-to-end 6-step registration (`VERIFY_EXIT=0`):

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

**8 Screenshots Captured & Visually Inspected** (`docs/design-audit/screenshots/phase6-stage5/`):
1. `faculty-dashboard-empty-light.png` — Light mode, honest `0/0/0/0/0` metrics, 3 colleges `0 active`, single-row header actions, empty state.
2. `faculty-wizard-desktop.png` — Step 5 Assignments showing completed Steps 1–4, queued Course Teacher assignment, and optional Class Teacher panel.
3. `faculty-detail-desktop.png` — Profile with status + employee code pills, 5 header actions, all 8 tabs, live registration success toast, `1` active Course Teacher duty.
4. `faculty-course-modal.png` — Clean Course Teacher assignment modal.
5. `faculty-class-teacher-modal.png` — Class Teacher assignment modal displaying live occupied-section replacement warning for `SAMPLE_FACULTY_EXISTING (SAMPLE-EMP-001)` + explicit replacement checkbox + reason input.
6. `faculty-directory-desktop-light.png` — Light mode populated directory (`2/2/0/1/1`, colored responsibility pills).
7. `faculty-directory-desktop-dark.png` — Dark mode populated directory with AA contrast.
8. `faculty-directory-mobile.png` — `390×844` mobile stacked KPIs, full-width filters, mobile card list, zero overflow.

---

## 6. Files Created & Modified

### Created
- `packages/contracts/src/faculty.ts`
- `packages/db/src/repositories/faculty-repository.ts`
- `apps/api/src/routes/admin-faculty.ts`
- `apps/api/src/phase6-faculty.test.ts`
- `apps/admin/src/components/faculty/{FacultyListView,FacultyRegistrationWizard,FacultyDetailView}.tsx`
- `apps/admin/src/app/(protected)/faculty/{new/page,[id]/page}.tsx`
- `docs/design-audit/screenshots/phase6-stage5/*.png` (8 screenshots)
- `docs/phase-6-stage-5-faculty-management-report.md`

### Modified
- `packages/contracts/src/index.ts`, `packages/db/src/index.ts`, `packages/api-client/src/index.ts`
- `apps/api/src/{services/database,index}.ts`
- `apps/admin/src/{app/(protected)/faculty/page.tsx,lib/navigation.ts,lib/admin.test.ts}`
- `PROJECT_MEMORY/{CHANGELOG,TEST_STATUS,DATABASE}.md`

---

## 7. Known Issues & Deferred Decisions

1. **Live Supabase / PostgreSQL RLS verification pending:** All verification ran on isolated PGlite (`LOCAL/OFFLINE`).
2. **Indian DLT SMS OTP provider pending:** Admin-managed mobile change flow awaits live SMS verification provider.
3. **Joining date column not in schema:** Deferred unless project owner requests adding `joining_date` via migration.
4. **Unchanged prior advisories:** `apps/web` `next start` `app-paths-manifest.json` issue on Next.js `15.5.31`; mobile `expo-secure-store` pending; web `sessionStorage` Bearer token → `HttpOnly` cookie deferred to Phase 10; Wrangler v3→v4 advisory.

---

## 8. Phase Boundary

**STOP — Phase 6 Stage 5 is complete.** Stage 6 (Principal & Accountant Provisioning), fee management, and attendance management have **NOT** been started. Awaiting explicit project-owner approval before proceeding.
