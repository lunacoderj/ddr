# DDR Unified Campus Platform — Accountant Portal Implementation Audit

**Date:** 2026-12-29
**Repository:** `https://github.com/lunacoderj/ddr.git`
**Branch:** `main`
**Verified Starting Commit:** `ddfdb07aba86db3cefffa31ab5a26bc56152c549` (`ddfdb07` — `feat(mobile): implement complete principal portal`, matches `origin/main`)
**Working Tree Before Audit:** Clean (`0` modified, `0` staged, `0` untracked)
**Phase Status:** **Phase 1 — Audit Complete (Stopped for Approval Before Phase 3 Implementation)**

---

## 1. Executive Summary

A full read-only source audit of `apps/api`, `packages/db`, `packages/contracts`, `packages/api-client`, `apps/admin`, `apps/web`, and `apps/mobile` confirms:

1. **College & Role Scope:** Exactly three colleges (`nursing`, `paramedical`, `physiotherapy`; DDR Hospital is part of Physiotherapy) and five login roles (`super_admin`, `principal`, `accountant`, `attendant`, `student`). Faculty is not a login role.
2. **Backend Operational Fee APIs Are Mostly Absent:** Although the PostgreSQL schema (`packages/db/src/schema/finance.ts`) defines all core financial tables (`student_fee_assignments`, `fee_installments`, `payment_records`, `offline_payment_records`, `online_payment_references`, `receipts`, `fee_ledger_entries`, `refunds_and_adjustments`), **only aggregate overview + read-only fee configuration endpoints exist for `accountant` today.** There are **no** backend routes for student fee lists, individual student balances, fee assignment management, payment history/collections, Razorpay order/verify/webhook/refund flows, reconciliation, receipt lists/PDFs, or financial reports/exports.
3. **ECDSA P-256 Workstation Binding Exists on the Backend, NOT on Mobile:** The backend implements durable single-use challenges (`accountant_workstation_challenges`), Web Crypto ECDSA P-256 SPKI verification (`verifyEcdsaP256Signature`), opaque server-issued `workstationToken` fallback, and atomic session revocation. However, **`apps/mobile` has zero ECDSA P-256 key generation/signing capability** (and Expo Go / Hermes lacks WebCrypto `crypto.subtle` and native Keystore asymmetric signing without a dev build or approved dependency). `loginWithPassword()` currently does not send workstation challenge/signature fields or `workstationToken`.
4. **Additional Backend Security/Auth Observations Requiring Review:**
   - `/api/v1/admin/fees/*` read routes do **not** enforce `user.workstationVerified` (unlike `GET /api/v1/fees/college/:collegeSlug/overview`).
   - Accountants are provisioned with `email: null` (`auth-v2-repository.ts:1449`); email OTP password recovery intentionally skips `accountant_local` accounts (`auth-v2.ts:729,739`). Self-service password recovery is unavailable — resets require `super_admin` (`POST /api/v1/admin/credentials/accountants/:userId/reset-password`).
   - No `GET` self-status endpoint exists for an accountant to inspect their registered workstation metadata (`label`, `status`, `lastVerifiedAt`, `attestationKind`).

Per Section 4 and Section 21 of the task instructions, **implementation has NOT started.** Approval is requested on the backend/workstation strategy before Phase 3.

---

## 2. Feature Matrix (Verified Against Repository Source)

