"use client";

import { ApiClientError } from "@ddr/api-client";
import {
  COLLEGE_LABELS,
  type AttendantCollegeSlot,
  type CollegeSlug,
} from "@ddr/contracts";
import { formatDateIst } from "@ddr/utils";
import { ClipboardCheck, RefreshCw, ShieldAlert, UserPlus } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ErrorState, LoadingState, PageHeader } from "@/components/StatusStates";
import { useAdminAuth } from "@/lib/admin-auth-context";

function formatError(err: unknown): string {
  if (err instanceof ApiClientError) return err.message;
  if (err instanceof Error) return err.message;
  return "Request failed.";
}

export function AttendantsManagementView() {
  const { getApiClient } = useAdminAuth();
  const [slots, setSlots] = useState<AttendantCollegeSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedCollege, setSelectedCollege] = useState<CollegeSlug | null>(null);
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [initialPassword, setInitialPassword] = useState("");
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadSlots = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoading(true);
    setError(null);
    try {
      const res = await client.adminListAttendants();
      setSlots(res.data);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setLoading(false);
    }
  }, [getApiClient]);

  useEffect(() => {
    void loadSlots();
  }, [loadSlots]);

  function openProvision(slug: CollegeSlug, hasCurrent: boolean) {
    setSelectedCollege(slug);
    setUsername("");
    setFullName("");
    setEmail("");
    setPhone("");
    setInitialPassword("");
    setReplaceExisting(hasCurrent);
    setReason("");
    setNotice(null);
    setError(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedCollege) return;
    const client = getApiClient();
    if (!client) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await client.adminProvisionAttendantV2({
        collegeSlug: selectedCollege,
        username: username.trim().toLowerCase(),
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim() || undefined,
        initialPassword,
        replaceExisting,
        reason: reason.trim() || undefined,
      });
      setNotice(res.data.message);
      setSelectedCollege(null);
      await loadSlots();
    } catch (err) {
      setError(formatError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendant Management"
        description="Strictly ONE active Attendant is permitted per constituent college. Attendants are isolated to their assigned college and manage daily Morning and Afternoon attendance sessions."
        actions={
          <button
            type="button"
            onClick={() => void loadSlots()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-4 text-sm font-semibold text-on-surface hover:bg-surface-container"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </button>
        }
      />

      {error ? <ErrorState description={error} onRetry={() => void loadSlots()} /> : null}
      {notice ? (
        <div className="rounded-2xl bg-success-container px-4 py-3 text-sm font-semibold text-on-success-container">
          {notice}
        </div>
      ) : null}

      <div className="rounded-2xl border border-outline-variant/60 bg-info-container/40 p-4 text-sm text-on-surface">
        <p className="flex items-center gap-2 font-semibold">
          <ShieldAlert className="h-4 w-4 text-primary" aria-hidden="true" />
          Role Boundary Safeguard
        </p>
        <p className="mt-1 text-on-surface-variant">
          Faculty records are non-login academic profiles only. Daily attendance marking, session
          confirmation, and correction requests belong exclusively to the college-assigned Attendant.
        </p>
      </div>

      {loading ? (
        <LoadingState label="Loading college attendant slots..." />
      ) : (
        <div className="grid gap-5 md:grid-cols-3">
          {slots.map((slot) => (
            <div
              key={slot.collegeId}
              className="flex flex-col rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="h-5 w-5 text-primary" aria-hidden="true" />
                  <h2 className="text-base font-bold text-on-surface">
                    {COLLEGE_LABELS[slot.collegeSlug]}
                  </h2>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    slot.current
                      ? "bg-success-container text-on-success-container"
                      : "bg-warning-container text-on-warning-container"
                  }`}
                >
                  {slot.current ? "Assigned" : "Vacant"}
                </span>
              </div>

              {slot.current ? (
                <dl className="mt-4 space-y-2 rounded-xl bg-surface-container p-3.5 text-xs">
                  <div>
                    <dt className="font-semibold text-on-surface-variant">Active Attendant</dt>
                    <dd className="text-sm font-bold text-on-surface">{slot.current.fullName}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-on-surface-variant">Username</dt>
                    <dd className="font-mono text-on-surface">{slot.current.username ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-on-surface-variant">Email</dt>
                    <dd className="text-on-surface">{slot.current.email ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-on-surface-variant">Assigned</dt>
                    <dd className="text-on-surface">{formatDateIst(slot.current.assignedAtIso)}</dd>
                  </div>
                </dl>
              ) : (
                <p className="mt-4 rounded-xl bg-surface-container p-3.5 text-xs text-on-surface-variant">
                  No active Attendant assigned yet. Provision one to enable daily attendance
                  marking for {slot.collegeName}.
                </p>
              )}

              <button
                type="button"
                onClick={() => openProvision(slot.collegeSlug, Boolean(slot.current))}
                className="mt-4 inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary hover:opacity-90"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                {slot.current ? "Replace Attendant" : "Provision Attendant"}
              </button>

              {slot.history.length > 0 ? (
                <div className="mt-4 border-t border-outline-variant/60 pt-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                    Previous Assignments ({slot.history.length})
                  </p>
                  <ul className="mt-2 space-y-1 text-xs text-on-surface-variant">
                    {slot.history.slice(0, 3).map((h) => (
                      <li key={`${h.userId}-${h.assignedAtIso}`}>
                        {h.fullName} ({h.username ?? "—"}) — revoked{" "}
                        {h.revokedAtIso ? formatDateIst(h.revokedAtIso) : "—"}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {selectedCollege ? (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-primary/30 bg-surface-container-lowest p-6 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-on-surface">
              {replaceExisting ? "Replace" : "Provision"} Attendant —{" "}
              {COLLEGE_LABELS[selectedCollege]}
            </h2>
            <button
              type="button"
              onClick={() => setSelectedCollege(null)}
              className="text-sm font-semibold text-on-surface-variant hover:text-on-surface"
            >
              Cancel
            </button>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-on-surface">
              Immutable Username
              <input
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. attendant.nursing"
                className="mt-1 min-h-[42px] w-full rounded-xl border border-outline-variant px-3 text-sm"
              />
            </label>
            <label className="block text-xs font-semibold text-on-surface">
              Full Name
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-outline-variant px-3 text-sm"
              />
            </label>
            <label className="block text-xs font-semibold text-on-surface">
              Verified Email Address
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-outline-variant px-3 text-sm"
              />
            </label>
            <label className="block text-xs font-semibold text-on-surface">
              Phone (Optional)
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-outline-variant px-3 text-sm"
              />
            </label>
            <label className="block text-xs font-semibold text-on-surface">
              Initial Password (min 10 chars, letters + number)
              <input
                type="password"
                required
                value={initialPassword}
                onChange={(e) => setInitialPassword(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-outline-variant px-3 text-sm"
              />
            </label>
            <label className="block text-xs font-semibold text-on-surface">
              Audit Reason (Optional)
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason for provisioning or replacement"
                className="mt-1 min-h-[42px] w-full rounded-xl border border-outline-variant px-3 text-sm"
              />
            </label>
          </div>
          <label className="mt-4 flex items-center gap-2 text-xs font-semibold text-on-surface">
            <input
              type="checkbox"
              checked={replaceExisting}
              onChange={(e) => setReplaceExisting(e.target.checked)}
            />
            Replace the existing active Attendant for {COLLEGE_LABELS[selectedCollege]} (deactivates
            previous account and revokes all active sessions atomically).
          </label>
          <div className="mt-5 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setSelectedCollege(null)}
              className="min-h-[42px] rounded-xl border border-outline-variant px-4 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[42px] rounded-xl bg-primary px-5 text-sm font-semibold text-on-primary disabled:opacity-50"
            >
              {submitting ? "Saving..." : replaceExisting ? "Replace Attendant" : "Provision Attendant"}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
