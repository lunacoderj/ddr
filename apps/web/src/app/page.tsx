import {
  ArrowRight,
  Bell,
  Building2,
  Calendar,
  Images,
  ShieldCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { CollegeBadge } from "@/components/CollegeBadge";
import { EmptyState } from "@/components/StatusState";
import {
  getPublicColleges,
  getPublicEvents,
  getPublicFacilities,
  getPublicNotices,
} from "@/lib/public-data";

export default function HomePage() {
  const colleges = getPublicColleges();
  const notices = getPublicNotices();
  const events = getPublicEvents();
  const facilities = getPublicFacilities();

  const quickLinks = [
    { href: "/courses", title: "Courses", desc: "Browse published programs", icon: Building2 },
    { href: "/faculty", title: "Faculty", desc: "Verified faculty directory", icon: Users },
    { href: "/facilities", title: "Facilities", desc: "Campus infrastructure", icon: ShieldCheck },
    { href: "/gallery", title: "Gallery", desc: "Approved campus media", icon: Images },
  ];

  return (
    <div>
      {/* Hero Section — crisp tonal surface, zero heavy gradients or backdrop blur */}
      <section className="border-b border-outline-variant/60 bg-surface-container-low">
        <div className="mx-auto max-w-[1280px] px-4 py-14 sm:px-6 lg:py-20">
          <div className="max-w-3xl">
            <span className="inline-flex items-center rounded-full bg-accent-container px-3.5 py-1 text-xs font-semibold text-on-accent-container">
              Paramedical · Nursing · Physiotherapy
            </span>
            <h1 className="mt-5 text-[32px] font-bold leading-[38px] tracking-[-0.25px] text-on-surface sm:text-[44px] sm:leading-[52px] sm:tracking-[-0.5px]">
              DDR Group of Institutions
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-7 text-on-surface-variant sm:text-lg">
              Welcome to the unified public information platform for DDR Paramedical College,
              DDR College of Nursing, and DDR College of Physiotherapy. Explore openly without
              signing in.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/colleges"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-md bg-primary px-6 text-sm font-semibold text-on-primary transition-colors duration-120 hover:bg-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span>Explore Colleges</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/admissions"
                className="inline-flex min-h-[48px] items-center justify-center rounded-md border border-outline-variant bg-surface-container-lowest px-6 text-sm font-semibold text-primary transition-colors duration-120 hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Admission Enquiry
              </Link>
            </div>
            <p className="mt-6 text-xs text-on-surface-variant">
              Note: Verified institutional facts, course details, affiliations, and contact
              information will be published as supplied by the institution.
            </p>
          </div>
        </div>
      </section>

      {/* Three Colleges */}
      <section className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6 lg:py-16">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-[24px] font-semibold leading-[30px] text-on-surface sm:text-[30px] sm:leading-[36px]">
              Our three colleges
            </h2>
            <p className="mt-1 text-sm text-on-surface-variant">
              Dedicated healthcare education portals under DDR Group of Institutions.
            </p>
          </div>
          <Link href="/colleges" className="text-sm font-semibold text-secondary hover:underline">
            View all colleges →
          </Link>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {colleges.map((college) => (
            <Link
              key={college.slug}
              href={`/colleges/${college.slug}`}
              className="group flex flex-col rounded-lg border border-outline-variant bg-surface-container-lowest p-6 shadow-card transition-colors duration-120 hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <div className="flex items-center justify-between gap-2">
                <CollegeBadge slug={college.slug} />
                <ArrowRight
                  className="h-5 w-5 text-primary transition-transform duration-120 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>
              <h3 className="mt-4 text-xl font-semibold text-on-surface">{college.name}</h3>
              <p className="mt-2 rounded-md border border-dashed border-outline bg-surface-container-low p-3 text-xs text-on-surface-variant">
                {college.overview ??
                  "Official overview, affiliation, and course directory awaiting verified publication."}
              </p>
              <span className="mt-auto pt-4 text-sm font-semibold text-primary">
                Open college page
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Quick Explore Grid */}
      <section className="border-y border-outline-variant/60 bg-surface-container-low">
        <div className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6">
          <h2 className="mb-6 text-2xl font-semibold text-on-surface">Explore information</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {quickLinks.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex min-h-[88px] items-start gap-3 rounded-lg border border-outline-variant bg-surface-container-lowest p-5 transition-colors duration-120 hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent-container text-on-accent-container">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-base font-semibold text-on-surface">{item.title}</h3>
                    <p className="mt-0.5 text-xs text-on-surface-variant">{item.desc}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Notices & Events Preview */}
      <section className="mx-auto max-w-[1280px] space-y-10 px-4 py-12 sm:px-6 lg:py-16">
        <div>
          <div className="mb-4 flex items-center justify-between gap-4">
            <h2 className="text-2xl font-semibold text-on-surface">Notices &amp; announcements</h2>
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
            <h2 className="text-2xl font-semibold text-on-surface">Events &amp; achievements</h2>
            <Link href="/events" className="text-sm font-semibold text-secondary hover:underline">
              All events →
            </Link>
          </div>
          {events.length === 0 ? (
            <EmptyState
              icon={<Calendar className="h-5 w-5" aria-hidden="true" />}
              title="No events or achievements published yet"
              description="Only verified campus events and achievements will be listed here—no placeholder statistics or claims are shown."
            />
          ) : null}
        </div>

        {facilities.length === 0 ? (
          <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-6 shadow-card sm:flex sm:items-center sm:justify-between sm:gap-6">
            <div>
              <h2 className="text-xl font-semibold text-on-surface">
                Have questions about admissions?
              </h2>
              <p className="mt-1 text-sm text-on-surface-variant">
                Submit an admission enquiry selecting Paramedical, Nursing, or Physiotherapy.
              </p>
            </div>
            <Link
              href="/admissions"
              className="mt-4 inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-md bg-secondary px-6 text-sm font-semibold text-on-secondary transition-colors duration-120 hover:bg-secondary-container sm:mt-0"
            >
              Submit Enquiry
            </Link>
          </div>
        ) : null}
      </section>
    </div>
  );
}