| Feature | Existing API (Verified) | Existing UI | Authorization (Server-Enforced) | Missing Capability |
|---|---|---|---|---|
| **Dashboard (Home)** | `GET /api/v1/fees/college/:collegeSlug/overview` (returns only `collegeSlug`, `totalAssignedNet`, `totalCapturedPayments`, `assignmentCount`, `paymentCount`, `receiptCount`) | Minimal shell only (`apps/mobile/src/app/portal/[role].tsx`) | `accountant` (assigned college + `workstationVerified === true`), `principal`, `super_admin` (`apps/api/src/routes/protected.ts:160-198`) | **No** `overdueAmount`, `todayCollection`, `pendingPaymentsCount`, payment status distribution, daily/monthly trends, or recent transactions API. |
| **Student Fees** | **None** for `accountant` (`/api/v1/fees/student/me` is `student`-only; `/api/v1/admin/students/*` is `super_admin`-only) | None | N/A (`403` on existing student endpoints) | Missing paginated, college-scoped student fee list & individual student fee detail endpoints (assignments, installments, captured payments, balance, receipts). |
| **Fee Assignments** | **None** for `student_fee_assignments` / `fee_installments` | None | N/A | Missing read/list/detail endpoints (and write endpoints if accountants are permitted to create assignments). Table exists in `packages/db/src/schema/finance.ts:207-271`. |
| **Collections / Payments** | **None** (`RazorpayPaymentProvider` exists in `apps/api/src/adapters/payment.ts`, unmounted in any route) | None | N/A | Missing transaction list/detail, offline payment recording, Razorpay order creation, signature verification, webhook reconciliation, and refund endpoints. |
| **Reconciliation** | **None** (`reconciling` enum and `refunds_and_adjustments` table exist, unexposed) | None | N/A | Missing reconciliation list, mismatch/duplicate/delayed-webhook inspection, and audited reconciliation endpoints. |
| **Receipts** | **None** for `accountant` (only aggregate `receiptCount` in college overview) | Student-only text summary view (`apps/mobile/src/app/student/receipt/[id].tsx`) | N/A | Missing college-scoped receipt list, receipt detail, and authorized PDF generation/download endpoints. |
| **Reports & Exports** | **None** | None | N/A | Missing daily/monthly/academic-year/course-wise/outstanding/status/refund report endpoints and CSV/PDF export endpoints. |
| **Fee Rules (Read-Only)** | `GET /api/v1/admin/fees/configuration`, `GET /structures`, `GET /structures/:id`, `GET /structures/:id/components`, `GET /structures/:id/installments`, `GET /policies`, `GET /history` | Principal read-only screen exists (`principal/fee-rules.tsx`); none for Accountant | `super_admin`, `principal`, `accountant` (college-scoped via `feeReadCollegeScope` in `admin-config.ts:71-79`); writes are `super_admin`-only (`403`). **Gap:** does not check `workstationVerified`. | Verify whether `/api/v1/admin/fees/*` should also enforce `workstationVerified === true` for accountants. |
| **Notifications** | `GET /api/v1/notifications/me`, `POST /:id/read`, `POST /read-all` (`apps/api/src/routes/notifications.ts`) | Pattern exists in Student/Attendant/Principal portals | Authenticated owner-scoped | OS push notifications (FCM/APNs) not configured; in-app inbox only. |
| **Device Security** | `POST /api/v1/auth/v2/accountant/workstation/challenge`, `POST /api/v1/auth/v2/accountant/workstation/register` (first login only). Admin mgmt: `POST /api/v1/admin/accountants/:userId/workstations` & `/:id/revoke` (`principal`/`super_admin`); `/api/v1/admin/leadership/accountants/*` (`super_admin`-only) | None in mobile; Super Admin web UI in `apps/admin/src/components/leadership/AccountantsManagementView.tsx` | Challenge is public (rate-limited, enumeration-safe); register requires `accountant` auth | Missing `GET` endpoint for the accountant to view their own workstation record (`label`, `status`, `lastVerifiedAt`, `attestationKind`). Missing mobile ECDSA P-256 signing & enrollment UX. |
| **Profile & Security** | `GET /api/v1/auth/me`, `POST /api/v1/auth/v2/accountant/change-password`, `POST /api/v1/auth/logout` | Pattern exists in Student/Attendant/Principal portals | Authenticated owner-scoped; `mustChangePassword` blocks other routes server-side (`middleware/auth.ts:59-69`) | Accountants have `email: null`; **no self-service password reset** exists (Super Admin resets via `POST /api/v1/admin/credentials/accountants/:userId/reset-password`). |
| **Help & Support / Tickets** | `/api/v1/feedback/*` explicitly denies `accountant` (`403`, `routes/feedback.ts:120`) | None | Denied | Intentionally blocked for accountants by backend RBAC; show static institutional support guidance only. |
| **Audit History** | `/api/v1/admin/audit/*` explicitly denies `accountant` (`403`, `routes/admin-audit.ts:36,43`) | None | Denied | Accountants can only read fee configuration history via `/api/v1/admin/fees/history`. |

---

## 3. Existing Database Schema Audit (`packages/db/src/schema/finance.ts` & `access.ts`)

All financial tables already use exact PostgreSQL `NUMERIC(14,2)` (zero floating-point columns), `INR` currency check constraints, `ON DELETE RESTRICT` foreign keys, and append-only triggers for `fee_ledger_entries`:

