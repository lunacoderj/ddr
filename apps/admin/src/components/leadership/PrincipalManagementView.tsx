"use client";

import { ApiClientError } from "@ddr/api-client";
import type { AccountStatus, PrincipalOverview } from "@ddr/contracts";
import { formatDateIst } from "@ddr/utils";
import {
  AlertTriangle,
  Crown,
  Edit3,
  History,
  LogOut,
  Phone,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ConfirmDialog, Modal } from "@/components/Dialogs";
import { FormField } from "@/components/FormControls";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StatusStates";
import { useToast } from "@/components/Toast";
import { INPUT_CLASS, SELECT_CLASS, StatusBadge, TEXTAREA_CLASS } from "@/components/students/student-ui";
import { useAdminAuth } from "@/lib/admin-auth-context";

export function PrincipalManagementView() {
  const { getApiClient } = useAdminAuth();
  const { showToast } = useToast();

  const [data, setData] = useState<PrincipalOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Modals
  const [provisionOpen, setProvisionOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [completeMobileReqId, setCompleteMobileReqId] = useState<string | null>(null);

  // Provision / replace form
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [reason, setReason] = useState("");
  const [replaceConfirmed, setReplaceConfirmed] = useState(false);

  // Edit profile form
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");

  // Status form
  const [nextStatus, setNextStatus] = useState<AccountStatus>("active");
  const [statusReason, setStatusReason] = useState("");

  // Revoke sessions form
  const [revokeReason, setRevokeReason] = useState("");

  // Mobile change form
  const [newPhone, setNewPhone] = useState("");
  const [mobileReason, setMobileReason] = useState("");

  const loadOverview = useCallback(async () => {
    const client = getApiClient();
    if (!client) {
      setError("Backend API client is not configured.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await client.adminGetPrincipalOverview();
      setData(res.data);
    } catch (err) {
      setData(null);
      setError(err instanceof ApiClientError ? err.message : "Unable to load Principal overview.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const current = data?.current ?? null;
  const isReplacement = current !== null;

  const openProvisionModal = () => {
    setFullName("");
    setPhone("");
    setEmail("");
    setReason("");
    setReplaceConfirmed(false);
    setModalError(null);
    setProvisionOpen(true);
  };

  const handleProvision = async () => {
    const client = getApiClient();
    if (!client) return;
    if (isReplacement && !replaceConfirmed) {
      setModalError("Confirm explicit replacement of the active Principal account.");
      return;
    }
    setBusy(true);
    setModalError(null);
    try {
      const res = await client.adminProvisionPrincipal({
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim() || null,
        replaceExisting: isReplacement && replaceConfirmed,
        reason: reason.trim() || undefined,
      });
      setData(res.data);
      setProvisionOpen(false);
      showToast(
        isReplacement ? "Principal replaced atomically. Previous sessions revoked." : "Principal account provisioned.",
        "success",
      );
    } catch (err) {
      setModalError(err instanceof ApiClientError ? err.message : "Unable to provision Principal.");
    } finally {
      setBusy(false);
    }
  };

  const handleEdit = async () => {
    const client = getApiClient();
    if (!client || !current) return;
    setBusy(true);
    setModalError(null);
    try {
      const res = await client.adminUpdatePrincipalProfile(current.userId, {
        fullName: editName.trim(),
        email: editEmail.trim() || null,
      });
      setData(res.data);
      setEditOpen(false);
      showToast("Principal profile updated.", "success");
    } catch (err) {
      setModalError(err instanceof ApiClientError ? err.message : "Failed to update profile.");
    } finally {
      setBusy(false);
    }
  };

  const handleStatusUpdate = async () => {
    const client = getApiClient();
    if (!client || !current) return;
    if (statusReason.trim().length < 3) {
      setModalError("Provide a reason for the status transition.");
      return;
    }
    setBusy(true);
    setModalError(null);
    try {
      const res = await client.adminUpdatePrincipalStatus(current.userId, {
        status: nextStatus,
        reason: statusReason.trim(),
      });
      setData(res.data);
      setStatusOpen(false);
      showToast(`Principal account status updated to ${nextStatus}.`, "success");
    } catch (err) {
      setModalError(err instanceof ApiClientError ? err.message : "Failed to update status.");
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeSessions = async () => {
    const client = getApiClient();
    if (!client || !current) return;
    if (revokeReason.trim().length < 3) {
      setModalError("Provide a revocation reason.");
      return;
    }
    setBusy(true);
    setModalError(null);
    try {
      const res = await client.adminRevokePrincipalSessions(current.userId, revokeReason.trim());
      setRevokeOpen(false);
      showToast(`Revoked ${res.data.revokedSessions} active session(s).`, "success");
      await loadOverview();
    } catch (err) {
      setModalError(err instanceof ApiClientError ? err.message : "Failed to revoke sessions.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateMobileChange = async () => {
    const client = getApiClient();
    if (!client || !current) return;
    if (mobileReason.trim().length < 5) {
      setModalError("Provide a reason (minimum 5 characters).");
      return;
    }
    setBusy(true);
    setModalError(null);
    try {
      await client.adminCreatePrincipalMobileChange(current.userId, {
        newPhone: newPhone.trim(),
        reason: mobileReason.trim(),
      });
      setMobileOpen(false);
      showToast("Mobile change request created.", "success");
      await loadOverview();
    } catch (err) {
      setModalError(err instanceof ApiClientError ? err.message : "Failed to submit mobile change request.");
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteMobileChange = async () => {
    const client = getApiClient();
    if (!client || !current || !completeMobileReqId) return;
    setBusy(true);
    try {
      const res = await client.adminCompletePrincipalMobileChange(current.userId, completeMobileReqId);
      setCompleteMobileReqId(null);
      showToast(`Mobile updated. ${res.data.revokedSessions} active session(s) revoked.`, "success");
      await loadOverview();
    } catch (err) {
      setCompleteMobileReqId(null);
      showToast(err instanceof ApiClientError ? err.message : "Failed to complete mobile change.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Principal" }]}
        title="Principal Management"
        description="Govern the single active Principal account overseeing all three constituent colleges (Paramedical, Nursing, and Physiotherapy). Protected Super Admin accounts cannot be modified from Principal scope."
        actions={
          <>
            <button
              type="button"
              onClick={() => void loadOverview()}
              className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs font-semibold text-on-surface hover:bg-surface-container-low"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Refresh
            </button>
            <button
              type="button"
              onClick={openProvisionModal}
              className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl bg-primary px-4 text-xs font-semibold text-on-primary hover:opacity-90"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {current ? "Replace Principal" : "Provision Principal"}
            </button>
          </>
        }
      />

      <div className="soft-inset flex items-start gap-3 rounded-2xl p-4 text-xs leading-5 text-on-surface-variant">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        <span>
          <strong className="text-on-surface">Institution-wide rule:</strong> Strictly <strong>one active Principal</strong> exists across all three colleges. Replacing the Principal atomically archives the previous role assignment, revokes all active sessions, and logs both actions in audit history.
        </span>
      </div>

      {loading ? (
        <LoadingState label="Loading Principal oversight status..." />
      ) : error ? (
        <ErrorState description={error} onRetry={() => void loadOverview()} />
      ) : (
        <div className="space-y-6">
          {/* Current Active Principal */}
          <section className="soft-card rounded-2xl p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-on-surface">
                <Crown className="h-5 w-5 text-primary" aria-hidden="true" />
                Active Principal Account
              </h2>
              {current ? <StatusBadge status={current.accountStatus} /> : null}
            </div>

            {!current ? (
              <EmptyState
                icon={<Crown className="h-5 w-5" aria-hidden="true" />}
                title="No active Principal provisioned"
                description="Provision the single group-wide Principal account to enable cross-college oversight. No placeholder Principal records are preloaded."
                action={
                  <button
                    type="button"
                    onClick={openProvisionModal}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 text-xs font-semibold text-on-primary hover:opacity-90"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Provision Principal
                  </button>
                }
              />
            ) : (
              <div className="space-y-5">
                <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <dt className="text-xs text-on-surface-variant">Full Name</dt>
                    <dd className="font-bold text-on-surface">{current.fullName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-on-surface-variant">Registered Mobile (Masked)</dt>
                    <dd className="font-mono-tabular font-semibold text-on-surface">{current.maskedMobile ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-on-surface-variant">Email</dt>
                    <dd className="font-medium text-on-surface">{current.email ?? "Not provided"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-on-surface-variant">Coverage</dt>
                    <dd className="font-semibold text-on-surface">All 3 Colleges</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-on-surface-variant">Active Sessions</dt>
                    <dd className="font-mono-tabular text-xl font-bold text-primary">{current.activeSessionsCount}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-on-surface-variant">OTP Access</dt>
                    <dd className="font-semibold text-on-surface">
                      {current.accountStatus === "active" ? "Enabled (Registered Mobile)" : "Blocked"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-on-surface-variant">Provisioned On</dt>
                    <dd className="font-medium text-on-surface">{formatDateIst(current.assignedAtIso)}</dd>
                  </div>
                </dl>

                <div className="flex flex-wrap gap-2 border-t border-outline-variant pt-4">
                  <button
                    type="button"
                    onClick={() => { setEditName(current.fullName); setEditEmail(current.email ?? ""); setModalError(null); setEditOpen(true); }}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-low px-3.5 text-xs font-semibold text-on-surface hover:bg-surface-container"
                  >
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                    Edit Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => { setNewPhone(""); setMobileReason(""); setModalError(null); setMobileOpen(true); }}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-low px-3.5 text-xs font-semibold text-on-surface hover:bg-surface-container"
                  >
                    <Phone className="h-4 w-4 text-primary" aria-hidden="true" />
                    Change Mobile
                  </button>
                  <button
                    type="button"
                    onClick={() => { setNextStatus(current.accountStatus); setStatusReason(""); setModalError(null); setStatusOpen(true); }}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-low px-3.5 text-xs font-semibold text-on-surface hover:bg-surface-container"
                  >
                    <UserCheck className="h-4 w-4" aria-hidden="true" />
                    Update Status
                  </button>
                  <button
                    type="button"
                    onClick={() => { setRevokeReason(""); setModalError(null); setRevokeOpen(true); }}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-error/40 bg-error-container/40 px-3.5 text-xs font-semibold text-on-error-container hover:bg-error-container/70"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    Revoke Sessions
                  </button>
                  <button
                    type="button"
                    onClick={openProvisionModal}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 text-xs font-semibold text-on-primary hover:opacity-90"
                  >
                    Replace Principal
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Pending / Completed Mobile Change Requests */}
          {data && data.mobileChangeRequests.length > 0 ? (
            <section className="soft-card space-y-3 rounded-2xl p-5">
              <h2 className="flex items-center gap-2 text-base font-bold text-on-surface">
                <Phone className="h-4 w-4 text-primary" aria-hidden="true" />
                Mobile Change Requests
              </h2>
              <ul className="space-y-2">
                {data.mobileChangeRequests.map((req) => (
                  <li key={req.id} className="soft-inset flex flex-col gap-2 rounded-xl p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-mono-tabular text-xs font-semibold text-on-surface">{req.oldMobileE164} → {req.newMobileE164}</p>
                      <p className="text-xs text-on-surface-variant">{req.reason}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={req.status} />
                      {current && req.userId === current.userId && (req.status === "requested" || req.status === "approved") ? (
                        <button type="button" onClick={() => setCompleteMobileReqId(req.id)} className="min-h-[44px] rounded-xl bg-primary px-3 text-xs font-semibold text-on-primary">
                          Complete
                        </button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {/* History & Audit */}
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="soft-card space-y-3 rounded-2xl p-5">
              <h2 className="flex items-center gap-2 text-base font-bold text-on-surface">
                <ShieldAlert className="h-4 w-4 text-primary" aria-hidden="true" />
                Account History
              </h2>
              {!data || data.history.length === 0 ? (
                <EmptyState title="No Principal history" description="Past and current Principal appointments appear here." />
              ) : (
                <ul className="space-y-2">
                  {data.history.map((h) => (
                    <li key={`${h.userId}-${h.assignedAtIso}`} className="soft-inset flex items-center justify-between gap-2 rounded-xl p-3 text-xs">
                      <div>
                        <p className="font-semibold text-on-surface">{h.fullName}</p>
                        <p className="text-on-surface-variant">
                          {h.maskedMobile ?? "—"} · {formatDateIst(h.assignedAtIso)}
                          {h.revokedAtIso ? ` → ${formatDateIst(h.revokedAtIso)}` : " → Active"}
                        </p>
                      </div>
                      <StatusBadge status={h.roleActive ? h.accountStatus : "deactivated"} />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="soft-card space-y-3 rounded-2xl p-5">
              <h2 className="flex items-center gap-2 text-base font-bold text-on-surface">
                <History className="h-4 w-4 text-primary" aria-hidden="true" />
                Audit History
              </h2>
              {!data || data.auditHistory.length === 0 ? (
                <EmptyState title="No audit entries yet" description="Provisioning, replacement, status, and session actions appear here." />
              ) : (
                <ul className="space-y-2">
                  {data.auditHistory.map((a) => (
                    <li key={a.id} className="soft-inset flex items-center justify-between gap-2 rounded-xl p-3 text-xs">
                      <code className="font-semibold text-on-surface">{a.action}</code>
                      <span className="text-on-surface-variant">{formatDateIst(a.createdAtIso)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      {/* Provision / Replace Modal */}
      <Modal
        open={provisionOpen}
        title={isReplacement ? "Replace Active Principal" : "Provision Group-Wide Principal"}
        description={
          isReplacement
            ? "Replacing the active Principal is atomic: the outgoing account loses access and all active sessions immediately."
            : "Creates the single active Principal account overseeing Paramedical, Nursing, and Physiotherapy colleges."
        }
        onClose={() => setProvisionOpen(false)}
        footer={
          <>
            <button type="button" onClick={() => setProvisionOpen(false)} className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-semibold text-on-surface">
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleProvision()}
              className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60"
            >
              {busy ? "Processing..." : isReplacement ? "Confirm Replacement" : "Provision Principal"}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {modalError ? <p role="alert" className="rounded-xl bg-error-container p-3 text-xs text-on-error-container">{modalError}</p> : null}
          {isReplacement && current ? (
            <div role="alert" className="space-y-2 rounded-xl border border-warning/50 bg-warning-container/60 p-3 text-xs text-on-warning-container">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>
                  Current active Principal: <strong>{current.fullName}</strong> ({current.maskedMobile}). Proceeding will deactivate their Principal role, revoke <strong>{current.activeSessionsCount} active session(s)</strong>, and preserve their historical record.
                </p>
              </div>
              <label className="flex min-h-[44px] cursor-pointer items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={replaceConfirmed}
                  onChange={(e) => setReplaceConfirmed(e.target.checked)}
                  className="h-5 w-5 accent-primary"
                />
                I understand and explicitly confirm Principal replacement
              </label>
            </div>
          ) : null}
          <FormField id="pr-name" label="Full Name" required>
            <input id="pr-name" className={INPUT_CLASS} value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full legal name" />
          </FormField>
          <FormField id="pr-phone" label="Registered Mobile Number (OTP)" required>
            <input id="pr-phone" type="tel" className={INPUT_CLASS} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+919876543210" />
          </FormField>
          <FormField id="pr-email" label="Email Address">
            <input id="pr-email" type="email" className={INPUT_CLASS} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Optional email" />
          </FormField>
          {isReplacement ? (
            <FormField id="pr-reason" label="Handover / Replacement Reason">
              <textarea id="pr-reason" className={TEXTAREA_CLASS} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Recorded in audit & status history" />
            </FormField>
          ) : null}
        </div>
      </Modal>

      <Modal open={editOpen} title="Edit Principal Profile" onClose={() => setEditOpen(false)} footer={
        <>
          <button type="button" onClick={() => setEditOpen(false)} className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-semibold text-on-surface">Cancel</button>
          <button type="button" disabled={busy} onClick={() => void handleEdit()} className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60">Save</button>
        </>
      }>
        <div className="space-y-4">
          {modalError ? <p role="alert" className="rounded-xl bg-error-container p-3 text-xs text-on-error-container">{modalError}</p> : null}
          <FormField id="pr-edit-name" label="Full Name" required><input id="pr-edit-name" className={INPUT_CLASS} value={editName} onChange={(e) => setEditName(e.target.value)} /></FormField>
          <FormField id="pr-edit-email" label="Email"><input id="pr-edit-email" type="email" className={INPUT_CLASS} value={editEmail} onChange={(e) => setEditEmail(e.target.value)} /></FormField>
        </div>
      </Modal>

      <Modal open={statusOpen} title="Update Principal Account Status" onClose={() => setStatusOpen(false)} footer={
        <>
          <button type="button" onClick={() => setStatusOpen(false)} className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-semibold text-on-surface">Cancel</button>
          <button type="button" disabled={busy} onClick={() => void handleStatusUpdate()} className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60">Apply Status</button>
        </>
      }>
        <div className="space-y-4">
          {modalError ? <p role="alert" className="rounded-xl bg-error-container p-3 text-xs text-on-error-container">{modalError}</p> : null}
          <FormField id="pr-status" label="Status" required>
            <select id="pr-status" className={SELECT_CLASS} value={nextStatus} onChange={(e) => setNextStatus(e.target.value as AccountStatus)}>
              <option value="active">Active</option>
              <option value="pending">Pending</option>
              <option value="suspended">Suspended</option>
              <option value="deactivated">Deactivated</option>
            </select>
          </FormField>
          <FormField id="pr-status-reason" label="Reason" required>
            <textarea id="pr-status-reason" className={TEXTAREA_CLASS} value={statusReason} onChange={(e) => setStatusReason(e.target.value)} />
          </FormField>
        </div>
      </Modal>

      <Modal open={revokeOpen} title="Revoke All Principal Sessions" onClose={() => setRevokeOpen(false)} footer={
        <>
          <button type="button" onClick={() => setRevokeOpen(false)} className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-semibold text-on-surface">Cancel</button>
          <button type="button" disabled={busy} onClick={() => void handleRevokeSessions()} className="min-h-[44px] rounded-xl bg-error px-4 text-sm font-semibold text-on-primary disabled:opacity-60">Revoke Sessions</button>
        </>
      }>
        <div className="space-y-4">
          {modalError ? <p role="alert" className="rounded-xl bg-error-container p-3 text-xs text-on-error-container">{modalError}</p> : null}
          <FormField id="pr-revoke-reason" label="Revocation Reason" required>
            <textarea id="pr-revoke-reason" className={TEXTAREA_CLASS} value={revokeReason} onChange={(e) => setRevokeReason(e.target.value)} />
          </FormField>
        </div>
      </Modal>

      <Modal open={mobileOpen} title="Change Principal Mobile Number" onClose={() => setMobileOpen(false)} footer={
        <>
          <button type="button" onClick={() => setMobileOpen(false)} className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-semibold text-on-surface">Cancel</button>
          <button type="button" disabled={busy} onClick={() => void handleCreateMobileChange()} className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60">Submit Request</button>
        </>
      }>
        <div className="space-y-4">
          {modalError ? <p role="alert" className="rounded-xl bg-error-container p-3 text-xs text-on-error-container">{modalError}</p> : null}
          <FormField id="pr-new-phone" label="New Mobile Number" required><input id="pr-new-phone" type="tel" className={INPUT_CLASS} value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="+919876543210" /></FormField>
          <FormField id="pr-mob-reason" label="Verification Reason" required><textarea id="pr-mob-reason" className={TEXTAREA_CLASS} value={mobileReason} onChange={(e) => setMobileReason(e.target.value)} /></FormField>
        </div>
      </Modal>

      <ConfirmDialog
        open={completeMobileReqId !== null}
        title="Complete Mobile Change"
        message="This updates the Principal's OTP login mobile number and immediately revokes all active sessions."
        confirmLabel="Complete & Revoke"
        destructive
        onConfirm={() => void handleCompleteMobileChange()}
        onCancel={() => setCompleteMobileReqId(null)}
      />
    </div>
  );
}
