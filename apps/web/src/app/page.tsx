import {
  Activity,
  ArrowRight,
  Bell,
  Building2,
  Calendar,
  HeartPulse,
  Images,
  Microscope,
  ShieldCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { CollegeBadge } from "@/components/CollegeBadge";
import {
  ElevatedCard,
  SoftCard,
  SoftIconWell,
  softButtonClasses,
  type SoftTone,
} from "@/components/SoftUi";
import { EmptyState } from "@/components/StatusState";
import {
  getPublicColleges,
  getPublicEvents,
  getPublicFacilities,
  getPublicNotices,
} from "@/lib/public-data";

const COLLEGE_VISUALS: Record<string, { tone: SoftTone; Icon: typeof Microscope }> = {
  paramedical: { tone: "purple", Icon: Microscope },
  nursing: { tone: "teal", Icon: HeartPulse },
  physiotherapy: { tone: "blue", Icon: Activity },
};

export default function HomePage() {
  const colleges = getPublicColleges();
  const notices = getPublicNotices();
  const events = getPublicEvents();
  const facilities = getPublicFacilities();

  const quickLinks: Array<{
    href: string;
    title: string;
    desc: string;
    icon: typeof Building2;
    tone: SoftTone;
  }> = [
    { href: "/courses", title: "Courses", desc: "Browse published programs", icon: Building2, tone: "purple" },
    { href: "/faculty", title: "Faculty", desc: "Verified faculty directory", icon: Users, tone: "teal" },
    { href: "/facilities", title: "Facilities", desc: "Campus infrastructure", icon: ShieldCheck, tone: "blue" },
    { href: "/gallery", title: "Gallery", desc: "Approved campus media", icon: Images, tone: "amber" },
  ];

  return (
    <div>
      {/* Tactile Curved Hero mirroring apps/mobile CurvedHero, tailored for Desktop */}
      <section className="soft-hero">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-28 h-96 w-96 rounded-full bg-white/10"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 left-10 h-80 w-80 rounded-full bg-white/5"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-[45%] top-12 h-32 w-32 rounded-full bg-white/5"
        />

        <div className="relative z-10 mx-auto grid max-w-[1280px] gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1.35fr_0.9fr] lg:items-center lg:py-24">
          <div className="max-w-2xl">
            <span className="soft-hero-tile inline-flex items-center rounded-full px-4 py-1.5 text-xs font-semibold tracking-wide text-white">
              Paramedical · Nursing · Physiotherapy
            </span>
            <h1 className="mt-6 text-[34px] font-bold leading-[40px] tracking-[-0.4px] text-white sm:text-[50px] sm:leading-[56px]">
              DDR Group of Institutions
            </h1>
            <p className="mt-4 max-w-xl text-base leading-7 text-white/85 sm:text-lg">
              Welcome to the unified public information platform for DDR Paramedical College,
              DDR College of Nursing, and DDR College of Physiotherapy. Explore openly without
              signing in.
            </p>
            <div className="mt-8 flex flex-wrap gap-3.5">
              <Link href="/colleges" className={softButtonClasses("hero", "lg")}>
                <span>Explore Colleges</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link href="/admissions" className={softButtonClasses("heroGhost", "lg")}>
                Admission Enquiry
              </Link>
            </div>
            <p className="mt-6 text-xs text-white/70">
              Verified institutional facts, course details, affiliations, and contact
              information are published as supplied by the institution.
            </p>
          </div>

          {/* Factual Platform Architecture Overview Tiles (zero fabricated statistics) */}
          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1">
            <div className="soft-hero-tile flex items-center gap-4 rounded-[22px] p-5">
              <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/18 text-white">
                <Building2 className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <p className="font-mono-tabular text-2xl font-bold text-white">3 Colleges</p>
                <p className="text-xs text-white/80">Paramedical, Nursing &amp; Physiotherapy</p>
              </div>
            </div>
            <div className="soft-hero-tile flex items-center gap-4 rounded-[22px] p-5">
              <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/18 text-white">
                <ShieldCheck className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <p className="text-lg font-bold text-white">Open Public Access</p>
                <p className="text-xs text-white/80">Browse colleges &amp; notices without login</p>
              </div>
            </div>
            <div className="soft-hero-tile flex items-center gap-4 rounded-[22px] p-5">
              <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/18 text-white">
                <Users className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <p className="text-lg font-bold text-white">Unified OTP Portals</p>
                <p className="text-xs text-white/80">Protected access for students &amp; staff</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Three Colleges — Elevated Clay Cards with distinct college accents */}
      <section className="mx-auto max-w-[1280px] px-4 py-14 sm:px-6 lg:py-20">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              Constituent Institutions
            </p>
            <h2 className="mt-1 text-[26px] font-bold leading-[32px] text-on-surface sm:text-[32px] sm:leading-[38px]">
              Our three colleges
            </h2>
            <p className="mt-1.5 text-sm text-on-surface-variant">
              Dedicated healthcare education portals under DDR Group of Institutions.
            </p>
          </div>
          <Link href="/colleges" className={softButtonClasses("secondary", "md")}>
            View all colleges →
          </Link>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {colleges.map((college) => {
            const visual = COLLEGE_VISUALS[college.slug] ?? { tone: "violet", Icon: Building2 };
            const Icon = visual.Icon;
            return (
              <Link
                key={college.slug}
                href={`/colleges/${college.slug}`}
                className="group block rounded-[24px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <ElevatedCard
                  accentTone={visual.tone}
                  interactive
                  className="flex h-full flex-col"
                >
                  <div className="flex items-start justify-between gap-3">
                    <SoftIconWell tone={visual.tone} size="lg">
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </SoftIconWell>
                    <CollegeBadge slug={college.slug} />
                  </div>
                  <h3 className="mt-5 text-xl font-bold text-on-surface">{college.name}</h3>
                  <p className="soft-inset mt-3 rounded-2xl p-3.5 text-xs leading-5 text-on-surface-variant">
                    {college.overview ??
                      "Official overview, affiliation, and course directory awaiting verified publication."}
                  </p>
                  <span className="mt-auto inline-flex items-center gap-1.5 pt-5 text-sm font-bold text-primary">
                    <span>Open college page</span>
                    <ArrowRight
                      className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </span>
                </ElevatedCard>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Quick Explore Grid */}
      <section className="mx-auto max-w-[1280px] px-4 py-4 sm:px-6">
        <SoftCard padding="lg" className="rounded-[28px]">
          <div className="mb-6">
            <p className="text-xs font-bold uppercase tracking-wider text-secondary">
              Campus Directory
            </p>
            <h2 className="mt-1 text-2xl font-bold text-on-surface">Explore information</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {quickLinks.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="group block rounded-[22px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <ElevatedCard interactive className="flex h-full items-start gap-3.5 p-5">
                    <SoftIconWell tone={item.tone}>
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </SoftIconWell>
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-on-surface group-hover:text-primary">
                        {item.title}
                      </h3>
                      <p className="mt-0.5 text-xs leading-5 text-on-surface-variant">
                        {item.desc}
                      </p>
                    </div>
                  </ElevatedCard>
                </Link>
              );
            })}
          </div>
        </SoftCard>
      </section>

      {/* Notices, Events & CTA */}
      <section className="mx-auto max-w-[1280px] space-y-10 px-4 py-14 sm:px-6 lg:py-20">
        <div>
          <div className="mb-4 flex items-center justify-between gap-4">
            <h2 className="text-2xl font-bold text-on-surface">Notices &amp; announcements</h2>
            <Link href="/notices" className="text-sm font-semibold text-secondary hover:underline">
              All notices →
            </Link>
          </div>
          {notices.length === 0 ? (
            <EmptyState
              icon={<Bell className="h-5 w-5" aria-hidden="true" />}
              title="No public notices published yet"
              description="Official circulars, academic announcements, and admission updates will appear here once published."
            />
          ) : null}
        </div>

        <div>
          <div className="mb-4 flex items-center justify-between gap-4">
            <h2 className="text-2xl font-bold text-on-surface">Events &amp; achievements</h2>
            <Link href="/events" className="text-sm font-semibold text-secondary hover:underline">
              All events →
            </Link>
          </div>
          {events.length === 0 ? (
            <EmptyState
              icon={<Calendar className="h-5 w-5" aria-hidden="true" />}
              title="No events or achievements published yet"
              description="Only verified campus events and achievements will be listed here — no placeholder statistics or claims are shown."
            />
          ) : null}
        </div>

        {facilities.length === 0 ? (
          <div className="soft-hero relative overflow-hidden rounded-[28px] p-7 sm:flex sm:items-center sm:justify-between sm:gap-8 sm:p-10">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-white/10"
            />
            <div className="relative z-10">
              <h2 className="text-2xl font-bold text-white">
                Have questions about admissions?
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-white/85">
                Submit an admission enquiry selecting Paramedical, Nursing, or Physiotherapy.
              </p>
            </div>
            <Link
              href="/admissions"
              className={`${softButtonClasses("hero", "lg")} relative z-10 mt-5 sm:mt-0`}
            >
              Submit Enquiry
            </Link>
          </div>
        ) : null}
      </section>
    </div>
  );
}
