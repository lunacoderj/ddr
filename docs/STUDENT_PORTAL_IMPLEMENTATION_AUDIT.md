# DDR Unified Campus Platform — Student Portal Implementation Audit

**Date:** 2026-12-29
**Repository:** `https://github.com/lunacoderj/ddr.git`
**Branch:** `main`
**Starting Commit:** `06bab2d7c297d90fb471b4c7b2ccf165a205279d` (`06bab2d`)
**Phase:** Phase 0 / Stage A — Repository Safety & Backend-to-Mobile Audit

---

## 1. Repository Safety Verification

| Check | Result |
|---|---|
| Branch | `main` |
| Local `HEAD` | `06bab2d7c297d90fb471b4c7b2ccf165a205279d` |
| Remote `origin/main` | `06bab2d7c297d90fb471b4c7b2ccf165a205279d` (in sync) |
| Working tree | Clean prior to implementation |
| Secure mobile auth baseline | Present (`expo-secure-store`, `auth-session.ts`, FIFO storage lock, single-flight refresh rotation, 30/30 mobile tests passing) |

---

## 2. Existing Mobile Architecture (`apps/mobile`)

- **Framework:** Expo `~58.1.5`, Expo Router `~58.1.2`, React Native `0.89.1`, React `19.3.0`, TypeScript `^5.7.2`, Zod `^3.24.1`.
- **Auth Provider:** `src/hooks/use-auth.tsx` backed by `src/lib/secure-storage.ts` and `src/lib/auth-session.ts`.
  - Exposes `user`, `sessionStatus`, `sessionError`, `isRestoring`, `isRefreshing`, `executeWithAuthRetry`, `restoreSession`, `refreshSession`, `logout`, Auth V2 methods.
  - Enforces exact 5 login roles (`LOGIN_ROLES`): `super_admin`, `principal`, `accountant`, `attendant`, `student`. `faculty` is strictly non-login.
- **Reusable UI Components:**
  - `ScreenContainer` (`fixedHeader`, `hasFloatingTabBar`, `RefreshControl`, `OfflineBanner`)
  - `FloatingTabBar` (Expo SDK 58 / React Navigation 8 dock, safe-area aware, 48px+ targets)
  - `CurvedHero`, `SoftSurface`, `SoftIconWell`, `SoftThemeToggle`, `useTonePalette`
  - `AppCard`, `AppButton`, `InfoRow`, `CollegeBadge`, `FilterBar`, `EmptyState`, `FadeInView`, `SafeImage`
  - `StatusBanner`, `ErrorState`, `OfflineBanner`, `LoadingSkeleton`
- **Existing Student Route:** `src/app/portal/[role].tsx` (minimal shell only — showed basic session card, up to 10 notifications read-only, and up to 10 daily attendance sessions).
- **Gap in Navigation:** No dedicated tabbed Student Portal (`/(student)/...` or `/portal/student/...`) exists yet.

---

## 3. Feature-to-API-to-Database Mapping

