import type {
  AdministrationOverview,
  AttendantCollegeSlot,
  AuditOutcome,
  AuthSessionUser,
  CollegeFeeOverview,
  CollegeSlug,
  NotificationItem,
  V1HealthData,
} from "@ddr/contracts";
import { mergeItemsById } from "./principal-portal.ts";
import {
  formatPaiseInr,
  parseInrToPaise,
  type StudentTone,
} from "./student-portal.ts";

/**
 * Pure TypeScript Super Admin Portal (Phase 2 Oversight) helpers.
 * Zero React Native runtime imports so unit tests run under `node --experimental-strip-types --test`.
 *
 * Security invariants:
 * - Requires LIVE backend `GET /api/v1/auth/me` confirmation (`isLiveVerified === true`).
 * - Super Admin does NOT use Accountant workstation verification.
 * - Strictly 3 constituent colleges (`nursing`, `paramedical`, `physiotherapy`).
 *   DDR Hospital belongs to Physiotherapy and is never a fourth college.
 * - Missing/failed numeric metrics format as `"—"`, NEVER misleading `0` / `₹0.00`.
 * - Never assumes private R2/admin media endpoints are publicly accessible.
 */

export const SUPER_ADMIN_COLLEGES: ReadonlyArray<{
  slug: CollegeSlug;
  shortLabel: string;
  fullName: string;
  accentHex: string;
  tone: StudentTone;
  note?: string;
}> = [
  {
    slug: "nursing",
    shortLabel: "Nursing",
    fullName: "DDR School of Nursing",
    accentHex: "#0F766E",
    tone: "teal",
  },
  {
    slug: "paramedical",
    shortLabel: "Paramedical",
    fullName: "DDR Para Medical College",
    accentHex: "#6D28D9",
    tone: "purple",
  },
  {
    slug: "physiotherapy",
    shortLabel: "Physiotherapy",
    fullName: "DDR Institute of Physiotherapy",
    accentHex: "#1D4ED8",
    tone: "blue",
    note: "Includes DDR Hospital (clinical attachment, not a separate college).",
  },
];

const APPROVED_COLLEGE_SLUGS = new Set<string>(SUPER_ADMIN_COLLEGES.map((c) => c.slug));

export type SuperAdminAccessState =
  | "unauthenticated"
  | "unverified_session"
  | "forbidden_role"
  | "inactive_account"
  | "authorized";

export interface SuperAdminAccessDecision {
  state: SuperAdminAccessState;
  reason: string;
}

export function getSuperAdminCollegeMeta(slug: CollegeSlug) {
  return SUPER_ADMIN_COLLEGES.find((c) => c.slug === slug) ?? SUPER_ADMIN_COLLEGES[0]!;
}

/**
 * Evaluates Super Admin Portal entry strictly against a LIVE backend-confirmed
 * `GET /api/v1/auth/me` user object. Super Admin is never blocked by Accountant
 * workstation verification.
 */
export function evaluateSuperAdminAccess(
  liveUser: AuthSessionUser | null | undefined,
  isLiveVerified: boolean,
): SuperAdminAccessDecision {
  if (!liveUser) {
    return {
      state: "unauthenticated",
      reason: "Please sign in with an active Super Admin account.",
    };
  }
  if (!isLiveVerified) {
    return {
      state: "unverified_session",
      reason:
        "Live backend verification could not be confirmed. Cached role flags cannot unlock Super Admin controls.",
    };
  }
  if (!liveUser.roles.includes("super_admin")) {
    return {
      state: "forbidden_role",
      reason: "Only users holding the super_admin role can enter the Super Admin Portal.",
    };
  }
  if (liveUser.accountStatus !== "active") {
    return {
      state: "inactive_account",
      reason: `Your account status is "${liveUser.accountStatus}". Only active Super Admin accounts are permitted.`,
    };
  }
  return {
    state: "authorized",
    reason: "Authorized",
  };
}

export function canAccessSuperAdminPortal(
  liveUser: AuthSessionUser | null | undefined,
  isLiveVerified: boolean,
): boolean {
  return evaluateSuperAdminAccess(liveUser, isLiveVerified).state === "authorized";
}

// ============================================================================
// Formatting & Honest Missing-vs-Zero Helpers
// ============================================================================

export function formatCount(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return Math.trunc(value).toLocaleString("en-IN");
}

