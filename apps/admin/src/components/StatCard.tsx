import type { ReactNode } from "react";

export type StatAccent = "purple" | "blue" | "teal" | "amber" | "rose";

const ACCENT_STYLES: Record<StatAccent, string> = {
  purple: "bg-accent-container text-on-accent-container",
  blue: "bg-info-container text-on-info-container",
  teal: "bg-success-container text-on-success-container",
  amber: "bg-warning-container text-on-warning-container",
  rose: "bg-error-container text-on-error-container",
};

export function StatCard({
  label,
  value,
  hint,
  icon,
  accent = "purple",
}: {
  label: string;
  value: number | string;
  hint?: string;
  icon: ReactNode;
  accent?: StatAccent;
}) {
  return (
    <article className="soft-card rounded-2xl p-5 transition-transform duration-150 hover:-translate-y-0.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
            {label}
          </p>
          <p className="font-mono-tabular mt-2 text-3xl font-bold text-on-surface">{value}</p>
        </div>
        <span
          className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${ACCENT_STYLES[accent]}`}
          aria-hidden="true"
        >
          {icon}
        </span>
      </div>
      {hint ? <p className="mt-2.5 text-xs text-on-surface-variant">{hint}</p> : null}
    </article>
  );
}
