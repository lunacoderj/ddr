"use client";

import { ArrowLeft, Construction } from "lucide-react";
import Link from "next/link";
import { findNavItemByPath } from "@/lib/navigation";
import { PageHeader } from "./StatusStates";

export function UpcomingStageView({ path }: { path: string }) {
  const item = findNavItemByPath(path);
  const title = item?.label ?? "Upcoming Module";
  const stage = item?.plannedStage ?? "Upcoming Phase 6 Stage";
  const description =
    item?.description ?? "This administrative module is scheduled for a future Phase 6 stage.";

  return (
    <>
      <PageHeader
        title={title}
        description={description}
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: title }]}
        eyebrow={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-warning-container px-3 py-1 text-xs font-semibold text-on-warning-container">
            <Construction className="h-3.5 w-3.5" aria-hidden="true" />
            Coming in upcoming Stage · {stage}
          </span>
        }
      />

      <section className="soft-card rounded-2xl p-6">
        <h2 className="text-base font-bold text-on-surface">
          Module Not Yet Implemented
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-on-surface-variant">
          Only the Super Admin application shell, authentication guard, reusable UI foundation, and
          real database-connected Dashboard are delivered in <strong>Phase 6 — Stage 2</strong>.
          No placeholder CRUD forms or mock institutional records are exposed on this route.
        </p>
        <div className="soft-inset mt-5 rounded-xl p-4 text-xs leading-5 text-on-surface-variant">
          <p className="font-semibold text-on-surface">Scheduled delivery:</p>
          <p className="mt-1">
            {stage} — {description}
          </p>
        </div>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Dashboard
        </Link>
      </section>
    </>
  );
}