export function formatCollectionPct(pct: number | null | undefined): string {
  if (typeof pct !== "number" || !Number.isFinite(pct)) return "Unavailable";
  return `${pct.toFixed(2)}%`;
}

export interface StudentCountCardModel {
  key: "active_accounts" | "all_profiles";
  label: string;
  value: string;
  sublabel: string;
}

/**
 * Separates the two distinct backend student metrics so they are never conflated:
 * - `dashboardActiveStudents`: active student accounts (profile active AND linked user active).
 * - `studentSummary`: all `student_profiles` rows (active profile status without user_profiles join + inactive).
 */
export function buildStudentCountCards(
  dashboardActiveStudents: number | null | undefined,
  studentSummary: { total: number; active: number; inactive: number } | null | undefined,
): [StudentCountCardModel, StudentCountCardModel] {
  return [
    {
      key: "active_accounts",
      label: "Active Student Accounts",
      value: formatCount(dashboardActiveStudents),
      sublabel:
        typeof dashboardActiveStudents === "number" && Number.isFinite(dashboardActiveStudents)
          ? "Active profile & login status"
          : "Dashboard summary unavailable",
    },
    {
      key: "all_profiles",
      label: "Student Profiles (All)",
      value: formatCount(studentSummary?.total),
      sublabel: studentSummary
        ? `${formatCount(studentSummary.active)} active · ${formatCount(studentSummary.inactive)} inactive profiles`
        : "Profile summary unavailable",
    },
  ];
}

export interface AttendantSlotCounts {
  totalSlots: number;
  activeAssigned: number;
  vacantSlots: number;
  historicalRecords: number;
}

export function computeAttendantSlotCounts(
  slots: readonly AttendantCollegeSlot[] | null | undefined,
): AttendantSlotCounts | null {
  if (!Array.isArray(slots)) return null;
  const approved = slots.filter((s) => APPROVED_COLLEGE_SLUGS.has(s.collegeSlug));
  let activeAssigned = 0;
  let historicalRecords = 0;
  for (const s of approved) {
    if (s.current && s.current.accountStatus === "active") {
      activeAssigned += 1;
    }
    if (Array.isArray(s.history)) {
      historicalRecords += s.history.length;
    }
  }
  return {
    totalSlots: approved.length,
    activeAssigned,
    vacantSlots: Math.max(0, approved.length - activeAssigned),
    historicalRecords,
  };
}

/**
 * Ensures college arrays never surface an unapproved fourth college slug.
 */
export function filterApprovedColleges<T extends { slug: string }>(
  items: readonly T[] | null | undefined,
): T[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    if (!APPROVED_COLLEGE_SLUGS.has(item.slug) || seen.has(item.slug)) continue;
    seen.add(item.slug);
    out.push(item);
  }
  return out;
}

const PUBLIC_ACADEMIC_MEDIA_PREFIX = "/api/v1/public/academic/media/";
const ADMIN_API_PREFIX_RE = /^\/api\/v1\/admin(?:\/|$)/i;

function hasUnsafePathSegment(pathname: string): boolean {
  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return true;
  }
  if (decoded.includes("\\") || decoded.includes("\0")) return true;
  const segments = decoded.split("/");
  if (segments.some((seg) => seg === ".." || seg === ".")) return true;
  return ADMIN_API_PREFIX_RE.test(decoded);
}

/**
 * Resolves only publicly displayable HTTPS image URLs.
 * - Accepts valid `https://` absolute URLs whose path does not target protected `/api/v1/admin` resources.
 * - Accepts safe relative `/api/v1/public/academic/media/...` paths resolved against an `https://` API base URL.
 * - Explicitly REJECTS `http://`, malformed URLs, embedded credentials, path traversal,
 *   relative or absolute `/api/v1/admin` paths, raw R2 keys, `data:`, `javascript:`, `file:`, and `//` URLs.
 */
