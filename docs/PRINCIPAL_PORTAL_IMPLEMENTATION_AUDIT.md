# DDR Unified Campus Platform — Principal Portal Implementation Audit

**Date:** 2026-12-29
**Repository:** `https://github.com/lunacoderj/ddr.git`
**Branch:** `main`
**Starting Commit:** `57952c36a8332f38952070bcb992991e765ddcb4` (`57952c3`)
**Scope:** Existing system audit (Phase 1) and UI/API architecture plan (Phase 2) for the Principal Portal inside `apps/mobile`.

---

## 1. Organizational Scope & Security Boundaries

- **Three constituent colleges (verified):**
  1. DDR School of Nursing (`nursing`, accent `#0F766E`)
  2. DDR Para Medical College (`paramedical`, accent `#6D28D9`)
  3. DDR Institute of Physiotherapy (`physiotherapy`, accent `#1D4ED8`)
  - *DDR Hospital* is associated with DDR Institute of Physiotherapy and is **not** a fourth college.
- **Exact login roles:** `super_admin`, `principal`, `accountant`, `attendant`, `student`. Faculty members are non-login academic profiles only.
- **Principal scope:** Exactly one active group-wide Principal overseeing all three colleges. **No** `super_admin` permissions (cannot modify/deactivate/revoke Super Admin, cannot mutate fee structures/fine policies/academic configuration/students/faculty).
- **Authoritative backend enforcement:** Frontend `PrincipalPortalGuard` is UX only. All authorization runs server-side via `createRequireAuth` + `requireRoles("principal", "super_admin")`.

---

## 2. Feature-to-API Matrix (Verified Against Repository Source)

