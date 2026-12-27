import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CollegeBadge } from "@/components/CollegeBadge";
import { softButtonClasses } from "@/components/SoftUi";
import { EmptyState, PageHeader } from "@/components/StatusState";
import {
  getPublicCollegeBySlug,
  getPublicColleges,
  getPublicCourses,
  getPublicFacilities,
  getPublicFaculty,
  getPublicNotices,
} from "@/lib/public-data";

export function generateStaticParams() {
  return getPublicColleges().map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const college = getPublicCollegeBySlug(slug);
  if (!college) return { title: "College Not Found" };
  return {
    title: college.name,
    description: `Public information page for ${college.name}.`,
  };
}

export default async function CollegeDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const college = getPublicCollegeBySlug(slug);
  if (!college) notFound();

  const courses = getPublicCourses(college.slug);
  const faculty = getPublicFaculty(college.slug);
  const facilities = getPublicFacilities(college.slug);
  const notices = getPublicNotices(college.slug);

  const heroVariant =
    college.slug === "nursing" ? "nursing" : college.slug === "physiotherapy" ? "physio" : "default";

  return (
    <div>
      <PageHeader
        variant={heroVariant}
        eyebrow={<CollegeBadge slug={college.slug} />}
        title={college.name}
        description={
          college.overview ??
          "Official institutional overview and affiliation records will appear here once verified and published."
        }
        actions={
          <Link href={`/admissions?college=${college.slug}`} className={softButtonClasses("hero", "md")}>
            Admission Enquiry
          </Link>
        }
      />

      <div className="mx-auto max-w-[1280px] space-y-10 px-4 py-12 sm:px-6">
        <section>
          <h2 className="mb-4 text-2xl font-bold text-on-surface">Courses Offered</h2>
          {courses.length === 0 ? (
            <EmptyState
              title="No published courses yet"
              description={`Official course names, durations, intake capacities, and eligibility criteria for ${college.name} are awaiting institutional publication.`}
              actionLabel="Enquire Now"
              actionHref={`/admissions?college=${college.slug}`}
            />
          ) : null}
        </section>

        <section>
          <h2 className="mb-4 text-2xl font-bold text-on-surface">Faculty Profiles</h2>
          {faculty.length === 0 ? (
            <EmptyState
              title="Faculty directory pending"
              description={`Approved faculty profiles for ${college.name} will be published here once verified.`}
            />
          ) : null}
        </section>

        <section>
          <h2 className="mb-4 text-2xl font-bold text-on-surface">Infrastructure &amp; Facilities</h2>
          {facilities.length === 0 ? (
            <EmptyState
              title="Facilities information pending"
              description="Verified facility and laboratory details will be listed here once provided by the institution."
            />
          ) : null}
        </section>

        <section>
          <h2 className="mb-4 text-2xl font-bold text-on-surface">College Notices</h2>
          {notices.length === 0 ? (
            <EmptyState
              title="No notices published yet"
              description={`Official circulars and announcements for ${college.name} will appear here.`}
            />
          ) : null}
        </section>
      </div>
    </div>
  );
}
