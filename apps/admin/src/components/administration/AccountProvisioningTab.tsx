"use client";

import { ApiClientError } from "@ddr/api-client";
import type {
  AuthV2ProvisionResult,
  CollegeSlug,
  SuperAdminBootstrapStatus,
} from "@ddr/contracts";
import { CheckCircle2, Copy, KeyRound, ShieldCheck, UserPlus } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { FormField } from "@/components/FormControls";
import { useToast } from "@/components/Toast";
import { INPUT_CLASS, SELECT_CLASS, TEXTAREA_CLASS } from "@/components/students/student-ui";
import { useAdminAuth } from "@/lib/admin-auth-context";

type ProvisionRoleMode = "principal" | "accountant" | "reissue" | "reset-accountant";

function formatError(err: unknown): string {
  if (err instanceof ApiClientError) return err.message;
  if (err instanceof Error) return err.message;
  return "Operation failed.";
}

export function AccountProvisioningTab() {
  const { getApiClient } = useAdminAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<ProvisionRoleMode>("principal");
  const [bootstrap, setBootstrap] = useState<SuperAdminBootstrapStatus | null>(null);
  const [result, setResult] = useState<AuthV2ProvisionResult | null>(null);
  const [reissued, setReissued] = useState<{
    userId: string;
    oneTimeActivationCredential: string;
    activationExpiresAtIso: string;
    message: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Principal form
  const [pUsername, setPUsername] = useState("");
  const [pName, setPName] = useState("");
  const [pEmail, setPEmail] = useState("");
  const [pPassword, setPPassword] = useState("");
  const [pReplace, setPReplace] = useState(false);

  // Accountant form
  const [aUsername, setAUsername] = useState("");
  const [aName, setAName] = useState("");
  const [aCollege, setACollege] = useState<CollegeSlug>("paramedical");
  const [aPassword, setAPassword] = useState("");
  const [aReplace, setAReplace] = useState(false);

  // Reissue activation form
  const [reTargetType, setReTargetType] = useState<"student" | "faculty">("student");
  const [reTargetId, setReTargetId] = useState("");
  const [reExpiryHours, setReExpiryHours] = useState("72");

  // Reset accountant password form
  const [resetUserId, setResetUserId] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [resetReason, setResetReason] = useState("");

  const loadBootstrap = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    try {
      const res = await client.authV2BootstrapStatus();
      setBootstrap(res.data);
    } catch {
      // Ignore silently — non-blocking posture readout
    }
  }, [getApiClient]);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  async function handleCopy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      showToast("Copied to clipboard.", "success");
    } catch {
      showToast("Copy blocked by browser permissions.", "error");
    }
  }

  async function onProvisionPrincipal(e: FormEvent) {
    e.preventDefault();
    const client = getApiClient();
    if (!client) return;
    setError(null);
    setResult(null);
    setBusy(true);
    try {
      const res = await client.adminProvisionPrincipalV2({
        username: pUsername,
        fullName: pName,
        email: pEmail,
        initialPassword: pPassword,
        replaceExisting: pReplace,
      });
      setResult(res.data);
      setPPassword("");
      showToast("Principal provisioned via Firebase Auth V2.", "success");
    } catch (err) {
      setError(formatError(err));
    } finally {
      setBusy(false);
    }
  }

  async function onProvisionAccountant(e: FormEvent) {
    e.preventDefault();
    const client = getApiClient();
    if (!client) return;
    setError(null);
    setResult(null);
    setBusy(true);
    try {
      const res = await client.adminProvisionAccountantV2({
        username: aUsername,
        fullName: aName,
        collegeSlug: aCollege,
        initialPassword: aPassword,
        isTemporaryPassword: true,
        replaceExisting: aReplace,
      });
      setResult(res.data);
      setAPassword("");
      showToast("Accountant provisioned (no email required, workstation bound).", "success");
    } catch (err) {
      setError(formatError(err));
    } finally {
      setBusy(false);
    }
  }

  async function onReissue(e: FormEvent) {
    e.preventDefault();
    const client = getApiClient();
    if (!client) return;
    setError(null);
    setReissued(null);
    setBusy(true);
    try {
      const hours = Number(reExpiryHours) || 72;
      const res =
        reTargetType === "student"
          ? await client.adminReissueStudentActivation(reTargetId.trim(), hours)
          : await client.adminReissueFacultyActivation(reTargetId.trim(), hours);
      setReissued(res.data);
      showToast("New one-time activation credential issued.", "success");
    } catch (err) {
      setError(formatError(err));
    } finally {
      setBusy(false);
    }
  }

  async function onResetAccountant(e: FormEvent) {
    e.preventDefault();
    const client = getApiClient();
    if (!client) return;
    setError(null);
    setBusy(true);
    try {
      const res = await client.adminResetAccountantPassword(resetUserId.trim(), {
        newPassword: resetPassword,
        isTemporaryPassword: true,
        reason: resetReason,
      });
      setResetPassword("");
      setResetReason("");
      showToast(res.data.message, "success");
    } catch (err) {
      setError(formatError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {bootstrap ? (
        <section className="soft-card rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent-container text-on-accent-container">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-bold text-on-surface">
                  Auth V2 Provisioning Posture
                </h2>
                <p className="text-xs text-on-surface-variant">
                  Firebase mode: <span className="font-mono-tabular font-semibold">{bootstrap.firebaseAuthMode}</span>
                  {" · "}
                  {bootstrap.protectedSuperAdminCount} protected Super Admin account(s)
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
              <span className="rounded-full bg-surface-container px-2.5 py-1">
                Google Sign-In: Disabled
              </span>
              <span className="rounded-full bg-surface-container px-2.5 py-1">
                Public Signup: Disabled
              </span>
              <span className="rounded-full bg-surface-container px-2.5 py-1">
                SMS OTP: Deprecated
              </span>
            </div>
          </div>
          <p className="mt-3 text-xs leading-5 text-on-surface-variant">
            Usernames are strictly immutable (enforced by database trigger and API 403). One-time
            activation credentials and passwords are never stored in plaintext or redisplayed after
            submission.
          </p>
        </section>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ["principal", "Provision Principal"],
            ["accountant", "Provision Accountant"],
            ["reissue", "Reissue Activation Cred"],
            ["reset-accountant", "Reset Accountant Password"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setMode(id);
              setError(null);
              setResult(null);
              setReissued(null);
            }}
            className={`inline-flex min-h-[44px] items-center rounded-xl px-4 text-xs font-semibold ${
              mode === id ? "soft-btn-primary" : "soft-btn-secondary text-on-surface-variant"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error ? (
        <div role="alert" className="rounded-2xl border border-error/40 bg-error-container px-4 py-3 text-sm text-on-error-container">
          {error}
        </div>
      ) : null}

      {result ? (
        <div className="rounded-2xl border border-primary/30 bg-accent-container/40 p-5 space-y-2">
          <p className="flex items-center gap-2 text-sm font-bold text-on-surface">
            <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden="true" />
            {result.message}
          </p>
          <p className="text-xs text-on-surface-variant">
            User ID: <span className="font-mono-tabular">{result.userId}</span> · Username:{" "}
            <span className="font-mono-tabular font-semibold">{result.username}</span>
          </p>
          {result.oneTimeActivationCredential ? (
            <div className="soft-inset mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5">
              <div>
                <p className="text-[11px] font-semibold uppercase text-on-surface-variant">
                  Shown ONCE — Copy Now
                </p>
                <p className="font-mono-tabular text-sm font-bold text-on-surface">
                  {result.oneTimeActivationCredential}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy(result.oneTimeActivationCredential!)}
                className="soft-btn-secondary inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {reissued ? (
        <div className="rounded-2xl border border-primary/30 bg-accent-container/40 p-5 space-y-2">
          <p className="text-sm font-bold text-on-surface">{reissued.message}</p>
          <div className="soft-inset flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5">
            <div>
              <p className="text-[11px] font-semibold uppercase text-on-surface-variant">
                One-Time Activation Credential (Shown ONCE)
              </p>
              <p className="font-mono-tabular text-sm font-bold text-on-surface">
                {reissued.oneTimeActivationCredential}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopy(reissued.oneTimeActivationCredential)}
              className="soft-btn-secondary inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Copy
            </button>
          </div>
        </div>
      ) : null}

      {mode === "principal" ? (
        <form onSubmit={onProvisionPrincipal} className="soft-card max-w-2xl space-y-4 rounded-2xl p-6">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-primary" aria-hidden="true" />
            <h3 className="text-base font-bold text-on-surface">
              Provision Principal (Group-Wide, Single Active Account)
            </h3>
          </div>
          <p className="text-xs text-on-surface-variant">
            No OTP activation required. Super Admin provides an immutable username, verified email,
            and initial password (never stored in plaintext).
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Immutable Username" id="p-username" required>
              <input
                id="p-username"
                required
                value={pUsername}
                onChange={(e) => setPUsername(e.target.value)}
                placeholder="principal.ddr"
                className={INPUT_CLASS}
              />
            </FormField>
            <FormField label="Full Name" id="p-name" required>
              <input
                id="p-name"
                required
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                placeholder="Authorized Principal Name"
                className={INPUT_CLASS}
              />
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Verified Email" id="p-email" required>
              <input
                id="p-email"
                type="email"
                required
                value={pEmail}
                onChange={(e) => setPEmail(e.target.value)}
                placeholder="principal@institution.example"
                className={INPUT_CLASS}
              />
            </FormField>
            <FormField label="Initial Password (10+ chars, letters & digits)" id="p-pass" required>
              <input
                id="p-pass"
                type="password"
                required
                value={pPassword}
                onChange={(e) => setPPassword(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>
          </div>
          <label className="flex items-center gap-2 text-xs text-on-surface">
            <input
              type="checkbox"
              checked={pReplace}
              onChange={(e) => setPReplace(e.target.checked)}
              className="h-4 w-4 rounded"
            />
            Replace existing active Principal account (revokes old sessions atomically)
          </label>
          <button
            type="submit"
            disabled={busy}
            className="soft-btn-primary inline-flex min-h-[44px] items-center rounded-xl px-5 text-sm font-semibold disabled:opacity-60"
          >
            {busy ? "Provisioning..." : "Provision Principal"}
          </button>
        </form>
      ) : null}

      {mode === "accountant" ? (
        <form onSubmit={onProvisionAccountant} className="soft-card max-w-2xl space-y-4 rounded-2xl p-6">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-primary" aria-hidden="true" />
            <h3 className="text-base font-bold text-on-surface">
              Provision Accountant (No Email, Device-Bound Workstation)
            </h3>
          </div>
          <p className="text-xs text-on-surface-variant">
            Accountants authenticate using immutable username + PBKDF2-SHA256 password + assigned
            college + approved workstation. No email address or SMS OTP is used.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Immutable Username" id="a-username" required>
              <input
                id="a-username"
                required
                value={aUsername}
                onChange={(e) => setAUsername(e.target.value)}
                placeholder="acct.nursing"
                className={INPUT_CLASS}
              />
            </FormField>
            <FormField label="Full Name" id="a-name" required>
              <input
                id="a-name"
                required
                value={aName}
                onChange={(e) => setAName(e.target.value)}
                placeholder="Authorized Accountant Name"
                className={INPUT_CLASS}
              />
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Assigned College" id="a-college" required>
              <select
                id="a-college"
                value={aCollege}
                onChange={(e) => setACollege(e.target.value as CollegeSlug)}
                className={SELECT_CLASS}
              >
                <option value="paramedical">Paramedical</option>
                <option value="nursing">Nursing</option>
                <option value="physiotherapy">Physiotherapy</option>
              </select>
            </FormField>
            <FormField label="Temporary Initial Password" id="a-pass" required>
              <input
                id="a-pass"
                type="password"
                required
                value={aPassword}
                onChange={(e) => setAPassword(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>
          </div>
          <label className="flex items-center gap-2 text-xs text-on-surface">
            <input
              type="checkbox"
              checked={aReplace}
              onChange={(e) => setAReplace(e.target.checked)}
              className="h-4 w-4 rounded"
            />
            Replace existing active Accountant for this college
          </label>
          <button
            type="submit"
            disabled={busy}
            className="soft-btn-primary inline-flex min-h-[44px] items-center rounded-xl px-5 text-sm font-semibold disabled:opacity-60"
          >
            {busy ? "Provisioning..." : "Provision Accountant"}
          </button>
        </form>
      ) : null}

      {mode === "reissue" ? (
        <form onSubmit={onReissue} className="soft-card max-w-xl space-y-4 rounded-2xl p-6">
          <h3 className="text-base font-bold text-on-surface">
            Reissue One-Time Activation Credential
          </h3>
          <p className="text-xs text-on-surface-variant">
            Generates a fresh CSPRNG activation credential for an unactivated Student or Faculty
            record and invalidates any previous unused credential.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Account Type" id="re-type" required>
              <select
                id="re-type"
                value={reTargetType}
                onChange={(e) => setReTargetType(e.target.value as "student" | "faculty")}
                className={SELECT_CLASS}
              >
                <option value="student">Student</option>
                <option value="faculty">Faculty</option>
              </select>
            </FormField>
            <FormField label="Expiry Hours" id="re-hours" required>
              <input
                id="re-hours"
                type="number"
                min={1}
                max={720}
                value={reExpiryHours}
                onChange={(e) => setReExpiryHours(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>
          </div>
          <FormField
            label={reTargetType === "student" ? "Student Record UUID" : "Faculty Record UUID"}
            id="re-id"
            required
          >
            <input
              id="re-id"
              required
              value={reTargetId}
              onChange={(e) => setReTargetId(e.target.value)}
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              className={INPUT_CLASS}
            />
          </FormField>
          <button
            type="submit"
            disabled={busy}
            className="soft-btn-primary inline-flex min-h-[44px] items-center rounded-xl px-5 text-sm font-semibold disabled:opacity-60"
          >
            {busy ? "Generating..." : "Issue One-Time Credential"}
          </button>
        </form>
      ) : null}

      {mode === "reset-accountant" ? (
        <form onSubmit={onResetAccountant} className="soft-card max-w-xl space-y-4 rounded-2xl p-6">
          <h3 className="text-base font-bold text-on-surface">Reset Accountant Password</h3>
          <p className="text-xs text-on-surface-variant">
            Updates the accountant&apos;s PBKDF2-SHA256 credential, revokes active sessions, and
            preserves the enrolled workstation lock.
          </p>
          <FormField label="Accountant User UUID" id="reset-uid" required>
            <input
              id="reset-uid"
              required
              value={resetUserId}
              onChange={(e) => setResetUserId(e.target.value)}
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              className={INPUT_CLASS}
            />
          </FormField>
          <FormField label="New Temporary Password" id="reset-pass" required>
            <input
              id="reset-pass"
              type="password"
              required
              value={resetPassword}
              onChange={(e) => setResetPassword(e.target.value)}
              className={INPUT_CLASS}
            />
          </FormField>
          <FormField label="Audit Reason" id="reset-reason" required>
            <textarea
              id="reset-reason"
              required
              rows={2}
              value={resetReason}
              onChange={(e) => setResetReason(e.target.value)}
              placeholder="Reason for administrative password reset..."
              className={TEXTAREA_CLASS}
            />
          </FormField>
          <button
            type="submit"
            disabled={busy}
            className="soft-btn-primary inline-flex min-h-[44px] items-center rounded-xl px-5 text-sm font-semibold disabled:opacity-60"
          >
            {busy ? "Resetting..." : "Reset Password & Revoke Sessions"}
          </button>
        </form>
      ) : null}
    </div>
  );
}