export function resolvePublicDisplayImageUrl(
  rawUrl: string | null | undefined,
  apiBaseUrl: string | null,
): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed || trimmed.startsWith("//")) return null;

  if (trimmed.startsWith(PUBLIC_ACADEMIC_MEDIA_PREFIX)) {
    if (!apiBaseUrl || hasUnsafePathSegment(trimmed)) return null;
    try {
      const base = new URL(apiBaseUrl.trim());
      if (base.protocol !== "https:" || base.username || base.password) return null;
      const resolved = new URL(trimmed, base.origin);
      if (
        resolved.protocol !== "https:" ||
        resolved.origin !== base.origin ||
        !resolved.pathname.startsWith(PUBLIC_ACADEMIC_MEDIA_PREFIX) ||
        hasUnsafePathSegment(resolved.pathname)
      ) {
        return null;
      }
      return resolved.toString();
    } catch {
      return null;
    }
  }

  if (trimmed.startsWith("/")) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    if (hasUnsafePathSegment(parsed.pathname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

// ============================================================================
// Exact Integer-Paise Financial Aggregates (Never ₹0.00 when missing)
// ============================================================================

export interface SuperAdminCollegeFeeSummary {
  collegeSlug: CollegeSlug;
  assignedPaise: bigint;
  capturedPaise: bigint;
  uncollectedPaise: bigint;
  overpaidPaise: bigint;
  assignedFormatted: string;
  capturedFormatted: string;
  uncollectedFormatted: string;
  overpaidFormatted: string;
  collectionPct: number | null;
  hasNegativeValue: boolean;
  hasDataAnomaly: boolean;
  assignmentCount: number;
  paymentCount: number;
  receiptCount: number;
}

export function parseSuperAdminCollegeFeeOverview(
  overview: CollegeFeeOverview | null | undefined,
  expectedSlug: CollegeSlug,
): SuperAdminCollegeFeeSummary | null {
  if (!overview || typeof overview !== "object") return null;
  if (overview.collegeSlug !== expectedSlug) return null;
  const decimalRe = /^-?\d+(?:\.\d{1,2})?$/;
  if (
    typeof overview.totalAssignedNet !== "string" ||
    typeof overview.totalCapturedPayments !== "string" ||
    !decimalRe.test(overview.totalAssignedNet.trim()) ||
    !decimalRe.test(overview.totalCapturedPayments.trim())
  ) {
    return null;
  }
  const assignedPaise = parseInrToPaise(overview.totalAssignedNet);
  const capturedPaise = parseInrToPaise(overview.totalCapturedPayments);
  const hasNegativeValue = assignedPaise < 0n || capturedPaise < 0n;
  const overpaidPaise =
    !hasNegativeValue && capturedPaise > assignedPaise ? capturedPaise - assignedPaise : 0n;
  const uncollectedPaise =
    hasNegativeValue
      ? 0n
      : assignedPaise > capturedPaise
        ? assignedPaise - capturedPaise
        : 0n;
  const collectionPct =
    !hasNegativeValue && assignedPaise > 0n
      ? Math.round(Number((capturedPaise * 10000n) / assignedPaise)) / 100
      : null;
  const safeCount = (v: unknown) =>
    typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.trunc(v) : 0;

  return {
    collegeSlug: overview.collegeSlug,
    assignedPaise,
    capturedPaise,
    uncollectedPaise,
    overpaidPaise,
    assignedFormatted: formatPaiseInr(assignedPaise),
    capturedFormatted: formatPaiseInr(capturedPaise),
    uncollectedFormatted: formatPaiseInr(uncollectedPaise),
    overpaidFormatted: formatPaiseInr(overpaidPaise),
    collectionPct,
    hasNegativeValue,
    hasDataAnomaly: hasNegativeValue || overpaidPaise > 0n,
    assignmentCount: safeCount(overview.assignmentCount),
    paymentCount: safeCount(overview.paymentCount),
    receiptCount: safeCount(overview.receiptCount),
  };
}

// ============================================================================
// Audit Helpers & Defense-in-Depth Redaction
// ============================================================================

const SENSITIVE_KEY_RE =
  /password|secret|token|hash|otp|credential|authorization|cookie|private[_-]?key|apikey|api[_-]?key|salt/i;

export function redactSensitiveValue(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveValue(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactSensitiveValue(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

export function getAuditOutcomeMeta(outcome: AuditOutcome | string): {
  label: string;
  tone: StudentTone;
} {
  switch (outcome) {
    case "success":
      return { label: "Success", tone: "success" };
    case "failure":
      return { label: "Failure", tone: "error" };
    default:
      return { label: "Info", tone: "info" };
  }
}

export function mergeUniqueById<T extends { id: string }>(
  existing: readonly T[],
  incoming: readonly T[],
): T[] {
  return mergeItemsById(existing, incoming);
}

export function markNotificationItemRead(
  items: readonly NotificationItem[],
  notificationId: string,
  nowIso: string,
): { items: NotificationItem[]; didChange: boolean } {
  let didChange = false;
  const next = items.map((n) => {
    if (n.id !== notificationId || n.isRead) return n;
    didChange = true;
    return { ...n, isRead: true, readAtIso: n.readAtIso ?? nowIso };
  });
  return { items: next, didChange };
}

// ============================================================================
// System Health & Runtime Posture (Never Fabricates Health / Uptime / Secrets)
// ============================================================================

export interface PostureRow {
  label: string;
  value: string;
  tone?: StudentTone;
}

export function buildHealthPostureRows(
  health: V1HealthData | null | undefined,
  overview: AdministrationOverview | null | undefined,
): PostureRow[] {
  const rows: PostureRow[] = [
    {
      label: "API Health",
      value: health ? (health.status === "ok" ? "Healthy (ok)" : "Degraded") : "Unavailable",
      tone: health ? (health.status === "ok" ? "success" : "warning") : "warning",
    },
    {
      label: "Database Status",
      value: health ? health.database : "Unavailable",
      tone: health ? (health.database === "connected" ? "success" : "warning") : "warning",
    },
    {
      label: "Service / Version",
      value: health
        ? `${health.service} · v${health.version}`
        : overview
          ? `v${overview.runtime.appVersion}`
          : "Unavailable",
    },
    {
      label: "Environment",
      value: health?.environment ?? overview?.runtime.environment ?? "Unavailable",
    },
  ];

  if (overview) {
    const rt = overview.runtime;
    rows.push(
      { label: "Storage Adapter", value: rt.storageProvider },
      { label: "Cache Adapter", value: rt.cacheProvider },
      { label: "Rate Limit Adapter", value: rt.rateLimitProvider },
      { label: "Email Adapter", value: rt.emailProvider },
      { label: "SMS / OTP Adapter", value: `${rt.smsProvider} / ${rt.otpProvider}` },
      { label: "Payment Adapter", value: rt.paymentProvider },
      { label: "Database Mode", value: rt.databaseMode },
      { label: "Role Architecture", value: `${rt.roleModelCount} fixed login roles` },
      {
        label: "Append-Only Audit",
        value: rt.appendOnlyAuditEnabled ? "Enabled" : "Disabled",
        tone: rt.appendOnlyAuditEnabled ? "success" : "warning",
      },
    );
  }
  return rows;
}

export const SUPER_ADMIN_PHASE2_DEFERRED_ITEMS: ReadonlyArray<{
  key: string;
  title: string;
  phase: string;
  reason: string;
}> = [
  {
    key: "session_revoke",
    title: "User & Session Revocation",
    phase: "Phase 3",
    reason:
      "Intentionally excluded from Phase 2. Legacy POST /api/v1/admin/users/:userId/sessions/revoke has a documented Super Admin protection defect; Phase 3 will use /api/v1/admin/administration/* exclusively.",
  },
  {
    key: "account_provisioning",
    title: "Account Provisioning & Workstations",
    phase: "Phase 3",
    reason:
      "Creating/editing Principal, Accountant, Attendant, Student, and Workstation records is scheduled for Phase 3.",
  },
  {
    key: "academic_editing",
    title: "Course Editing & Media Uploads",
    phase: "Phase 4",
    reason:
      "Phase 2 exposes read-only college and course data only; creation, archiving, editing, and R2 media uploads belong to Phase 4.",
  },
  {
    key: "bulk_imports_ops",
    title: "Bulk Excel/CSV Import Uploads",
    phase: "Phase 4",
    reason:
      "Home displays read-only bulk import counts; job upload, mapping, and commit workflows are scheduled for Phase 4 (available on web admin).",
  },
  {
    key: "operational_finance",
    title: "Live Collections, Razorpay, Receipts & Refunds",
    phase: "Backend Pending",
    reason:
      "DB tables exist, but no backend API routes expose live payment collection, Razorpay checkout/webhooks, PDF receipts, or refund processing.",
  },
  {
    key: "cms_notifications",
    title: "CMS Authoring, Enquiry Triage & Broadcasts",
    phase: "Backend Pending",
    reason:
      "No backend write routes exist for notice/event/gallery CMS authoring, admin admission enquiry triage, or notification broadcasts/templates.",
  },
];
