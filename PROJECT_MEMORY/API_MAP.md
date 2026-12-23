# API Map

## Base URL
- Local dev: `http://127.0.0.1:8787` (Wrangler dev server)
- Production: TBD (configured via `API_BASE_URL`)

## Phase 0 Endpoints

| Method | Endpoint | Purpose | Auth | Roles | Environment |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/health` | Basic liveness check (service, version, timestamp) | Public | All | All |
| `GET` | `/api/v1/meta/adapters` | Reports active non-secret adapter mode names (e.g., `memory`, `local`, `dev_simulator`) | Public (dev only) | All | **Non-production only** (`404` in production) |

### `GET /health` Response (`200 OK`)
```json
{
  "ok": true,
  "service": "ddr-api",
  "version": "0.1.0",
  "environment": "development",
  "timestamp": "2026-12-22T15:50:00.000Z"
}
```

### `GET /api/v1/meta/adapters` Response (`200 OK`, non-production only)
```json
{
  "environment": "development",
  "adapters": {
    "storage": "local",
    "cache": "memory",
    "rateLimit": "memory",
    "sms": "dev_simulator",
    "email": "console",
    "payment": "unconfigured"
  },
  "warnings": [
    "Using in-memory cache/rate-limit (non-distributed; dev only)."
  ]
}
```

*No credentials, tokens, or secrets are ever returned by any endpoint.*

---

## Phase 2 Public Website Dev Endpoint (`apps/web`)

| Method | Endpoint | Purpose | Auth | Production Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/enquiries` | Validates `AdmissionEnquirySchema` (`zod`) in local development; returns `201 { status: "received_dev_only", persisted: false, referenceId: "DEV-ENQ-*" }` (ephemeral memory buffer, no SMS/email/DB) | Public | **Fail-closed `503`** until Phase 4 backend persistence is wired |
