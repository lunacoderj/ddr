# DDR Accountant Portal — Final Code & Security Review

- **Date:** 2026-12-29
- **Repository:** `https://github.com/lunacoderj/ddr.git`
- **Branch:** `main`
- **Verified `HEAD` & `origin/main`:** `ddfdb07aba86db3cefffa31ab5a26bc56152c549` (`ddfdb07`)
- **Working Tree Reviewed:** **19 implementation/doc files** (**3 modified**, **16 untracked**, **0 staged**), plus this review report (**20 total** untracked/modified files).
- **Review Mode:** Strict read-only independent code & security review. Zero source files modified, zero staging/commits/pushes, zero deployments, zero SQL/migrations, zero external service changes.

---

## 1. Files Reviewed (All 19 Changed Files)

### Modified Existing Files (3)
1. `apps/mobile/src/app/_layout.tsx` (lines 55–60) — added `<Stack.Screen name="accountant" options={{ title: "Accountant Portal" }} />`.
2. `apps/mobile/src/app/portal/[role].tsx` (lines 105–119) — added early `return;` after `principal` branch and active `accountant` redirect to `/accountant/home`.
3. `apps/mobile/src/components/floating-tab-bar.tsx` (line 45) — added `security: { active: "verified-user", inactive: "verified-user" }`.

### Untracked Implementation, Test & Report Files (16)
4. `apps/mobile/src/lib/accountant-portal.ts`
5. `apps/mobile/src/lib/accountant-portal.test.ts`
6. `apps/mobile/src/hooks/use-accountant-api.ts`
7. `apps/mobile/src/components/accountant/accountant-portal-guard.tsx`
8. `apps/mobile/src/components/accountant/change-password-card.tsx`
9. `apps/mobile/src/components/accountant/device-security-details.tsx`
10. `apps/mobile/src/app/accountant/_layout.tsx`
11. `apps/mobile/src/app/accountant/(tabs)/_layout.tsx`
12. `apps/mobile/src/app/accountant/(tabs)/home.tsx`
13. `apps/mobile/src/app/accountant/(tabs)/notifications.tsx`
14. `apps/mobile/src/app/accountant/(tabs)/security.tsx`
15. `apps/mobile/src/app/accountant/(tabs)/more.tsx`
16. `apps/mobile/src/app/accountant/fee-rules.tsx`
17. `apps/mobile/src/app/accountant/profile.tsx`
18. `docs/ACCOUNTANT_PORTAL_IMPLEMENTATION_AUDIT.md`
19. `docs/ACCOUNTANT_PORTAL_IMPLEMENTATION_REPORT.md`

---

## 2. Severity Summary

- **Critical:** **0**
- **High:** **0**
- **Medium:** **3** (defense-in-depth state hygiene, async closure race, test coverage gap — none are Critical/High blockers)
- **Low:** **5** (minor polish & pre-existing backend observations unchanged in Phase 2)

---

## 3. Detailed Findings

### Medium Findings

| ID | File & Lines | Finding | Recommended Follow-Up |
|---|---|---|---|
| **M-1** | `apps/mobile/src/components/accountant/accountant-portal-guard.tsx:113-123, 160` | If `userId` changes directly from one non-null account to another without passing through `userId === null` or unmounting `AccountantPortalGuard`, `liveUser`, `isLiveVerified`, and `verifiedAtIso` are not cleared synchronously before `reverifyNow()` completes, and line 160 checks `!isLiveVerified` rather than `liveUser?.userId !== userId`. Normal logout clears `userId` to `null` first (lines 115–120), and backend `executeWithAuthRetry` still sends the active session's token, so backend RBAC prevents cross-user data leaks — making this a client-side defense-in-depth finding rather than a High/Critical bypass. | Clear `liveUser`/`isLiveVerified`/`verifiedAtIso` synchronously when `userId` changes and gate line 160 on `liveUser?.userId !== userId`. |
| **M-2** | `apps/mobile/src/app/accountant/(tabs)/notifications.tsx:78-95` | `handleMarkRead()` computes `applyNotificationMarkRead(items, unreadCount, id, nowIso)` using the render closure's `items` and `unreadCount` after `await runAccountantRequest(...)` resolves. If pull-to-refresh or `loadInbox(page + 1, true)` completes while the mark-read request is in flight, `setItems(next.items)` could overwrite the newer list snapshot. (`busyId` prevents concurrent duplicate mark-read clicks.) | Track a mutation/refresh sequence or re-read current state safely via functional updater / refresh inbox after mark-read. |
| **M-3** | `apps/mobile/src/lib/accountant-portal.test.ts` (all 9 tests) | Unit tests meaningfully verify pure domain helpers (live-flag rejection, 5-role guard, dual `workstationVerified`, `mustChangePassword`, college mismatch rejection, exact paise math, overpayment/negative anomalies, pagination dedup, mark-read/mark-all-read, password validation & post-change sign-out, metadata). However, there are **no** component/integration tests mounting `AccountantPortalGuard`, `AccountantHomeScreen`, or `AccountantNotificationsScreen`, and `extractAccountantError()` / `runAccountantRequest()` option gates (`apps/mobile/src/hooks/use-accountant-api.ts:35-120`) are untested. | Add integration/component tests in a future mobile test-harness pass once component testing is set up in `@ddr/mobile`. |

