# Database

## Technology
- Engine: PostgreSQL (Supabase Free for dev; Supabase Pro for prod)
- ORM: Drizzle ORM (`packages/db`)
- Connection strategy: Pooled transaction URL (port 6543, `prepare: false`) for runtime Workers; direct URL (port 5432) for migrations only.

## Current Schema Status
**Phase 0 stub only.** No tables, migrations, or seed records have been created yet (scheduled for Phase 4).

## Planned Core Domains (Phase 4–8)
- Institutions & Colleges (`paramedical`, `nursing`, `physiotherapy`)
- Users, Roles, Sessions, OTP Challenges (dev/prod separated)
- Academic Structure (courses, batches, subjects, syllabi — owner-supplied only)
- CMS Content (notices, announcements, galleries, FAQs, admissions info, empty-state driven)
- Faculty & Student Profiles
- Attendance, Timetables, Study Materials, Assessments/Results
- Fee Structures, Invoices, Razorpay Payment Orders, Verified Payments, Receipts, Ledger
- Notifications & Immutable Audit Logs

## Data Integrity Rules
- Never seed fabricated student records, faculty names, courses, durations, syllabi, fee amounts, placements, or achievements.
- Store money in integer paise (`bigint` / `integer`), timestamps in UTC (displayed in IST `Asia/Kolkata`).
