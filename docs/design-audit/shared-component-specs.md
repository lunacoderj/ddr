# Shared Component Specifications (Phase 1.1)

All specifications strictly bind to `@ddr/design-tokens` (Stitch project `3113432204029017224`).  
**Rules enforced across all components:**
- Use semantic CSS variables (`--ddr-*`) on web and `getNativeTheme(scheme)` on React Native / Expo — never hardcode hex values or `light-*` prefixes.
- No heavy gradients, gradient text, neon glows, or `backdrop-blur` glassmorphism.
- Minimum touch target **`44px`** (`--ddr-touch-min`), recommended **`48px`** (`--ddr-touch-rec`) on Android.
- Respect `prefers-reduced-motion` / Android reduced-motion setting.
- Pair every semantic status color with an icon + concise text label.

---

## 1. Text Inputs & Dropdowns (`TextField`, `TextArea`, `Select`)
- **Surface & Border:** `surface-container-lowest` (`#FFFFFF` light / `#100D14` dark), `1px solid outline-variant` (`#CCC3D4` / `#4A4452`), `radius-md` (`12px`).
- **Height:** `min-height: 44px` (`48px` on mobile touch forms). Horizontal padding `16px`.
- **Typography:** Label `label-md` (`12px`, `600`, `on-surface-variant`); input value `body-lg` (`16px` on mobile to prevent iOS/Android auto-zoom) / `body-md` (`14px` desktop density); helper/error `body-sm` (`12px`).
- **States:** Default · Hover (`outline`) · Focus (`2px` ring `primary` + `offset-2`) · Error (`error` border + `on-error-container` helper with icon) · Disabled (`opacity-50`, `surface-container`) · Read-only (`surface-container-low`).
- **Mobile (`@expo/ui`):** Prefer native Picker / BottomSheet menu for dropdowns where supported; fallback to accessible modal sheet on older Android versions.

## 2. OTP Input (`OtpInput` — 6-Digit)
- **Layout:** 6 equal cells (`48px × 52px` on mobile, `gap-gutter-sm` `8px`), `mono-md` (`Spline Sans Mono`, `tabular-nums`, centered).
- **Behavior:** `inputMode="numeric"`, `autocomplete="one-time-code"`, paste-full-6-digits support, auto-advance on digit entry, Backspace moves to previous cell.
- **States:** Empty · Active cell (`2px` `primary` border) · Filled · Verifying (disabled + spinner) · Invalid (`error` border + shake disabled under reduced motion) · Resend cooldown timer (`mono-sm`).
- **Security Note:** When `OTP_PROVIDER=dev_simulator` in non-production builds, display an unmistakable amber `warning-container` banner labeled `"DEV SIMULATOR — Not a real SMS"`. Never render preview codes in production.

## 3. Modal & Confirmation Dialogs (`Dialog`, `ConfirmDialog`, `BottomSheet`)
- **Web:** Centered dialog on scrim (`rgba(29, 26, 34, 0.48)`, **no `backdrop-blur`**), `surface-container-lowest`, `radius-lg` (`16px`), max-width `480px` (standard) / `640px` (form), padding `24px`, `surface-enter` `220ms` / `surface-exit` `150ms`.
- **Android / Mobile:** Native BottomSheet (`@expo/ui` / drag handle `36px × 4px`, `outline-variant`, `radius-xl` top corners).
- **Destructive Actions** (delete, fee void, device reset, logout): Require explicit verb button (`"Reset Device Lock"`, `"Void Receipt"`), optional typed reason input for financial/audit actions. Focus trap + `Escape` close + restore focus on web.

## 4. Toast Notifications (`Toast`, `ToastRegion`)
- **Placement:** Web top-right (desktop) / bottom-center above tab bar (mobile); Android snackbar above bottom tabs.
- **Styling:** `radius-md` (`12px`), `shadow-card`, `1px solid outline-variant`, left icon + text + optional Undo/Retry action + close button (`44px` hit area).
- **Semantic Variants:** `success-container`, `warning-container`, `error-container`, `info-container` (paired with `on-*-container` text and icon).
- **Accessibility:** `role="status"` (`aria-live="polite"`) for info/success, `role="alert"` (`aria-live="assertive"`) for errors. Auto-dismiss `4–6s` (errors persist until dismissed).