- **Fee Configuration:** `fine_penalty_policies`, `fee_structures`, `fee_components`, `fee_structure_installments`.
- **Assignments & Installments:** `student_fee_assignments` (`gross_amount`, `concession_amount`, `net_amount`, exact check constraint), `fee_installments` (`due_date`, `amount`, `paid_amount`, `status`).
- **Payments & Receipts:** `payment_records` (`payment_reference`, `idempotency_key`, `mode`, `status`: `initiated`/`pending`/`captured`/`failed`/`refunded`/`reconciling`, `workstation_id`), `offline_payment_records`, `online_payment_references` (`razorpay_test`/`razorpay_live`, `provider_order_id`, `provider_payment_id`, `webhook_event_id`, `signature_verified`), `receipts` (`receipt_number`, `is_voided`, `void_reason`).
- **Central Ledger & Adjustments:** `fee_ledger_entries` (append-only: `debit`, `credit`, `adjustment`, `refund`, `fine`, `waiver`), `refunds_and_adjustments` (`requested`, `approved`, `rejected`, `processed`).
- **Auth & Workstation Tables:** `accountant_credentials` (salted PBKDF2-SHA256, `is_temporary`), `accountant_workstations` (`workstation_fingerprint_hash`, `workstation_token_hash`, `public_key_spki`, `key_algorithm`, `credential_id`, `attestation_kind`, `last_verified_at`, `status`: `pending_approval`/`active`/`revoked`, `revoked_at`), `accountant_workstation_challenges` (durable single-use nonce hashes, `expires_at`, `consumed_at`).

---

## 4. Critical Security Audit — Workstation Binding

### What Is Verified Working on the Backend
1. **Challenge Generation:** `POST /api/v1/auth/v2/accountant/workstation/challenge` (`apps/api/src/routes/auth-v2.ts:367-398`) generates a 24-byte CSPRNG opaque token, stores only its SHA-256 hash in `accountant_workstation_challenges` with a 120s TTL (for real accountants only to prevent DB bloat while keeping an identical response shape against enumeration).
2. **Atomic Replay Protection:** `consumeWorkstationChallenge()` (`packages/db/src/repositories/auth-v2-repository.ts:689-704`) performs a single atomic `UPDATE ... WHERE consumed_at IS NULL AND expires_at > now()`.
3. **ECDSA P-256 Verification:** `verifyEcdsaP256Signature()` (`apps/api/src/services/password-crypto.ts:78-106`) imports the base64 SPKI public key and verifies a SHA-256 ECDSA P-256 signature via Web Crypto API.
4. **Opaque Token Fallback:** `POST /api/v1/auth/v2/login` (`auth-v2.ts:252-261`) also accepts an active SHA-256-hashed `workstationToken` issued once by Super Admin/Principal on workstation approval.
5. **Revocation Blocks Fallback Login:** If an accountant has `totalHistoricalCount > 0 && active.length === 0`, login is rejected with `403` (`auth-v2.ts:199-215`) and `registerAccountantDeviceKey` blocks self-re-enrollment with `409` (`auth-v2-repository.ts:931-942`).
6. **Atomic Revocation & Replacement:** Both `revokeWorkstation` (`leadership-repository.ts:955-973`) and `replaceAccountantWorkstationWithEcdsaKey` (`auth-v2-repository.ts:976-1097`) revoke active `auth_sessions` and reset `workstation_verified = false`.
7. **Forced Temporary Password Change:** `createRequireAuth` (`apps/api/src/middleware/auth.ts:59-69`) blocks protected endpoints when `mustChangePassword === true`, permitting only `/auth/me`, `/auth/logout`, `/auth/v2/accountant/change-password`, and `/auth/v2/accountant/workstation/register`.

