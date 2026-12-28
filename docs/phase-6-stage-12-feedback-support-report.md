# Phase 6 — Stage 12: Feedback & Support System Report

**Status:** PASS (local PGlite + API + Admin/Web UI + typecheck verified)
**Date:** 2026-12-27

## 1. Scope Implemented

- **Additive Migration:** `packages/db/migrations/0007_phase6_feedback_and_payment_feedback.sql` + `rollback/0007_phase6_rollback.sql`
- **New Enums:** `feedback_category`, `feedback_status`, `feedback_priority`
- **New RLS Tables:**
  - `feedback_tickets`
  - `feedback_messages` (append-only via `prevent_mutation()` trigger)
  - `feedback_attachments` (CHECK `<= 5 MB`, private storage key only)
- **Drizzle Schema:** `packages/db/src/schema/feedback.ts`
- **Shared Contracts:** `packages/contracts/src/feedback.ts`
- **Repository:** `packages/db/src/repositories/feedback-repository.ts`
- **API Router:** `apps/api/src/routes/feedback.ts` (`/api/v1/feedback/**`)
- **API Client:** typed methods in `packages/api-client/src/index.ts`
- **Admin UI (13th Nav Module):**
  - `apps/admin/src/lib/navigation.ts` (added `Feedback & Support` → `/feedback`)
  - `apps/admin/src/components/AdminLayout.tsx` (`MessageSquareText` icon)
  - `apps/admin/src/components/feedback/FeedbackConsoleView.tsx`
  - `apps/admin/src/components/feedback/FeedbackDetailView.tsx`
  - `apps/admin/src/app/feedback/page.tsx` & `apps/admin/src/app/feedback/[id]/page.tsx`
- **Web UI (Student & Faculty):**
  - `apps/web/src/app/portal/support/page.tsx` (submit ticket, list own, reply thread, private attachment upload)
  - Linked from `apps/web/src/app/portal/[role]/page.tsx` for `student` and `faculty`

## 2. Security & Data Integrity Enforcements

- Only `student` and `faculty` may create tickets and list/reply strictly to their own tickets.
- Cross-user ticket read, reply, and attachment download return `403`/`404`.
- `principal` and `accountant` are denied access to private user support tickets (`403`).
- `super_admin` can filter across colleges/roles/categories/statuses, reply, update status/priority (all audited).
- Attachments validate MIME (`image/png`, `image/jpeg`, `image/webp`, `application/pdf`, `text/plain`), sanitize filenames, enforce `<= 5 MB`, verify ticket ownership before writing to `StorageProvider` (`MEDIA_BUCKET` R2 binding in Cloudflare, ephemeral local in dev), and serve only via authenticated API route.
- Conversation messages are append-only at the PostgreSQL trigger level (`UPDATE`/`DELETE` rejected).
- Zero fabricated tickets or sample statistics.

## 3. Verification Status

- `apps/admin` navigation unit tests (`13/13` implemented): **PASS (3/3)**
- `phase6-stages11-16-auth-feedback.test.ts` feedback isolation, reply, append-only trigger, private attachment upload/cross-user `403`/admin download: **PASS**
