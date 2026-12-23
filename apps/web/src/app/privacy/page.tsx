import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@/components/StatusState";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "Privacy Policy for the DDR Group of Institutions public website.",
};

export default function PrivacyPage() {
  return (
    <div>
      <PageHeader
        title="Privacy Policy"
        description="Official privacy policy governing data collected through DDR Group of Institutions digital platforms."
      />
      <div className="mx-auto max-w-[900px] space-y-6 px-4 py-12 sm:px-6">
        <EmptyState
          title="Official Privacy Policy text awaiting approval"
          description="Legal policy text must be reviewed and supplied by DDR Group of Institutions before production launch."
        />
        <section className="rounded-lg border border-outline-variant bg-surface-container-lowest p-6">
          <h2 className="text-lg font-semibold text-on-surface">Current Development Behavior</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-on-surface-variant">
            <li>Public browsing requires no login and sets no tracking or advertising cookies.</li>
            <li>
              Theme preference (<code>ddr-theme</code>) is stored only in your browser&apos;s local
              storage.
            </li>
            <li>
              During Phase 2 local development, admission enquiry submissions are validated in
              memory only and are not stored in a production database, emailed, or sent via SMS.
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}
