"use client";

import { ApiClientError } from "@ddr/api-client";
import type {
  AccountStatus,
  CollegeAccountantSlot,
  WorkstationRecord,
} from "@ddr/contracts";
import { formatDateIst } from "@ddr/utils";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Edit3,
  KeyRound,
  Monitor,
  MonitorCheck,
  MonitorX,
  Phone,
  Plus,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Modal } from "@/components/Dialogs";
import { FormField } from "@/components/FormControls";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StatusStates";
import { useToast } from "@/components/Toast";
import { INPUT_CLASS, SELECT_CLASS, StatusBadge, TEXTAREA_CLASS } from "@/components/students/student-ui";
import { useAdminAuth } from "@/lib/admin-auth-context";

export function AccountantsManagementView() {
  const { getApiClient } = useAdminAuth();
  const { showToast } = useToast();

  const [slots, setSlots] = useState<CollegeAccountantSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Selected college slot for modals
  const [activeSlot, setActiveSlot] = useState<CollegeAccountantSlot | null>(null);

  // Provision / Replace modal
  const [provOpen, setProvOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [reason, setReason] = useState("");
  const [replaceConfirmed, setReplaceConfirmed] = useState(false);

  // Edit profile modal
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");

  // Status modal
  const [statusOpen, setStatusOpen] = useState(false);
  const [nextStatus, setNextStatus] = useState<AccountStatus>("active");
  const [statusReason, setStatusReason] = useState("");

  // Mobile modal
  const [mobileOpen, setMobileOpen] = useState(false);
  const [newPhone, setNewPhone] = useState("");
  const [mobileReason, setMobileReason] = useState("");

  // Register Workstation modal
  const [wsRegOpen, setWsRegOpen] = useState(false);
  const [wsLabel, setWsLabel] = useState("");
  const [wsFingerprint, setWsFingerprint] = useState("");

  // Issued Workstation Token one-time display modal
  const [issuedTokenModal, setIssuedTokenModal] = useState<{ label: string; token: string } | null>(null);

  // Revoke Workstation modal
  const [revokeWsTarget, setRevokeWsTarget] = useState<{ slot: CollegeAccountantSlot; ws: WorkstationRecord } | null>(null);
  const [revokeWsReason, setRevokeWsReason] = useState("");

  // Replace ECDSA P-256 Workstation modal (L-5)
  const [ecdsaSlot, setEcdsaSlot] = useState<CollegeAccountantSlot | null>(null);
  const [ecdsaLabel, setEcdsaLabel] = useState("");
  const [ecdsaCredentialId, setEcdsaCredentialId] = useState("");
  const [ecdsaSpki, setEcdsaSpki] = useState("");
  const [ecdsaReason, setEcdsaReason] = useState("");

  const loadSlots = useCallback(async () => {
    const client = getApiClient();
    if (!client) {
      setError("Backend API client is not configured.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await client.adminGetAccountantsOverview();
      setSlots(res.data);
    } catch (err) {
      setSlots([]);
      setError(err instanceof ApiClientError ? err.message : "Unable to load accountant overview.");
    } finally {
      setLoading(false);
    }
  }, [getApiClient]);

  useEffect(() => {
    void loadSlots();
  }, [loadSlots]);

  const openProvision = (slot: CollegeAccountantSlot) => {
    setActiveSlot(slot);
    setFullName("");
    setPhone("");
    setEmail("");
    setReason("");
    setReplaceConfirmed(false);
    setModalError(null);
    setProvOpen(true);
  };

  const handleProvision = async () => {
    const client = getApiClient();
    if (!client || !activeSlot) return;
    const isReplacement = activeSlot.current !== null;
    if (isReplacement && !replaceConfirmed) {
      setModalError("Confirm explicit replacement of the active college Accountant.");
      return;
    }
    setBusy(true);
    setModalError(null);
    try {
      const res = await client.adminProvisionAccountant({
        collegeSlug: activeSlot.collegeSlug,
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim() || null,
        replaceExisting: isReplacement && replaceConfirmed,
        reason: reason.trim() || undefined,
      });
      setSlots(res.data);
      setProvOpen(false);
      showToast(
        isReplacement
          ? `${activeSlot.collegeName} Accountant replaced; prior sessions & workstations revoked.`
          : `Provisioned Accountant for ${activeSlot.collegeName}.`,
        "success",
      );
    } catch (err) {
      setModalError(err instanceof ApiClientError ? err.message : "Failed to provision Accountant.");
    } finally {
      setBusy(false);
    }
  };

  const handleEdit = async () => {
    const client = getApiClient();
    if (!client || !activeSlot?.current) return;
    setBusy(true);
    setModalError(null);
    try {
      const res = await client.adminUpdateAccountantProfile(activeSlot.current.userId, {
        fullName: editName.trim(),
        email: editEmail.trim() || null,
      });
      setSlots(res.data);
      setEditOpen(false);
      showToast("Accountant profile updated.", "success");
    } catch (err) {
      setModalError(err instanceof ApiClientError ? err.message : "Failed to update profile.");
    } finally {
      setBusy(false);
    }
  };

  const handleStatus = async () => {
    const client = getApiClient();
    if (!client || !activeSlot?.current) return;
    if (statusReason.trim().length < 3) {
      setModalError("Provide a reason.");
      return;
    }
    setBusy(true);
    setModalError(null);
    try {
      const res = await client.adminUpdateAccountantStatus(activeSlot.current.userId, {
        status: nextStatus,
        reason: statusReason.trim(),
      });
      setSlots(res.data);
      setStatusOpen(false);
      showToast(`Accountant status updated to ${nextStatus}.`, "success");
    } catch (err) {
      setModalError(err instanceof ApiClientError ? err.message : "Failed to update status.");
    } finally {
      setBusy(false);
    }
  };

  const handleMobileCreate = async () => {
    const client = getApiClient();
    if (!client || !activeSlot?.current) return;
    if (mobileReason.trim().length < 5) {
      setModalError("Provide a reason (minimum 5 characters).");
      return;
    }
    setBusy(true);
    setModalError(null);
    try {
      await client.adminCreateAccountantMobileChange(activeSlot.current.userId, {
        newPhone: newPhone.trim(),
        reason: mobileReason.trim(),
      });
      setMobileOpen(false);
      showToast("Mobile change request created.", "success");
      await loadSlots();
    } catch (err) {
      setModalError(err instanceof ApiClientError ? err.message : "Failed to submit request.");
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterWorkstation = async () => {
    const client = getApiClient();
    if (!client || !activeSlot?.current) return;
    setBusy(true);
    setModalError(null);
    try {
      await client.adminRegisterPendingWorkstation(activeSlot.current.userId, {
        collegeSlug: activeSlot.collegeSlug,
        label: wsLabel.trim(),
        fingerprint: wsFingerprint.trim(),
      });
      setWsRegOpen(false);
      showToast("Workstation registered as pending approval.", "success");
      await loadSlots();
    } catch (err) {
      setModalError(err instanceof ApiClientError ? err.message : "Failed to register workstation.");
    } finally {
      setBusy(false);
    }
  };

  const handleApproveWorkstation = async (slot: CollegeAccountantSlot, ws: WorkstationRecord) => {
    const client = getApiClient();
    if (!client) return;
    setBusy(true);
    try {
      const res = await client.adminApproveWorkstation(ws.userId, ws.id);
      setIssuedTokenModal({ label: `${slot.collegeName} — ${ws.label}`, token: res.data.workstationToken });
      showToast("Workstation approved and enrollment token issued once.", "success");
      await loadSlots();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : "Failed to approve workstation.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeWorkstation = async () => {
    const client = getApiClient();
    if (!client || !revokeWsTarget) return;
    if (revokeWsReason.trim().length < 3) {
      setModalError("Provide a revocation reason.");
      return;
    }
    setBusy(true);
    setModalError(null);
    try {
      const res = await client.adminRevokeWorkstation(
        revokeWsTarget.ws.userId,
        revokeWsTarget.ws.id,
        revokeWsReason.trim(),
      );
      setRevokeWsTarget(null);
      showToast(`Workstation revoked (${res.data.revokedSessions} session(s) terminated).`, "success");
      await loadSlots();
    } catch (err) {
      setModalError(err instanceof ApiClientError ? err.message : "Failed to revoke workstation.");
    } finally {
      setBusy(false);
    }
  };

  const handleReplaceEcdsaWorkstation = async () => {
    const client = getApiClient();
    const acc = ecdsaSlot?.current;
    if (!client || !acc) return;
    if (ecdsaLabel.trim().length < 2 || ecdsaCredentialId.trim().length < 4 || ecdsaSpki.trim().length < 32 || ecdsaReason.trim().length < 3) {
      setModalError("Provide workstation label, credential ID, base64 SPKI public key, and replacement reason.");
      return;
    }
    setBusy(true);
    setModalError(null);
    try {
      const res = await client.adminReplaceWorkstationEcdsa(acc.userId, {
        label: ecdsaLabel.trim(),
        credentialId: ecdsaCredentialId.trim(),
        publicKeySpki: ecdsaSpki.trim(),
        keyAlgorithm: "ECDSA_P256_SHA256",
        attestationKind: "ecdsa_p256_key",
        reason: ecdsaReason.trim(),
      });
      setEcdsaSlot(null);
      showToast(
        `ECDSA workstation replaced (${res.data.revokedWorkstations} prior workstation(s) & ${res.data.revokedSessions} session(s) revoked).`,
        "success",
      );
      await loadSlots();
    } catch (err) {
      setModalError(err instanceof ApiClientError ? err.message : "Failed to replace ECDSA workstation.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Accountants" }]}
        title="Accountant & Workstation Management"
        description="Manage exactly one active Accountant per constituent college and control enrolled institutional workstation credentials required for sensitive fee operations."
        actions={
          <button
            type="button"
            onClick={() => void loadSlots()}
            className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs font-semibold text-on-surface hover:bg-surface-container-low"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </button>
        }
      />

      <div className="soft-inset flex items-start gap-3 rounded-2xl p-4 text-xs leading-5 text-on-surface-variant">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        <span>
          <strong className="text-on-surface">Workstation security policy:</strong> No browser MAC addresses are used. Workstations register as <strong>Pending Approval</strong> and require explicit Super Admin approval to receive a single-use server-issued token (SHA-256 hash stored in DB). Accountant fee access requires an approved workstation; Principal &amp; Super Admin oversight are never blocked.
        </span>
      </div>

      {loading ? (
        <LoadingState label="Loading three-college Accountant overview..." />
      ) : error ? (
        <ErrorState description={error} onRetry={() => void loadSlots()} />
      ) : (
        <div className="grid gap-5 xl:grid-cols-3">
          {slots.map((slot) => {
            const acc = slot.current;
            const activeWs = slot.workstations.filter((w) => w.status === "active").length;
            const pendingWs = slot.workstations.filter((w) => w.status === "pending_approval").length;
            return (
              <section key={slot.collegeSlug} className="soft-card flex flex-col gap-4 rounded-2xl p-5">
                <header className="flex items-start justify-between gap-2 border-b border-outline-variant pb-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary">
                      <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {slot.collegeSlug}
                    </p>
                    <h2 className="mt-0.5 text-base font-bold text-on-surface">{slot.collegeName}</h2>
                  </div>
                  {acc ? <StatusBadge status={acc.accountStatus} /> : <span className="rounded-full bg-surface-container-high px-2.5 py-1 text-xs font-semibold text-on-surface-variant">Vacant</span>}
                </header>

                {!acc ? (
                  <EmptyState
                    icon={<Wallet className="h-5 w-5" aria-hidden="true" />}
                    title="No Accountant assigned"
                    description="Provision one active college-scoped Accountant."
                    action={
                      <button
                        type="button"
                        onClick={() => openProvision(slot)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-semibold text-on-primary"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        Provision
                      </button>
                    }
                  />
                ) : (
                  <div className="space-y-4">
                    <dl className="grid grid-cols-2 gap-3 text-xs">
                      <div className="col-span-2">
                        <dt className="text-on-surface-variant">Assigned Accountant</dt>
                        <dd className="text-sm font-bold text-on-surface">{acc.fullName}</dd>
                      </div>
                      <div>
                        <dt className="text-on-surface-variant">Mobile (Masked)</dt>
                        <dd className="font-mono-tabular font-semibold text-on-surface">{acc.maskedMobile ?? "—"}</dd>
                      </div>
                      <div>
                        <dt className="text-on-surface-variant">Active Sessions</dt>
                        <dd className="font-mono-tabular font-semibold text-primary">{acc.activeSessionsCount}</dd>
                      </div>
                    </dl>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => { setActiveSlot(slot); setEditName(acc.fullName); setEditEmail(acc.email ?? ""); setModalError(null); setEditOpen(true); }}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-container-low px-3 text-xs font-semibold text-on-surface"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => { setActiveSlot(slot); setNextStatus(acc.accountStatus); setStatusReason(""); setModalError(null); setStatusOpen(true); }}
                        className="inline-flex min-h-[44px] items-center rounded-xl border border-outline-variant bg-surface-container-low px-3 text-xs font-semibold text-on-surface"
                      >
                        Status
                      </button>
                      <button
                        type="button"
                        onClick={() => { setActiveSlot(slot); setNewPhone(""); setMobileReason(""); setModalError(null); setMobileOpen(true); }}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-container-low px-3 text-xs font-semibold text-on-surface"
                      >
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                        Mobile
                      </button>
                      <button
                        type="button"
                        onClick={() => openProvision(slot)}
                        className="inline-flex min-h-[44px] items-center rounded-xl bg-primary px-3 text-xs font-semibold text-on-primary"
                      >
                        Replace
                      </button>
                    </div>

                    {/* Workstations Panel */}
                    <div className="soft-inset space-y-3 rounded-xl p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-xs font-bold uppercase tracking-wide text-on-surface">
                            Enrolled Workstations
                          </h3>
                          <p className="text-[11px] text-on-surface-variant">
                            {activeWs} active · {pendingWs} pending
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSlot(slot);
                            setWsLabel("");
                            setWsFingerprint("");
                            setModalError(null);
                            setWsRegOpen(true);
                          }}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-semibold text-on-surface hover:bg-surface-container"
                        >
                          <Monitor className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          Register
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEcdsaSlot(slot);
                          setEcdsaLabel("");
                          setEcdsaCredentialId("");
                          setEcdsaSpki("");
                          setEcdsaReason("");
                          setModalError(null);
                        }}
                        className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-primary/40 bg-accent-container/40 px-2.5 text-xs font-semibold text-on-accent-container hover:bg-accent-container/70"
                      >
                        <KeyRound className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                        Replace with ECDSA P-256 Key
                      </button>

                      {slot.workstations.length === 0 ? (
                        <p className="text-xs text-on-surface-variant">No workstations registered for this college.</p>
                      ) : (
                        <ul className="space-y-2">
                          {slot.workstations.map((ws) => (
                            <li key={ws.id} className="space-y-2 rounded-xl bg-surface-container-lowest p-3 text-xs">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="truncate font-semibold text-on-surface">{ws.label}</p>
                                  <p className="text-[11px] text-on-surface-variant">
                                    {ws.lastVerifiedAtIso ? `Last verified ${formatDateIst(ws.lastVerifiedAtIso)}` : "Never verified"}
                                  </p>
                                </div>
                                <StatusBadge status={ws.status} />
                              </div>
                              <div className="flex flex-wrap gap-2">
                                {ws.status === "pending_approval" ? (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleApproveWorkstation(slot, ws)}
                                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-success px-3 text-xs font-semibold text-on-primary hover:opacity-90 disabled:opacity-60"
                                  >
                                    <MonitorCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                    Approve &amp; Issue Token
                                  </button>
                                ) : null}
                                {ws.status !== "revoked" ? (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => { setRevokeWsTarget({ slot, ws }); setRevokeWsReason(""); setModalError(null); }}
                                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-error/40 bg-error-container/40 px-3 text-xs font-semibold text-on-error-container hover:bg-error-container/70"
                                  >
                                    <MonitorX className="h-3.5 w-3.5" aria-hidden="true" />
                                    Revoke
                                  </button>
                                ) : null}
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}

                {/* History & Audit preview */}
                {slot.history.length > 0 ? (
                  <div className="mt-auto border-t border-outline-variant pt-3 text-xs">
                    <p className="mb-1.5 font-semibold text-on-surface-variant">Recent Assignment &amp; Audit</p>
                    <ul className="space-y-1 text-[11px] text-on-surface-variant">
                      {slot.auditHistory.slice(0, 3).map((a) => (
                        <li key={a.id} className="flex items-center justify-between gap-2">
                          <code className="truncate font-semibold text-on-surface">{a.action}</code>
                          <span className="shrink-0">{formatDateIst(a.createdAtIso)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      )}

      {/* Provision / Replace Accountant Modal */}
      <Modal
        open={provOpen && activeSlot !== null}
        title={
          activeSlot?.current
            ? `Replace ${activeSlot.collegeName} Accountant`
            : `Provision ${activeSlot?.collegeName ?? ""} Accountant`
        }
        description="Strictly one active Accountant is allowed per college. Explicit replacement revokes previous sessions and workstation tokens."
        onClose={() => setProvOpen(false)}
        footer={
          <>
            <button type="button" onClick={() => setProvOpen(false)} className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-semibold text-on-surface">Cancel</button>
            <button type="button" disabled={busy} onClick={() => void handleProvision()} className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60">
              {busy ? "Processing..." : activeSlot?.current ? "Confirm Replacement" : "Provision Accountant"}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {modalError ? <p role="alert" className="rounded-xl bg-error-container p-3 text-xs text-on-error-container">{modalError}</p> : null}
          {activeSlot?.current ? (
            <div role="alert" className="space-y-2 rounded-xl border border-warning/50 bg-warning-container/60 p-3 text-xs text-on-warning-container">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>
                  Active Accountant: <strong>{activeSlot.current.fullName}</strong> ({activeSlot.current.maskedMobile}). Replacing will revoke all active sessions and enrolled workstation credentials for this college.
                </p>
              </div>
              <label className="flex min-h-[44px] cursor-pointer items-center gap-2 font-semibold">
                <input type="checkbox" checked={replaceConfirmed} onChange={(e) => setReplaceConfirmed(e.target.checked)} className="h-5 w-5 accent-primary" />
                I confirm explicit replacement of this college Accountant
              </label>
            </div>
          ) : null}
          <FormField id="ac-name" label="Full Name" required><input id="ac-name" className={INPUT_CLASS} value={fullName} onChange={(e) => setFullName(e.target.value)} /></FormField>
          <FormField id="ac-phone" label="Registered Mobile (OTP)" required><input id="ac-phone" type="tel" className={INPUT_CLASS} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+919876543210" /></FormField>
          <FormField id="ac-email" label="Email Address"><input id="ac-email" type="email" className={INPUT_CLASS} value={email} onChange={(e) => setEmail(e.target.value)} /></FormField>
          {activeSlot?.current ? (
            <FormField id="ac-reason" label="Replacement Reason"><textarea id="ac-reason" className={TEXTAREA_CLASS} value={reason} onChange={(e) => setReason(e.target.value)} /></FormField>
          ) : null}
        </div>
      </Modal>

      {/* Register Workstation Modal */}
      <Modal
        open={wsRegOpen && activeSlot !== null}
        title="Register Accountant Workstation"
        description="Enrolls the workstation in Pending Approval state. No browser MAC address is collected. Approval issues a one-time server token."
        onClose={() => setWsRegOpen(false)}
        footer={
          <>
            <button type="button" onClick={() => setWsRegOpen(false)} className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-semibold text-on-surface">Cancel</button>
            <button type="button" disabled={busy} onClick={() => void handleRegisterWorkstation()} className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60">Register Pending</button>
          </>
        }
      >
        <div className="space-y-4">
          {modalError ? <p role="alert" className="rounded-xl bg-error-container p-3 text-xs text-on-error-container">{modalError}</p> : null}
          <FormField id="ws-label" label="Workstation Label" required><input id="ws-label" className={INPUT_CLASS} value={wsLabel} onChange={(e) => setWsLabel(e.target.value)} placeholder="e.g. Accounts Desk 1" /></FormField>
          <FormField id="ws-fp" label="Enrollment Fingerprint / Key" required hint="Hashed with SHA-256 server-side (min 8 chars)."><input id="ws-fp" className={INPUT_CLASS} value={wsFingerprint} onChange={(e) => setWsFingerprint(e.target.value)} placeholder="Unique workstation enrollment key" /></FormField>
        </div>
      </Modal>

      {/* Revoke Workstation Modal */}
      <Modal
        open={revokeWsTarget !== null}
        title="Revoke Workstation Credential"
        description="Revoking immediately invalidates this workstation token and terminates any bound active sessions."
        onClose={() => setRevokeWsTarget(null)}
        footer={
          <>
            <button type="button" onClick={() => setRevokeWsTarget(null)} className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-semibold text-on-surface">Cancel</button>
            <button type="button" disabled={busy} onClick={() => void handleRevokeWorkstation()} className="min-h-[44px] rounded-xl bg-error px-4 text-sm font-semibold text-on-primary disabled:opacity-60">Revoke Workstation</button>
          </>
        }
      >
        <div className="space-y-4">
          {modalError ? <p role="alert" className="rounded-xl bg-error-container p-3 text-xs text-on-error-container">{modalError}</p> : null}
          <FormField id="ws-rev-reason" label="Revocation Reason" required>
            <textarea id="ws-rev-reason" className={TEXTAREA_CLASS} value={revokeWsReason} onChange={(e) => setRevokeWsReason(e.target.value)} placeholder="Reason recorded in audit history" />
          </FormField>
        </div>
      </Modal>

      {/* Replace ECDSA P-256 Workstation Modal */}
      <Modal
        open={ecdsaSlot !== null}
        title="Authorize Replacement ECDSA P-256 Workstation"
        description="Atomically revokes all prior workstations and active sessions for this accountant, binding the replacement device's public key only (private key never leaves the workstation)."
        onClose={() => setEcdsaSlot(null)}
        footer={
          <>
            <button type="button" onClick={() => setEcdsaSlot(null)} className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-semibold text-on-surface">Cancel</button>
            <button type="button" disabled={busy} onClick={() => void handleReplaceEcdsaWorkstation()} className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60">Authorize Replacement</button>
          </>
        }
      >
        <div className="space-y-4">
          {modalError ? <p role="alert" className="rounded-xl bg-error-container p-3 text-xs text-on-error-container">{modalError}</p> : null}
          <FormField id="ecdsa-label" label="Workstation Label" required>
            <input id="ecdsa-label" className={INPUT_CLASS} value={ecdsaLabel} onChange={(e) => setEcdsaLabel(e.target.value)} placeholder="e.g., Nursing Fee Desk PC #2" />
          </FormField>
          <FormField id="ecdsa-cred-id" label="Key Credential ID" required>
            <input id="ecdsa-cred-id" className={INPUT_CLASS} value={ecdsaCredentialId} onChange={(e) => setEcdsaCredentialId(e.target.value)} placeholder="Unique device key identifier" />
          </FormField>
          <FormField id="ecdsa-spki" label="Base64 SPKI Public Key (ECDSA P-256)" required>
            <textarea id="ecdsa-spki" className={TEXTAREA_CLASS} value={ecdsaSpki} onChange={(e) => setEcdsaSpki(e.target.value)} placeholder="Paste exported SPKI base64 public key from authorized workstation" />
          </FormField>
          <FormField id="ecdsa-reason" label="Replacement Reason" required>
            <textarea id="ecdsa-reason" className={TEXTAREA_CLASS} value={ecdsaReason} onChange={(e) => setEcdsaReason(e.target.value)} placeholder="Hardware replacement / key rotation reason recorded in audit logs" />
          </FormField>
        </div>
      </Modal>

      {/* One-time Issued Workstation Token Modal */}
      <Modal
        open={issuedTokenModal !== null}
        title="Workstation Approved — Store Token Once"
        description="This opaque credential is displayed strictly once. Only its SHA-256 hash is stored in the database."
        onClose={() => setIssuedTokenModal(null)}
        footer={
          <button type="button" onClick={() => setIssuedTokenModal(null)} className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary">
            I Have Stored It Securely
          </button>
        }
      >
        {issuedTokenModal ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-success">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>{issuedTokenModal.label}</span>
            </div>
            <div className="soft-inset flex items-start gap-2 rounded-xl p-3">
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <code className="break-all font-mono text-xs font-semibold text-on-surface">{issuedTokenModal.token}</code>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal open={editOpen} title="Edit Accountant Profile" onClose={() => setEditOpen(false)} footer={
        <>
          <button type="button" onClick={() => setEditOpen(false)} className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-semibold text-on-surface">Cancel</button>
          <button type="button" disabled={busy} onClick={() => void handleEdit()} className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60">Save</button>
        </>
      }>
        <div className="space-y-4">
          {modalError ? <p role="alert" className="rounded-xl bg-error-container p-3 text-xs text-on-error-container">{modalError}</p> : null}
          <FormField id="ea-name" label="Full Name" required><input id="ea-name" className={INPUT_CLASS} value={editName} onChange={(e) => setEditName(e.target.value)} /></FormField>
          <FormField id="ea-email" label="Email"><input id="ea-email" type="email" className={INPUT_CLASS} value={editEmail} onChange={(e) => setEditEmail(e.target.value)} /></FormField>
        </div>
      </Modal>

      <Modal open={statusOpen} title="Update Accountant Status" onClose={() => setStatusOpen(false)} footer={
        <>
          <button type="button" onClick={() => setStatusOpen(false)} className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-semibold text-on-surface">Cancel</button>
          <button type="button" disabled={busy} onClick={() => void handleStatus()} className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60">Apply Status</button>
        </>
      }>
        <div className="space-y-4">
          {modalError ? <p role="alert" className="rounded-xl bg-error-container p-3 text-xs text-on-error-container">{modalError}</p> : null}
          <FormField id="sa-status" label="Status" required>
            <select id="sa-status" className={SELECT_CLASS} value={nextStatus} onChange={(e) => setNextStatus(e.target.value as AccountStatus)}>
              <option value="active">Active</option>
              <option value="pending">Pending</option>
              <option value="suspended">Suspended</option>
              <option value="deactivated">Deactivated</option>
            </select>
          </FormField>
          <FormField id="sa-reason" label="Reason" required><textarea id="sa-reason" className={TEXTAREA_CLASS} value={statusReason} onChange={(e) => setStatusReason(e.target.value)} /></FormField>
        </div>
      </Modal>

      <Modal open={mobileOpen} title="Change Accountant Mobile Number" onClose={() => setMobileOpen(false)} footer={
        <>
          <button type="button" onClick={() => setMobileOpen(false)} className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-semibold text-on-surface">Cancel</button>
          <button type="button" disabled={busy} onClick={() => void handleMobileCreate()} className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60">Submit Request</button>
        </>
      }>
        <div className="space-y-4">
          {modalError ? <p role="alert" className="rounded-xl bg-error-container p-3 text-xs text-on-error-container">{modalError}</p> : null}
          <FormField id="am-phone" label="New Mobile Number" required><input id="am-phone" type="tel" className={INPUT_CLASS} value={newPhone} onChange={(e) => setNewPhone(e.target.value)} /></FormField>
          <FormField id="am-reason" label="Verification Reason" required><textarea id="am-reason" className={TEXTAREA_CLASS} value={mobileReason} onChange={(e) => setMobileReason(e.target.value)} /></FormField>
        </div>
      </Modal>
    </div>
  );
}
