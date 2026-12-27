import { ShieldCheck, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import { ElevatedCard, SoftIconWell } from "@/components/SoftUi";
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
      <div className="mx-auto max-w-[1280px] space-y-10 px-4 py-12 sm:px-6 lg:py-16">
        <div className="grid gap-6 md:grid-cols-2">
          <ElevatedCard accentTone="purple">
            <SoftIconWell tone="purple">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </SoftIconWell>
            <h2 className="mt-4 text-xl font-bold text-on-surface">Mission &amp; Vision</h2>
            <p className="mt-2.5 text-sm leading-6 text-on-surface-variant">
              {INSTITUTIONAL_PROFILE.mission ??
                "Official mission and vision statements are awaiting owner-supplied wording."}
            </p>
          </ElevatedCard>

          <ElevatedCard accentTone="blue">
            <SoftIconWell tone="blue">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </SoftIconWell>
            <h2 className="mt-4 text-xl font-bold text-on-surface">Approvals &amp; Affiliations</h2>
            <p className="mt-2.5 text-sm leading-6 text-on-surface-variant">
              {INSTITUTIONAL_PROFILE.approvalsSummary ??
                "Official university affiliation and regulatory approval details are not yet published. No unverified claims are displayed."}
            </p>
          </ElevatedCard>
        </div>

        <section>
          <h2 className="mb-4 text-2xl font-bold text-on-surface">Constituent Colleges</h2>
          <div className="grid gap-5 sm:grid-cols-3">
            {colleges.map((c) => (
              <ElevatedCard
                key={c.slug}
                interactive
                accentTone={c.slug === "nursing" ? "teal" : c.slug === "physiotherapy" ? "blue" : "purple"}
              >
                <h3 className="text-base font-bold text-on-surface">{c.name}</h3>
                <p className="mt-1.5 text-xs leading-5 text-on-surface-variant">
                  {c.affiliationText ?? "Affiliation details pending verification"}
                </p>
              </ElevatedCard>
            ))}
          </div>
        </section>

        <section>
          <h2 className="mb-4 text-2xl font-bold text-on-surface">Leadership &amp; Governance</h2>
          <EmptyState
            title="Governance details awaiting publication"
            description="Official management trust, principal message, and governing body details will be published here once approved by the institution."
          />
        </section>
      </div>
    </div>
  );
}