### Low Findings

| ID | File & Lines | Finding |
|---|---|---|
| **L-1** | `apps/mobile/src/app/accountant/profile.tsx:74-78` | `handleVerify()` unconditionally sets `statusNote` to `"Live session and workstation verification requested from server."` after `await reverifyNow()`. If verification fails, the guard swaps the view away; on success, phrasing it as `"Session re-verified."` would be clearer. |
| **L-2** | `apps/mobile/src/app/accountant/(tabs)/home.tsx:88-90` | If `listMyNotifications` rejects with `403` while `getCollegeFeeOverview` succeeds, `unreadCount` stays stale/`null` without triggering `reverifyNow()`. |
| **L-3** | `apps/mobile/src/lib/accountant-portal.ts:75-87` | `getAccountantAssignedCollege()` picks `candidates[0]` without flagging an unexpected multi-college array (`candidates.length > 1`). Backend enforces a single assigned college per accountant. |
| **L-4** | `apps/mobile/src/lib/accountant-portal.ts:206-215` | `decimalRe` allows more than 2 decimal places (subsequently truncated by `parseInrToPaise`). Safe for PostgreSQL `NUMERIC(14,2)`, minor tightening candidate (`(?:\.\d{1,2})?`). |
| **L-5** | Pre-existing backend (unchanged in Phase 2) | (a) `/api/v1/admin/fees/*` does not check `user.workstationVerified` (mitigated on mobile by never calling them); (b) `POST /api/v1/auth/refresh` does not re-join `accountant_workstations.status = 'active'`; (c) initial `registerAccountantDeviceKey` activates immediately without proof-of-possession signature; (d) no `GET` workstation self-status endpoint; (e) native Android Keystore ECDSA P-256 signing is outside Phase 2 / Expo Go. |

---

## 4. Verification Against Review Requirements

1. **Role Authorization — PASS:**
   - `AccountantPortalGuard` (`apps/mobile/src/components/accountant/accountant-portal-guard.tsx`) wraps the entire `<Stack>` in `apps/mobile/src/app/accountant/_layout.tsx:9-21`, so deep links to `/accountant/home`, `/accountant/notifications`, `/accountant/security`, `/accountant/more`, `/accountant/fee-rules`, and `/accountant/profile` cannot bypass the guard.
   - `evaluateAccountantAccess()` requires `isLiveVerified === true` (fresh `GET /api/v1/auth/me`), `roles.includes("accountant")`, `accountStatus === "active"`, non-null assigned college, `mustChangePassword !== true`, and **both** `liveUser.workstationVerified === true` and `liveUser.accountant?.workstationVerified === true`.
   - Cached SecureStore flags cannot unlock the portal when offline or unreachable (`accountant-portal-guard.tsx:87-99, 217-262`).
   - Non-accountant roles (`student`, `attendant`, `principal`, `super_admin`, and invalid `faculty`) are blocked.
   - `apps/mobile/src/app/portal/[role].tsx:110-118` redirects active accountants to `/accountant/home`, where the live guard runs immediately.
2. **API Security — PASS:**
   - Verified zero calls to `/api/v1/admin/fees/*` or any `admin*Fee*` API-client wrapper across all Accountant files (only explanatory text noting the restriction).
   - Every endpoint used (`authMe`, `getCollegeFeeOverview`, `listMyNotifications`, `markNotificationRead`, `markAllNotificationsRead`, `authV2AccountantChangePassword`, `authLogout`) exists in `@ddr/api-client` and `apps/api`.
   - `parseAccountantCollegeOverview()` validates `overview.collegeSlug === assignedCollege` (`home.tsx:66`), preventing display of wrong-college data.
   - Notifications call owner-scoped `/api/v1/notifications/*`.
