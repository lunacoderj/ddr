# Next Steps

1. **Owner Approval of Phase 0** — Confirm directory name, adapter strategy, and free-tier plan.
2. **Owner Institutional Data Pack** — Supply official logo, colors, college names/addresses/phones, affiliations, real courses, durations, fees, faculty, policies (see `docs/owner-data-checklist.md`).
3. **Phase 1: Design System & UI/UX** — Explore public website, mobile entry (Explore as Public / Login), and portal layouts using `StitchMCP`; finalize `packages/design-tokens`.
4. **Phase 2: Public Website (`apps/web`)** — Install Next.js + Tailwind; build responsive public pages for Paramedical, Nursing, and Physiotherapy with honest empty states.
5. **Phase 3: Android Public App (`apps/mobile`)** — Scaffold Expo SDK app via `@expo/agent-cli`; configure pnpm Metro resolution; build public experience + entry choice screen.
6. **Phase 4: Backend & Database (`apps/api`, `packages/db`)** — Configure Drizzle schema + Supabase Free dev Postgres; add core public & CMS API routes with caching & pagination.
7. **Phase 5: Authentication & User Management** — Production-grade auth + RBAC + isolated dev OTP simulator testing + session security.
8. **Phase 6: Admin & Principal Dashboard (`apps/admin`)** — Multi-college management, CMS for empty states, user/role administration, audit log viewer.
9. **Phase 7: Faculty & Student Portals** — Attendance, notices, timetables, materials, grades/results (empty-state ready).
10. **Phase 8: Fees & Accountant Portal** — Razorpay Test Mode orders, Web Crypto HMAC webhook verification, idempotent ledger & receipts.
11. **Phase 9: Notifications & Reporting** — Push (FCM/Expo Push), email/SMS adapter integration, reports & exports.
12. **Phase 10: Security, Performance & Testing** — RBAC penetration checks, load testing (500 concurrent users), automated E2E/regression suite.
13. **Phase 11: Deployment & Launch** — Upgrade paid infrastructure where needed, Razorpay Live Mode, DLT SMS, Play Store build & launch.