| Feature | Existing Backend Endpoint(s) | Method | Auth / Role | Contract / Return Shape | DB Tables | Backend Status |
|---|---|---|---|---|---|---|
| **Auth / Session** | `/api/v1/auth/v2/login`, `/activate/*`, `/password-reset/*`, `/auth/refresh`, `/auth/logout`, `/auth/me` | `POST` / `GET` | Public / Bearer | `AuthTokenResponse`, `AuthSessionUser` | `user_profiles`, `user_role_assignments`, `auth_sessions`, `student_profiles`, `student_enrollments` | **Complete** |
| **Student Profile** | `GET /api/v1/auth/me` | `GET` | `student` | `AuthSessionUser` (`fullName`, `accountStatus`, `collegeSlugs`, `student.id`, `student.admissionNumber`, `student.activeEnrollment { enrollmentId, courseId, classId, sectionId, academicYearId, rollNumber, status }`) | `user_profiles`, `student_profiles`, `student_enrollments` | **Read-only Complete** (no profile edit endpoint; email/phone/photo/labels not returned here) |
| **Attendance Summary** | `GET /api/v1/attendance/student/me` | `GET` | `student` | `StudentAttendanceSummary` (`overall { totalSessions, presentEquivalent, attendancePct, classOverallAveragePct }`, `subjects[] { courseId, courseTitle, subjectId, subjectName, totalSessions, presentCount, lateCount, excusedCount, absentCount, attendancePct, classAveragePct }`) | `student_attendance_records`, `attendance_sessions`, `courses`, `subjects`, `get_class_subject_attendance_averages()`, `get_class_overall_attendance_average()` | **Complete** (zero peer data leaked) |
| **Morning / Afternoon Daily Attendance** | `GET /api/v1/attendance/workflow/student/daily?fromDate=&toDate=` | `GET` | `student` | Array of `{ sessionId, sessionDate, sessionSlot, periodLabel, sessionStatus, courseTitle, studentStatus, remarks, notice }` (LIMIT 120, excludes `draft`) | `attendance_sessions`, `student_attendance_records`, `courses` | **Complete** (sets `studentStatus = null` and explicit `notice` when `sessionStatus = 'attendance_not_given'`) |
| **Student Fees, Payments, Receipts, Ledger** | `GET /api/v1/fees/student/me` | `GET` | `student` | `{ studentId, assignments[] { id, grossAmount, concessionAmount, netAmount, status }, payments[] { id, paymentReference, amount, status, mode, paidAt }, receipts[] { id, receiptNumber, amount, issuedAt, isVoided }, ledger[] { id, entryType, amount, description, occurredAt } }` | `student_fee_assignments`, `payment_records`, `receipts`, `fee_ledger_entries` | **Read-only Complete** (missing typed wrapper in `@ddr/api-client`; missing component/installment/due-date/fine breakdown fields) |
| **Razorpay Online Payments** | *None in `apps/api/src/routes/`* (`RazorpayPaymentProvider` adapter exists in `apps/api/src/adapters/payment.ts` only) | — | — | — | `online_payment_references`, `payment_records`, `receipts`, `fee_ledger_entries`, `refunds_and_adjustments` | **Missing / Blocked** (no order create, signature verify, or webhook HTTP endpoints) |
| **Receipt PDF Download** | *None* | — | — | — | `receipts` | **Missing** (metadata available via `/fees/student/me`; no signed/authorized PDF stream endpoint) |
| **In-App Notifications** | `GET /api/v1/notifications/me?page=&limit=`, `POST /api/v1/notifications/:id/read`, `POST /api/v1/notifications/read-all` | `GET` / `POST` | Authenticated owner-scoped | `NotificationListResponse`, `{ id, isRead }`, `{ markedRead }` | `notifications`, `colleges` | **Complete** (push delivery infra separate & unconfigured) |
| **College Notices / Announcements** | `GET /api/v1/public/notices?collegeSlug=&search=&page=&limit=` | `GET` | Public | `PublicNotice[]` | `notices`, `colleges` | **Complete** |
| **Support & Feedback Tickets** | `POST /api/v1/feedback/tickets`, `GET /api/v1/feedback/tickets/me`, `GET /api/v1/feedback/tickets/me/:id`, `POST /api/v1/feedback/tickets/me/:id/replies`, `POST /api/v1/feedback/tickets/:id/attachments`, `GET /api/v1/feedback/attachments/:attachmentId` | `GET` / `POST` | `student`, `attendant` (owner-scoped) | `FeedbackTicketDetail`, `FeedbackTicketSummary`, `FeedbackAttachmentSummary` | `feedback_tickets`, `feedback_messages`, `feedback_attachments` | **Complete** |
| **First-Payment Feedback** | `GET /api/v1/payment-feedback/requirement`, `POST /api/v1/payment-feedback/submit` | `GET` / `POST` | `student` | `PaymentFeedbackRequirement`, `{ id, submittedAtIso, message }` | `payment_experience_feedback`, `payment_records`, `receipts` | **Complete** (only triggers for `status = 'captured'`; append-only single submission) |

---

## 4. Verified Business Rules & Security Invariants

1. **Five Login Roles Only:** `super_admin`, `principal`, `accountant`, `attendant`, `student`. `faculty` is non-login only.
2. **Ownership Enforced Server-Side:** All student endpoints derive identity strictly from the verified session (`c.get("authUser")`). Client-supplied student IDs or college IDs are never trusted (`GET /api/v1/attendance/student/:studentId` returns `403` for another student).
3. **Attendance Not Given ≠ Absent:**
   - Backend query `getStudentDailySessions` returns `studentStatus: null` and explicit `notice: "Attendance Not Given for this session. You are NOT marked absent."` whenever `sessionStatus === 'attendance_not_given'`.
   - `getStudentOwnAttendance` computes `presentEquivalent = present + late + excused` and `attendancePct = round((presentEquivalent / totalSessions) * 10000) / 100`.
   - Morning and Afternoon are tracked independently (`sessionSlot: 'morning' | 'afternoon'`).
   - Only `attendant` submits correction requests; students cannot initiate correction requests.
   - No peer student names, roll numbers, admission numbers, or individual percentages are ever returned to students — only aggregate `classAveragePct` / `classOverallAveragePct`.
4. **Financial Precision & Integrity:**
   - PostgreSQL `NUMERIC(14,2)` returned as decimal strings (`"5000.00"`). Client formatting/aggregation MUST use exact integer paise math (never floating-point addition) to avoid rounding drift.
   - Online payment success can NEVER be asserted by the mobile client.
   - Receipts are shown strictly from verified server `receipts` records (`isVoided` clearly distinguished).