### Verified Gaps & Security Risks
1. **Mobile ECDSA P-256 Signing Not Implemented (Blocker):** `apps/mobile/package.json` includes `expo-secure-store` (~58.0.4) for encrypted key-value storage, **not** an asymmetric ECDSA P-256 keypair generation/signing library. React Native Hermes does not ship browser `crypto.subtle`. Supporting hardware-backed ECDSA P-256 signing on Android requires either a native keystore crypto module (breaks Expo Go — requires an Expo development build) or a documented decision on how mobile accountants authenticate (e.g., server-issued `workstationToken` stored in `expo-secure-store`, or restricting accountant financial operations to the approved desktop web workstation).
2. **`/api/v1/admin/fees/*` Missing `workstationVerified` Gate:** `apps/api/src/routes/admin-config.ts` checks `requireRoles("super_admin", "principal", "accountant")` and `feeReadCollegeScope(user)`, but **never** checks `user.workstationVerified`. By contrast, `GET /api/v1/fees/college/:collegeSlug/overview` (`routes/protected.ts:181`) enforces `user.workstationVerified`. *Not modified without approval.*
3. **Refresh Does Not Re-Query `accountant_workstations`:** `POST /api/v1/auth/refresh` (`routes/auth.ts:425-448`) copies `rotated.workstationVerified` / `rotated.workstationId` from `auth_sessions` without joining `accountant_workstations.status = 'active'`. Safe when revoked via the admin APIs (which revoke `auth_sessions`), but a defense-in-depth gap against direct DB status updates.
4. **Initial Self-Enrollment Immediately Active:** `registerAccountantDeviceKey` (`auth-v2-repository.ts:944-958`) inserts the first workstation as `status: "active"` without requiring a proof-of-possession signature over the submitted public key or Principal/Super Admin approval. (Only applies when `totalHistoricalCount === 0`.)
5. **No Accountant-Readable Device Status Route:** Accountants cannot query `accountant_workstations` for their own `label`, `status`, `lastVerifiedAt`, or `attestationKind`. The mobile session only knows `{ assignedCollegeSlugs, workstationVerified, workstationId }` from `ResolvedAccountantContext` (`packages/contracts/src/auth.ts:136-140`).
6. **Two Overlapping Revocation Endpoints:** `protected.ts:485-520` allows `principal` or `super_admin` to revoke via `/api/v1/admin/accountants/:userId/workstations/:id/revoke`, whereas `admin-leadership.ts:305-318` is `super_admin`-only. Both exist cleanly; only `admin-leadership.ts` exposes `replace-ecdsa`.
7. **Accountant Login UI Missing Workstation Input & Forced Password Change Flow:** `apps/mobile/src/screens/login-info-screen.tsx` has no fields/flow for `workstationToken`, ECDSA challenge signing, or `mustChangePassword` redirect to `/auth/v2/accountant/change-password`.

---

## 5. Razorpay & Payment Integrity Audit

- `apps/api/src/adapters/payment.ts` provides:
  - `UnconfiguredPaymentProvider` (fail-closed, zero mock payment success).
  - `RazorpayPaymentProvider` (Cloudflare Workers `fetch` + Web Crypto HMAC-SHA256 webhook signature verification with constant-time compare).
- **Missing:** Zero mounted HTTP routes call `createOrder()` or `verifyWebhookSignature()`. No order creation, payment callback verification, idempotent webhook ingestion, receipt issuance trigger, or refund workflow route exists in `apps/api/src/index.ts`.
- **Policy check:** Do NOT build any client-side "Mark as Paid", fake PDF receipt, or simulated Razorpay flow.

---

## 6. Required Backend & Database Changes (If Full Accountant Portal Is Desired)

Per Section 21, the following changes would require explicit approval before touching `apps/api`, `packages/db`, or `packages/contracts`:

| # | Proposed Addition | Affected Routes / Tables | Security Implications |
|---|---|---|---|
| 1 | **Enforce `workstationVerified` on `/api/v1/admin/fees/*` for accountants** | `apps/api/src/routes/admin-config.ts` | Closes the gap where an unverified accountant session can read fee structures/policies even when `/fees/college/:slug/overview` blocks it. |
| 2 | **Accountant self-status endpoint** (`GET /api/v1/accountant/workstation/me` or enrich `/auth/me`) | `apps/api/src/routes/auth-v2.ts` + `accountant_workstations` | Read-only own-row metadata (`label`, `status`, `attestationKind`, `lastVerifiedAt`). Never exposes `workstationTokenHash` or private keys. |
| 3 | **College-scoped Student Fee List & Detail** | New `GET /api/v1/fees/college/:slug/students`, `GET /api/v1/fees/college/:slug/students/:studentId` (`student_fee_assignments`, `fee_installments`, `payment_records`, `receipts`, `fee_ledger_entries`) | Strictly enforce `canAccessCollege`, `workstationVerified`, pagination, and minimal student fields (no attendance/private medical/unrelated PII). |
| 4 | **Fee Assignment Read (and optional Write)** | New `GET` / optional `POST` on `/api/v1/fees/college/:slug/assignments` (`student_fee_assignments`, `fee_installments`) | Must verify college scope, `workstationVerified`, immutable history (never overwrite paid assignments), audit logs, and idempotency keys. |
| 5 | **Collections, Offline Payments, Razorpay Checkout & Webhooks** | New `/api/v1/payments/*` + `POST /api/v1/webhooks/razorpay` (`payment_records`, `offline_payment_records`, `online_payment_references`, `fee_ledger_entries`, `receipts`) | Backend-authoritative amounts from DB, HMAC-SHA256 webhook signature verification, idempotent DB transactions, `payment_reference` & `idempotency_key` uniqueness, strict `workstationVerified` for offline recordings. |
| 6 | **Reconciliation & Refunds** | New `/api/v1/fees/college/:slug/reconciliation`, `refunds_and_adjustments` | Append-only ledger adjustments only; audited approval workflow before marking refunds processed. |
| 7 | **Receipts & PDF Generation** | New `GET /api/v1/fees/college/:slug/receipts`, `GET /api/v1/receipts/:id`, `GET /api/v1/receipts/:id/pdf` | Strict college/student ownership check before serving; signed/authorized Cloudflare R2 or on-the-fly PDF generation (no predictable public URLs). |
| 8 | **Financial Reports** | New `GET /api/v1/fees/college/:slug/reports/{daily,monthly,course-wise,outstanding,status,refunds}` | Server-side PostgreSQL `NUMERIC(14,2)` aggregation with date-range bounds and pagination; zero float math. |
| 9 | **Optional: Proof-of-Possession on Initial Workstation Enrollment & Refresh Join** | `auth-v2.ts`, `auth-repository.ts` | Require signature over challenge during `/workstation/register`; join `accountant_workstations.status = 'active'` during `/auth/refresh`. |

