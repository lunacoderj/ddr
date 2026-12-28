"use client";

import type { AcademicDependencySummary } from "@ddr/contracts";
import { AlertTriangle, Archive, Trash2 } from "lucide-react";
import { BTN_DANGER, BTN_SECONDARY } from "./AcademicShared";

interface DependencyDeleteModalProps {
  title: string;
  entityLabel: string;
  dependencies: AcademicDependencySummary | null;
  loading?: boolean;
  canArchive?: boolean;
  onConfirmDelete?: () => void;
  onConfirmArchive?: () => void;
  onClose: () => void;
}

export function DependencyDeleteModal({
  title,
  entityLabel,
  dependencies,
  loading = false,
  canArchive = false,
  onConfirmDelete,
  onConfirmArchive,
  onClose,
}: DependencyDeleteModalProps) {
  const blocked = dependencies ? !dependencies.canHardDelete : false;
  const breakdownEntries = dependencies
    ? Object.entries(dependencies.breakdown).filter(([, v]) => v > 0)
    : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dep-modal-title"
    >
      <div className="soft-card w-full max-w-md rounded-2xl p-6">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-error-container text-on-error-container">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 id="dep-modal-title" className="text-base font-bold text-on-surface">
              {title}
            </h2>
            <p className="mt-1 text-xs leading-5 text-on-surface-variant">{entityLabel}</p>
          </div>
        </div>

        {blocked ? (
          <div className="mt-4 rounded-xl border border-outline-variant bg-surface-container-low p-3.5 text-xs">
            <p className="font-semibold text-on-surface">
              Permanent deletion blocked — {dependencies?.totalDependents} dependent record(s) found:
            </p>
            <ul className="mt-2 space-y-1 text-on-surface-variant">
              {breakdownEntries.map(([k, v]) => (
                <li key={k} className="flex items-center justify-between">
                  <span className="capitalize">{k.replace(/_/g, " ")}</span>
                  <span className="font-semibold text-on-surface">{v}</span>
                </li>
              ))}
            </ul>
            {canArchive ? (
              <p className="mt-2.5 text-[11px] text-on-surface-variant">
                Archive this record instead to hide it from public pages while preserving all linked data.
              </p>
            ) : (
              <p className="mt-2.5 text-[11px] text-on-surface-variant">
                Remove or reassign the dependent records first before deleting.
              </p>
            )}
          </div>
        ) : (
          <p className="mt-4 text-xs leading-5 text-on-surface-variant">
            No dependent records were detected. This action will be permanently recorded in the audit log.
          </p>
        )}

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} className={BTN_SECONDARY} disabled={loading}>
            Cancel
          </button>
          {canArchive && onConfirmArchive ? (
            <button type="button" onClick={onConfirmArchive} className={BTN_SECONDARY} disabled={loading}>
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              Archive Instead
            </button>
          ) : null}
          {!blocked && onConfirmDelete ? (
            <button type="button" onClick={onConfirmDelete} className={BTN_DANGER} disabled={loading}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              {loading ? "Processing..." : "Confirm Delete"}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
