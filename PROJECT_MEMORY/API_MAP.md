# API Map

## Base URL
- Local dev: `http://127.0.0.1:8787` (Wrangler dev server)
- Production: TBD (configured via `API_BASE_URL` / `DDR_API_BASE_URL` / `EXPO_PUBLIC_API_BASE_URL`)

## Standardized Envelopes (Phase 4)
- Success: `{ ok: true, data, requestId, meta? }`
- Error: `{ ok: false, error: { code, message, fieldErrors? }, requestId }`
- Headers: `X-Request-Id`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `Retry-After` (on `429`)

## `apps/api` Endpoints (Hono + Cloudflare Workers)

| Method | Endpoint | Purpose | Auth | Unconfigured DB Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/health` | Legacy Phase 0 liveness check | Public | `200 OK` |
| `GET` | `/api/v1/meta/adapters` | Active non-secret adapter mode names (**non-production only**, `404` in prod) | Public (dev only) | `200 OK` (dev) |
| `GET` | `/api/v1/health` | Service metadata + live DB probe (`connected` / `unconfigured` / `unavailable`) | Public | `200 OK` (`status: "degraded"`) |
| `GET` | `/api/v1/public/colleges` | Published colleges | Public | `503 DATABASE_UNAVAILABLE` |
| `GET` | `/api/v1/public/colleges/:slug` | Single published college (`400` invalid slug, `404` missing) | Public | `503 DATABASE_UNAVAILABLE` |
| `GET` | `/api/v1/public/courses` | Published courses (`collegeSlug`, `search`, `page`, `limit`) | Public | `503 DATABASE_UNAVAILABLE` |
| `GET` | `/api/v1/public/courses/:slug` | Single published course | Public | `503 DATABASE_UNAVAILABLE` |
| `GET` | `/api/v1/public/notices` | Published non-expired notices (college or group-wide) | Public | `503 DATABASE_UNAVAILABLE` |
| `GET` | `/api/v1/public/events` | Published events & achievements (`kind=all|event|achievement`) | Public | `503 DATABASE_UNAVAILABLE` |
| `GET` | `/api/v1/public/faculty` | Safe `public_faculty_profiles` view only (no internal codes/PII) | Public | `503 DATABASE_UNAVAILABLE` |
| `POST` | `/api/v1/public/enquiries` | Zod-validated, rate-limited (`5 / 10 min / IP`), atomic insert + non-PII `audit_logs` entry (`201`, `persisted: true`) | Public | `503 DATABASE_UNAVAILABLE` |

*No credentials, tokens, secrets, or fake persistence are ever returned by any endpoint.*

---

## Public Website Integration (`apps/web`)

| Method | Endpoint | Purpose | Production / Unconfigured Behavior |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/enquiries` | When `DDR_API_BASE_URL` (or `NEXT_PUBLIC_API_BASE_URL`) is set, forwards validated enquiries (`source: "web"`) to `@ddr/api` `POST /api/v1/public/enquiries`. | When unset: dev-only `201 { status: "received_dev_only", persisted: false }` in dev; fail-closed `503` in production. |

## Mobile Integration (`apps/mobile`)
- `apps/mobile/src/lib/public-api.ts` uses `@ddr/api-client` (`v1Health`, `submitPublicEnquiry` with `source: "mobile"`) when `EXPO_PUBLIC_API_BASE_URL` is configured, and preserves honest `dev_only` (`persisted: false`) mode when unconfigured.
- `apps/mobile/src/hooks/use-auth.tsx` + `src/screens/login-info-screen.tsx` + `src/app/portal/[role].tsx` provide OTP login & minimal protected portal shells (honest unconfigured notice when backend URL is unset).

## Phase 5 Protected Auth, RBAC, Attendance, Fee & Provisioning Endpoints

| Method | Endpoint | Access | Notes |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/otp/request` | Public (rate-limited) | Student (`identifier` + `phone`) or Staff (`phone`); 60s cooldown; `dev_simulator` blocked in prod |
| `POST` | `/api/v1/auth/otp/verify` | Public (rate-limited) | Constant-time SHA-256 OTP verify; optional workstation token; issues opaque access/refresh tokens |
| `POST` | `/api/v1/auth/refresh` | Public (refresh token) | Atomic rotation (reused token returns `401`) |
| `POST` | `/api/v1/auth/logout` | Authenticated | Revokes active session + audit log |
| `GET` | `/api/v1/auth/me` | Authenticated | Fresh DB-resolved role, college & assignment context |
| `POST` | `/api/v1/auth/recovery/request` | Public (rate-limited) | Dev-only recovery challenge (`503` until live DLT configured) |
| `GET` | `/api/v1/attendance/student/me` | `student` | Own subject/course/overall + aggregate class averages ONLY (zero peer data) |
| `GET` | `/api/v1/attendance/student/:studentId` | `student` (self only) | Denies peer access (`403`) |
| `GET` | `/api/v1/attendance/faculty/my-classes` | `faculty` | Course-teacher & class-teacher assignments |
| `GET` | `/api/v1/attendance/faculty/records` | `faculty` | Scoped strictly by assignment (`403` otherwise) |
| `GET` | `/api/v1/attendance/principal/summary` | `principal` / `super_admin` | 3-college drill-down hierarchy |
| `GET` | `/api/v1/fees/student/me` | `student` | Own assignments, payments, receipts, ledger |
| `GET` | `/api/v1/fees/college/:collegeSlug/overview` | `accountant` (assigned) / `principal` / `super_admin` | `faculty` & unassigned college return `403` |
| `POST` | `/api/v1/admin/provisioning/students` | `super_admin` | Atomic student user + role + enrollment provisioning |
| `POST` | `/api/v1/admin/provisioning/faculty` | `super_admin` | Atomic faculty user + role + teaching assignment provisioning |
| `POST` | `/api/v1/admin/users/:userId/status` | `super_admin` / `principal` (non-SA) | Status update + auto-revoke sessions on deactivation |
| `POST` | `/api/v1/admin/users/:userId/sessions/revoke` | `super_admin` / `principal` (non-SA) | Audited session revocation |
| `POST` | `/api/v1/admin/users/:userId/mobile-change-requests` | `super_admin` / `principal` (non-SA) | Students blocked (`403`) |
| `POST` | `/api/v1/admin/mobile-change-requests/:requestId/complete` | `super_admin` | Updates phone + revokes active sessions |
| `POST` | `/api/v1/admin/accountants/:userId/workstations` | `super_admin` / `principal` | Registers hashed workstation credential |
| `POST` | `/api/v1/admin/accountants/:userId/workstations/:id/revoke` | `super_admin` / `principal` | Revokes workstation + active sessions |
