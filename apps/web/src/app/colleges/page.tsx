import { Activity, ArrowRight, Building2, HeartPulse, Microscope } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CollegeBadge } from "@/components/CollegeBadge";
import { ElevatedCard, SoftIconWell, softButtonClasses, type SoftTone } from "@/components/SoftUi";
import { PageHeader } from "@/components/StatusState";
import { getPublicColleges } from "@/lib/public-data";

export const metadata: Metadata = {
  title: "Three Colleges",
  description: "Explore DDR Paramedical College, DDR College of Nursing, and DDR College of Physiotherapy.",
};

const VISUALS: Record<string, { tone: SoftTone; Icon: typeof Microscope }> = {
  paramedical: { tone: "purple", Icon: Microscope },
  nursing: { tone: "teal", Icon: HeartPulse },
  physiotherapy: { tone: "blue", Icon: Activity },
};

export default function CollegesPage() {
  const colleges = getPublicColleges();

  return (
    <div>
      <PageHeader
        title="Three Colleges"
        description="Select a constituent college to view published programs, faculty, facilities, and notices."
      />
      <div className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6 lg:py-16">
        <div className="grid gap-6 md:grid-cols-3">
          {colleges.map((college) => {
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
      </div>
    </div>
  );
}
