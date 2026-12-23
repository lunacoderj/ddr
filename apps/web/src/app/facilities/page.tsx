import type { Metadata } from "next";
import { CollegeBadge } from "@/components/CollegeBadge";
import { EmptyState, PageHeader } from "@/components/StatusState";
import { getPublicFacilities } from "@/lib/public-data";

export const metadata: Metadata = {
  title: "Infrastructure & Facilities",
  description: "Verified campus infrastructure and facilities for DDR Group of Institutions.",
};

export default function FacilitiesPage() {
  const facilities = getPublicFacilities();
  return (
    <div>
      <PageHeader
        title="Infrastructure & Facilities"
        description="Verified information about classrooms, laboratories, clinical spaces, libraries, and student facilities."
      />
      <div className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6">
        {facilities.length === 0 ? (
          <EmptyState
            title="Facilities information awaiting publication"
            description="Only verified campus infrastructure and facilities supplied by DDR Group of Institutions will appear here. No unverified lab, hostel, or equipment claims are displayed."
          />
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {facilities.map((item) => (
              <article
                key={item.id}
                className="rounded-lg border border-outline-variant bg-surface-container-lowest p-6 shadow-card"
              >
                <CollegeBadge slug={item.collegeSlug} />
                <h2 className="mt-3 text-lg font-semibold text-on-surface">{item.title}</h2>
                {item.description ? (
                  <p className="mt-1 text-sm text-on-surface-variant">{item.description}</p>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
