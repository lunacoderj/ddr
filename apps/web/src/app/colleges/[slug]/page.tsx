import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CollegeBadge } from "@/components/CollegeBadge";
import { ElevatedCard, softButtonClasses } from "@/components/SoftUi";
import { EmptyState, PageHeader } from "@/components/StatusState";
import {
  fetchDynamicPublicCollegeDetail,
  resolvePublicMediaUrl,
} from "@/lib/dynamic-academic-api";
import {
  getPublicCollegeBySlug,
  getPublicCourses,
  getPublicFacilities,
  getPublicFaculty,
  getPublicNotices,
} from "@/lib/public-data";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const dyn = await fetchDynamicPublicCollegeDetail(slug);
  if (dyn) {
    return { title: dyn.name, description: dyn.shortDescription ?? `Public information page for ${dyn.name}.` };
  }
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
  const dyn = await fetchDynamicPublicCollegeDetail(slug);

  if (dyn) {
    const heroVariant =
      dyn.slug === "nursing" ? "nursing" : dyn.slug === "physiotherapy" ? "physio" : "default";
    const locationLine = [dyn.address, dyn.city, dyn.district, dyn.state, dyn.pincode]
      .filter(Boolean)
      .join(", ");

    return (
      <div>
        <PageHeader
          variant={heroVariant}
          eyebrow={
            dyn.slug === "paramedical" || dyn.slug === "nursing" || dyn.slug === "physiotherapy" ? (
              <CollegeBadge slug={dyn.slug} />
            ) : undefined
          }
          title={dyn.name}
          description={
            dyn.overview ??
            dyn.shortDescription ??
            "Official institutional overview and affiliation records will appear here once verified and published."
          }
          actions={
            <Link href={`/admissions?college=${dyn.slug}`} className={softButtonClasses("hero", "md")}>
              Admission Enquiry
            </Link>
          }
        />

        <div className="mx-auto max-w-[1280px] space-y-10 px-4 py-12 sm:px-6">
          {(dyn.affiliationText || locationLine || dyn.contactNumber || dyn.email || dyn.principalName) ? (
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {dyn.principalName ? (
                <ElevatedCard>
                  <p className="text-xs font-semibold text-on-surface-variant">Principal</p>
                  <p className="mt-1 text-sm font-bold text-on-surface">{dyn.principalName}</p>
                </ElevatedCard>
              ) : null}
              {dyn.contactNumber || dyn.email ? (
                <ElevatedCard>
                  <p className="text-xs font-semibold text-on-surface-variant">Contact</p>
                  <p className="mt-1 text-sm font-semibold text-on-surface">
                    {[dyn.contactNumber, dyn.email].filter(Boolean).join(" · ")}
                  </p>
                </ElevatedCard>
              ) : null}
              {locationLine ? (
                <ElevatedCard className="sm:col-span-2">
                  <p className="text-xs font-semibold text-on-surface-variant">Location</p>
                  <p className="mt-1 text-sm font-semibold text-on-surface">{locationLine}</p>
                </ElevatedCard>
              ) : null}
              {dyn.affiliationText ? (
                <ElevatedCard className="sm:col-span-2 lg:col-span-4">
                  <p className="text-xs font-semibold text-on-surface-variant">Affiliation &amp; Recognition</p>
                  <p className="mt-1 text-sm leading-6 text-on-surface">{dyn.affiliationText}</p>
                </ElevatedCard>
              ) : null}
            </section>
          ) : null}

          {dyn.associatedHospitalName ? (
            <section>
              <ElevatedCard accentTone="blue">
                <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                  Associated Clinical Hospital
                </p>
                <h2 className="mt-1 text-2xl font-bold text-on-surface">
                  {dyn.associatedHospitalName}
                </h2>
                {dyn.associatedHospitalDescription ? (
                  <p className="mt-2 text-sm leading-6 text-on-surface-variant">
                    {dyn.associatedHospitalDescription}
                  </p>
                ) : null}
              </ElevatedCard>
            </section>
          ) : null}

          <section>
            <h2 className="mb-4 text-2xl font-bold text-on-surface">Courses Offered</h2>
            {dyn.courses.length === 0 ? (
              <EmptyState
                title="No published courses yet"
                description={`Official course names, durations, intake capacities, and eligibility criteria for ${dyn.name} are awaiting institutional publication.`}
                actionLabel="Enquire Now"
                actionHref={`/admissions?college=${dyn.slug}`}
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {dyn.courses.map((course) => (
                  <ElevatedCard key={course.id} interactive className="flex flex-col justify-between">
                    <div>
                      <p className="text-xs font-semibold text-primary">{course.level ?? course.code}</p>
                      <h3 className="mt-1 text-lg font-bold text-on-surface">{course.title}</h3>
                      {course.summary ? (
                        <p className="mt-2 text-xs leading-5 text-on-surface-variant">{course.summary}</p>
                      ) : null}
                      {course.durationText || (course.durationValue && course.durationUnit) ? (
                        <p className="mt-2 text-xs font-semibold text-on-surface">
                          Duration:{" "}
                          {course.durationText ?? `${course.durationValue} ${course.durationUnit}`}
                        </p>
                      ) : null}
                    </div>
                    <div className="mt-4">
                      <Link href={`/courses/${course.slug}`} className={softButtonClasses("primary", "md")}>
                        View Curriculum &amp; Details
                      </Link>
                    </div>
                  </ElevatedCard>
                ))}
              </div>
            )}
          </section>

          {dyn.images.length > 0 ? (
            <section>
              <h2 className="mb-4 text-2xl font-bold text-on-surface">Campus &amp; Facility Gallery</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {dyn.images.map((img) => {
                  const src = resolvePublicMediaUrl(img.imageUrl);
                  return (
                    <ElevatedCard key={img.id} className="overflow-hidden p-3">
                      {src ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={src}
                          alt={img.altText ?? img.imageTitle}
                          className="h-48 w-full rounded-xl object-cover"
                        />
                      ) : null}
                      <h3 className="mt-3 text-sm font-bold text-on-surface">{img.imageTitle}</h3>
                      {img.imageDescription ? (
                        <p className="mt-1 text-xs text-on-surface-variant">{img.imageDescription}</p>
                      ) : null}
                    </ElevatedCard>
                  );
                })}
              </div>
            </section>
          ) : null}

          <section>
            <h2 className="mb-4 text-2xl font-bold text-on-surface">Faculty Profiles</h2>
            <p className="text-sm text-on-surface-variant">
              {dyn.facultyCount > 0
                ? `${dyn.facultyCount} verified public faculty profile(s) available in the faculty directory.`
                : `Approved faculty profiles for ${dyn.name} will be published here once verified.`}
            </p>
            <div className="mt-3">
              <Link href={`/faculty?college=${dyn.slug}`} className={softButtonClasses("secondary", "md")}>
                Browse Faculty Directory
              </Link>
            </div>
          </section>
        </div>
      </div>
    );
  }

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
