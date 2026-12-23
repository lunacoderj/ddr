import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CollegeBadge } from "@/components/CollegeBadge";
import { PageHeader } from "@/components/StatusState";
import { getPublicColleges } from "@/lib/public-data";

export const metadata: Metadata = {
  title: "Three Colleges",
  description: "Explore DDR Paramedical College, DDR College of Nursing, and DDR College of Physiotherapy.",
};

export default function CollegesPage() {
  const colleges = getPublicColleges();

  return (
    <div>
      <PageHeader
        title="Three Colleges"
        description="Select a constituent college to view published programs, faculty, facilities, and notices."
      />
      <div className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6">
        <div className="grid gap-6 md:grid-cols-3">
          {colleges.map((college) => (
            <article
              key={college.slug}
              className="flex flex-col rounded-lg border border-outline-variant bg-surface-container-lowest p-6 shadow-card"
            >
              <CollegeBadge slug={college.slug} />
              <h2 className="mt-4 text-xl font-semibold text-on-surface">{college.name}</h2>
              <p className="mt-2 rounded-md border border-dashed border-outline bg-surface-container-low p-3 text-xs text-on-surface-variant">
                {college.affiliationText ??
                  "Official overview, regulatory approvals, and course directory awaiting verified publication."}
              </p>
              <div className="mt-auto flex flex-wrap gap-3 pt-5">
                <Link
                  href={`/colleges/${college.slug}`}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-on-primary transition-colors duration-120 hover:bg-primary-container"
                >
                  <span>View College</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href={`/admissions?college=${college.slug}`}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-outline-variant bg-surface-container-lowest px-4 text-sm font-semibold text-primary hover:bg-surface-container-low"
                >
                  Enquire
                </Link>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
