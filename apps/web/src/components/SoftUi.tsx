import { GraduationCap } from "lucide-react";
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
export { SoftModal } from "./SoftModal";

export type SoftTone = "purple" | "blue" | "teal" | "amber" | "rose" | "violet" | "neutral";

const ICON_WELL_TONES: Record<SoftTone, string> = {
  purple: "bg-paramedical-container text-on-paramedical-container",
  teal: "bg-nursing-container text-on-nursing-container",
  blue: "bg-physio-container text-on-physio-container",
  violet: "bg-accent-container text-on-accent-container",
  amber: "bg-warning-container text-on-warning-container",
  rose: "bg-error-container text-on-error-container",
  neutral: "bg-surface-container-high text-on-surface-variant",
};

const BADGE_TONES: Record<SoftTone, string> = {
  purple: "bg-paramedical-container text-on-paramedical-container",
  teal: "bg-nursing-container text-on-nursing-container",
  blue: "bg-physio-container text-on-physio-container",
  violet: "bg-accent-container text-on-accent-container",
  amber: "bg-warning-container text-on-warning-container",
  rose: "bg-error-container text-on-error-container",
  neutral: "bg-surface-container-high text-on-surface-variant",
};

const ACCENT_BAR_TONES: Record<SoftTone, string> = {
  purple: "bg-primary",
  teal: "bg-success",
  blue: "bg-secondary",
  violet: "bg-primary-container",
  amber: "bg-warning",
  rose: "bg-error",
  neutral: "bg-outline",
};

export function SoftIconWell({
  children,
  tone = "violet",
  size = "md",
  className = "",
}: {
  children: ReactNode;
  tone?: SoftTone;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const sizeClass =
    size === "sm" ? "h-9 w-9 rounded-xl" : size === "lg" ? "h-14 w-14 rounded-2xl" : "h-11 w-11 rounded-[14px]";
  return (
    <span
      className={`soft-icon-well inline-flex shrink-0 items-center justify-center ${sizeClass} ${ICON_WELL_TONES[tone]} ${className}`}
      aria-hidden="true"
    >
      <span className="relative z-10 inline-flex items-center justify-center">{children}</span>
    </span>
  );
}

export function DdrLogoMark({ size = "md" }: { size?: "sm" | "md" }) {
  const dims = size === "sm" ? "h-9 w-9 rounded-xl" : "h-10 w-10 rounded-[13px]";
  return (
    <span
      className={`soft-icon-well inline-flex shrink-0 items-center justify-center bg-primary text-on-primary ${dims}`}
      aria-hidden="true"
    >
      <GraduationCap className="relative z-10 h-5 w-5" />
    </span>
  );
}

export function SoftCard({
  children,
  className = "",
  padding = "md",
}: {
  children: ReactNode;
  className?: string;
  padding?: "none" | "sm" | "md" | "lg";
}) {
  const padClass =
    padding === "none" ? "" : padding === "sm" ? "p-4" : padding === "lg" ? "p-6 sm:p-8" : "p-6";
  return <div className={`soft-card rounded-[22px] ${padClass} ${className}`}>{children}</div>;
}

export function ElevatedCard({
  children,
  accentTone,
  interactive = false,
  className = "",
}: {
  children: ReactNode;
  accentTone?: SoftTone;
  interactive?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`soft-elevated relative overflow-hidden rounded-[24px] p-6 ${
        interactive ? "soft-elevated-hover" : ""
      } ${className}`}
    >
      {accentTone ? (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-0 h-1 ${ACCENT_BAR_TONES[accentTone]}`}
        />
      ) : null}
      {children}
    </div>
  );
}

export function softButtonClasses(
  variant: "primary" | "secondary" | "hero" | "heroGhost" = "primary",
  size: "md" | "lg" = "md",
): string {
  const base =
    "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-2xl font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-55";
  const sz = size === "lg" ? "min-h-[48px] px-6 text-sm" : "min-h-[44px] px-4 text-sm";
  const v =
    variant === "secondary"
      ? "soft-btn-secondary"
      : variant === "hero"
        ? "soft-btn-hero"
        : variant === "heroGhost"
          ? "soft-btn-hero-ghost"
          : "soft-btn-primary";
  return `${base} ${sz} ${v}`;
}

export function SoftButton({
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "hero" | "heroGhost";
  size?: "md" | "lg";
}) {
  return (
    <button {...props} className={`${softButtonClasses(variant, size)} ${className}`}>
      {children}
    </button>
  );
}

export function DashboardStatCard({
  label,
  value,
  hint,
  icon,
  tone = "violet",
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon: ReactNode;
  tone?: SoftTone;
}) {
  return (
    <ElevatedCard className="h-full" accentTone={tone}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
            {label}
          </p>
          <p className="font-mono-tabular mt-2 text-2xl font-bold text-on-surface sm:text-3xl">
            {value}
          </p>
        </div>
        <SoftIconWell tone={tone}>{icon}</SoftIconWell>
      </div>
      {hint ? <p className="mt-2 text-xs leading-5 text-on-surface-variant">{hint}</p> : null}
    </ElevatedCard>
  );
}

export function SectionContainer({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`mx-auto max-w-[1280px] px-4 py-12 sm:px-6 lg:py-16 ${className}`}>
      {children}
    </section>
  );
}

export function SoftInput({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`soft-input min-h-[48px] w-full rounded-xl px-4 text-sm text-on-surface placeholder:text-on-surface-variant/70 ${className}`}
    />
  );
}

export function SoftSelect({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={`soft-input min-h-[48px] w-full rounded-xl px-4 text-sm text-on-surface ${className}`}
    />
  );
}

export function SoftTextarea({
  className = "",
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={`soft-input w-full rounded-xl px-4 py-3 text-sm text-on-surface placeholder:text-on-surface-variant/70 ${className}`}
    />
  );
}

export function StatusBadge({
  children,
  tone = "violet",
  className = "",
}: {
  children: ReactNode;
  tone?: SoftTone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-white/50 px-3 py-1 text-xs font-semibold shadow-sm ${BADGE_TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
