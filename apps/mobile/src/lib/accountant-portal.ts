import {
  AccountantChangePasswordSchema,
  type AuthSessionUser,
  type CollegeFeeOverview,
  type CollegeSlug,
  type NotificationItem,
} from "@ddr/contracts";
import { mergeItemsById } from "./principal-portal.ts";
import {
  formatPaiseInr,
  parseInrToPaise,
  type StudentTone,
} from "./student-portal.ts";

/**
 * Pure TypeScript Accountant Portal helpers (zero React Native runtime imports
 * so unit tests execute cleanly under `node --experimental-strip-types --test`).
 *
 * Security invariants:
 * - Never treat a cached/locally stored `workstationVerified` flag as proof.
 *   `evaluateAccountantAccess` requires `isLiveVerified === true` (fresh `GET /api/v1/auth/me`).
 * - Backend RBAC and workstation enforcement remain the authoritative boundary.
 * - All INR math uses exact integer paise (`bigint`) — zero floating-point drift.
 * - Missing or failed overview data MUST remain `null` (never rendered as `₹0.00`).
 */

export const ACCOUNTANT_COLLEGES: ReadonlyArray<{
  slug: CollegeSlug;
  shortLabel: string;
  fullName: string;
  accentHex: string;
  tone: StudentTone;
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
  },
];

const VALID_COLLEGE_SLUGS = new Set<string>(ACCOUNTANT_COLLEGES.map((c) => c.slug));

export type AccountantAccessState =
  | "unauthenticated"
  | "unverified_session"
  | "forbidden_role"
  | "inactive_account"
  | "no_college"
  | "must_change_password"
  | "workstation_unverified"
  | "authorized";

export interface AccountantAccessDecision {
  state: AccountantAccessState;
  collegeSlug: CollegeSlug | null;
  reason: string;
}

export function getAccountantCollegeMeta(slug: CollegeSlug) {
  return ACCOUNTANT_COLLEGES.find((c) => c.slug === slug) ?? ACCOUNTANT_COLLEGES[0]!;
}

/**
 * Resolves the accountant's single assigned college slug from backend identity.
 * Prefers `user.accountant.assignedCollegeSlugs` over `user.collegeSlugs`.
 */
export function getAccountantAssignedCollege(
  user: AuthSessionUser | null | undefined,
): CollegeSlug | null {
  if (!user) return null;
  const candidates =
    user.accountant?.assignedCollegeSlugs?.length
      ? user.accountant.assignedCollegeSlugs
      : user.collegeSlugs;
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const first = candidates[0];
  return typeof first === "string" && VALID_COLLEGE_SLUGS.has(first)
    ? (first as CollegeSlug)
    : null;
}

/**
 * Evaluates Accountant Portal entry strictly against a LIVE backend-confirmed
 * `GET /api/v1/auth/me` user object. Cached SecureStore flags are rejected.
 */
export function evaluateAccountantAccess(
  liveUser: AuthSessionUser | null | undefined,
  isLiveVerified: boolean,
): AccountantAccessDecision {
  if (!liveUser) {
    return {
      state: "unauthenticated",
      collegeSlug: null,
      reason: "Please sign in with an active provisioned Accountant account.",
    };
  }
  if (!isLiveVerified) {
    return {
      state: "unverified_session",
      collegeSlug: null,
      reason:
        "Live backend session and workstation verification could not be confirmed. Cached device state is never accepted as proof.",
    };
  }
  if (!liveUser.roles.includes("accountant")) {
    return {
      state: "forbidden_role",
      collegeSlug: null,
      reason: "Only users holding the accountant role can access the Accountant Portal.",
    };
  }
  if (liveUser.accountStatus !== "active") {
    return {
      state: "inactive_account",
      collegeSlug: null,
      reason: `Your accountant account status is "${liveUser.accountStatus}". Contact institutional administration.`,
    };
  }
  const collegeSlug = getAccountantAssignedCollege(liveUser);
  if (!collegeSlug) {
    return {
      state: "no_college",
      collegeSlug: null,
      reason: "No constituent college is currently assigned to this accountant account.",
    };
  }
  if (liveUser.mustChangePassword === true) {
    return {
      state: "must_change_password",
      collegeSlug,
      reason:
        "Your account requires a password change before accessing institutional fee resources.",
    };
  }
  const wsVerified =
    liveUser.workstationVerified === true &&
    liveUser.accountant?.workstationVerified === true;
  if (!wsVerified) {
    return {
      state: "workstation_unverified",
      collegeSlug,
      reason:
        "Backend confirmation of an approved institutional workstation is required to access college fee records.",
    };
  }
  return {
    state: "authorized",
    collegeSlug,
    reason: "Authorized",
  };
}

