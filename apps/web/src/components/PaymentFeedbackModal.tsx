"use client";

import { ApiClientError } from "@ddr/api-client";
import type { PaymentFeedbackRequirement } from "@ddr/contracts";
import { CheckCircle2, CreditCard, Star } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { ElevatedCard, SoftButton, SoftTextarea } from "@/components/SoftUi";
import { useAuth } from "@/lib/auth-context";

/**
 * Mandatory first fee payment feedback banner/form (Stage 14).
 *
 * Strictly preserves:
 *   - Linked ONLY to the student's first captured payment.
 *   - NEVER blocks payment success or receipt viewing/downloading.
 *   - Reappears after logout/refresh until submitted once (server-enforced).
 */
export function PaymentFeedbackModal() {
  const { apiClient, user } = useAuth();
  const [req, setReq] = useState<PaymentFeedbackRequirement | null>(null);
  const [rating, setRating] = useState(5);
  const [wasEasy, setWasEasy] = useState(true);
  const [wasFast, setWasFast] = useState(true);
  const [instructionsClear, setInstructionsClear] = useState(true);
  const [hadProblems, setHadProblems] = useState(false);
  const [comments, setComments] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!apiClient || !user?.roles.includes("student")) return;
    let active = true;
    apiClient
      .paymentFeedbackRequirement()
      .then((res) => {
        if (active) setReq(res.data);
      })
      .catch(() => {
        // Non-blocking: never break portal/receipt access if check fails
      });
    return () => {
      active = false;
    };
  }, [apiClient, user]);

  if (!req?.required || !req.pendingPayment) return null;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!apiClient || !req?.pendingPayment) return;
    setError(null);
    setBusy(true);
    try {
      await apiClient.paymentFeedbackSubmit({
        paymentId: req.pendingPayment.paymentId,
        rating,
        wasEasy,
        wasFast,
        instructionsClear,
        hadProblems,
        comments: comments.trim() || undefined,
      });
      setDone(true);
      setReq({ ...req, required: false, alreadySubmitted: true });
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Unable to submit feedback right now.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="mb-6 flex items-center gap-2.5 rounded-2xl bg-success-container px-4 py-3 text-sm font-semibold text-on-success-container">
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        Thank you for sharing feedback on your first fee payment.
      </div>
    );
  }

  return (
    <ElevatedCard accentTone="amber" className="mb-6 p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warning-container text-on-warning-container">
          <CreditCard className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-base font-bold text-on-surface">
            First Fee Payment Experience Feedback
          </h2>
          <p className="mt-1 text-xs leading-5 text-on-surface-variant">
            Your payment{" "}
            <span className="font-mono-tabular font-semibold">
              {req.pendingPayment.paymentReference}
            </span>{" "}
            (INR {req.pendingPayment.amountInr}) is captured and your receipt remains accessible
            immediately. Please complete this one-time feedback survey (shown once per student).
          </p>
        </div>
      </div>

      <form onSubmit={onSubmit} className="mt-4 space-y-4">
        {error ? (
          <div role="alert" className="rounded-xl bg-error-container px-3.5 py-2.5 text-xs text-on-error-container">
            {error}
          </div>
        ) : null}

        <div>
          <p className="mb-1.5 text-xs font-semibold text-on-surface">Overall Rating</p>
          <div className="flex gap-2" role="radiogroup" aria-label="Payment experience rating">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setRating(value)}
                aria-label={`${value} out of 5 stars`}
                className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-sm font-bold transition-colors ${
                  value <= rating
                    ? "bg-warning-container text-on-warning-container"
                    : "soft-inset text-on-surface-variant"
                }`}
              >
                <Star className="h-4 w-4" aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          {[
            { label: "Payment process was easy", checked: wasEasy, set: setWasEasy },
            { label: "Payment confirmation was fast", checked: wasFast, set: setWasFast },
            { label: "Instructions were clear", checked: instructionsClear, set: setInstructionsClear },
            { label: "I faced a problem during payment", checked: hadProblems, set: setHadProblems },
          ].map((item) => (
            <label
              key={item.label}
              className="soft-inset flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl px-3 text-xs font-medium text-on-surface"
            >
              <input
                type="checkbox"
                checked={item.checked}
                onChange={(e) => item.set(e.target.checked)}
                className="h-4 w-4 rounded accent-primary"
              />
              {item.label}
            </label>
          ))}
        </div>

        <div>
          <label htmlFor="pay-fb-comments" className="mb-1 block text-xs font-semibold text-on-surface">
            Optional Comments
          </label>
          <SoftTextarea
            id="pay-fb-comments"
            rows={2}
            value={comments}
            onChange={(e) => setComments(e.target.value)}
            placeholder="Share anything that can improve fee payments..."
          />
        </div>

        <SoftButton type="submit" disabled={busy}>
          {busy ? "Submitting..." : "Submit Feedback"}
        </SoftButton>
      </form>
    </ElevatedCard>
  );
}
