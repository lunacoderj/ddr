# DDR Unified Campus Platform — Attendant Portal Implementation Audit

**Date:** 2026-12-29
**Repository:** `https://github.com/lunacoderj/ddr.git`
**Branch:** `main`
**Starting Commit:** `e621abd176c7e19517a627c66ad6557925ef38cb` (`e621abd`)
**Phase:** Phase 0 / Stage A — Repository Safety & Backend-to-Mobile Audit

---

## 1. Repository Safety Verification

| Check | Result |
|---|---|
| Branch | `main` |
| Local `HEAD` | `e621abd176c7e19517a627c66ad6557925ef38cb` |
| Remote `origin/main` | `e621abd176c7e19517a627c66ad6557925ef38cb` (in sync) |
| Working tree | Clean prior to implementation |
| Baseline mobile auth & Student Portal | Present (`expo-secure-store`, FIFO storage lock, single-flight refresh rotation, Student Portal complete, 38/38 mobile tests passing) |

---

## 2. Role Architecture & Authorization Model

- **Exact 5 login roles:** `super_admin`, `principal`, `accountant`, `attendant`, `student`.
- **`faculty`:** Non-login public academic profile only.
- **One active Attendant per college** (`attendant_assignments` table, Migration `0009`).
- **Strict college isolation:** `ensureAttendantWithCollege(actor)` derives `collegeId`, `collegeSlug`, and `collegeName` strictly from the authenticated server session (`c.get("authUser").attendant`). Any client-supplied `sectionId`, `classId`, `courseId`, `sessionId`, or `studentId` belonging to another college is rejected server-side with `403 FORBIDDEN`.
- **Self-approval blocked:** `decideCorrectionRequest` requires `principal` or `super_admin` and explicitly throws `403 FORBIDDEN` if `req.requestedByUserId === actor.userId`.
- **Feedback support:** Attendants are authorized on `/api/v1/feedback/tickets*` (owner-scoped) in addition to `/api/v1/notifications/*`.

---

## 3. Feature-to-Screen-to-API-to-Database Mapping

| Feature | Mobile Screen(s) | Existing API Endpoint(s) | Method | Contract / Input Schema | DB Tables | Backend Status |
|---|---|---|---|---|---|---|
| **Auth / Session** | `/login-info` (reused) + `AttendantPortalGuard` | `POST /api/v1/auth/v2/login`, `/auth/refresh`, `/auth/logout`, `GET /api/v1/auth/me` | `POST` / `GET` | `AuthTokenResponse`, `AuthSessionUser` | `user_profiles`, `user_role_assignments`, `auth_sessions`, `attendant_assignments` | **Complete** |
| **Dashboard & Rules** | `attendant/(tabs)/home.tsx` | `GET /api/v1/attendance/workflow/attendant/dashboard?date=` | `GET` | `{ college, rule, date, sections[], myCorrectionRequests[], unreadNotifications }` | `colleges`, `college_attendance_rules`, `sections`, `classes`, `courses`, `student_enrollments`, `attendance_sessions`, `attendance_correction_requests`, `notifications` | **Complete** |
| **Class / Section Selection & Morning/Afternoon Slots** | `attendant/(tabs)/attendance.tsx` | `GET /api/v1/attendance/workflow/attendant/dashboard?date=` | `GET` | `sections[]` with `morningSession`, `afternoonSession`, `studentCount` | `sections`, `classes`, `courses`, `attendance_sessions` | **Complete** (no academic year label returned yet) |
| **Roster Loading** | `attendant/roster/[sectionId].tsx` | `GET /api/v1/attendance/workflow/attendant/sections/:sectionId/roster?date=&slot=` | `GET` | `{ section, existingSession, students[] { studentId, admissionNumber, rollNumber, fullName, status, remarks } }` | `sections`, `classes`, `courses`, `student_enrollments`, `student_profiles`, `attendance_sessions`, `student_attendance_records` | **Complete** |
| **Draft Save / Submit / Lock** | `attendant/roster/[sectionId].tsx` | `POST /api/v1/attendance/workflow/attendant/sessions` | `POST` | `SaveAttendanceSessionSchema` (`sectionId, courseId, classId, sessionDate, sessionSlot, action: "draft" \| "submit", records[]`) | `attendance_sessions`, `student_attendance_records`, `notifications`, `audit_logs` | **Complete** (atomic upsert + server deadline enforcement) |
| **Correction Request (No OTP)** | `attendant/correction/[sessionId].tsx` | `POST /api/v1/attendance/workflow/attendant/correction-requests` | `POST` | `AttendanceCorrectionRequestCreateSchema` (`sessionId, reason`) | `attendance_correction_requests`, `attendance_sessions`, `notifications`, `audit_logs` | **Complete** |
| **Apply Approved Correction & Relock** | `attendant/roster/[sectionId].tsx` (when `reopened_for_correction`) | `POST /api/v1/attendance/workflow/attendant/correction-requests/:requestId/apply` | `POST` | `ApplyCorrectionEditSchema` (`records[], reason, relockAfterSave: true`) | `attendance_corrections`, `student_attendance_records`, `attendance_sessions`, `attendance_correction_requests`, `notifications`, `audit_logs` | **Complete** (single-use unlock + immediate relock) |
| **History (Date Browse & Correction Log)** | `attendant/(tabs)/history.tsx` | `GET /api/v1/attendance/workflow/attendant/dashboard?date=` | `GET` | Single-date `sections[]` + all `myCorrectionRequests[]` | `attendance_sessions`, `attendance_correction_requests` | **Partial** (no multi-date paginated history endpoint yet) |
| **Notifications & Notices** | `attendant/(tabs)/more.tsx` + `attendant/notifications.tsx` | `GET /api/v1/notifications/me`, `POST /api/v1/notifications/:id/read`, `POST /api/v1/notifications/read-all`, `GET /api/v1/public/notices` | `GET` / `POST` | `NotificationListResponse`, `PublicNotice[]` | `notifications`, `notices` | **Complete** (push notifications separate/unconfigured) |
| **Profile & Support** | `attendant/profile.tsx` | `GET /api/v1/auth/me` (+ Password Recovery via `/login-info`) | `GET` | `AuthSessionUser` | `user_profiles`, `attendant_assignments` | **Read-only Complete** |