## 5. Loading Skeletons (`Skeleton`, `CardSkeleton`, `TableSkeleton`)
- **Colors:** `surface-container` → `surface-container-high` subtle pulse (`opacity` only, **disabled** under `prefers-reduced-motion`). No bright white shimmer gradients.
- **Geometry:** Match exact target shapes (`radius-sm` text lines, `radius-lg` cards, `radius-full` avatars/pills) to avoid Cumulative Layout Shift (CLS).
- **Accessibility:** `aria-busy="true"` on container, `aria-label="Loading..."`, hidden decorative bone nodes (`aria-hidden="true"`).

## 6. Empty, Error & Offline States (`EmptyState`, `ErrorState`, `OfflineBanner`)
- **Empty State:** Soft `surface-container-low` card with dashed `outline` border (`1px`), neutral icon, concise `title-md` heading, honest `body-md` explanation (e.g., *"Official course details have not been published yet."*), and optional primary CTA (Admin: *"Add Course"* / Public: *"Submit Enquiry"*).
- **Error State:** `error-container` icon badge, human-readable message (never raw stack traces or secrets), optional `mono-sm` support reference ID, and **Retry** primary button (`44px` min height).
- **Offline State:** Persistent top amber/warning strip (`"You're offline — showing saved information if available"`) with automatic reconnect detection + manual retry. Disables payment submission while offline.

## 7. Navigation & Sidebars
- **Public Website Top Navbar:** Sticky solid `surface-container-lowest` + `1px` bottom `outline-variant` (**no `backdrop-blur`**), `max-width: 1280px`, logo left, college links (`Paramedical`, `Nursing`, `Physiotherapy`, `Admissions`, `Notices`), primary `Login` button right. Mobile collapses to drawer (`44px` menu button).
- **Public Website Footer:** `surface-container-low` with institutional contact/address placeholders (owner-supplied only), quick links, legal links (`Privacy`, `Terms`, `Fee Policy`), and theme toggle.
- **Admin / Principal / Accountant / Super Admin Sidebar:** Persistent `260px` left rail (`--ddr-layout-sidebar-width`), `surface-container-lowest`, active item pill (`primary-container` / `accent-container` subtle tint + `primary` bold text & icon), strictly filtered by authenticated role. Collapses to slide-over drawer below `1024px`.
- **Android Mobile Bottom Tabs:** 4–5 tabs max (WhatsApp/Instagram clarity), `min-height: 64px` + safe-area inset, `48px` tap targets, clear active icon + `label-sm` text.

## 8. Pagination (`PaginationBar`)
- **Contract:** Driven by `normalizePagination()` (`page`, `limit <= 100`, `total` or cursor `nextCursor`).
- **UI:** Shows `"Showing X–Y of Z"`, Previous/Next buttons (`44px` min height), compact page selector on desktop, `"Load more"` button or infinite scroll sentinel on mobile Android lists.
- **States:** Disabled boundary buttons (`opacity-50`), loading spinner during page fetch, preserves search/filter query params in URL.

## 9. File Uploads (`FileDropzone`, `AttachmentList`)
- **Storage Adapter Compatibility:** Uploads via presigned URL or multipart API targeting `StorageProvider` (`local` dev adapter / `r2` Free & Paid).
- **Validation:** Explicit allowed MIME types (e.g., PDF, JPG, PNG, WebP) and max size displayed before selection; reject unsupported files client- and server-side.
- **States:** Idle (`dashed outline-variant`, `surface-container-low`) · Drag-over (`primary` border) · Uploading (linear progress bar, cancel button) · Uploaded (filename, size `mono-sm`, remove button) · Error (reason + retry).
- **Security:** Never expose R2 credentials or private bucket paths; serve private student/receipt docs via authorized short-lived signed URLs.

## 10. Search & Filter Controls (`SearchBar`, `FilterBar`, `FilterChip`)
- **Search Input:** `radius-full` or `radius-md`, leading search icon, debounced (`300ms`), clear (`×`) button (`44px` hit target).
- **Filter Chips:** Horizontal scrollable row on mobile, wrapping row on desktop. College filter chips use exact Stitch accents (`paramedical`, `nursing`, `physiotherapy`).
- **Reset:** Show `"Clear filters"` ghost button whenever any filter is active. Sync filters to URL query params on web for shareable/bookmarkable views.
