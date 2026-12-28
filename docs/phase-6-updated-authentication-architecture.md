# DDR Unified Campus Platform — Updated Authentication Architecture

**Status:** Implemented & locally verified (PGlite + local/dev adapters; no remote Firebase/Supabase/Resend connected)
**Date:** 2026-12-27
**Repository:** `C:\Users\user\Desktop\Projects\ddr-group-of-institutions`

## 1. Architecture Summary

The legacy mobile SMS OTP sign-in flow has been replaced by a role-specific, centralized authentication architecture (`Auth V2`, mounted at `/api/v1/auth/v2` with provisioning under `/api/v1/admin/credentials`).

### Strict Invariants Preserved
- **Exact 5 roles:** `super_admin`, `principal`, `faculty`, `student`, `accountant` (no sixth role).
- **One centralized PostgreSQL database** across Paramedical, Nursing, and Physiotherapy.
- **NO Google sign-in.**
- **NO public self-registration.**
- **NO mobile SMS OTP** for Auth V2 logins.
- **Immutable usernames:** enforced at both database trigger level (`prevent_username_mutation()`) and API level (`POST /api/v1/admin/credentials/users/:userId/username` returns `403`).
- **Zero plaintext passwords** in the DDR database or logs.
- **Zero hardcoded owner emails, passwords, or secrets.**
- **Generic login/reset errors** prevent username/email enumeration.

## 2. Role-Specific Authentication Matrix

| Role | Provisioning | Identifier(s) | Verification | Email Required | Workstation Lock |
|---|---|---|---|---|---|
| `super_admin` | Direct owner bootstrap in Firebase | Firebase email / immutable username | Firebase Email/Password + trusted server DB `super_admin` role row | Yes (owner-configured) | No |
| `principal` | Super Admin provisions (single active group-wide) | Immutable username or verified email | Firebase Email/Password (no OTP activation) | Yes | No |
| `faculty` | Super Admin provisions + one-time activation credential | Immutable username or verified email | First login: Activation Cred → Email OTP → Permanent Password | Yes (verified on activation) | No |
| `student` | Super Admin provisions + one-time activation credential | Immutable username or verified email | First login: Activation Cred → Email OTP → Permanent Password | Yes (verified on activation) | No |
| `accountant` | Super Admin provisions (1 active per college) | Immutable username only | Independent salted `PBKDF2-SHA256` (100,000 iterations) | **No** (no fake email) | **Yes** (`ECDSA P-256` device key or server token) |

## 3. Edge-Safe Cloudflare Workers Design

Native Node addons (`bcrypt`, `argon2`, full `firebase-admin` SDK) cannot run inside Cloudflare Workers isolates. Accordingly:
- **Firebase Auth:** `FirebaseIdentityToolkitAdapter` uses standard `fetch` against Google Identity Toolkit REST endpoints when `FIREBASE_WEB_API_KEY` is configured. Outside production without a key, `LocalDevFirebaseAuthAdapter` provides an isolated in-memory test/dev substitute (hard-blocked when `APP_ENV === "production"` or `NODE_ENV === "production"`).
- **Email OTP:** `ResendEmailProvider` uses edge-safe REST `fetch` when `EMAIL_PROVIDER === "resend"` with key and sender. Development defaults to `ConsoleEmailProvider`.
- **Accountant Credentials:** Web Crypto `PBKDF2-SHA256` (`apps/api/src/services/password-crypto.ts`), 100,000 iterations, random 16-byte salt per account, constant-time verification.
- **Workstation Binding:** Web Crypto `ECDSA P-256` (`SPKI` public key stored on `accountant_workstations`) with single-use challenge nonces (`POST /api/v1/auth/v2/accountant/workstation/challenge`) plus backward-compatible server-token hash fallback.

## 4. Known Local/Staging Limitations (Honest Deferrals)

1. **In-isolate ephemeral maps:** `activationSessions` and `pendingChallenges` inside `apps/api/src/routes/auth-v2.ts` live in Worker memory for single-isolate local dev. Before multi-isolate staging/production rollout, migrate both to Upstash Redis or short-lived HMAC-signed stateless tokens.
2. **Firebase cleanup on DB conflict:** `POST /api/v1/admin/credentials/provision/principal` creates the Firebase user before executing the DB transaction. Staging integration should add compensating Firebase deletion if the DB transaction rejects a duplicate or policy conflict.
3. **Token storage:** `apps/web` and `apps/admin` store session tokens in `window.sessionStorage` with live `/auth/me` re-validation on mount. `HttpOnly; Secure; SameSite` cookies remain deferred pending staging domain/CSRF setup. `apps/mobile` keeps tokens strictly in memory (`expo-secure-store` deferred before production APK builds).
4. **Legacy SMS OTP routes:** `/api/v1/auth/otp/*` remains mounted temporarily for backward compatibility with existing Phase 5–10 regression tests and staging migration cutover; `bootstrap/status` advertises `mobileSmsOtpDeprecated: true`.