---

## 4. Attendance Session Lifecycle & Critical Business Rules

Verified directly from `packages/db/src/repositories/attendance-workflow-repository.ts`:

1. **Two independent daily slots:** `morning` and `afternoon`.
2. **Valid student statuses:** `present`, `absent`, `late`, `excused`. Unmarked rows stay `null` in mobile UI until explicitly marked (**never auto-marked `absent`**).
3. **Rule Modes (`CollegeAttendanceRule.mode`):**
   - `flexible`: `action: "draft"` saves `draft` (no notifications). `action: "submit"` **immediately transitions to `locked`** (`confirmedAt`, `lockedAt`, `lockedByUserId` set). Further edits require Principal correction approval.
   - `fixed_deadlines` (12:00 PM / 4:00 PM IST default) & `custom_deadlines`: `action: "submit"` sets status to `submitted` and remains editable **until `deadlineAt` passes**. Past deadline returns `409 CONFLICT`. Scheduled worker Cron marks unsubmitted/draft sessions past deadline as **`attendance_not_given`** (never `absent`) and auto-locks `submitted` sessions.
4. **Session Locking & Duplicate Prevention:**
   - Unique session per `(section_id, session_date, session_slot)`.
   - Unique student record per `(session_id, student_id, course_id)` via `ON CONFLICT DO UPDATE`.
   - Editable statuses in `saveAttendanceSession`: `not_submitted`, `draft`, and `submitted` (only when `rule.mode !== "flexible"` and before deadline).
   - Locked statuses (`locked`, `locked_after_correction`, `attendance_not_given`, `correction_requested`, `correction_rejected`, `correction_approved`) reject direct edits with `409 CONFLICT`.
5. **Absence Notifications:**
   - Dispatched ONLY on `action: "submit"` (never on `draft`) for `absent` records, deduplicated via `idempotencyKey`.
6. **Principal-Approved Correction Workflow (No OTP):**
   - Attendant submits `POST /attendant/correction-requests` (`reason` min 5 chars) → session becomes `correction_requested` and Principal(s) are notified.
   - Principal approves → session becomes `reopened_for_correction` with `activeCorrectionRequestId`.
   - Principal rejects → session becomes `correction_rejected` with `decisionReason`.
   - Attendant edits approved session → calls `POST /attendant/correction-requests/:requestId/apply` with `relockAfterSave: true` → immutable `attendance_corrections` rows recorded, single-use unlock closed, session relocked as **`locked_after_correction`**, request marked `completed`.
