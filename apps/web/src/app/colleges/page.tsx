import { Activity, ArrowRight, Building2, HeartPulse, Microscope } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CollegeBadge } from "@/components/CollegeBadge";
import { ElevatedCard, SoftIconWell, softButtonClasses, type SoftTone } from "@/components/SoftUi";
import { EmptyState, PageHeader } from "@/components/StatusState";
import { fetchDynamicPublicColleges, resolvePublicMediaUrl } from "@/lib/dynamic-academic-api";
import { getPublicColleges } from "@/lib/public-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Colleges",
  description: "Explore the published constituent colleges of DDR Group of Institutions.",
};

const VISUALS: Record<string, { tone: SoftTone; Icon: typeof Microscope }> = {
  paramedical: { tone: "purple", Icon: Microscope },
  nursing: { tone: "teal", Icon: HeartPulse },
  physiotherapy: { tone: "blue", Icon: Activity },
};

export default async function CollegesPage() {
  const dynamicColleges = await fetchDynamicPublicColleges();
  const fallbackColleges = dynamicColleges === null ? getPublicColleges() : [];

  return (
    <div>
      <PageHeader
        title="Our Colleges"
        description="Select a constituent college to view published programs, galleries, faculty, facilities, and notices."
      />
      <div className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6 lg:py-16">
        {dynamicColleges !== null ? (
          dynamicColleges.length === 0 ? (
            <EmptyState
              title="No colleges published yet"
              description="Published colleges will appear here automatically once approved by the Super Admin."
            />
          ) : (
            <div className="grid gap-6 md:grid-cols-3">
              {dynamicColleges.map((college) => {
                const v = VISUALS[college.slug] ?? { tone: "violet", Icon: Building2 };
                const Icon = v.Icon;
                const cover = resolvePublicMediaUrl(college.coverImageUrl);
                return (
                  <ElevatedCard key={college.id} accentTone={v.tone} interactive className="flex flex-col">
                    {cover ? (
                      <div className="mb-4 overflow-hidden rounded-2xl border border-outline-variant/60">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={cover}
                          alt={college.name}
                          className="h-40 w-full object-cover"
                        />
                      </div>
                    ) : null}
                    <div className="flex items-start justify-between gap-2">
                      <SoftIconWell tone={v.tone} size="lg">
                        <Icon className="h-6 w-6" aria-hidden="true" />
                      </SoftIconWell>
                      {college.slug === "paramedical" ||
                      college.slug === "nursing" ||
                      college.slug === "physiotherapy" ? (
                        <CollegeBadge slug={college.slug} />
                      ) : null}
                    </div>
                    <h2 className="mt-5 text-xl font-bold text-on-surface">{college.name}</h2>
                    {college.associatedHospitalName ? (
                      <p className="mt-1 text-xs font-semibold text-primary">
                        Associated Hospital: {college.associatedHospitalName}
                      </p>
                    ) : null}
                    <p className="soft-inset mt-3 rounded-2xl p-3.5 text-xs leading-5 text-on-surface-variant">
                      {college.shortDescription ??
                        college.affiliationText ??
                        "Official overview, regulatory approvals, and course directory awaiting verified publication."}
                    </p>
                    <p className="mt-3 text-xs font-medium text-on-surface-variant">
                      {college.coursesCount} published course(s)
                      {college.imagesCount > 0 ? ` · ${college.imagesCount} photo(s)` : ""}
                    </p>
                    <div className="mt-auto flex flex-wrap gap-2.5 pt-5">
                      <Link href={`/colleges/${college.slug}`} className={softButtonClasses("primary", "md")}>
                        <span>View College</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                      <Link href={`/admissions?college=${college.slug}`} className={softButtonClasses("secondary", "md")}>
                        Enquire
                      </Link>
                    </div>
                  </ElevatedCard>
                );
              })}
            </div>
          )
        ) : (
          <div className="grid gap-6 md:grid-cols-3">
            {fallbackColleges.map((college) => {
              const v = VISUALS[college.slug] ?? { tone: "violet", Icon: Building2 };
              const Icon = v.Icon;
              return (
                <ElevatedCard key={college.slug} accentTone={v.tone} interactive className="flex flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <SoftIconWell tone={v.tone} size="lg">
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </SoftIconWell>
                    <CollegeBadge slug={college.slug} />
                  </div>
                  <h2 className="mt-5 text-xl font-bold text-on-surface">{college.name}</h2>
                  <p className="soft-inset mt-3 rounded-2xl p-3.5 text-xs leading-5 text-on-surface-variant">
                    {college.affiliationText ??
                      "Official overview, regulatory approvals, and course directory awaiting verified publication."}
                  </p>
                  <div className="mt-auto flex flex-wrap gap-2.5 pt-6">
                    <Link href={`/colleges/${college.slug}`} className={softButtonClasses("primary", "md")}>
                      <span>View College</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <Link href={`/admissions?college=${college.slug}`} className={softButtonClasses("secondary", "md")}>
                      Enquire
                    </Link>
                  </div>
                </ElevatedCard>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
