import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@/components/StatusState";

export const metadata: Metadata = {
  title: "Fee Policy",
  description: "Official fee structure and refund policy placeholder for DDR Group of Institutions.",
};

export default function FeePolicyPage() {
  return (
    <div>
      <PageHeader
        title="Fee Policy"
        description="Official institutional fee schedules, installment rules, receipt policies, and refund terms."
      />
      <div className="mx-auto max-w-[900px] space-y-6 px-4 py-12 sm:px-6">
        <EmptyState
          title="Official Fee & Refund Policy awaiting publication"
          description="Fee amounts, due dates, late-fee rules, concession categories, and refund terms will be published here only after owner verification. No sample fee numbers are displayed."
        />
        <section className="rounded-lg border border-outline-variant bg-surface-container-lowest p-6">
          <h2 className="text-lg font-semibold text-on-surface">Online Payment Status</h2>
          <p className="mt-2 text-sm text-on-surface-variant">
            Online fee collection is <strong>not active</strong> on this public website. Verified
            Razorpay payment workflows (with server-side webhook signature verification and
            immutable ledger receipts) are scheduled exclusively for Phase 8 inside the
            authenticated Student and Accountant portals.
          </p>
        </section>
      </div>
    </div>
  );
}
