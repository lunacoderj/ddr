"use client";

import { ApiClientError } from "@ddr/api-client";
import {
  formatPaiseToInr,
  parseInrToPaise,
  type FeeComponentRecord,
  type FeeStructureDetail,
  type FeeStructureStatus,
} from "@ddr/contracts";
import { formatDateIst } from "@ddr/utils";

function formatTsIst(iso: string): string {
  try {
    return `${formatDateIst(iso)} ${new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: true }).format(new Date(iso))}`;
  } catch {
    return iso;
  }
}
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  CheckCircle2,
  Edit3,
  History,
  Layers,
  ListChecks,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ConfirmDialog, Modal } from "@/components/Dialogs";
import { FormField } from "@/components/FormControls";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StatusStates";
import { useToast } from "@/components/Toast";
import { INPUT_CLASS, StatusBadge, TEXTAREA_CLASS } from "@/components/students/student-ui";
import { useAdminAuth } from "@/lib/admin-auth-context";

type DetailTab = "summary" | "components" | "installments" | "history";

interface DraftInstallment {
  installmentNumber: number;
  name: string;
  amount: string;
  dueDate: string;
  sequenceOrder: number;
  isActive: boolean;
}

export function FeeStructureDetailView({ id }: { id: string }) {
  const { getApiClient } = useAdminAuth();
  const { showToast } = useToast();

  const [detail, setDetail] = useState<FeeStructureDetail | null>(null);
  const [tab, setTab] = useState<DetailTab>("summary");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Edit summary state
  const [editName, setEditName] = useState("");
  const [editTotal, setEditTotal] = useState("");
  const [editEffDate, setEditEffDate] = useState("");
  const [editDesc, setEditDesc] = useState("");

  // Component modal
  const [compModalOpen, setCompModalOpen] = useState(false);
  const [editingComp, setEditingComp] = useState<FeeComponentRecord | null>(null);
  const [compError, setCompError] = useState<string | null>(null);
  const [compCode, setCompCode] = useState("");
  const [compLabel, setCompLabel] = useState("");
  const [compDesc, setCompDesc] = useState("");
  const [compAmount, setCompAmount] = useState("");
  const [compMandatory, setCompMandatory] = useState(true);
  const [compActive, setCompActive] = useState(true);
  const [compOrder, setCompOrder] = useState("0");

  // Delete component confirm
  const [deleteCompTarget, setDeleteCompTarget] = useState<FeeComponentRecord | null>(null);

  // Status transition confirm
  const [statusTarget, setStatusTarget] = useState<FeeStructureStatus | null>(null);

  // Installment editor state
  const [draftInsts, setDraftInsts] = useState<DraftInstallment[]>([]);
  const [instError, setInstError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    const client = getApiClient();
    if (!client) {
      setError("Backend API client is not configured.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await client.adminGetFeeStructure(id);
      const d = res.data;
      setDetail(d);
      setEditName(d.name);
      setEditTotal(d.totalAmount);
      setEditEffDate(d.effectiveDate ?? "");
      setEditDesc(d.description ?? "");
      setDraftInsts(
        d.installments.length > 0
          ? d.installments.map((i) => ({
              installmentNumber: i.installmentNumber,
              name: i.name,
              amount: i.amount,
              dueDate: i.dueDate ?? "",
              sequenceOrder: i.sequenceOrder,
              isActive: i.isActive,
            }))
          : [],
      );
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not load fee structure.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient, id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const instSummary = useMemo(() => {
    if (!detail) return { valid: false, sumStr: "0.00", diffStr: "0.00", parseError: false };
    try {
      const totalPaise = parseInrToPaise(detail.totalAmount);
      let sum = 0n;
      for (const row of draftInsts) {
        if (!row.isActive) continue;
        sum += parseInrToPaise(row.amount || "0");
      }
      return {
        valid: draftInsts.length > 0 && sum === totalPaise,
        sumStr: formatPaiseToInr(sum),
        diffStr: formatPaiseToInr(totalPaise - sum),
        parseError: false,
      };
    } catch {
      return { valid: false, sumStr: "—", diffStr: "—", parseError: true };
    }
  }, [detail, draftInsts]);

  async function saveSummary() {
    if (!detail) return;
    const client = getApiClient();
    if (!client) return;
    setBusy(true);
    try {
      const res = await client.adminUpdateFeeStructure(detail.id, {
        name: editName.trim(),
        totalAmount: editTotal.trim(),
        effectiveDate: editEffDate || null,
        description: editDesc.trim() || null,
      });
      setDetail(res.data);
      showToast("Fee structure updated.", "success");
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Update failed.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function confirmStatusChange() {
    if (!detail || !statusTarget) return;
    const client = getApiClient();
    if (!client) return;
    setBusy(true);
    try {
      const res = await client.adminUpdateFeeStructureStatus(detail.id, {
        status: statusTarget,
        reason: `Transitioned to ${statusTarget} via Super Admin portal`,
      });
      setDetail(res.data);
      setStatusTarget(null);
      showToast(`Fee structure marked ${statusTarget}.`, "success");
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Status update failed.", "error");
    } finally {
      setBusy(false);
    }
  }

  function openAddComponent() {
    setEditingComp(null);
    setCompError(null);
    setCompCode("");
    setCompLabel("");
    setCompDesc("");
    setCompAmount("");
    setCompMandatory(true);
    setCompActive(true);
    setCompOrder(String(detail?.components.length ?? 0));
    setCompModalOpen(true);
  }

  function openEditComponent(c: FeeComponentRecord) {
    setEditingComp(c);
    setCompError(null);
    setCompCode(c.code);
    setCompLabel(c.label);
    setCompDesc(c.description ?? "");
    setCompAmount(c.amount);
    setCompMandatory(c.isMandatory);
    setCompActive(c.isActive);
    setCompOrder(String(c.displayOrder));
    setCompModalOpen(true);
  }

  async function submitComponent() {
    if (!detail) return;
    const client = getApiClient();
    if (!client) return;
    setCompError(null);
    try {
      parseInrToPaise(compAmount);
    } catch {
      setCompError("Enter a valid non-negative INR decimal amount (e.g. 5000.00).");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        code: compCode.trim().toUpperCase(),
        label: compLabel.trim(),
        description: compDesc.trim() || null,
        amount: compAmount.trim(),
        isMandatory: compMandatory,
        isActive: compActive,
        displayOrder: Number(compOrder) || 0,
      };
      if (editingComp) {
        await client.adminUpdateFeeComponent(editingComp.id, payload);
        showToast("Component updated.", "success");
      } else {
        await client.adminAddFeeComponent(detail.id, payload);
        showToast("Component added.", "success");
      }
      setCompModalOpen(false);
      await loadDetail();
    } catch (err) {
      setCompError(err instanceof ApiClientError ? err.message : "Could not save component.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeleteComponent() {
    if (!deleteCompTarget) return;
    const client = getApiClient();
    if (!client) return;
    setBusy(true);
    try {
      await client.adminDeleteFeeComponent(deleteCompTarget.id);
      setDeleteCompTarget(null);
      showToast("Component removed.", "success");
      await loadDetail();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Cannot delete component.", "error");
    } finally {
      setBusy(false);
    }
  }

  function addInstallmentRow() {
    const nextNum = draftInsts.length + 1;
    setDraftInsts((prev) => [
      ...prev,
      {
        installmentNumber: nextNum,
        name: `Installment ${nextNum}`,
        amount: "",
        dueDate: "",
        sequenceOrder: nextNum,
        isActive: true,
      },
    ]);
  }

  async function saveInstallments() {
    if (!detail) return;
    const client = getApiClient();
    if (!client) return;
    setInstError(null);
    if (!instSummary.valid) {
      setInstError(
        `Active installment sum (INR ${instSummary.sumStr}) must equal fee structure total (INR ${detail.totalAmount}) exactly. Difference: INR ${instSummary.diffStr}.`,
      );
      return;
    }
    setBusy(true);
    try {
      await client.adminReplaceFeeInstallments({
        feeStructureId: detail.id,
        installments: draftInsts.map((row, idx) => ({
          installmentNumber: row.installmentNumber,
          name: row.name.trim(),
          amount: row.amount.trim(),
          dueDate: row.dueDate || null,
          sequenceOrder: idx + 1,
          isActive: row.isActive,
        })),
      });
      showToast("Installment schedule saved and verified.", "success");
      await loadDetail();
    } catch (err) {
      setInstError(err instanceof ApiClientError ? err.message : "Could not save installment schedule.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingState label="Loading fee structure details..." />;
  if (error || !detail) return <ErrorState description={error ?? "Not found"} onRetry={() => void loadDetail()} />;

  const isArchived = detail.status === "archived";

  return (
    <div className="space-y-6">
      <div className="flex items-center">
        <Link
          href="/fees"
          className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-sm font-semibold"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Fee Configuration
        </Link>
      </div>

      <PageHeader
        title={detail.name}
        description={`${detail.collegeName} · ${detail.courseCode} (${detail.courseTitle}) · ${detail.academicYearLabel}${detail.semesterLabel ? ` · ${detail.semesterLabel}` : ""}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={detail.status} />
            {!isArchived ? (
              <>
                {detail.status !== "active" ? (
                  <button
                    type="button"
                    onClick={() => setStatusTarget("active")}
                    className="soft-btn-primary inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Activate
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setStatusTarget("inactive")}
                    className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold"
                  >
                    Deactivate
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setStatusTarget("archived")}
                  className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold"
                >
                  <Archive className="h-4 w-4" aria-hidden="true" />
                  Archive
                </button>
              </>
            ) : null}
          </div>
        }
      />

      {/* Exact Totals Strip */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="soft-card rounded-2xl p-4">
          <p className="text-xs uppercase tracking-wide text-on-surface-variant">Configured Total (INR)</p>
          <p className="font-mono-tabular mt-1 text-2xl font-bold text-on-surface">{detail.totalAmount}</p>
        </div>
        <div className="soft-card rounded-2xl p-4">
          <p className="text-xs uppercase tracking-wide text-on-surface-variant">Active Components Sum</p>
          <p className="font-mono-tabular mt-1 text-2xl font-bold text-on-surface">{detail.activeComponentsTotal}</p>
          <p className="mt-1 text-xs text-on-surface-variant">Variance: INR {detail.componentVariance}</p>
        </div>
        <div className="soft-card rounded-2xl p-4">
          <p className="text-xs uppercase tracking-wide text-on-surface-variant">Active Installments Sum</p>
          <p className="font-mono-tabular mt-1 text-2xl font-bold text-on-surface">{detail.activeInstallmentsTotal}</p>
          <p className={`mt-1 text-xs font-medium ${detail.installmentsMatched ? "text-success" : "text-warning"}`}>
            {detail.installmentCount === 0
              ? "No schedule configured"
              : detail.installmentsMatched
                ? "Exact match"
                : `Variance: INR ${detail.installmentVariance}`}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2" role="tablist">
        {[
          { id: "summary" as const, label: "Summary", icon: Edit3 },
          { id: "components" as const, label: `Components (${detail.components.length})`, icon: ListChecks },
          { id: "installments" as const, label: `Installments (${detail.installments.length})`, icon: Layers },
          { id: "history" as const, label: `History (${detail.auditHistory.length})`, icon: History },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold ${
                tab === t.id ? "soft-btn-primary" : "soft-btn-secondary"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === "summary" ? (
        <div className="soft-card space-y-4 rounded-2xl p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="ed-name" label="Structure Name" required>
              <input id="ed-name" disabled={isArchived} value={editName} onChange={(e) => setEditName(e.target.value)} className={INPUT_CLASS} />
            </FormField>
            <FormField id="ed-total" label="Total Fee (INR)" required>
              <input id="ed-total" disabled={isArchived} value={editTotal} onChange={(e) => setEditTotal(e.target.value)} className={`${INPUT_CLASS} font-mono-tabular`} />
            </FormField>
            <FormField id="ed-eff" label="Effective Date">
              <input id="ed-eff" type="date" disabled={isArchived} value={editEffDate} onChange={(e) => setEditEffDate(e.target.value)} className={INPUT_CLASS} />
            </FormField>
            <div className="flex flex-col justify-end text-xs text-on-surface-variant">
              <p>Assigned Student Records: <strong className="font-mono-tabular text-on-surface">{detail.assignmentCount}</strong></p>
              <p className="mt-1">Archived fee structures preserve historical financial integrity permanently.</p>
            </div>
          </div>
          <FormField id="ed-desc" label="Description">
            <textarea id="ed-desc" rows={3} disabled={isArchived} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} className={TEXTAREA_CLASS} />
          </FormField>
          {!isArchived ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveSummary()}
              className="soft-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 text-sm font-semibold disabled:opacity-50"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              Save Changes
            </button>
          ) : null}
        </div>
      ) : null}

      {tab === "components" ? (
        <div className="space-y-4">
          {!isArchived ? (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={openAddComponent}
                className="soft-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Component
              </button>
            </div>
          ) : null}
          {detail.components.length === 0 ? (
            <EmptyState
              title="No fee components configured"
              description="Add approved components such as tuition, laboratory, library, examination, or other fees. Nothing is hardcoded as mandatory."
            />
          ) : (
            <div className="soft-card overflow-x-auto rounded-2xl">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-outline-variant bg-surface-container-low/70 text-xs uppercase tracking-wide text-on-surface-variant">
                  <tr>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Component</th>
                    <th className="px-4 py-3 text-right">Amount (INR)</th>
                    <th className="px-4 py-3">Requirement</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/60">
                  {detail.components.map((c) => (
                    <tr key={c.id}>
                      <td className="font-mono-tabular px-4 py-3 text-on-surface-variant">{c.displayOrder}</td>
                      <td className="font-mono-tabular px-4 py-3 font-semibold text-on-surface">{c.code}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-on-surface">{c.label}</p>
                        {c.description ? <p className="text-xs text-on-surface-variant">{c.description}</p> : null}
                      </td>
                      <td className="font-mono-tabular px-4 py-3 text-right font-semibold text-on-surface">{c.amount}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={c.isMandatory ? "mandatory" : "optional"} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={c.isActive ? "active" : "inactive"} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {!isArchived ? (
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditComponent(c)}
                              className="soft-btn-secondary inline-flex h-11 w-11 items-center justify-center rounded-xl"
                              aria-label={`Edit ${c.label}`}
                            >
                              <Edit3 className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteCompTarget(c)}
                              className="soft-btn-secondary inline-flex h-11 w-11 items-center justify-center rounded-xl text-error"
                              aria-label={`Delete ${c.label}`}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {tab === "installments" ? (
        <div className="soft-card space-y-4 rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-on-surface">Installment Schedule Template</h2>
              <p className="text-xs text-on-surface-variant">
                Configure single payment or multiple installments. Active amounts must sum to exactly{" "}
                <strong className="font-mono-tabular text-on-surface">INR {detail.totalAmount}</strong>. Amounts are never silently adjusted.
              </p>
            </div>
            {!isArchived ? (
              <button
                type="button"
                onClick={addInstallmentRow}
                className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Installment
              </button>
            ) : null}
          </div>

          {instError ? (
            <p className="rounded-xl bg-error-container px-3 py-2 text-xs font-medium text-on-error-container">
              {instError}
            </p>
          ) : null}

          {draftInsts.length === 0 ? (
            <EmptyState
              title="No installment rows added"
              description="Click 'Add Installment' to create a single-payment or multi-installment schedule matching the total INR amount."
            />
          ) : (
            <div className="space-y-3">
              {draftInsts.map((row, idx) => (
                <div key={idx} className="grid gap-3 rounded-xl bg-surface-container-low p-3 sm:grid-cols-12 sm:items-end">
                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-xs font-semibold text-on-surface-variant">Name</label>
                    <input
                      disabled={isArchived}
                      value={row.name}
                      onChange={(e) =>
                        setDraftInsts((prev) => prev.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r)))
                      }
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-xs font-semibold text-on-surface-variant">Amount (INR)</label>
                    <input
                      disabled={isArchived}
                      value={row.amount}
                      placeholder="0.00"
                      onChange={(e) =>
                        setDraftInsts((prev) => prev.map((r, i) => (i === idx ? { ...r, amount: e.target.value } : r)))
                      }
                      className={`${INPUT_CLASS} font-mono-tabular`}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-xs font-semibold text-on-surface-variant">Due Date</label>
                    <input
                      type="date"
                      disabled={isArchived}
                      value={row.dueDate}
                      onChange={(e) =>
                        setDraftInsts((prev) => prev.map((r, i) => (i === idx ? { ...r, dueDate: e.target.value } : r)))
                      }
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2 sm:col-span-2">
                    {!isArchived ? (
                      <button
                        type="button"
                        onClick={() => setDraftInsts((prev) => prev.filter((_, i) => i !== idx))}
                        className="soft-btn-secondary inline-flex h-11 w-11 items-center justify-center rounded-xl text-error"
                        aria-label={`Remove installment ${idx + 1}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Live exact BigInt sum readout */}
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs font-semibold ${
              instSummary.valid
                ? "border-success/40 bg-success-container/35 text-on-surface"
                : "border-warning/40 bg-warning-container/35 text-on-surface"
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              {instSummary.valid ? (
                <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-warning" aria-hidden="true" />
              )}
              Active Sum: <span className="font-mono-tabular">INR {instSummary.sumStr}</span> / Total:{" "}
              <span className="font-mono-tabular">INR {detail.totalAmount}</span>
            </span>
            <span className="font-mono-tabular">Difference: INR {instSummary.diffStr}</span>
          </div>

          {!isArchived && draftInsts.length > 0 ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveInstallments()}
              className="soft-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 text-sm font-semibold disabled:opacity-50"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              Save Installment Schedule
            </button>
          ) : null}
        </div>
      ) : null}

      {tab === "history" ? (
        detail.auditHistory.length === 0 ? (
          <EmptyState title="No audit history yet" description="Changes to this fee structure and its components will appear here." />
        ) : (
          <div className="soft-card overflow-x-auto rounded-2xl">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-outline-variant bg-surface-container-low/70 uppercase tracking-wide text-on-surface-variant">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/60">
                {detail.auditHistory.map((h) => (
                  <tr key={h.id}>
                    <td className="font-mono-tabular whitespace-nowrap px-4 py-3 text-on-surface-variant">
                      {formatTsIst(h.createdAtIso)}
                    </td>
                    <td className="px-4 py-3 font-semibold text-on-surface">{h.action}</td>
                    <td className="px-4 py-3 text-on-surface-variant">{h.entityType}</td>
                    <td className="px-4 py-3 text-on-surface-variant">{h.actorName ?? h.actorRole ?? "System"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}

      {/* Component Modal */}
      <Modal
        open={compModalOpen}
        title={editingComp ? "Edit Fee Component" : "Add Fee Component"}
        onClose={() => setCompModalOpen(false)}
        footer={
          <>
            <button type="button" onClick={() => setCompModalOpen(false)} className="soft-btn-secondary min-h-[44px] rounded-xl px-4 text-sm font-semibold">
              Cancel
            </button>
            <button type="button" disabled={busy} onClick={() => void submitComponent()} className="soft-btn-primary min-h-[44px] rounded-xl px-5 text-sm font-semibold disabled:opacity-50">
              {busy ? "Saving..." : editingComp ? "Save Changes" : "Add Component"}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          {compError ? (
            <p className="rounded-xl bg-error-container px-3 py-2 text-xs font-medium text-on-error-container">
              {compError}
            </p>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="fc-code" label="Code" required>
              <input id="fc-code" value={compCode} onChange={(e) => setCompCode(e.target.value)} placeholder="e.g. TUITION" className={`${INPUT_CLASS} uppercase`} />
            </FormField>
            <FormField id="fc-amt" label="Amount (INR)" required>
              <input id="fc-amt" value={compAmount} onChange={(e) => setCompAmount(e.target.value)} placeholder="0.00" className={`${INPUT_CLASS} font-mono-tabular`} />
            </FormField>
          </div>
          <FormField id="fc-label" label="Component Name" required>
            <input id="fc-label" value={compLabel} onChange={(e) => setCompLabel(e.target.value)} className={INPUT_CLASS} />
          </FormField>
          <FormField id="fc-desc" label="Description">
            <textarea id="fc-desc" rows={2} value={compDesc} onChange={(e) => setCompDesc(e.target.value)} className={TEXTAREA_CLASS} />
          </FormField>
          <FormField id="fc-order" label="Display Order">
            <input id="fc-order" type="number" min={0} value={compOrder} onChange={(e) => setCompOrder(e.target.value)} className={INPUT_CLASS} />
          </FormField>
          <div className="flex flex-wrap gap-3">
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-surface-container-low px-3 text-sm">
              <input type="checkbox" checked={compMandatory} onChange={(e) => setCompMandatory(e.target.checked)} className="h-4 w-4 accent-primary" />
              Mandatory
            </label>
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-surface-container-low px-3 text-sm">
              <input type="checkbox" checked={compActive} onChange={(e) => setCompActive(e.target.checked)} className="h-4 w-4 accent-primary" />
              Active
            </label>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteCompTarget)}
        title="Delete Fee Component?"
        message={
          deleteCompTarget
            ? `Remove "${deleteCompTarget.label}"? Components attached to structures with student fee assignments cannot be deleted — deactivate them instead.`
            : ""
        }
        confirmLabel="Delete"
        destructive
        onConfirm={() => void confirmDeleteComponent()}
        onCancel={() => setDeleteCompTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(statusTarget)}
        title={`Change Status to "${statusTarget ?? ""}"?`}
        message={
          statusTarget === "archived"
            ? "Archiving preserves this fee structure permanently for historical audit integrity. Archived structures cannot be edited or reactivated."
            : `Update "${detail.name}" status to ${statusTarget ?? ""}? This action is audited.`
        }
        confirmLabel={statusTarget === "archived" ? "Archive Permanently" : "Confirm"}
        destructive={statusTarget === "archived"}
        onConfirm={() => void confirmStatusChange()}
        onCancel={() => setStatusTarget(null)}
      />
    </div>
  );
}
