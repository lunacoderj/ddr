"use client";

import { Building2, Lock, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { FormField } from "@/components/FormControls";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useAdminAuth } from "@/lib/admin-auth-context";
import { isSuperAdminRole } from "@/lib/navigation";

export default function AdminLoginPage() {
  const router = useRouter();
  const { status, isConfigured, publicWebUrl, requestOtp, verifyOtp } = useAdminAuth();

  const [phone, setPhone] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (status === "authorized") {
      router.replace("/");
    }
  }, [status, router]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = setInterval(() => setCooldownSec((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldownSec]);

  async function handleRequestOtp(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    const res = await requestOtp({ loginType: "staff", phone });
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
    const res = await verifyOtp({ challengeId, code });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error);
      return;
    }

    if (!isSuperAdminRole(res.data.user.roles)) {
      setError(
        "Access denied: this console is restricted exclusively to authorized Super Admin accounts.",
      );
      return;
    }
    router.replace("/");
  }

  return (
    <main id="main-content" className="flex min-h-screen flex-col bg-background px-4 py-8 sm:px-6">
      <div className="mx-auto flex w-full max-w-md justify-end">
        <ThemeToggle />
      </div>

      <div className="mx-auto my-auto w-full max-w-md">
        <div className="mb-6 text-center">
          <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-on-primary shadow-md">
            <Building2 className="h-7 w-7" aria-hidden="true" />
          </span>
          <h1 className="mt-4 text-2xl font-bold text-on-surface sm:text-3xl">
            DDR Super Admin Console
          </h1>
          <p className="mt-1.5 text-sm text-on-surface-variant">
            Authorized platform administration via centralized OTP authentication.
          </p>
        </div>

        <section className="soft-card rounded-2xl p-6">
          <div className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-accent-container px-3 py-1 text-xs font-semibold text-on-accent-container">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            super_admin role required
          </div>

          {!isConfigured ? (
            <div className="soft-inset rounded-xl p-4 text-sm">
              <p className="font-semibold text-on-surface">Backend API not connected</p>
              <p className="mt-1 text-xs leading-5 text-on-surface-variant">
                Configure{" "}
                <code className="rounded bg-surface-container px-1">NEXT_PUBLIC_API_BASE_URL</code>{" "}
                to connect to the Phase 5 Hono authentication API. Mock login is disabled.
              </p>
              <a
                href={publicWebUrl}
                className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary"
              >
                Return to Public Website
              </a>
            </div>
          ) : (
            <>
              {error ? (
                <div
                  role="alert"
                  className="mb-4 rounded-xl border border-error/40 bg-error-container px-3.5 py-2.5 text-xs font-medium text-on-error-container"
                >
                  {error}
                </div>
              ) : null}

              {notice ? (
                <div className="mb-4 rounded-xl border border-outline-variant bg-accent-container px-3.5 py-2.5 text-xs text-on-accent-container">
                  {notice}
                  {devPreviewCode ? (
                    <p className="font-mono-tabular mt-1 font-bold">
                      DEV ONLY OTP CODE (no real SMS sent): {devPreviewCode}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {!challengeId ? (
                <form onSubmit={handleRequestOtp} className="space-y-4">
                  <FormField
                    id="admin-phone"
                    label="Registered Mobile Number"
                    required
                    hint="Only active Super Admin accounts are admitted."
                  >
                    <input
                      id="admin-phone"
                      name="phone"
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="10-digit Indian mobile number"
                      className="min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface focus-visible:outline-2 focus-visible:outline-primary"
                    />
                  </FormField>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[44px] w-full rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-60"
                  >
                    {submitting ? "Sending OTP..." : "Send Verification Code"}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <FormField id="admin-otp" label="6-Digit Verification Code" required>
                    <input
                      id="admin-otp"
                      name="code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="000000"
                      className="font-mono-tabular min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-base tracking-widest text-on-surface focus-visible:outline-2 focus-visible:outline-primary"
                    />
                  </FormField>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[44px] w-full rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-60"
                  >
                    {submitting ? "Verifying..." : "Verify & Open Console"}
                  </button>

                  <div className="flex items-center justify-between text-xs text-on-surface-variant">
                    <button
                      type="button"
                      onClick={() => {
                        setChallengeId(null);
                        setCode("");
                        setError(null);
                      }}
                      className="min-h-[44px] underline"
                    >
                      Change number
                    </button>
                    <span>
                      {cooldownSec > 0 ? `Resend in ${cooldownSec}s` : "Ready to resend"}
                    </span>
                  </div>
                </form>
              )}
            </>
          )}

          <div className="mt-5 flex items-start gap-2 border-t border-outline-variant/60 pt-4 text-[11px] leading-4 text-on-surface-variant">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>
              Student, Faculty, Principal, and Accountant users should use the main portal login.
              Every request is verified server-side.
            </span>
          </div>
        </section>
      </div>
    </main>
  );
}
