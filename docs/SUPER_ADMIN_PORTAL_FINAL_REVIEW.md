# DDR Unified Campus Platform — Super Admin Portal Phase 2 Final Code & Security Review

- **Review Date:** 2026-12-29
- **Review Mode:** Strict, independent, **read-only** review (zero source, test, backend, DB, or config files modified)
- **Repository:** `https://github.com/lunacoderj/ddr.git`
- **Branch:** `main`
- **Verified `HEAD`:** `60ac8c35a44d367fa8a3ccd2221c1e60cecbf351`
- **Verified `origin/main`:** `60ac8c35a44d367fa8a3ccd2221c1e60cecbf351`
- **Staged Changes:** None (`0`)
- **Working Tree Scope Verified:** **3** modified existing files + **17** untracked files (15 new Super Admin source/test files + retained `docs/SUPER_ADMIN_PORTAL_IMPLEMENTATION_AUDIT.md` + `docs/SUPER_ADMIN_PORTAL_IMPLEMENTATION_REPORT.md`)
- **Final Recommendation:** **APPROVE FOR COMMIT** *(0 Critical, 0 High; 3 Medium and 8 Low findings documented below — fix M1–M3 before production release or in a quick follow-up commit; physical Android and live backend testing remain pending.)*

---

## 1. Files Reviewed

### Documentation
- `docs/SUPER_ADMIN_PORTAL_IMPLEMENTATION_AUDIT.md` (retained unchanged)
- `docs/SUPER_ADMIN_PORTAL_IMPLEMENTATION_REPORT.md`

### Modified Existing Files (3)
- `apps/mobile/src/app/_layout.tsx`
- `apps/mobile/src/app/portal/[role].tsx`
- `apps/mobile/src/components/floating-tab-bar.tsx`

### New Super Admin Source & Test Files (15)
- `apps/mobile/src/lib/super-admin-portal.ts`
- `apps/mobile/src/lib/super-admin-portal.test.ts`
- `apps/mobile/src/hooks/use-super-admin-api.ts`
- `apps/mobile/src/components/super-admin/super-admin-portal-guard.tsx`
- `apps/mobile/src/app/super-admin/_layout.tsx`
- `apps/mobile/src/app/super-admin/(tabs)/_layout.tsx`
- `apps/mobile/src/app/super-admin/(tabs)/home.tsx`
- `apps/mobile/src/app/super-admin/(tabs)/colleges.tsx`
- `apps/mobile/src/app/super-admin/college/[slug].tsx`
- `apps/mobile/src/app/super-admin/(tabs)/audit.tsx`
- `apps/mobile/src/app/super-admin/audit/[id].tsx`
- `apps/mobile/src/app/super-admin/(tabs)/notifications.tsx`
- `apps/mobile/src/app/super-admin/(tabs)/system.tsx`
- `apps/mobile/src/app/super-admin/(tabs)/more.tsx`
- `apps/mobile/src/app/super-admin/profile.tsx`

### Cross-Checked Backend, Repository & Shared Files
- `apps/api/src/routes/protected.ts`
- `apps/api/src/routes/admin-academics.ts`
- `apps/api/src/routes/admin-administration.ts`
- `apps/api/src/routes/admin-audit.ts`
- `apps/api/src/routes/admin-credentials.ts`
- `apps/api/src/routes/admin-students.ts`
- `apps/api/src/routes/admin-faculty.ts`
- `apps/api/src/routes/attendance-workflow.ts`
- `apps/api/src/routes/dynamic-academics.ts`
- `apps/api/src/routes/notifications.ts`
- `packages/db/src/repositories/admin-repository.ts`
- `packages/db/src/repositories/student-repository.ts`
- `packages/db/src/repositories/attendance-workflow-repository.ts`
- `packages/db/src/repositories/administration-repository.ts`
- `packages/db/src/repositories/dynamic-academic-repository.ts`
- `apps/mobile/src/screens/login-info-screen.tsx`

---

## 2. Security Verification Matrix