3. **Session Behavior — PASS:**
   - `sessionStatus === "expired"` redirects to `/login-info` (`accountant-portal-guard.tsx:107-111`).
   - `home.tsx:83-85` triggers `reverifyNow()` on `401`/`403` from `getCollegeFeeOverview`, immediately locking the portal if the session or workstation was revoked mid-session.
   - `executeWithAuthRetry()` (`apps/mobile/src/lib/auth-session.ts:603-645`) enforces epoch matching and single-flight token refresh.
   - `logout()` (`apps/mobile/src/lib/auth-session.ts:647-655`) clears local SecureStore and transitions state immediately before best-effort server logout (`api.logout(...).catch(() => {})`).
4. **Password-Change Behavior — PASS:**
   - Uses real `POST /api/v1/auth/v2/accountant/change-password` (`accountant-portal-guard.tsx:346, 408`, `profile.tsx:140`).
   - Enforces `AccountantChangePasswordSchema` plus `currentPassword !== newPassword`, duplicate-submit protection (`busyRef`), clears password fields on success, preserves inputs on recoverable errors, and signs out cleanly after server session revocation.
   - Zero passwords written to logs or persistent storage.
5. **Dashboard Data — PASS:**
   - Displays strictly the 6 backend fields of `GET /api/v1/fees/college/:collegeSlug/overview` plus derived exact `bigint` integer-paise uncollected balance / collection percentage.
   - Missing, malformed, or wrong-college payloads return `null` and render `"—"` instead of `₹0.00`.
   - Zero denominators yield `collectionPct: null` (`"Unavailable"`). Overpayments and negative values display explicit warning banners.
   - Unsupported metrics (today's collection, overdue, pending count, trends, recent transactions) are explicitly noted as unavailable.
6. **Navigation & UI — PASS:**
   - `fee-rules.tsx:21-24` and `profile.tsx:40-43` handle back navigation with safe fallback to `/accountant/more`.
   - `AccountantTabsLayout` includes only the 4 supported tabs (`home`, `notifications`, `security`, `more`).
   - Loading, error, retry, empty, and restricted states exist on every screen.
   - `ACCOUNTANT_UNSUPPORTED_MODULES` in `more.tsx:143-179` displays non-interactive `"Unavailable"` entries — zero misleading enabled buttons.
7. **Diff, Logging & Secret Scan — PASS:**
   - `git diff` touches only the 3 expected shared lines across `_layout.tsx`, `portal/[role].tsx`, and `floating-tab-bar.tsx`.
   - Zero `console.*`, `AsyncStorage`, `localStorage`, `sessionStorage`, `user_metadata`, `PRIVATE KEY`, or unsafe logging across all new Accountant files.
   - `git diff --check` is clean.

---

## 5. Independently Reproduced Test Results

| Command | Result | Details |
|---|---|---|
| `pnpm --filter @ddr/contracts typecheck` | **PASS** | Exit `0` (verified via task-1689 chain exit `0`) |
| `pnpm --filter @ddr/api-client typecheck` | **PASS** | Exit `0` (verified via task-1689 chain exit `0`; no separate test script exists) |
| `pnpm --filter @ddr/mobile typecheck` | **PASS** | Exit `0` (verified via task-1689 chain exit `0`) |
| `pnpm --filter @ddr/mobile test` | **PASS** | **`61/61`** tests across **`18`** suites, `0` failed, `1039.324511ms` |
| `node --experimental-strip-types --test src/lib/accountant-portal.test.ts` | **PASS** | **`9/9`** tests across **`4`** suites, `0` failed, `393.73576ms` |
| `node --experimental-strip-types --test src/attendance-role-architecture.test.ts` (`apps/api`) | **PASS** | **`2/2`** tests across **`1`** suite, `0` failed, `8983.48229ms` |
| Unsafe logging / storage / secret scan | **PASS** | Clean (only test title string matched `password.*log`) |
| `git diff --check` | **PASS** | Clean (`DIFF_CHECK_CLEAN`) |

**Not performed (not claimed):**
- Physical Android device testing (Expo Go / Android hardware).
- Live connected backend / Supabase / Razorpay verification.

---

## 6. Issues Requiring Correction

- **Blocking issues before commit:** **None** (0 Critical, 0 High).
- **Optional recommended follow-up (non-blocking):**
  - Clear `liveUser`/`isLiveVerified` synchronously on `userId` change in `accountant-portal-guard.tsx` (**M-1**).
  - Avoid stale closure overwrite in `handleMarkRead()` during concurrent refresh/pagination (**M-2**).
  - Add component/integration tests for `AccountantPortalGuard`, `home.tsx`, and `notifications.tsx` (**M-3**).
  - Track pre-existing backend security hardening separately (**L-5**).

---

## Final Recommendation

**APPROVE FOR COMMIT**

*(Note: Physical Android device testing and live backend verification remain pending; do not declare production readiness until verified on a real Android device against a live backend.)*
