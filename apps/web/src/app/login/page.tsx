"use client";

import { ROLE_LABELS, type UserRole } from "@ddr/contracts";
import { Lock, ShieldCheck } from "lucide-react";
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

const ROLE_LIST: Array<{ role: UserRole; hint: string }> = [
  { role: "student", hint: "Admission/Roll No + registered mobile OTP" },
  { role: "faculty", hint: "Registered mobile OTP (course / class teacher)" },
  { role: "principal", hint: "Provisioned institutional oversight account" },
  { role: "accountant", hint: "Assigned college + enrolled workstation" },
  { role: "super_admin", hint: "Provisioned platform administration" },
];

export default function LoginPage() {
  const router = useRouter();
  const { isConfigured, user, requestOtp, verifyOtp } = useAuth();
  const [loginType, setLoginType] = useState<"student" | "staff">("student");
  const [identifier, setIdentifier] = useState("");
  const [phone, setPhone] = useState("");
  const [workstationToken, setWorkstationToken] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      router.replace(user.portalPath);
    }
  }, [user, router]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = setInterval(() => setCooldownSec((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldownSec]);

  async function handleRequestOtp(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    const res = await requestOtp(
      loginType === "student"
        ? { loginType: "student", identifier, phone }
        : { loginType: "staff", phone },
    );
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error);
      return;
    }

    setChallengeId(res.data.challengeId);
    setNotice(res.data.message);
    setDevPreviewCode(res.data.devPreviewCode ?? null);
    const waitMs = new Date(res.data.resendAvailableAtIso).getTime() - Date.now();
    setCooldownSec(Math.max(1, Math.ceil(waitMs / 1000)));
  }

  async function handleVerifyOtp(e: FormEvent) {
    e.preventDefault();
    if (!challengeId) return;
    setError(null);
    setSubmitting(true);
    const res = await verifyOtp({
      challengeId,
      code,
      ...(loginType === "staff" && workstationToken.trim()
        ? { workstationToken: workstationToken.trim() }
        : {}),
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.replace(res.data.user.portalPath);
  }

  return (
    <div className="mx-auto max-w-[1040px] px-4 py-12 sm:px-6 lg:py-16">
      <div className="mb-8 max-w-2xl">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-accent-container px-3.5 py-1.5 text-xs font-semibold text-on-accent-container shadow-sm">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          Centralized Institutional Login
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-on-surface sm:text-4xl">
          Login to Your Account
        </h1>
        <p className="mt-2 text-sm leading-6 text-on-surface-variant">
          Authorized Student, Faculty, Principal, Accountant, and Super Admin accounts sign in
          using phone OTP verification. Public campus pages remain accessible without login.
        </p>
      </div>

      <div className="grid items-start gap-8 md:grid-cols-[1.2fr_1fr]">
        <ElevatedCard accentTone="purple" className="p-6 sm:p-8">
          {!isConfigured ? (
            <div className="soft-inset rounded-2xl p-5 text-sm text-on-surface">
              <p className="font-bold">Backend authentication not connected</p>
              <p className="mt-1.5 leading-6 text-on-surface-variant">
                Set <code className="rounded bg-surface-container px-1.5 py-0.5 text-xs font-semibold">NEXT_PUBLIC_API_BASE_URL</code>{" "}
                to connect this login screen to the Phase 5 Hono API. No mock login or fake OTP is
                simulated in the browser.
              </p>
              <Link href="/" className={`${softButtonClasses("primary", "md")} mt-4`}>
                Explore as Public
              </Link>
            </div>
          ) : (
            <>
              <div className="soft-inset mb-6 grid grid-cols-2 gap-1.5 rounded-2xl p-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setLoginType("student");
                    setChallengeId(null);
                    setError(null);
                    setNotice(null);
                  }}
                  className={`min-h-[44px] rounded-xl px-3 text-sm font-semibold transition-all ${
                    loginType === "student" ? "soft-btn-primary" : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  Student
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginType("staff");
                    setChallengeId(null);
                    setError(null);
                    setNotice(null);
                  }}
                  className={`min-h-[44px] rounded-xl px-3 text-sm font-semibold transition-all ${
                    loginType === "staff" ? "soft-btn-primary" : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  Faculty / Staff
                </button>
              </div>

              {error ? (
                <div role="alert" className="mb-4 rounded-2xl border border-error/40 bg-error-container px-4 py-3 text-sm text-on-error-container">
                  {error}
                </div>
              ) : null}

              {notice ? (
                <div className="mb-4 rounded-2xl border border-outline-variant bg-accent-container px-4 py-3 text-sm text-on-accent-container">
                  {notice}
                  {devPreviewCode ? (
                    <p className="mt-1 font-mono text-xs font-bold">
                      DEV ONLY OTP CODE (no real SMS sent): {devPreviewCode}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {!challengeId ? (
                <form onSubmit={handleRequestOtp} className="space-y-4">
                  {loginType === "student" ? (
                    <div>
                      <label htmlFor="identifier" className="mb-1.5 block text-sm font-semibold text-on-surface">
                        Admission Number or Roll Number
                      </label>
                      <SoftInput
                        id="identifier"
                        name="identifier"
                        type="text"
                        required
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="e.g., DDR-ADM-XXXX"
                      />
                    </div>
                  ) : null}

                  <div>
                    <label htmlFor="phone" className="mb-1.5 block text-sm font-semibold text-on-surface">
                      Registered Mobile Number
                    </label>
                    <SoftInput
                      id="phone"
                      name="phone"
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="10-digit Indian mobile number"
                    />
                  </div>

                  <SoftButton type="submit" size="lg" disabled={submitting} className="w-full">
                    {submitting ? "Sending verification code..." : "Send OTP"}
                  </SoftButton>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <div>
                    <label htmlFor="otp-code" className="mb-1.5 block text-sm font-semibold text-on-surface">
                      6-Digit Verification Code
                    </label>
                    <SoftInput
                      id="otp-code"
                      name="code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="000000"
                      className="font-mono text-base tracking-widest"
                    />
                  </div>

                  {loginType === "staff" ? (
                    <div>
                      <label htmlFor="workstation-token" className="mb-1.5 block text-sm font-semibold text-on-surface">
                        Workstation Credential (Accountant only, optional)
                      </label>
                      <SoftInput
                        id="workstation-token"
                        type="password"
                        value={workstationToken}
                        onChange={(e) => setWorkstationToken(e.target.value)}
                        placeholder="Server-issued workstation token"
                      />
                    </div>
                  ) : null}

                  <SoftButton type="submit" size="lg" disabled={submitting} className="w-full">
                    {submitting ? "Verifying..." : "Verify & Continue"}
                  </SoftButton>

                  <div className="flex items-center justify-between text-xs text-on-surface-variant">
                    <button
                      type="button"
                      onClick={() => {
                        setChallengeId(null);
                        setCode("");
                        setError(null);
                      }}
                      className="min-h-[44px] font-semibold text-primary underline"
                    >
                      Change number
                    </button>
                    <span>
                      {cooldownSec > 0 ? `Resend available in ${cooldownSec}s` : "You may request a new OTP"}
                    </span>
                  </div>
                </form>
              )}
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
            Accounts are provisioned by authorized administrators only. There is no public
            self-registration or role selection.
          </p>
        </SoftCard>
      </div>
    </div>
  );
}
