"use client";

import { AlertCircle, Inbox, WifiOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { SoftIconWell, softButtonClasses } from "./SoftUi";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  variant = "default",
}: {
  eyebrow?: ReactNode;
  title: string;
  description: string;
  actions?: ReactNode;
  variant?: "default" | "nursing" | "physio";
}) {
  const heroVariant =
    variant === "nursing" ? "soft-hero-nursing" : variant === "physio" ? "soft-hero-physio" : "";

  return (
    <section className={`soft-hero ${heroVariant}`}>
      {/* Soft abstract floating orbs echoing mobile CurvedHero */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-12 h-56 w-56 rounded-full bg-white/5"
      />

      <div className="relative z-10 mx-auto max-w-[1280px] px-4 py-12 sm:px-6 lg:py-16">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            {eyebrow ? <div className="mb-3">{eyebrow}</div> : null}
            <h1 className="text-[28px] font-bold leading-[34px] tracking-[-0.3px] text-white sm:text-[40px] sm:leading-[46px]">
              {title}
            </h1>
            <p className="mt-3 text-base leading-7 text-white/85">{description}</p>
          </div>
          {actions ? <div className="flex flex-wrap gap-3 md:shrink-0">{actions}</div> : null}
        </div>
      </div>
    </section>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  actionHref,
  icon,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  icon?: ReactNode;
}) {
  return (
    <div
      role="status"
      className="soft-inset flex flex-col items-start gap-4 rounded-[22px] p-6 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3.5">
        <SoftIconWell tone="amber">
          {icon ?? <Inbox className="h-5 w-5" aria-hidden="true" />}
        </SoftIconWell>
        <div>
          <h3 className="text-base font-bold text-on-surface">{title}</h3>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-on-surface-variant">{description}</p>
        </div>
      </div>
      {actionLabel && actionHref ? (
        <Link href={actionHref} className={softButtonClasses("primary", "md")}>
          {actionLabel}
        </Link>
      ) : null}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  description,
  onRetry,
}: {
  title?: string;
  description: string;
  onRetry?: () => void;
}) {
  return (
    <div role="alert" className="soft-elevated rounded-[24px] p-6">
      <div className="flex items-start gap-3.5">
        <SoftIconWell tone="rose">
          <AlertCircle className="h-5 w-5" aria-hidden="true" />
        </SoftIconWell>
        <div>
          <h2 className="text-lg font-bold text-on-surface">{title}</h2>
          <p className="mt-1 text-sm leading-6 text-on-surface-variant">{description}</p>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className={`${softButtonClasses("primary", "md")} mt-4`}
            >
              Try again
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function OfflineBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center justify-center gap-2 border-b border-outline-variant bg-warning-container px-4 py-2 text-xs font-semibold text-on-warning-container"
    >
      <WifiOff className="h-4 w-4" aria-hidden="true" />
      <span>You appear to be offline. Some form actions are temporarily unavailable.</span>
    </div>
  );
}