5. **First-Payment Feedback:**
   - Triggered only when `required === true && !alreadySubmitted && pendingPayment !== null` (server guarantees `status = 'captured'`).
   - Receipt access and payment completion NEVER depend on feedback submission.

---

## 5. Gaps, Dependencies & Proposed Backend Additions (Not Implemented Without Approval)

| Gap | Impact | Proposed Backend Work (Separate Approved Task) |
|---|---|---|
| **Razorpay order / verify / webhook HTTP routes** | Students cannot initiate or complete online payments in-app | Add `/api/v1/payments/orders` (server-side amount validation from DB assignment/installment, idempotency key, `RazorpayPaymentProvider.createOrder`), `/api/v1/payments/verify` (HMAC signature check), and `/api/v1/payments/webhook` (raw-body HMAC verify, transactional `payment_records` + `fee_ledger_entries` + `receipts` insert using existing `online_payment_references` unique constraints). Test Mode only first. |
| **Authorized Receipt PDF download** | Students can view and share verified receipt summary text, not download a signed PDF | Add `GET /api/v1/fees/student/me/receipts/:receiptId/download` enforcing `student_id = authUser.student.id` and `Cache-Control: private, no-store`. |
| **Fee component / installment / due-date / fine fields** | Fee screen shows exact `assignments`, `payments`, `receipts`, and `ledger` entries, but cannot show per-component titles or next installment due date unless exposed | Extend `getStudentOwnFees()` SQL query to join `fee_structures`, `fee_structure_components`, and `fee_installments` (read-only). |
| **Student profile detail enrichment** | Dashboard/Profile cannot display registered email, phone, photo URL, semester name, class name, section label, or academic year label unless returned | Extend `resolveUserIdentity` or add `GET /api/v1/student/profile` returning safe non-sensitive display labels. |
| **Dedicated Holidays table & API** | Calendar cannot shade declared institutional holidays automatically | Add `academic_holidays` table (migration) + public/student read endpoint. Weekends/days with no session are NEVER marked absent. |
| **Push Notifications (FCM / Expo Push)** | In-app inbox works; OS background push notifications are not delivered | Configure Expo Push / FCM device token registration and worker dispatch. |
| **Client wrapper `getStudentOwnFees()`** | Only missing client method for an existing backend route (`GET /api/v1/fees/student/me`) | **Included in this task** (purely additive TypeScript contract + `@ddr/api-client` method; zero backend behavior change). |

---

## 6. Planned Mobile Student Portal Architecture

We will build a dedicated, Expo Router–native Student Portal under `apps/mobile/src/app/student/` (with `portal/[role].tsx` cleanly redirecting `student` to `/student/home` while keeping all other 4 roles intact):

- **Tabs (`src/app/student/_layout.tsx`):** Reuses `FloatingTabBar` (extended cleanly with Student tab icons while preserving Public tabs):
  1. `home` — Student Dashboard
  2. `attendance` — Attendance Summary, Morning/Afternoon Monthly Calendar, Day Detail & Legend
  3. `fees` — Fee Summary (exact integer-paise math), Assignments, Payment History, Receipts, Ledger & Honest Online-Payment Status
  4. `notifications` — In-App Notification Inbox (mark read, mark all read, pagination) + College Announcements/Notices
  5. `more` — Hub for Feedback & Support Tickets, Profile & Account Settings, Public Campus Browser, Sign Out
- **Nested Stack Routes (`src/app/student/`):**
  - `feedback.tsx` — Support Ticket list, Create Feedback/Ticket form, Ticket detail & reply thread
  - `profile.tsx` — Student Profile, Academic Context, Session Security Info, Password Recovery entry point, Logout
  - `receipt/[id].tsx` — Authorized Receipt Detail viewer (loaded strictly from verified `/fees/student/me` records) + native `Share.share` summary export
- **Shared Pure-TS Helpers (`src/lib/student-portal.ts` + `student-portal.test.ts`):**
  - Exact integer-paise currency parsing/formatting (`parseInrToPaise`, `formatPaiseInr`, `computeFeeTotals`) — zero floating-point math for money!
  - Attendance status & slot classification (`classifyDailySession`, `buildMonthCalendar`, `computeMonthlySummary`) enforcing **`attendance_not_given` ≠ `absent`**.
  - Payment status, ledger entry type, and notification category mappers.
  - Safe student route guard helpers & stale-request cancellation helper.
- **Reusable Components (`src/components/student/`):**
  - `StudentPortalGuard` — waits for session restoration, enforces `role === "student"` strictly, redirects expired sessions to `/login-info`, blocks non-students with Access Restricted card.
  - `StudentProfileCard`, `AttendanceSummaryCard`, `AttendanceDayStatus`, `AttendanceCalendar`, `FeeSummaryCard`, `FeeBreakdownCard`, `PaymentHistoryList`, `NotificationCard`, `FirstPaymentFeedbackBanner`, `SupportTicketCard`.