export function canAccessAccountantPortal(
  liveUser: AuthSessionUser | null | undefined,
  isLiveVerified: boolean,
): boolean {
  return evaluateAccountantAccess(liveUser, isLiveVerified).state === "authorized";
}

// ============================================================================
// Dashboard Aggregate Overview (EXACTLY the 6 backend fields + safe derivation)
// ============================================================================

export interface AccountantCollegeOverviewSummary {
  collegeSlug: CollegeSlug;
  totalAssignedNetRaw: string;
  totalCapturedPaymentsRaw: string;
  assignedPaise: bigint;
  capturedPaise: bigint;
  uncollectedPaise: bigint;
  overpaidPaise: bigint;
  totalAssignedFormatted: string;
  totalCapturedFormatted: string;
  uncollectedFormatted: string;
  overpaidFormatted: string;
  collectionPct: number | null;
  hasNegativeValue: boolean;
  hasDataAnomaly: boolean;
  assignmentCount: number;
  paymentCount: number;
  receiptCount: number;
}

/**
 * Parses and validates `GET /api/v1/fees/college/:collegeSlug/overview`.
 * Returns `null` if the payload is missing, malformed, or belongs to a different college.
 */
export function parseAccountantCollegeOverview(
  overview: CollegeFeeOverview | null | undefined,
  expectedCollegeSlug: CollegeSlug,
): AccountantCollegeOverviewSummary | null {
  if (!overview || typeof overview !== "object") return null;
  if (overview.collegeSlug !== expectedCollegeSlug) return null;
  if (
    typeof overview.totalAssignedNet !== "string" ||
    typeof overview.totalCapturedPayments !== "string"
  ) {
    return null;
  }

  const decimalRe = /^-?\d+(?:\.\d+)?$/;
  if (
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

  const safeCount = (n: unknown) =>
    typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.trunc(n) : 0;

  return {
    collegeSlug: overview.collegeSlug,
    totalAssignedNetRaw: overview.totalAssignedNet,
    totalCapturedPaymentsRaw: overview.totalCapturedPayments,
    assignedPaise,
    capturedPaise,
    uncollectedPaise,
    overpaidPaise,
    totalAssignedFormatted: formatPaiseInr(assignedPaise),
    totalCapturedFormatted: formatPaiseInr(capturedPaise),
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
// Notification Pagination & Read-State Helpers
// ============================================================================

export function mergeUniqueNotifications(
  existing: readonly NotificationItem[],
  incoming: readonly NotificationItem[],
): NotificationItem[] {
  return mergeItemsById(existing, incoming);
}

export function applyNotificationMarkRead(
  items: readonly NotificationItem[],
  currentUnreadCount: number,
  notificationId: string,
  nowIso: string,
): { items: NotificationItem[]; unreadCount: number; didChange: boolean } {
  let didChange = false;
  const nextItems = items.map((n) => {
    if (n.id !== notificationId || n.isRead) return n;
    didChange = true;
    return { ...n, isRead: true, readAtIso: n.readAtIso ?? nowIso };
  });
  return {
    items: nextItems,
    unreadCount: didChange ? Math.max(0, currentUnreadCount - 1) : currentUnreadCount,
    didChange,
  };
}

export function applyNotificationMarkAllRead(
  items: readonly NotificationItem[],
  nowIso: string,
): { items: NotificationItem[]; unreadCount: 0 } {
  return {
    items: items.map((n) => ({
      ...n,
      isRead: true,
      readAtIso: n.readAtIso ?? nowIso,
    })),
    unreadCount: 0,
  };
}

// ============================================================================
// Password Change Validation (wraps existing @ddr/contracts schema)
// ============================================================================

export function validateAccountantPasswordChange(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}):
  | { ok: true; data: { currentPassword: string; newPassword: string; confirmPassword: string } }
  | { ok: false; error: string } {
  const parsed = AccountantChangePasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Please check the entered password fields.",
    };
  }
  if (parsed.data.currentPassword === parsed.data.newPassword) {
    return {
      ok: false,
      error: "New password must be different from your current password.",
    };
  }
  return { ok: true, data: parsed.data };
}

