# UI Structure

## Current Status
**Phase 1.1 Verification in progress.** `@ddr/design-tokens` is implemented & unit-tested (`20/20` passing). Full Stitch raw 20-screen HTML inspection awaits manual export or working Stitch transport (see `docs/phase-1-design-audit-report.md`).

## Approved Role Model (Preserved — No Unapproved Roles Added)
- `super_admin` — Platform-wide administration, security & integrations
- `principal` — Group-wide institutional oversight (Paramedical, Nursing, Physiotherapy)
- `faculty` — Assigned classes, attendance marking, student academic updates
- `student` — Attendance, fees, notices, academic portal
- `accountant` — Fee collection, payment verification, receipts & ledger

> **Note:** No separate `College Admin` portal/role is proposed without explicit owner approval. *(Flagged for owner review: Phase 0 `packages/contracts/src/enums.ts` currently includes an unused `college_admin` enum string — confirm whether to remove it.)*

## Connected Google Stitch Project
- **Title:** DDR Unified Campus Platform
- **Project ID:** `3113432204029017224` (`projects/3113432204029017224`)
- **URL:** https://stitch.google.com/projects/3113432204029017224
- **Design System Asset:** `assets/canvas_node_node_1040310024649974208`
- **Single Source of Truth in Repo:** `packages/design-tokens/src/tokens.ts` → `tokens.css`, `tailwind-theme.css`, `tailwind-preset.ts`, `native.ts`.

## Design System Component Audit (4 Existing Stitch Sticker Sheets + 10 New Specs)
| Component | Source | Audit Findings |
| :--- | :--- | :--- |
| `Badge` | Stitch DS | Hardcoded `"3"` count in `badge-numeric`; dark overrides added in `darkSemanticOverrides`. |
| `Button` | Stitch DS | `44px` min height (Android OK). Replaced brittle `bg-light-primary` with adaptive `--ddr-primary`. |
| `Card` | Stitch DS | **UNVERIFIED CLAIM** in `card-elevated` (`"Government Recognised & Affiliated"`) — must NOT hardcode until verified. Verify `"allied health programs & labs"` claim. |
| `Table` | Stitch DS | Sample ID `"DDR-REF-001"` in `table-interactive`. Horizontal scroll wrapper verified. |
| **10 Shared Specs Added** | `docs/design-audit/shared-component-specs.md` | TextField/Select, 6-digit OTP Input, Dialog/Confirm/BottomSheet, Toast, Skeletons, Empty/Error/Offline states, Navigation/Sidebar/Tabs, Pagination, File Uploads, Search & Filter controls. |

## 20-Screen Audit Matrix (Metadata Audited; Raw HTML Pending Export)
| # | Screen Title | Screen ID | Viewport | Audit Status |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Website — Public Homepage | `node_17345236162728511551` | `1280×2090` | Metadata OK · Raw HTML blocked by StitchMCP frame limit |
| 2 | Website — Individual College & Courses | `node_16562925343031501829` | `1280×1024` | Metadata OK · Raw HTML blocked by StitchMCP frame limit |
| 3 | Website — Admission Enquiry | `node_1754892747718240717` | `1280×1024` | Metadata OK · Raw HTML blocked by StitchMCP frame limit |
| 4 | Mobile — Welcome (Public & Login) | `node_844198832552347332` | `390×884` | Metadata OK · Raw HTML blocked by StitchMCP frame limit |
| 5 | Mobile — Public Home | `node_14896512209104287634` | `390×1593` | Metadata OK · Raw HTML blocked by StitchMCP frame limit |
| 6 | Student — OTP Login & Device Lock | `node_8853674312465196879` | `390×884` | Metadata OK · Must pair with Device Change Request & Principal Reset flow |
| 7 | Mobile — Student Dashboard | `node_14616547301731878534` | `390×884` | Metadata OK · Raw HTML blocked by StitchMCP frame limit |
| 8 | Student — My Attendance | `node_7064582009269072385` | `390×884` | Metadata OK · Raw HTML blocked by StitchMCP frame limit |
| 9 | Student — Fees & Razorpay Payment | `node_6187969293978516889` | `390×884` | Metadata OK · Must include pending/reconciling/failed/receipt states (NO mock success) |
| 10 | Faculty — OTP Login | `node_2625192497675648394` | `390×884` | Metadata OK · Raw HTML blocked by StitchMCP frame limit |
| 11 | Faculty — Mobile Dashboard | `node_16360023664101548450` | `390×1237` | Metadata OK · Raw HTML blocked by StitchMCP frame limit |
| 12 | Faculty — Attendance Marking | `node_15646326384427969130` | `390×993` | Metadata OK · Raw HTML blocked by StitchMCP frame limit |
| 13 | Admin — Principal Dashboard | `node_17904985881668378520` | `1280×1024` | Metadata OK · Raw HTML blocked by StitchMCP frame limit |
| 14 | Principal — Faculty & Role Management | `node_10388350173632435998` | `1280×1024` | Metadata OK · Raw HTML blocked by StitchMCP frame limit |
| 15 | Principal — Fee & Accountant Management | `node_16034449078235382079` | `1280×1024` | Metadata OK · Raw HTML blocked by StitchMCP frame limit |
| 16 | Accountant — Login & Workstation Verification | `node_15232398455600583783` | `1280×1024` | Metadata OK · Must pair with Workstation Approval/Revocation flow |
| 17 | Accountant — College Dashboard | `node_16933850845440361957` | `1280×1024` | Metadata OK · Raw HTML blocked by StitchMCP frame limit |
| 18 | Accountant — Record Payment & Receipt | `node_12994983701842990365` | `1280×1024` | Metadata OK · Raw HTML blocked by StitchMCP frame limit |
| 19 | Super Admin — Platform Dashboard | `node_4834892585400295906` | `1280×1024` | Metadata OK · Raw HTML blocked by StitchMCP frame limit |
| 20 | Super Admin — Security & Integrations | `node_5738909188275110995` | `1280×1024` | Metadata OK · Never expose secrets in UI |

