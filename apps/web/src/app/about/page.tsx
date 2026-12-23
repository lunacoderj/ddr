import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@/components/StatusState";
import { INSTITUTIONAL_PROFILE, getPublicColleges } from "@/lib/public-data";

export const metadata: Metadata = {
  title: "About & Governance",
  description: "Overview, mission, vision, and governance structure of DDR Group of Institutions.",
};

export default function AboutPage() {
  const colleges = getPublicColleges();

  return (
    <div>
      <PageHeader
        title="About & Governance"
        description="Official institutional profile, mission, vision, approvals, and governance information for DDR Group of Institutions."
      />
      <div className="mx-auto max-w-[1280px] space-y-8 px-4 py-12 sm:px-6">
        <div className="grid gap-6 md:grid-cols-2">
          <section className="rounded-lg border border-outline-variant bg-surface-container-lowest p-6 shadow-card">
            <h2 className="text-xl font-semibold text-on-surface">Mission &amp; Vision</h2>
            <p className="mt-3 text-sm text-on-surface-variant">
              {INSTITUTIONAL_PROFILE.mission ??
                "Official mission and vision statements are awaiting owner-supplied wording."}
            </p>
          </section>

          <section className="rounded-lg border border-outline-variant bg-surface-container-lowest p-6 shadow-card">
            <h2 className="text-xl font-semibold text-on-surface">Approvals &amp; Affiliations</h2>
            <p className="mt-3 text-sm text-on-surface-variant">
              {INSTITUTIONAL_PROFILE.approvalsSummary ??
                "Official university affiliation and regulatory approval details are not yet published. No unverified claims are displayed."}
            </p>
          </section>
        </div>

        <section>
          <h2 className="mb-4 text-2xl font-semibold text-on-surface">Constituent Colleges</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            {colleges.map((c) => (
              <div
                key={c.slug}
                className="rounded-lg border border-outline-variant bg-surface-container-lowest p-5"
              >
                <h3 className="text-base font-semibold text-on-surface">{c.name}</h3>
                <p className="mt-1 text-xs text-on-surface-variant">
                  {c.affiliationText ?? "Affiliation details pending verification"}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 className="mb-4 text-2xl font-semibold text-on-surface">Leadership &amp; Governance</h2>
          <EmptyState
            title="Governance details awaiting publication"
            description="Official management trust, principal message, and governing body details will be published here once approved by the institution."
          />
        </section>
      </div>
    </div>
  );
}