// ============================================================================
// Honest Scope & Restriction Metadata (Zero fake modules or endpoints)
// ============================================================================

export const ACCOUNTANT_FEE_RULES_RESTRICTION =
  "Fee structure and policy read endpoints (/api/v1/admin/fees/*) are intentionally NOT called by this app because the Phase 1 audit found they do not enforce backend workstationVerified checks for accountants. Access remains restricted until an approved backend security update is deployed.";

export const ACCOUNTANT_UNSUPPORTED_MODULES: ReadonlyArray<{
  key: string;
  title: string;
  reason: string;
}> = [
  {
    key: "students",
    title: "Student Fee Directory & Balances",
    reason: "No college-scoped student fee list or balance API exists for accountants yet.",
  },
  {
    key: "assignments",
    title: "Fee Assignments & Installments",
    reason: "No accountant endpoints exist for student_fee_assignments or fee_installments.",
  },
  {
    key: "collections",
    title: "Collections, Offline Recording & Razorpay",
    reason: "No payment recording, Razorpay order/verify/webhook, or refund API routes exist yet.",
  },
  {
    key: "reconciliation",
    title: "Payment Reconciliation",
    reason: "No reconciliation or refunds_and_adjustments API routes are exposed yet.",
  },
  {
    key: "receipts",
    title: "Receipt History & PDF Downloads",
    reason: "Only aggregate receiptCount is returned; no receipt list, detail, or PDF endpoint exists.",
  },
  {
    key: "reports",
    title: "Financial Reports & Exports",
    reason: "No daily/monthly/course-wise/overdue report or CSV/PDF export APIs exist yet.",
  },
  {
    key: "fee_rules",
    title: "Fee Rules & Fine Policies",
    reason: "Restricted pending backend workstationVerified enforcement on /api/v1/admin/fees/*.",
  },
  {
    key: "ecdsa_enrollment",
    title: "Workstation Enrollment & ECDSA P-256 Signing",
    reason: "Planned for a future Expo dev build using native Android Keystore asymmetric keys.",
  },
  {
    key: "support",
    title: "Support Tickets & Audit Logs",
    reason: "Explicitly denied for accountants by backend RBAC (/api/v1/feedback/* & /api/v1/admin/audit/*).",
  },
];

// ============================================================================
// Pure Action Runners (unit-testable password change & sign-out transitions)
// ============================================================================

export async function runAccountantPasswordChange(deps: {
  input: { currentPassword: string; newPassword: string; confirmPassword: string };
  submit: (payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => Promise<{ changed: true; revokedSessions: number }>;
  logout: () => Promise<void>;
}): Promise<
  | { ok: true; revokedSessions: number }
  | { ok: false; error: string }
> {
  const validated = validateAccountantPasswordChange(deps.input);
  if (!validated.ok) return validated;
  try {
    const res = await deps.submit(validated.data);
    await deps.logout();
    return { ok: true, revokedSessions: res.revokedSessions };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message.trim()
          ? err.message
          : "Unable to change password right now.",
    };
  }
}