## Missing Screens & Workflows — Prioritized Classification

### A. Required Before Initial Implementation (Phase 2–3 Core Shell)
- **Public Website:** About Us / Mission / Governance, Notices & Announcements List + Detail, Contact & Campus Location, Legal Pages (Privacy Policy, Terms & Conditions, Fee/Refund Policy), Global `404` & Error pages.
- **Shared System States (Web + Android):** Skeleton loading states, honest empty states (zero fabricated data), network error + retry state, Android offline banner, confirmation dialogs, `403` Unauthorized & Session Expired views.
- **Entry & Auth Readiness:** Clearly labeled Dev-Only OTP Simulator banner (non-production builds only).

### B. Required in a Later Development Phase (Phases 5–9)
- **Auth & Device Security (Phase 5):** Student lost-phone / device-change request, Principal/Super Admin device-lock reset approval, Accountant workstation registration/revocation screen.
- **Admin / Principal / Super Admin (Phase 6):** **CMS Content Manager** (colleges, courses, syllabi, notices, legal copy — needed to replace empty states), Admission Enquiries pipeline, Student Enrollment & Bulk CSV Import (real owner data only), Immutable Audit Log viewer.
- **Faculty & Student Portals (Phase 7):** Student timetable, syllabus/study materials downloads, exam schedule & results, notices feed, receipt PDF viewer; Faculty timetable, attendance history/correction request, study material/notice publishing, assigned student directory, internal marks entry.
- **Accountant & Fees (Phase 8):** Fee structure & installment builder, pending dues/defaulters report & CSV export, Razorpay reconciliation queue (pending/failed/mismatched webhooks — **no mock success**), receipt void/refund approval log, daily collection summary.
- **Notifications (Phase 9):** Notifications inbox, push/email/SMS broadcast composer, delivery status log.

### C. Optional Enhancements (Post-Launch / Phase 10+)
- Admission enquiry status self-tracker (public reference code lookup)
- Campus photo gallery & facilities showcase (once owner supplies verified consented media)
- Student leave requests & grievance/helpdesk ticketing
- Multi-role switcher (only if users can hold >1 role simultaneously)
- Android app force-update / maintenance gate screen
- Notification preference granularity controls
- Dark/light manual toggle persistence across web & Android

## Planned Applications
- `apps/web` — Public institutional website (**Phase 2 complete**)
- `apps/mobile` — Android app with **Explore as Public** | **Login to Your Account** entry gate (**Phase 3 & 3.1 complete** — Colorful Neumorphic / Soft UI, curved heroes, floating rounded tab dock: `Home`, `Colleges`, `Courses`, `Notices`, `More`, plus nested `college/[slug]`, `course/[slug]`, `admissions`, `info/[topic]`, `login-info`, `+not-found`, and global `ErrorBoundary`)
- `apps/admin` — Unified role-guarded portal host (`/principal`, `/super-admin`, `/faculty`, `/student`, `/accountant`) (Phase 6–8)