---

## 7. Reusable Mobile Assets Identified (Ready for Phase 3)

- **Auth & Session:** `useAuth` (`apps/mobile/src/hooks/use-auth.tsx`), `createSessionManager` (`apps/mobile/src/lib/auth-session.ts`), `createPlatformSecureStorage` (`apps/mobile/src/lib/secure-storage.ts` — `expo-secure-store` `WHEN_UNLOCKED_THIS_DEVICE_ONLY`).
- **UI Components:** `ScreenContainer`, `CurvedHero`, `SoftThemeToggle`, `SoftIconWell`, `AppCard` (with `onPress`), `AppButton` (incl. `destructive`), `EmptyState`, `FadeInView`, `InfoRow`, `CollegeBadge`, `StatusPill`, `LoadingSkeleton`, `StatusBanner`, `FloatingTabBar`.
- **Financial & Date Helpers:** `parseInrToPaise`, `formatPaiseInr`, `formatInrString`, `formatDisplayDate`, `formatDisplayDateTime`, `getNotificationCategoryMeta` (`src/lib/student-portal.ts`); `mergeItemsById`, `getFeeStructureStatusMeta`, `formatFinePolicyRule` (`src/lib/principal-portal.ts`).
- **College Accent Tokens:** Nursing `#0F766E`, Paramedical `#6D28D9`, Physiotherapy `#1D4ED8`.

---

## 8. Decision Requested Before Phase 3 Implementation

Because the backend currently exposes only **college-wide fee totals**, **read-only fee configuration**, **notifications**, and **workstation auth primitives** — and mobile lacks native ECDSA P-256 signing — please choose one direction before implementation begins:

1. **Option A — Mobile Portal Within Existing Backend Only (Zero Backend Changes):**
   - Build the Accountant Portal route group (`apps/mobile/src/app/accountant/`), `AccountantPortalGuard` (strict role + assigned college + `workstationVerified` gate + `mustChangePassword` handling), Home Dashboard (live aggregate KPIs only, explicit unavailable states for missing metrics), Read-only Fee Rules (college-scoped structures/components/installments/fine policies/history), Device Security (session status + `workstationToken` enrollment/entry only if approved, no fake ECDSA), Notifications, and Profile & Security.
   - Omit/mark unavailable unbacked tabs (Students, Collections, Reconciliation, Receipts, Reports) rather than creating non-functional placeholders.
2. **Option B — Expand Backend First (Requires Approval for API/Security Changes):**
   - Approve the prioritized backend endpoints from Section 6 (starting with `workstationVerified` on `/admin/fees/*`, `GET /workstation/me`, student fee list/detail, collections, receipts, and reports — and decide whether Razorpay Test Mode is in scope now).
   - Decide mobile workstation verification strategy: **(i)** Expo dev build with native Android Keystore ECDSA P-256 signing, **(ii)** `expo-secure-store` server-issued `workstationToken` login flow, or **(iii)** keep accountant workstation operations web-only.
3. **Option C — Phased Hybrid:**
   - Implement Option A immediately in `apps/mobile`, while separately approving and building Option B's backend endpoints in a subsequent phase.