| Feature | Existing API (Verified) | API Client Wrapper | Existing Mobile UI | Missing Backend Capability | Action |
|---|---|---|---|---|---|
| **Dashboard (Home)** | `GET /api/v1/attendance/workflow/overview`, `GET /api/v1/attendance/principal/summary`, `GET /api/v1/fees/college/:slug/overview`, `GET /api/v1/notifications/me`, `GET /api/v1/admin/audit/events` | `getPrincipalAttendanceOverview`, `listMyNotifications`, `adminListAuditEvents` exist; **`getPrincipalAttendanceSummary` & `getCollegeFeeOverview` missing wrappers** | Minimal shell only (`portal/[role].tsx`) | Total enrolled student headcount & overdue fee totals are **not** exposed to `principal` (`/api/v1/admin/students/summary` is `super_admin`-only). | Add typed read-only wrappers for the two live endpoints; show honest unavailable notes for enrollment headcount & overdue totals. |
| **College Overview** | `GET /api/v1/public/academic/colleges/:slug`, `GET /api/v1/public/academic/courses?collegeSlug=`, `GET /api/v1/public/faculty?collegeSlug=`, `GET /api/v1/attendance/principal/summary?collegeSlug=`, `GET /api/v1/attendance/workflow/overview?collegeSlug=`, `GET /api/v1/fees/college/:slug/overview` | Public helpers & workflow wrappers exist; add `getPrincipalAttendanceSummary` & `getCollegeFeeOverview` | None | Departments, academic years, semesters, classes, sections, and course/class student distribution (`/api/v1/admin/academic/*`, `/api/v1/admin/students`) are `super_admin`-only (403). | Build full College Overview screen combining real published courses/faculty + live attendance/fee summaries, with honest notes for admin-only breakdowns. |
| **Attendance Monitoring** | `GET /api/v1/attendance/workflow/overview?collegeSlug=&date=&status=`, `GET /api/v1/attendance/principal/summary?collegeSlug=&courseId=&academicYearId=&sectionId=&subjectId=` | `getPrincipalAttendanceOverview` exists; add `getPrincipalAttendanceSummary` | None | No single-session student roster endpoint for `principal` (`/attendant/sections/:id/roster` is `attendant`-only). `AttendanceSessionDetail` omits attendant display name. `summary` returns aggregate section-level student records across sessions. | Build Attendance tab (date, college, status, slot filters, summary separating unmarked/not-given from absent) + session/section detail screen showing aggregate student rows from `principal/summary` and noting per-slot roster limitation. |
| **Attendance Rules** | `GET /api/v1/attendance/workflow/rules`, `PUT /api/v1/attendance/workflow/rules`, `GET /api/v1/attendance/workflow/rules/history`, plus read-only `GET /api/v1/admin/attendance/{overview,policies,history}` | All exist in `@ddr/api-client` | None | Threshold policies (`/admin/attendance/policies`) are read-only for `principal` (`super_admin`-only writes). | Build full Attendance Rules screen supporting 1/2/3-college independent updates across `flexible`, `fixed_deadlines` (12:00/16:00), and `custom_deadlines` with confirmation dialog + history log + read-only policy view. |
| **Correction Requests** | `GET /api/v1/attendance/workflow/correction-requests?collegeSlug=&status=`, `POST /api/v1/attendance/workflow/correction-requests/:requestId/decide` | All exist in `@ddr/api-client` | None | No dedicated endpoint returns pre-decision per-student snapshot for a single correction request; section aggregate rows come from `principal/summary` when available. | Build Correction Requests list (Pending / Approved / Rejected / Completed tabs + college filter) + detail screen with Approve/Reject confirmation, decision reason input, self-approval/single-use policy note, and full state refresh. |
| **Finance Overview** | `GET /api/v1/fees/college/:slug/overview`, `GET /api/v1/admin/fees/configuration`, `GET /api/v1/payment-feedback/admin/summary` | `adminGetFeeOverview`, `adminPaymentFeedbackSummary` exist; add `getCollegeFeeOverview` | None | No Principal endpoint exists for individual student payment history, student fee assignment lists, installment schedules, or overdue fee totals. | Build Finance tab using exact integer-paise INR math (`totalAssignedNet`, `totalCapturedPayments`, derived uncollected balance) for all 3 colleges + college drill-down + honest note on unavailable payment-level/overdue APIs. |
| **Fee Rules** | Read-only: `GET /api/v1/admin/fees/{configuration,structures,structures/:id,policies,history}` | All exist in `@ddr/api-client` | None | All write routes under `/api/v1/admin/fees/*` are strictly `super_admin`-only (`403` for `principal`). No fee-due notification publish endpoint exists. | Build read-only Fee Structures & Fine Policies screen (with structure detail components/installments + audit history) and explicitly explain that edits and fee-due reminders require Super Admin / missing backend endpoint. |
| **Notices & Circulars** | `GET /api/v1/public/notices?collegeSlug=&search=&page=&limit=` (published only) | `publicApi.fetchNotices` & `client.publicNotices` exist | Public read-only screen exists | **No** write endpoint exists (`POST`/`PATCH`/`DELETE /notices`), no draft storage, no audience targeting API. | Build Notices tab displaying published notices with college/search filters + honest notice that creating/saving drafts/publishing notices is awaiting backend write APIs. Do **not** fake local persistence. |
| **Holidays** | **None** | None | None | No `holidays` table or endpoint exists in `apps/api` or `packages/db`. | Document gap honestly in UI and report; do **not** create local-only holiday records. |
| **Notifications** | `GET /api/v1/notifications/me?page=&limit=`, `POST /api/v1/notifications/:id/read`, `POST /api/v1/notifications/read-all` | All exist in `@ddr/api-client` | Pattern in Student & Attendant portals | OS push notifications (FCM/APNs) are not configured; in-app inbox only. | Build Principal Notification Center with pagination, unread filter, mark-read, mark-all-read, and deep links to Correction Requests / Rules. |
| **Audit Activity** | `GET /api/v1/admin/audit/{overview,events,events/:id,admin-actions,status-history}` | All exist in `@ddr/api-client` | None | Redacted payloads only; IP/UA stripped server-side for `principal`. Strictly read-only. | Reuse for Recent Activity on Home dashboard + optional Audit Activity view. |
| **Profile & Security** | `GET /api/v1/auth/me`, `POST /api/v1/auth/v2/password-reset/request`, `POST /api/v1/auth/logout` | All exist in `@ddr/api-client` & `useAuth` | Pattern in Attendant/Student portals | No profile self-edit endpoint (controlled by Super Admin). | Build Profile & Security screen with authenticated user info, session verification, password recovery entry (`/login-info`), support info, app version, and sign-out. |
| **Support Tickets** | `/api/v1/feedback/*` explicitly denies `principal` (`403`) | N/A | N/A | Principal support ticket access is intentionally blocked by backend RBAC. | Show read-only institutional support contact guidance under Help & Support (no fake ticket inbox). |

---

## 3. UI & Navigation Architecture (Phase 2)