7. **Attendance Not Given ≠ Absent:** Explicitly preserved across all screens, counts, badges, and empty states.

---

## 5. Identified Gaps & Dependencies (Documented Honestly)

| Gap | Impact | Mitigation in Mobile Implementation |
|---|---|---|
| **No multi-date paginated history API** | Cannot query a 30-day list of past sessions in one call | History tab uses verified single-date `getAttendantDashboard(date)` with quick-date chips, prev/next day controls, and full `YYYY-MM-DD` lookup, plus full `myCorrectionRequests[]` log. |
| **No academic year / semester labels in dashboard/roster payload** | Cannot display academic year name without fabricating it | Display only verified `college.name`, `courseTitle`, `className`, `sectionLabel`, and `studentCount`. |
| **No student profile photos in roster payload** | Roster shows name, admission number, and roll number | Clean icon initials well; no fake avatars. |
| **No standalone `GET /sessions/:id` endpoint** | Deep-linking strictly by opaque session UUID requires section/date/slot | Roster route uses `attendant/roster/[sectionId].tsx?date=YYYY-MM-DD&slot=morning\|afternoon` matching the exact verified backend route `GET .../sections/:sectionId/roster?date=&slot=`. |
| **No server-side optimistic concurrency version field** | Cannot send `If-Match`/ETag version header | Refresh latest server session before submitting, disable double-taps via `busy` guard, handle `409 CONFLICT` cleanly by prompting reload from server. |
| **No OS push notification infrastructure** | Background push alerts are not delivered | In-app notifications inbox works completely with pull-to-refresh, mark-read, and mark-all-read. |
| **No dedicated holidays table/API** | Cannot disable holidays automatically | Empty/unmarked dates are never auto-marked absent. |

---

## 6. Mobile Architecture (`apps/mobile`)

- **Helpers (`src/lib/attendant-portal.ts` + `src/lib/attendant-portal.test.ts`):** Pure TypeScript (zero RN imports) covering role guard, IST local date math (`getCurrentIstDate`, `shiftIsoDate`, `isValidIsoDate`), session editability/correction eligibility rules matching `attendance-workflow-repository.ts`, roster count calculations (`present`, `absent`, `late`, `excused`, `unmarked`), explicit bulk helper (`markUnmarkedAsPresent` — NEVER Absent!), unsaved-change diffing, `SaveAttendanceSessionSchema` / correction validation, and user/college/session-scoped temporary recovery metadata helper.
- **API Hook (`src/hooks/use-attendant-api.ts`):** Wraps `executeWithAuthRetry` + scoped `@ddr/api-client` enforcing active `attendant` role and consistent `401`/`403`/`404`/`409`/`422`/`429`/`5xx`/offline error extraction.
- **Guard (`src/components/attendant/attendant-portal-guard.tsx`):** Waits for session restore, redirects expired sessions to `/login-info`, blocks unauthenticated, inactive, and non-attendant roles (`student`, `principal`, `accountant`, `super_admin`).
- **Routes (`src/app/attendant/`):**
  - `_layout.tsx` (Stack wrapped in `AttendantPortalGuard`)
  - `(tabs)/_layout.tsx` (`FloatingTabBar`: `Home`, `Attendance`, `History`, `More`)
  - `(tabs)/home.tsx` — Attendant Dashboard
  - `(tabs)/attendance.tsx` — Date, Course/Class/Section picker & Morning/Afternoon session cards
  - `(tabs)/history.tsx` — Date-browsable session history & full correction request log
  - `(tabs)/more.tsx` — Notifications link, Profile link, Public Campus link, Policies, Sign Out
  - `roster/[sectionId].tsx` — `FlatList`-backed student roster editor supporting Draft Save, Submit/Confirm & Lock, Read-Only locked view, and Approved Correction Edit & Relock (`relockAfterSave: true`)
  - `correction/[sessionId].tsx` — Principal correction request form (No OTP, min 5-char reason) & status card
  - `notifications.tsx` — Owner-scoped in-app inbox (`markRead`, `markAllRead`, pagination) + college notices
  - `profile.tsx` — Read-only authoritative attendant identity, assigned college, session security, password recovery link, Sign Out
- **Legacy shell redirect:** `apps/mobile/src/app/portal/[role].tsx` redirects authenticated `attendant` users to `/attendant/home` (without disturbing `principal`, `accountant`, or `super_admin` shells).
