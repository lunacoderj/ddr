"use client";

const STATUS_BADGE_CLASSES: Record<string, string> = {
  active: "bg-success-container text-on-success-container",
  enrolled: "bg-success-container text-on-success-container",
  completed: "bg-success-container text-on-success-container",
  pending: "bg-warning-container text-on-warning-container",
  requested: "bg-warning-container text-on-warning-container",
  approved: "bg-info-container text-on-info-container",
  suspended: "bg-error-container text-on-error-container",
  rejected: "bg-error-container text-on-error-container",
  deactivated: "bg-surface-container-high text-on-surface-variant",
  transferred: "bg-surface-container-high text-on-surface-variant",
  draft: "bg-warning-container text-on-warning-container",
  unconfirmed: "bg-warning-container text-on-warning-container",
  inactive: "bg-surface-container-high text-on-surface-variant",
  archived: "bg-surface-container-high text-on-surface-variant",
  mandatory: "bg-accent-container text-on-accent-container",
  optional: "bg-surface-container-high text-on-surface-variant",
  uploaded: "bg-info-container text-on-info-container",
  mapped: "bg-info-container text-on-info-container",
  validating: "bg-warning-container text-on-warning-container",
  preview_ready: "bg-accent-container text-on-accent-container",
  committing: "bg-warning-container text-on-warning-container",
  completed_with_errors: "bg-warning-container text-on-warning-container",
  failed: "bg-error-container text-on-error-container",
  cancelled: "bg-surface-container-high text-on-surface-variant",
  valid: "bg-success-container text-on-success-container",
  invalid: "bg-error-container text-on-error-container",
  duplicate: "bg-warning-container text-on-warning-container",
  imported: "bg-success-container text-on-success-container",
  pending_approval: "bg-warning-container text-on-warning-container",
  revoked: "bg-error-container text-on-error-container",
  expired: "bg-surface-container-high text-on-surface-variant",
  success: "bg-success-container text-on-success-container",
  failure: "bg-error-container text-on-error-container",
  info: "bg-info-container text-on-info-container",
  published: "bg-success-container text-on-success-container",
};

export function StatusBadge({ status }: { status: string | null | undefined }) {
  const key = (status ?? "unknown").toLowerCase();
  const classes = STATUS_BADGE_CLASSES[key] ?? "bg-surface-container-high text-on-surface-variant";
  const label = key.replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());

  return (
    <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${classes}`}>
      {label}
    </span>
  );
}

export const INPUT_CLASS =
  "min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface placeholder:text-on-surface-variant/70 focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60";

export const SELECT_CLASS =
  "min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60";

export const TEXTAREA_CLASS =
  "min-h-[96px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest p-3 text-sm text-on-surface placeholder:text-on-surface-variant/70 focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60";