### Expo Router Structure (`apps/mobile/src/app/principal/`)
- `principal/_layout.tsx` — wraps stack inside `PrincipalPortalGuard`.
- `principal/(tabs)/_layout.tsx` — 5-tab `FloatingTabBar`:
  1. `home` — Home (Executive 3-College Dashboard)
  2. `attendance` — Attendance (Monitoring, filters, Morning/Afternoon split)
  3. `finance` — Finance (3-College INR Fee Overview, integer-paise math)
  4. `notices` — Notices (Published Notices & Circulars + gap notice for authoring)
  5. `more` — More (College Overview, Correction Requests, Attendance Rules, Fee Rules, Notifications, Profile & Security, Help & Support, Public Campus, Sign Out)
- Nested screens:
  - `principal/college/[slug].tsx` — College Overview (switchable between the 3 colleges)
  - `principal/attendance/[sessionId].tsx` — Attendance Session Detail (read-only monitoring + aggregate section student stats + link to correction request)
  - `principal/attendance-rules.tsx` — Attendance Rules Management (3 modes, 1/2/3-college multi-select, confirmation dialog, unsaved-change back guard, rule history, read-only threshold policies)
  - `principal/corrections/index.tsx` — Correction Requests list (Pending / Approved / Rejected / Completed + college filter)
  - `principal/corrections/[requestId].tsx` — Correction Request detail (Approve / Reject with decision reason + confirmation + policy guard)
  - `principal/finance/[slug].tsx` — College Finance Detail (exact integer-paise summary + college fee structures & fine policies)
  - `principal/fee-rules.tsx` — Read-only Fee Structures, Components, Installment Templates, Fine Policies & Config Audit History
  - `principal/notifications.tsx` — In-app Notification Center (pagination, unread filter, mark read, mark all read)
  - `principal/profile.tsx` — Profile & Security (role, status, session verification, password recovery link, app version, sign out)

### Reused Components & Minimal Additions
- **Reused as-is:** `ScreenContainer`, `CurvedHero`, `SoftThemeToggle`, `SoftIconWell`, `AppCard`, `AppButton` (add optional `destructive` variant), `EmptyState`, `FadeInView`, `InfoRow`, `CollegeBadge`, `StatusPill`, `LoadingSkeleton`, `StatusBanner`, `FloatingTabBar` (add `finance` icon mapping).
- **Reused helpers:** `parseInrToPaise`, `formatPaiseInr`, `formatInrString`, `formatAttendancePct`, `formatDisplayDate`, `formatDisplayDateTime`, `getNotificationCategoryMeta` from `src/lib/student-portal.ts`; `getCurrentIstDate`, `shiftIsoDate`, `isValidIsoDate`, `getEffectiveSlotDeadlineTime`, `getSessionStatusMeta`, `getCorrectionStatusMeta` from `src/lib/attendant-portal.ts`.
- **New Principal-scoped modules:**
  - `src/lib/principal-portal.ts` (pure TS helpers, testable under Node strip-types)
  - `src/lib/principal-portal.test.ts` (unit tests)
  - `src/hooks/use-principal-api.ts` (authenticated request wrapper using `executeWithAuthRetry`)
  - `src/components/principal/principal-portal-guard.tsx`
  - `src/components/principal/college-selector.tsx` (All Colleges / Nursing / Paramedical / Physiotherapy segmented selector)
  - `src/components/principal/stat-card.tsx` (tabular-nums KPI card)
  - `src/components/principal/attendance-progress-bar.tsx` (accessible visual summary bar with text labels, never color-only)

### Additive Shared Contract / API Client Changes (Zero Backend Behavior Changes)
- `packages/contracts/src/auth.ts`: add `PrincipalAttendanceSummary` and `CollegeFeeOverview` interfaces matching existing `rbac-repository.ts` return types verbatim.
- `packages/api-client/src/index.ts`: add `getPrincipalAttendanceSummary(params?)` (`GET /api/v1/attendance/principal/summary`) and `getCollegeFeeOverview(collegeSlug)` (`GET /api/v1/fees/college/:collegeSlug/overview`).
- `apps/mobile/src/app/_layout.tsx`: register `<Stack.Screen name="principal" />`.
- `apps/mobile/src/app/portal/[role].tsx`: redirect active `principal` to `/principal/home`.

---

## 4. Non-Goals & Preserved Boundaries
- **No** database migrations or remote SQL changes.
- **No** invented endpoints, local-only holidays, local-only notice drafts, mock student counts, mock payments, or fake receipts.
- **No** modification of backend authorization or RBAC behavior.
- **No** commit or push without explicit user approval.
