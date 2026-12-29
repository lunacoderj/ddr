# DDR Android — Phase 2: Dynamic Public Experience Completion Report

**Date:** 2026-12-29  
**Package:** `@ddr/mobile` (`apps/mobile`)  
**Mode:** Dynamic public API integration using existing `@ddr/api-client` and `@ddr/contracts` (zero invented endpoints, zero mock prod data, zero Firebase/Supabase/Cloudflare changes, zero commits/pushes/deploys).

---

## 1. Completed Features

| Screen / Module | File(s) | Implemented Functionality |
|---|---|---|
| Public API & URL Safety | `apps/mobile/src/lib/public-api.ts` | Reuses `@ddr/api-client` for `fetchNotices`, `fetchEvents`, `fetchFaculty`, `fetchFacultyFilterOptions`, `fetchColleges`, `fetchCourses`, and dynamic academic routes. Added `resolveMediaUrl()` (handles relative `/api/v1/public/academic/media/...` paths; rejects `javascript:`/`data:`/`//` schemes) and `isSafeExternalUrl()`. Propagates `500`/`503`/network errors honestly instead of swallowing them. |
| Home Screen | `apps/mobile/src/screens/home-screen.tsx` | Dynamically fetches published colleges (cover `SafeImage`, description, `associatedHospitalName`, course count), latest notices, and latest events via `Promise.allSettled`. Includes pull-to-refresh, `LoadingSkeleton`, `EmptyState`, `StatusBanner`, `ErrorState` + Retry, and direct navigation to college/course/notice/event screens. |
| Notices Screen | `apps/mobile/src/screens/notices-screen.tsx` | Connected to `GET /api/v1/public/notices`. Adds dynamic category filter pills, college filter, search, formatted `publishedAtIso` date, safe external attachment link (`Linking.openURL`), pull-to-refresh, `Clear Filters`, and loading/empty/error/retry states. |
| Colleges List | `apps/mobile/src/screens/colleges-screen.tsx` | Safe `try/catch` around `fetchDynamicColleges()`, `SafeImage` cover photos, `associatedHospitalName`, honest warning `StatusBanner` on unreachable API with baseline college fallback, and loading skeleton. |
| College Detail | `apps/mobile/src/screens/college-detail-screen.tsx` | Renders dynamic cover image, full `Campus & Facility Gallery` (`SafeImage` + category + title + description), affiliation/principal/address/phone/email/website contact card (safe `tel:`/`mailto:`/`https:` links), associated hospital card, courses list, departments list, faculty count, and safe loading/empty/error/retry states. |
| Course Detail | `apps/mobile/src/screens/course-detail-screen.tsx` | Renders cover image, **Download Course Syllabus (PDF)** button, duration/intake/eligibility, overview, admission info, career opportunities, nested **Curriculum Years → Semesters → Subjects** (`SubjectCard` with description, type, credits, theory/practical/clinical hours, subject syllabus PDF, and published resource links), full **Training & Internship** details (overview, duration, description, objectives, location, assessment method), and **Training & Lab Photographs** gallery. |
| Faculty Directory | `apps/mobile/src/screens/directory-screen.tsx` (`FacultyView`) | Connected to `GET /api/v1/public/faculty` and `GET /api/v1/public/faculty/filters`. Supports college, course, academic year, subject, and search filters. Displays photo (`SafeImage`), name, designation, department, qualification, gender, teaching experience years, experience summary, and assigned subjects. Remains strictly public (non-login). |
| Events & Achievements | `apps/mobile/src/screens/directory-screen.tsx` (`EventsView`) | Connected to `GET /api/v1/public/events` with college, kind (`all`/`event`/`achievement`), and search filters, formatted `eventDateIso`, `SafeImage`, loading/empty/error/retry states. |
| Admissions | `apps/mobile/src/screens/admissions-screen.tsx` | Replaced static course picker with live published courses (`fetchDynamicCourses(collegeSlug)`), added `Loading published courses…` indicator, preserved `AdmissionEnquirySchema` Zod validation, and submits through `POST /api/v1/public/enquiries` without claiming persistence unless confirmed. |
| API Integration Tests | `apps/mobile/src/lib/public-data.test.ts` | Preserved all 7 existing tests and added tests for `resolveMediaUrl`/`isSafeExternalUrl`, live `notices`/`events`/`faculty`/`faculty/filters` fetching, honest `503` error propagation, and enquiry failure handling (using isolated `globalThis.fetch` mocks). |

---

## 2. Backend Gaps Documented (Not Invented)
- **Public Facilities API (`GET /api/v1/public/facilities`)** — does **not** exist in `apps/api/src/routes/public.ts` (though `public.facilities` exists in `packages/db/src/schema/content.ts`). `FacilitiesView` shows an honest informational banner pointing users to college pages for facility photos.
- **Standalone Public Gallery API (`GET /api/v1/public/gallery`)** — does **not** exist in `apps/api/src/routes/public.ts`. College and course galleries are fully available via `/api/v1/public/academic/colleges/:slug` and `/courses/:slug`.
- **Live Supabase Migration `0010`** — previously returned `503` on `/api/v1/public/academic/colleges`; applying Migration `0010` on live Supabase is required for dynamic academic data to populate on device.
- **Windows Firewall TCP `8787`** — inbound rule required on Private network for physical Android phones on Wi-Fi to reach the local Wrangler API.

---

## 3. Verification Results
- `pnpm --filter @ddr/mobile typecheck`: **PASS (`0`)**
- `pnpm --filter @ddr/mobile test`: **PASS (`9/9` tests, `2/2` suites, 961 ms)**
- Expo Metro dev server: **Started (`pnpm --filter @ddr/mobile start --clear`)** for physical-device Expo Go testing.