| Check | Status | Evidence |
| --- | --- | --- |
| Exact `super_admin` role enforcement | **PASS** | `evaluateSuperAdminAccess` (`super-admin-portal.ts:86-119`) + backend `requireRoles("super_admin")` on all admin routers (`protected.ts:207`, `admin-academics.ts:73`, `admin-administration.ts:72`, `admin-credentials.ts:62`, `admin-students.ts:51`, `dynamic-academics.ts:146`); `super_admin` + `principal` on `admin-audit.ts:43` and `attendance-workflow.ts:106`. |
| Active-account check | **PASS** | `super-admin-portal.ts:109-114` rejects any `accountStatus !== "active"`; `portal/[role].tsx:124` checks `user.accountStatus === "active"`. |
| Live `GET /api/v1/auth/me` verification | **PASS** | `super-admin-portal-guard.tsx:50-103` calls `client.authMe()` on mount, `userId` change, and manual retry. |
| Fail-closed offline / error behavior | **PASS** | `super-admin-portal-guard.tsx:85-97` clears `liveUser`, `isLiveVerified`, and `verifiedAtIso` on any error and blocks children. |
| Deep-link & session-restoration protection | **PASS** | `apps/mobile/src/app/super-admin/_layout.tsx:9` wraps all nested routes in `SuperAdminPortalGuard`; `sessionStatus === "expired"` redirects to `/login-info` (`super-admin-portal-guard.tsx:105-109`). |
| Cached role flags cannot bypass auth | **PASS** | `use-super-admin-api.ts:93-99` re-evaluates `evaluateSuperAdminAccess(verification.liveUser, verification.isLiveVerified)` before every authenticated API call. |
| Super Admin exempt from Accountant workstation lock | **PASS** | Neither `SuperAdminPortalGuard` nor `evaluateSuperAdminAccess` checks `workstationVerified`; backend `protected.ts:179-181` exempts oversight roles. |
| Legacy `POST /api/v1/admin/users/:userId/sessions/revoke` not called | **PASS** | Confirmed via `rg`: appears only in explanatory copy (`super-admin-portal.ts:411`). |
| No `/api/v1/admin/fees/*` or `/api/v1/meta/adapters` calls | **PASS** | Confirmed via `rg`: `/api/v1/meta/adapters` appears only in explanatory banner text (`system.tsx:125`); zero `/api/v1/admin/fees/*` or `adminGetFeeOverview` calls. |
| Zero `console.*`, secrets, `TODO`/`FIXME`, or mocks | **PASS** | Confirmed via `rg` across all new Super Admin source files. |
| Audit immutability & redaction | **PASS** | Zero POST/PUT/PATCH/DELETE actions in mobile or `admin-audit.ts`; `administration-repository.ts:1813-1814,1904` redacts server-side and `audit/[id].tsx:20` applies defense-in-depth `redactSensitiveValue`. |
| Strictly 3 colleges + DDR Hospital note | **PASS** | `filterApprovedColleges` (`super-admin-portal.ts:170-182`) and `SUPER_ADMIN_COLLEGES` (`super-admin-portal.ts:31-61`) restrict to `nursing`, `paramedical`, `physiotherapy`; DDR Hospital noted under Physiotherapy only. |
| College-specific course filtering | **PASS** | `college/[slug].tsx:129` passes `collegeId: matchedCollegeId`; backend `dynamic-academics.ts:409,415` validates UUID and `dynamic-academic-repository.ts:892` applies `WHERE cr.college_id = ${collegeId}::uuid`. |

---

## 3. Findings (Classified by Severity)

### Critical
*None.*

### High
*None.*

### Medium

#### M1 — `resolvePublicDisplayImageUrl` permits absolute `/api/v1/admin/...` and cleartext `http://` URLs
- **Location:** `apps/mobile/src/lib/super-admin-portal.ts:189-203`
- **Impact:** Relative `/api/v1/admin/...` paths, raw R2 keys, and unsafe schemes (`data:`, `javascript:`, `file:`) are properly blocked, **but** lines 195–197 return any string starting with `https://` or `http://` verbatim without inspecting the pathname. An absolute URL pointing to a private `/api/v1/admin/` endpoint (e.g., `https://api.example.com/api/v1/admin/academic-content/media/...`) would bypass the path check and fail unauthenticated or expose a private path to `<Image>`. Allowing cleartext `http://` also conflicts with default Android 9+ network security posture in production builds.
- **Recommended Correction:** Parse absolute URLs with `new URL(trimmed)`. Reject any URL whose `pathname` starts with `/api/v1/admin/` (or requires auth). Require `https:` outside local dev hosts (`localhost` / `127.0.0.1` / `10.0.2.2`).

