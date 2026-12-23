import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@/components/StatusState";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description: "Terms and Conditions for the DDR Group of Institutions public website.",
};

export default function TermsPage() {
  return (
    <div>
      <PageHeader
        title="Terms & Conditions"
        description="Terms governing public access to DDR Group of Institutions digital information and services."
      />
      <div className="mx-auto max-w-[900px] space-y-6 px-4 py-12 sm:px-6">
        <EmptyState
          title="Official Terms & Conditions awaiting approval"
          description="Approved legal terms supplied by DDR Group of Institutions will be published here prior to launch."
        />
        <section className="rounded-lg border border-outline-variant bg-surface-container-lowest p-6">
          <h2 className="text-lg font-semibold text-on-surface">Information Accuracy Notice</h2>
          <p className="mt-2 text-sm text-on-surface-variant">
            No unverified fee amounts, course durations, intake numbers, affiliations, or
            placement statistics are published on this site. Only verified institutional records
            approved for publication will appear here.
          </p>
        </section>
      </div>
    </div>
  );
}
