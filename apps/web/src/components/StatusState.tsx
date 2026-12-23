"use client";

import { AlertCircle, Inbox, WifiOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: ReactNode;
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <section className="border-b border-outline-variant/60 bg-surface-container-low">
      <div className="mx-auto max-w-[1280px] px-4 py-10 sm:px-6 lg:py-12">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            {eyebrow ? <div className="mb-3">{eyebrow}</div> : null}
            <h1 className="text-[28px] font-bold leading-[34px] tracking-[-0.25px] text-on-surface sm:text-[36px] sm:leading-[42px]">
              {title}
            </h1>
            <p className="mt-3 text-base leading-6 text-on-surface-variant">{description}</p>
          </div>
          {actions ? <div className="flex flex-wrap gap-3">{actions}</div> : null}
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
      className="flex flex-col items-start gap-4 rounded-lg border border-dashed border-outline bg-surface-container-low p-6 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-warning-container text-on-warning-container">
          {icon ?? <Inbox className="h-5 w-5" aria-hidden="true" />}
        </span>
        <div>
          <h3 className="text-base font-semibold text-on-surface">{title}</h3>
          <p className="mt-1 max-w-2xl text-sm text-on-surface-variant">{description}</p>
        </div>
      </div>
      {actionLabel && actionHref ? (
        <Link
          href={actionHref}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-md bg-primary px-5 py-2 text-sm font-semibold text-on-primary transition-colors duration-120 hover:bg-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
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
    <div
      role="alert"
      className="rounded-lg border border-outline-variant bg-surface-container-lowest p-6 shadow-card"
    >
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-error-container text-on-error-container">
          <AlertCircle className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-lg font-semibold text-on-surface">{title}</h2>
          <p className="mt-1 text-sm text-on-surface-variant">{description}</p>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-md bg-primary px-5 py-2 text-sm font-semibold text-on-primary transition-colors duration-120 hover:bg-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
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