#### M2 — Student count semantic mismatch on Home Dashboard
- **Location:** `apps/mobile/src/app/super-admin/(tabs)/home.tsx:258-268` vs `packages/db/src/repositories/admin-repository.ts:45-50` and `packages/db/src/repositories/student-repository.ts:329-334`
- **Impact:** `getDashboardSummary().people.students` counts **active** students only (`sp.status = 'active' AND (sp.user_id IS NULL OR up.account_status = 'active')`), whereas `adminStudentSummary()` counts **all** `student_profiles` rows (`total`), with `active` not joining `user_profiles.account_status` and `inactive = total - active`. Displaying `dashboard.people.students` under the heading `"Students"` with sublabel `${studentSummary.active} active · ${studentSummary.inactive} inactive` produces mismatched totals whenever inactive student profiles exist (e.g., headline `10`, sublabel `10 active · 4 inactive`).
- **Recommended Correction:** Either label the headline `"Active Students"` when sourced from `dashboard.people.students`, or display `studentSummary.total` as `"Total Students"` when `studentSummary` is fulfilled (with an explicit note if the two definitions differ).

#### M3 — `.toFixed(1)` rounds up floored basis-point fee percentages on Home
- **Location:** `apps/mobile/src/app/super-admin/(tabs)/home.tsx:419`
- **Impact:** `parseSuperAdminCollegeFeeOverview` (`super-admin-portal.ts:253-256`) intentionally floors `collectionPct` to two decimal places (`59.99`) so an incomplete balance is never rounded up (matching `principal-portal.ts` and `accountant-portal.ts`). Formatting it with `.toFixed(1)%` rounds `59.99` up to `60.0%` (and `99.99` up to `100.0%`), violating that invariant and disagreeing with `accountant/(tabs)/home.tsx:243` (`.toFixed(2)%`).
- **Recommended Correction:** Change `.toFixed(1)%` to `.toFixed(2)%` on line 419 of `home.tsx`.

### Low

#### L1 — Partial-failure warning banners omit which endpoints failed
- **Locations:** `apps/mobile/src/app/super-admin/(tabs)/home.tsx:228-232`, `apps/mobile/src/app/super-admin/(tabs)/colleges.tsx:144-148`, `apps/mobile/src/app/super-admin/(tabs)/system.tsx:130-134`
- **Impact:** Detailed messages are collected into `warnings` (`"${label}: ${info.message}"`), yet the UI displays only the count (`(${warnings.length})`) without naming the failed metric(s) or error reason.
- **Recommended Correction:** Render a compact list of `warnings` (or `warnings.join(" · ")`) like `college/[slug].tsx:265`.

#### L2 — College Detail shows `"Unpublished"` when both college requests fail
- **Location:** `apps/mobile/src/app/super-admin/college/[slug].tsx:286-293`
- **Impact:** If both `dynCollege` and `acadCollege` are `null` (e.g., partial failure), the status pill evaluates `acadCollege?.isPublished ? "Published" : "Unpublished"` and displays `"Unpublished"` instead of `"Status unavailable"` (unlike `colleges.tsx:227`).
- **Recommended Correction:** Check `dynCollege?.status ?? (acadCollege ? (acadCollege.isPublished ? "Published" : "Unpublished") : "Status unavailable")`.

#### L3 — One-frame `"Verification Unavailable"` flash on account switch
- **Location:** `apps/mobile/src/components/super-admin/super-admin-portal-guard.tsx:111-123, 161, 218`
- **Impact:** If `userId` changes from User A to User B after A was verified (`verifying === false`), `matchesActiveUser` becomes `false` while `verifying` is still `false` for one render before `useEffect` invokes `reverifyNow()`. Fails closed (no bypass), minor visual flicker.
- **Recommended Correction:** Include `!matchesActiveUser` transition handling (`userId && !verificationError && !matchesActiveUser`) in the loading branch or track `verifiedUserId`.

