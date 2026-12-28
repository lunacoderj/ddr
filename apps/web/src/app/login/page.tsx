"use client";

import { ROLE_LABELS, type UserRole } from "@ddr/contracts";
import { KeyRound, Lock, MailCheck, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import {
  ElevatedCard,
  SoftButton,
  SoftCard,
  SoftIconWell,
  SoftInput,
  softButtonClasses,
} from "@/components/SoftUi";
import { useAuth } from "@/lib/auth-context";

type AuthMode = "login" | "activate" | "reset";

const ROLE_LIST: Array<{ role: UserRole; hint: string }> = [
  { role: "super_admin", hint: "Direct Firebase email/password (owner-bootstrapped)" },
  { role: "principal", hint: "Provisioned username + verified email + password" },
  { role: "accountant", hint: "Username + password + college + enrolled workstation" },
  { role: "attendant", hint: "College-assigned username + verified email + password" },
  { role: "student", hint: "Username + activation credential → email OTP → password" },
];

export default function LoginPage() {
  const router = useRouter();
  const {
    isConfigured,
    user,
    loginWithPassword,
    activationStart,
    activationVerifyEmail,
    activationComplete,
    passwordResetRequest,
    passwordResetConfirm,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>("login");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null);

  // Sign In state
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [workstationToken, setWorkstationToken] = useState("");

  // Activation state (Student & Faculty)
  const [actStep, setActStep] = useState<"start" | "verify" | "password">("start");
  const [actUsername, setActUsername] = useState("");
  const [actCredential, setActCredential] = useState("");
  const [actEmail, setActEmail] = useState("");
  const [actChallengeId, setActChallengeId] = useState<string | null>(null);
  const [actSessionToken, setActSessionToken] = useState<string | null>(null);
  const [actOtp, setActOtp] = useState("");
  const [actPassword, setActPassword] = useState("");
  const [actConfirm, setActConfirm] = useState("");

  // Reset state
  const [resetStep, setResetStep] = useState<"request" | "confirm">("request");
  const [resetEmail, setResetEmail] = useState("");
  const [resetChallengeId, setResetChallengeId] = useState<string | null>(null);
  const [resetOtp, setResetOtp] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [resetConfirm, setResetConfirm] = useState("");

  useEffect(() => {
    if (user) {
      router.replace(user.portalPath);
    }
  }, [user, router]);

  function switchMode(next: AuthMode) {
    setMode(next);
    setError(null);
    setNotice(null);
    setDevPreviewCode(null);
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    const res = await loginWithPassword({
      identifier: identifier.trim(),
      password,
      ...(workstationToken.trim() ? { workstationToken: workstationToken.trim() } : {}),
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.replace(res.data.user.portalPath);
  }

  async function handleActStart(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    const res = await activationStart({
      username: actUsername.trim().toLowerCase(),
      activationCredential: actCredential.trim(),
      email: actEmail.trim().toLowerCase(),
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setActChallengeId(res.data.emailChallengeId);
    setActSessionToken(res.data.activationSessionToken);
    setDevPreviewCode(res.data.devPreviewCode ?? null);
    setNotice(res.data.message);
    setActStep("verify");
  }

  async function handleActVerify(e: FormEvent) {
    e.preventDefault();
    if (!actChallengeId || !actSessionToken) return;
    setError(null);
    setNotice(null);
    setSubmitting(true);
    const res = await activationVerifyEmail({
      emailChallengeId: actChallengeId,
      activationSessionToken: actSessionToken,
      code: actOtp.trim(),
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setDevPreviewCode(null);
    setNotice("Email verified. Choose your permanent password.");
    setActStep("password");
  }

  async function handleActComplete(e: FormEvent) {
    e.preventDefault();
    if (!actSessionToken) return;
    setError(null);
    setNotice(null);
    setSubmitting(true);
    const res = await activationComplete({
      activationSessionToken: actSessionToken,
      password: actPassword,
      confirmPassword: actConfirm,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setMode("login");
    setIdentifier(actUsername.trim().toLowerCase());
    setPassword("");
    setActStep("start");
    setActCredential("");
    setActOtp("");
    setActPassword("");
    setActConfirm("");
    setNotice(res.data.message);
  }

  async function handleResetRequest(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    const res = await passwordResetRequest({ email: resetEmail.trim().toLowerCase() });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setNotice(res.data.message);
    setDevPreviewCode(res.data.devPreviewCode ?? null);
    if (res.data.emailChallengeId) {
      setResetChallengeId(res.data.emailChallengeId);
      setResetStep("confirm");
    }
  }

  async function handleResetConfirm(e: FormEvent) {
    e.preventDefault();
    if (!resetChallengeId) return;
    setError(null);
    setNotice(null);
    setSubmitting(true);
    const res = await passwordResetConfirm({
      emailChallengeId: resetChallengeId,
      code: resetOtp.trim(),
      newPassword: resetPassword,
      confirmPassword: resetConfirm,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setMode("login");
    setResetStep("request");
    setResetOtp("");
    setResetPassword("");
    setResetConfirm("");
    setDevPreviewCode(null);
    setNotice(`Password updated (${res.data.revokedSessions} previous session(s) revoked). You may now sign in.`);
  }

  return (
    <div className="mx-auto max-w-[1060px] px-4 py-12 sm:px-6 lg:py-16">
      <div className="mb-8 max-w-2xl">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-accent-container px-3.5 py-1.5 text-xs font-semibold text-on-accent-container shadow-sm">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          Centralized Institutional Login
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-on-surface sm:text-4xl">
          Login to Your Account
        </h1>
        <p className="mt-2 text-sm leading-6 text-on-surface-variant">
          Sign in using your provisioned immutable username (or verified email) and password.
          Public registration, Google sign-in, and mobile SMS OTP are disabled.
        </p>
      </div>

      <div className="grid items-start gap-8 md:grid-cols-[1.2fr_1fr]">
        <ElevatedCard accentTone="purple" className="p-6 sm:p-8">
          {!isConfigured ? (
            <div className="soft-inset rounded-2xl p-5 text-sm text-on-surface">
              <p className="font-bold">Backend authentication not connected</p>
              <p className="mt-1.5 leading-6 text-on-surface-variant">
                Set{" "}
                <code className="rounded bg-surface-container px-1.5 py-0.5 text-xs font-semibold">
                  NEXT_PUBLIC_API_BASE_URL
                </code>{" "}
                to connect this screen to the Hono Auth V2 API. No mock login is simulated.
              </p>
              <Link href="/" className={`${softButtonClasses("primary", "md")} mt-4`}>
                Explore as Public
              </Link>
            </div>
          ) : (
            <>
              <div className="soft-inset mb-6 grid grid-cols-3 gap-1.5 rounded-2xl p-1.5">
                <button
                  type="button"
                  onClick={() => switchMode("login")}
                  className={`min-h-[44px] rounded-xl px-2 text-xs font-semibold transition-all sm:text-sm ${
                    mode === "login"
                      ? "soft-btn-primary"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchMode("activate")}
                  className={`min-h-[44px] rounded-xl px-2 text-xs font-semibold transition-all sm:text-sm ${
                    mode === "activate"
                      ? "soft-btn-primary"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  Activate
                </button>
                <button
                  type="button"
                  onClick={() => switchMode("reset")}
                  className={`min-h-[44px] rounded-xl px-2 text-xs font-semibold transition-all sm:text-sm ${
                    mode === "reset"
                      ? "soft-btn-primary"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  Reset
                </button>
              </div>

              {error ? (
                <div
                  role="alert"
                  className="mb-4 rounded-2xl border border-error/40 bg-error-container px-4 py-3 text-sm text-on-error-container"
                >
                  {error}
                </div>
              ) : null}

              {notice ? (
                <div className="mb-4 rounded-2xl border border-outline-variant bg-accent-container px-4 py-3 text-sm text-on-accent-container">
                  {notice}
                  {devPreviewCode ? (
                    <p className="mt-1 font-mono text-xs font-bold">
                      DEV ONLY EMAIL OTP (no live email sent): {devPreviewCode}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {mode === "login" ? (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <label
                      htmlFor="login-identifier"
                      className="mb-1.5 block text-sm font-semibold text-on-surface"
                    >
                      Username or Verified Email
                    </label>
                    <SoftInput
                      id="login-identifier"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="e.g., stu.paramedical.01 or email"
                      autoComplete="username"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="login-password"
                      className="mb-1.5 block text-sm font-semibold text-on-surface"
                    >
                      Password
                    </label>
                    <SoftInput
                      id="login-password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="workstation-token"
                      className="mb-1.5 block text-xs font-semibold text-on-surface-variant"
                    >
                      Workstation Credential (Accountants only)
                    </label>
                    <SoftInput
                      id="workstation-token"
                      type="password"
                      value={workstationToken}
                      onChange={(e) => setWorkstationToken(e.target.value)}
                      placeholder="Leave blank for Student, Faculty, Principal, Super Admin"
                    />
                  </div>
                  <SoftButton type="submit" size="lg" disabled={submitting} className="w-full">
                    {submitting ? "Signing in..." : "Sign In"}
                  </SoftButton>
                </form>
              ) : null}

              {mode === "activate" ? (
                actStep === "start" ? (
                  <form onSubmit={handleActStart} className="space-y-4">
                    <p className="flex items-center gap-2 text-xs text-on-surface-variant">
                      <KeyRound className="h-4 w-4 text-primary" aria-hidden="true" />
                      For newly provisioned Student and Faculty accounts only.
                    </p>
                    <div>
                      <label htmlFor="act-user" className="mb-1.5 block text-sm font-semibold text-on-surface">
                        Assigned Username
                      </label>
                      <SoftInput
                        id="act-user"
                        required
                        value={actUsername}
                        onChange={(e) => setActUsername(e.target.value)}
                      />
                    </div>
                    <div>
                      <label htmlFor="act-cred" className="mb-1.5 block text-sm font-semibold text-on-surface">
                        One-Time Activation Credential
                      </label>
                      <SoftInput
                        id="act-cred"
                        type="password"
                        required
                        value={actCredential}
                        onChange={(e) => setActCredential(e.target.value)}
                      />
                    </div>
                    <div>
                      <label htmlFor="act-email" className="mb-1.5 block text-sm font-semibold text-on-surface">
                        Your Active Email Address
                      </label>
                      <SoftInput
                        id="act-email"
                        type="email"
                        required
                        value={actEmail}
                        onChange={(e) => setActEmail(e.target.value)}
                      />
                    </div>
                    <SoftButton type="submit" size="lg" disabled={submitting} className="w-full">
                      {submitting ? "Sending email code..." : "Send Email OTP"}
                    </SoftButton>
                  </form>
                ) : actStep === "verify" ? (
                  <form onSubmit={handleActVerify} className="space-y-4">
                    <p className="flex items-center gap-2 text-xs text-on-surface-variant">
                      <MailCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                      Enter the 6-digit verification code sent to your email.
                    </p>
                    <SoftInput
                      aria-label="6-digit email verification code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={actOtp}
                      onChange={(e) => setActOtp(e.target.value)}
                      placeholder="000000"
                      className="font-mono text-base tracking-widest"
                    />
                    <SoftButton type="submit" size="lg" disabled={submitting} className="w-full">
                      {submitting ? "Verifying..." : "Verify Email"}
                    </SoftButton>
                  </form>
                ) : (
                  <form onSubmit={handleActComplete} className="space-y-4">
                    <div>
                      <label htmlFor="act-pw" className="mb-1.5 block text-sm font-semibold text-on-surface">
                        Set Permanent Password (10+ chars, letters &amp; digits)
                      </label>
                      <SoftInput
                        id="act-pw"
                        type="password"
                        required
                        value={actPassword}
                        onChange={(e) => setActPassword(e.target.value)}
                      />
                    </div>
                    <div>
                      <label htmlFor="act-pw2" className="mb-1.5 block text-sm font-semibold text-on-surface">
                        Confirm Password
                      </label>
                      <SoftInput
                        id="act-pw2"
                        type="password"
                        required
                        value={actConfirm}
                        onChange={(e) => setActConfirm(e.target.value)}
                      />
                    </div>
                    <SoftButton type="submit" size="lg" disabled={submitting} className="w-full">
                      {submitting ? "Activating..." : "Activate Account"}
                    </SoftButton>
                  </form>
                )
              ) : null}

              {mode === "reset" ? (
                resetStep === "request" ? (
                  <form onSubmit={handleResetRequest} className="space-y-4">
                    <p className="text-xs leading-5 text-on-surface-variant">
                      For Student, Faculty, and Principal accounts with a verified email.
                      Accountants must contact Super Admin for password reset.
                    </p>
                    <div>
                      <label htmlFor="reset-email" className="mb-1.5 block text-sm font-semibold text-on-surface">
                        Verified Email Address
                      </label>
                      <SoftInput
                        id="reset-email"
                        type="email"
                        required
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                      />
                    </div>
                    <SoftButton type="submit" size="lg" disabled={submitting} className="w-full">
                      {submitting ? "Requesting..." : "Send Recovery OTP"}
                    </SoftButton>
                  </form>
                ) : (
                  <form onSubmit={handleResetConfirm} className="space-y-4">
                    <SoftInput
                      aria-label="6-digit recovery code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={resetOtp}
                      onChange={(e) => setResetOtp(e.target.value)}
                      placeholder="6-digit recovery OTP"
                      className="font-mono tracking-widest"
                    />
                    <SoftInput
                      aria-label="New password"
                      type="password"
                      required
                      value={resetPassword}
                      onChange={(e) => setResetPassword(e.target.value)}
                      placeholder="New password (10+ chars)"
                    />
                    <SoftInput
                      aria-label="Confirm new password"
                      type="password"
                      required
                      value={resetConfirm}
                      onChange={(e) => setResetConfirm(e.target.value)}
                      placeholder="Confirm new password"
                    />
                    <SoftButton type="submit" size="lg" disabled={submitting} className="w-full">
                      {submitting ? "Updating..." : "Reset Password"}
                    </SoftButton>
                  </form>
                )
              ) : null}
            </>
          )}
        </ElevatedCard>

        <SoftCard className="h-fit">
          <div className="mb-4 flex items-center gap-3">
            <SoftIconWell tone="violet" size="sm">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </SoftIconWell>
            <h2 className="text-sm font-bold text-on-surface">Approved Five-Role Architecture</h2>
          </div>
          <ul className="space-y-2.5">
            {ROLE_LIST.map((item) => (
              <li key={item.role} className="soft-inset rounded-2xl p-3.5">
                <p className="text-sm font-bold text-on-surface">{ROLE_LABELS[item.role]}</p>
                <p className="mt-0.5 text-xs text-on-surface-variant">{item.hint}</p>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs leading-5 text-on-surface-variant">
            Usernames cannot be changed after provisioning. There is no public self-registration,
            no Google sign-in, and no self-service role switching.
          </p>
        </SoftCard>
      </div>
    </div>
  );
}
