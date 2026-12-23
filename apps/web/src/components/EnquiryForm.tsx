"use client";

import { COLLEGE_LABELS, COLLEGE_SLUGS, type CollegeSlug } from "@ddr/contracts";
import { AlertCircle, CheckCircle2, Info, Loader2 } from "lucide-react";
import { useState, type FormEvent } from "react";

interface ApiResult {
  status?: string;
  persisted?: boolean;
  referenceId?: string;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
}

export function EnquiryForm({ defaultCollege }: { defaultCollege?: CollegeSlug }) {
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [collegeSlug, setCollegeSlug] = useState<CollegeSlug>(defaultCollege ?? "paramedical");
  const [programInterest, setProgramInterest] = useState("");
  const [message, setMessage] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{
    referenceId: string;
    message: string;
    persisted: boolean;
  } | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setServerError(null);
    setSuccess(null);

    const localErrors: Record<string, string> = {};
    if (fullName.trim().length < 2) {
      localErrors.fullName = "Please enter your full name.";
    }
    if (!/^[+\d\s-]{10,16}$/.test(phone.trim())) {
      localErrors.phone = "Please enter a valid phone number (10–16 characters).";
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      localErrors.email = "Please enter a valid email address.";
    }
    if (!consentAccepted) {
      localErrors.consentAccepted =
        "Please confirm permission to be contacted about this enquiry.";
    }

    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          collegeSlug,
          programInterest: programInterest.trim(),
          message: message.trim(),
          consentAccepted,
        }),
      });
      const data = (await res.json()) as ApiResult;

      if (!res.ok) {
        if (data.fieldErrors) setFieldErrors(data.fieldErrors);
        setServerError(data.error ?? "Unable to submit enquiry right now.");
        return;
      }

      setSuccess({
        referenceId: data.referenceId ?? "DEV-ONLY",
        persisted: Boolean(data.persisted),
        message:
          data.message ??
          "Enquiry validated in local development mode (not saved to a production database).",
      });
      setFullName("");
      setPhone("");
      setEmail("");
      setProgramInterest("");
      setMessage("");
      setConsentAccepted(false);
    } catch {
      setServerError(
        "Could not reach the enquiry endpoint. Please check your connection and try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="space-y-5 rounded-lg border border-outline-variant bg-surface-container-lowest p-6 shadow-card sm:p-8"
    >
      <div className="flex items-start gap-2.5 rounded-md border border-outline-variant bg-info-container px-4 py-3 text-xs text-on-info-container">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>
          <strong>Development Mode Notice:</strong> This form validates input and returns a
          dev-only reference ID. It does <strong>not</strong> send SMS/email or store records in
          a production database until Phase 4 backend integration is completed.
        </p>
      </div>

      {success ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-md border border-outline-variant bg-success-container p-4 text-sm text-on-success-container"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              Validation Complete — Reference:{" "}
              <span className="font-mono-tabular">{success.referenceId}</span>
            </p>
            <p className="mt-1">{success.message}</p>
            {!success.persisted ? (
              <p className="mt-1 text-xs font-semibold">
                Status: Dev-only memory test (not persisted to production DB).
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {serverError ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-md border border-outline-variant bg-error-container p-4 text-sm text-on-error-container"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <p>{serverError}</p>
        </div>
      ) : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label
            htmlFor="enquiry-fullName"
            className="mb-1.5 block text-xs font-semibold text-on-surface-variant"
          >
            Full name <span className="text-error">*</span>
          </label>
          <input
            id="enquiry-fullName"
            name="fullName"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            aria-invalid={Boolean(fieldErrors.fullName)}
            className={`min-h-[48px] w-full rounded-md border bg-surface-container-lowest px-4 text-base text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              fieldErrors.fullName ? "border-error" : "border-outline-variant"
            }`}
            placeholder="Enter your full name"
          />
          {fieldErrors.fullName ? (
            <p className="mt-1 text-xs font-medium text-error">{fieldErrors.fullName}</p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="enquiry-phone"
            className="mb-1.5 block text-xs font-semibold text-on-surface-variant"
          >
            Phone number <span className="text-error">*</span>
          </label>
          <input
            id="enquiry-phone"
            name="phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            aria-invalid={Boolean(fieldErrors.phone)}
            className={`min-h-[48px] w-full rounded-md border bg-surface-container-lowest px-4 text-base text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              fieldErrors.phone ? "border-error" : "border-outline-variant"
            }`}
            placeholder="+91 98XXXXXXXX"
          />
          {fieldErrors.phone ? (
            <p className="mt-1 text-xs font-medium text-error">{fieldErrors.phone}</p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label
            htmlFor="enquiry-email"
            className="mb-1.5 block text-xs font-semibold text-on-surface-variant"
          >
            Email address (optional)
          </label>
          <input
            id="enquiry-email"
            name="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={Boolean(fieldErrors.email)}
            className={`min-h-[48px] w-full rounded-md border bg-surface-container-lowest px-4 text-base text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              fieldErrors.email ? "border-error" : "border-outline-variant"
            }`}
            placeholder="name@example.com"
          />
          {fieldErrors.email ? (
            <p className="mt-1 text-xs font-medium text-error">{fieldErrors.email}</p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="enquiry-college"
            className="mb-1.5 block text-xs font-semibold text-on-surface-variant"
          >
            College of interest <span className="text-error">*</span>
          </label>
          <select
            id="enquiry-college"
            name="collegeSlug"
            value={collegeSlug}
            onChange={(e) => setCollegeSlug(e.target.value as CollegeSlug)}
            className="min-h-[48px] w-full rounded-md border border-outline-variant bg-surface-container-lowest px-4 text-base text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {COLLEGE_SLUGS.map((slug) => (
              <option key={slug} value={slug}>
                DDR {COLLEGE_LABELS[slug]} College
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label
          htmlFor="enquiry-program"
          className="mb-1.5 block text-xs font-semibold text-on-surface-variant"
        >
          Program interest (optional)
        </label>
        <input
          id="enquiry-program"
          name="programInterest"
          type="text"
          value={programInterest}
          onChange={(e) => setProgramInterest(e.target.value)}
          className="min-h-[48px] w-full rounded-md border border-outline-variant bg-surface-container-lowest px-4 text-base text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          placeholder="Official course catalog pending publication"
        />
      </div>

      <div>
        <label
          htmlFor="enquiry-message"
          className="mb-1.5 block text-xs font-semibold text-on-surface-variant"
        >
          Message / questions (optional)
        </label>
        <textarea
          id="enquiry-message"
          name="message"
          rows={4}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="w-full rounded-md border border-outline-variant bg-surface-container-lowest px-4 py-3 text-base text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          placeholder="Share any questions regarding admissions."
        />
      </div>

      <div>
        <label className="flex min-h-[44px] cursor-pointer items-start gap-3">
          <input
            id="enquiry-consent"
            type="checkbox"
            checked={consentAccepted}
            onChange={(e) => setConsentAccepted(e.target.checked)}
            className="mt-1 h-5 w-5 rounded-sm border-outline text-primary focus-visible:outline-2 focus-visible:outline-primary"
          />
          <span className="text-sm text-on-surface-variant">
            I agree to be contacted by DDR Group of Institutions regarding this admission
            enquiry once official admissions support is active.
          </span>
        </label>
        {fieldErrors.consentAccepted ? (
          <p className="mt-1 text-xs font-medium text-error">{fieldErrors.consentAccepted}</p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-primary px-6 py-3 text-sm font-semibold text-on-primary transition-colors duration-120 hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:w-auto"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Submitting…</span>
          </>
        ) : (
          <span>Submit Enquiry</span>
        )}
      </button>
    </form>
  );
}