#### L4 — Guard offers `"Open <Role> Portal"` for inactive non-`super_admin` accounts
- **Location:** `apps/mobile/src/components/super-admin/super-admin-portal-guard.tsx:285-290`
- **Impact:** Condition checks `liveUser && !liveUser.roles.includes("super_admin")` without verifying `liveUser.accountStatus === "active"`. An inactive Student/Accountant/Principal sees a button pointing to their portal (where that portal's guard would block them).
- **Recommended Correction:** Add `&& liveUser.accountStatus === "active"` to line 285.

#### L5 — `Audit` screen `loadOverview` swallows errors & focus effect leaves list stale
- **Location:** `apps/mobile/src/app/super-admin/(tabs)/audit.tsx:91-98, 179-187`
- **Impact:** `loadOverview` lacks a `seqRef` guard, ignores `401`/`403` without calling `reverifyNow()`, and swallows errors silently. Returning to the Audit tab refreshes overview KPIs without refreshing the list items below.
- **Recommended Correction:** Add `seqRef` and `401`/`403` handling to `loadOverview`, and optionally refresh `loadList(1, false)` on focus (or rely clearly on pull-to-refresh).

#### L6 — Notifications `"Mark All Read"` button omits `Boolean(busyId)` from `disabled`
- **Location:** `apps/mobile/src/app/super-admin/(tabs)/notifications.tsx:205-214`
- **Impact:** While an individual `markNotificationRead` request is in flight, `"Mark All Read"` stays tappable. State cannot be corrupted (clamped with `Math.max(0, prev - 1)` and idempotent helper), but disabling both prevents overlapping mutation calls.
- **Recommended Correction:** Change line 211 to `disabled={markingAll || Boolean(busyId)}`.

#### L7 — `"Password Recovery & Auth Info"` routes signed-in Super Admin to `/login-info` portal shortcut
- **Location:** `apps/mobile/src/app/super-admin/profile.tsx:157-163` and `apps/mobile/src/screens/login-info-screen.tsx:453-457`
- **Impact:** While authenticated, `/login-info` shows only `"Open Super Admin Portal"` / `"Sign Out"`, not the password reset form.
- **Recommended Correction:** Clarify the button label (e.g., `"Auth Info (Sign Out to Reset Password)"`) or document that password reset requires signing out first.

#### L8 — Minor polish & labeling observations
- `apps/mobile/src/app/super-admin/audit/[id].tsx:51` — does not pre-validate UUID format before requesting `/api/v1/admin/audit/events/:id` (backend validates via `UUID_RE` at `admin-audit.ts:84`).
- `apps/mobile/src/app/super-admin/(tabs)/home.tsx:127-131` — silently drops `401`/`403` from `listMyNotifications` unread count request without calling `reverifyNow()`.
- `apps/mobile/src/app/super-admin/(tabs)/home.tsx:348-381` — `getPrincipalAttendanceOverview()` is called without a `date` filter, so `attendance-workflow-repository.ts:767-795` returns counts across all stored sessions, not today-only; add `"All stored sessions"` label to avoid ambiguity.
- `apps/mobile/src/app/super-admin/profile.tsx:68-72` — sets `"Live session verification requested from backend."` after `await reverifyNow()` has already completed.

---

## 4. Independently Reproduced Verification Results

- `pnpm --filter @ddr/contracts typecheck` — **PASS** (exit 0)
- `pnpm --filter @ddr/api-client typecheck` — **PASS** (exit 0)
- `pnpm --filter @ddr/mobile typecheck` — **PASS** (exit 0)
- `pnpm --filter @ddr/mobile test` — **PASS** (`70/70` tests, `21` suites, `0` failed)
- `node --experimental-strip-types --test src/attendance-role-architecture.test.ts` (from `apps/api`) — **PASS** (`2/2` tests, `0` failed)
- `git diff --check` — **PASS** (exit 0, no whitespace/conflict errors)
- Security `rg` scan (`sessions/revoke`, `/api/v1/admin/fees/`, `adminGetFeeOverview`, `console.*`, `meta/adapters`, `TODO`, `FIXME`, `mock`) — **PASS** (only the two explanatory UI strings confirming intentional exclusions)

---

## 5. Outstanding Physical-Device & Live Backend Verification

Not performed in this remote environment (do **not** claim production readiness until verified):
1. Physical Android device testing (including 6-tab `FloatingTabBar` fit/legibility at 360px width, font scaling, safe-area clearance, pull-to-refresh, light/dark theme contrast, Android hardware back navigation, and deep links).
2. Live backend end-to-end testing with a real `super_admin` session, real college images (public vs private R2 paths), real audit events containing redacted keys, and real network disconnect/reconnect cycles.

---

## 6. Final Recommendation

**APPROVE FOR COMMIT**

- **0 Critical** and **0 High** security or authorization defects found.
- All security boundaries (live `GET /api/v1/auth/me`, fail-closed guard, backend-authoritative RBAC, read-only oversight scope, zero legacy session-revocation or restricted endpoint calls) are verified directly against source code.
- **Recommended follow-up (non-blocking for Phase 2 oversight commit, recommended before production release):** Address **M1** (strict URL origin/path check in `resolvePublicDisplayImageUrl`), **M2** (align student count label with SQL definition), and **M3** (use `.toFixed(2)%` for floored basis-point fee percentages), plus the Low polish items as desired.

---

## 7. Medium Finding Corrections Addendum (2026-12-29)

All three medium-severity findings (**M1**, **M2**, **M3**) have been resolved without altering backend code, DB schemas, migrations, external services, or any of the eight low-severity findings (**L1–L8** remain intentionally untouched for this task).

### Resolutions Applied

- **M1 — RESOLVED (`apps/mobile/src/lib/super-admin-portal.ts`):**
  - Hardened `resolvePublicDisplayImageUrl()` using `new URL(...)` and `hasUnsafePathSegment()`.
  - Accepts only valid `https://` absolute URLs whose decoded pathname does not target `/api/v1/admin` and contains no `.`, `..`, `\`, or `\0` segments or embedded credentials.
  - Accepts safe relative `/api/v1/public/academic/media/...` paths only when `apiBaseUrl` is a valid `https://` origin without credentials, and re-validates the resolved URL stays on that origin and prefix.
  - Rejects `http://` URLs (and `http://` `apiBaseUrl`), relative or absolute `/api/v1/admin` paths (including percent-encoded and traversal variants), malformed URLs, protocol-relative `//` URLs, raw R2 keys, `data:`, `javascript:`, and `file:` schemes.
  - No custom storage domain allowlist was invented.
- **M2 — RESOLVED (`apps/mobile/src/lib/super-admin-portal.ts`, `apps/mobile/src/app/super-admin/(tabs)/home.tsx`):**
  - Added pure helper `buildStudentCountCards(dashboardActiveStudents, studentSummary)` so both backend populations are displayed separately with honest labels and `"—"` fallbacks:
    - **`Active Student Accounts`** → `dashboard?.people.students` (`"Active profile & login status"` or `"Dashboard summary unavailable"`).
    - **`Student Profiles (All)`** → `studentSummary?.total` (`"${active} active · ${inactive} inactive profiles"` or `"Profile summary unavailable"`).
  - Backend queries unchanged; zero counts fabricated.
- **M3 — RESOLVED (`apps/mobile/src/lib/super-admin-portal.ts`, `apps/mobile/src/app/super-admin/(tabs)/home.tsx`):**
  - Added pure helper `formatCollectionPct(pct)` returning `"Unavailable"` for `null`/`undefined`/non-finite values and `${pct.toFixed(2)}%` otherwise.
  - Replaced `.toFixed(1)%` on `home.tsx:419` with `formatCollectionPct(fee.collectionPct)` so floored basis-point values (`59.99` → `"59.99%"`, `60` → `"60.00%"`) are never rounded upward, matching `accountant-portal.ts` and `principal-portal.ts`.

### Files Modified in This Correction Pass
- `apps/mobile/src/lib/super-admin-portal.ts`
- `apps/mobile/src/app/super-admin/(tabs)/home.tsx`
- `apps/mobile/src/lib/super-admin-portal.test.ts`
- `docs/SUPER_ADMIN_PORTAL_FINAL_REVIEW.md`

### Tests Added & Regression Results
- **M1 test (`super-admin-portal.test.ts`):** Valid HTTPS CDN URL, relative `/api/v1/public/academic/media/...` with HTTPS base, rejection of `null` / `http://` / malformed base, rejection of `http://` absolute URLs, rejection of relative/absolute/encoded/traversal `/api/v1/admin` URLs, credentials, `//`, malformed URLs, raw R2 keys, and unsafe schemes.
- **M2 test (`super-admin-portal.test.ts`):** Distinct `Active Student Accounts` vs `Student Profiles (All)` cards when populations differ, plus independent partial-failure missing-data behavior (`"—"` vs real `0`).
- **M3 test (`super-admin-portal.test.ts`):** `59.99` → `"59.99%"`, `60` → `"60.00%"`, `0` → `"0.00%"`, zero denominator / `undefined` / `NaN` → `"Unavailable"`, overpayment (`"150.00%"` + `hasDataAnomaly`), and negative aggregate (`hasNegativeValue` + `"Unavailable"`).
- **Commands executed after final edit:**
  - `pnpm --filter @ddr/contracts typecheck` — **PASS**
  - `pnpm --filter @ddr/api-client typecheck` — **PASS**
  - `pnpm --filter @ddr/mobile typecheck` — **PASS**
  - `pnpm --filter @ddr/mobile test` — **PASS** (`71/71` tests, `21` suites, `0` failed)
  - `node --experimental-strip-types --test src/attendance-role-architecture.test.ts` (`apps/api`) — **PASS** (`2/2` tests, `0` failed)
  - `git diff --check` — **PASS**

### Remaining Open Items
- **Critical:** 0
- **High:** 0
- **Medium:** 0 (M1, M2, M3 resolved)
- **Low:** 8 (**L1–L8** intentionally deferred / unchanged)
- **Verification Pending:** Physical Android device testing and live backend end-to-end verification remain pending.

