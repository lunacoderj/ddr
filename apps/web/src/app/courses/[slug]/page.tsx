import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CollegeBadge } from "@/components/CollegeBadge";
import { ElevatedCard, softButtonClasses } from "@/components/SoftUi";
import { EmptyState, PageHeader } from "@/components/StatusState";
import { fetchDynamicPublicCourseDetail, resolvePublicMediaUrl } from "@/lib/dynamic-academic-api";
import { getPublicCourseBySlug } from "@/lib/public-data";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const dyn = await fetchDynamicPublicCourseDetail(slug);
  if (dyn) return { title: dyn.title, description: dyn.summary ?? `${dyn.title} course details.` };
  const course = getPublicCourseBySlug(slug);
  return { title: course ? course.title : "Course Not Found" };
}

export default async function CourseDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const dyn = await fetchDynamicPublicCourseDetail(slug);

  if (dyn) {
    const syllabusHref = resolvePublicMediaUrl(dyn.syllabusDocumentUrl);
    return (
      <div>
        <PageHeader
          eyebrow={
            dyn.collegeSlug === "paramedical" ||
            dyn.collegeSlug === "nursing" ||
            dyn.collegeSlug === "physiotherapy" ? (
              <CollegeBadge slug={dyn.collegeSlug} />
            ) : undefined
          }
          title={dyn.title}
          description={dyn.summary ?? `${dyn.collegeName} — verified course overview.`}
          actions={
            <div className="flex flex-wrap gap-2">
              {syllabusHref ? (
                <a
                  href={syllabusHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={softButtonClasses("hero", "md")}
                >
                  Download Syllabus (PDF)
                </a>
              ) : null}
              <Link
                href={`/admissions?college=${dyn.collegeSlug}`}
                className={softButtonClasses("secondary", "md")}
              >
                Admission Enquiry
              </Link>
            </div>
          }
        />

        <div className="mx-auto max-w-[1280px] space-y-10 px-4 py-12 sm:px-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <ElevatedCard>
              <p className="text-xs font-semibold text-on-surface-variant">Duration</p>
              <p className="mt-1 text-base font-bold text-on-surface">
                {dyn.durationText ??
                  (dyn.durationValue && dyn.durationUnit
                    ? `${dyn.durationValue} ${dyn.durationUnit}`
                    : "Pending verification")}
              </p>
            </ElevatedCard>
            <ElevatedCard>
              <p className="text-xs font-semibold text-on-surface-variant">Academic Years</p>
              <p className="mt-1 text-base font-bold text-on-surface">
                {dyn.totalAcademicYears ?? (dyn.curriculumYears.length || "Pending")}
              </p>
            </ElevatedCard>
            <ElevatedCard>
              <p className="text-xs font-semibold text-on-surface-variant">Internship</p>
              <p className="mt-1 text-base font-bold text-on-surface">
                {dyn.internshipDuration ?? "Pending verification"}
              </p>
            </ElevatedCard>
            <ElevatedCard>
              <p className="text-xs font-semibold text-on-surface-variant">Intake</p>
              <p className="mt-1 text-base font-bold text-on-surface">
                {dyn.intakeText ?? "Pending verification"}
              </p>
            </ElevatedCard>
          </div>

          {(dyn.overview || dyn.eligibilityText || dyn.admissionInformation || dyn.careerOpportunities) ? (
            <div className="grid gap-5 md:grid-cols-2">
              {dyn.overview ? (
                <ElevatedCard>
                  <h2 className="text-lg font-bold text-on-surface">Course Overview</h2>
                  <p className="mt-2 text-sm leading-6 text-on-surface-variant">{dyn.overview}</p>
                </ElevatedCard>
              ) : null}
              {dyn.eligibilityText ? (
                <ElevatedCard>
                  <h2 className="text-lg font-bold text-on-surface">Eligibility Criteria</h2>
                  <p className="mt-2 text-sm leading-6 text-on-surface-variant">{dyn.eligibilityText}</p>
                </ElevatedCard>
              ) : null}
              {dyn.admissionInformation ? (
                <ElevatedCard>
                  <h2 className="text-lg font-bold text-on-surface">Admission Information</h2>
                  <p className="mt-2 text-sm leading-6 text-on-surface-variant">{dyn.admissionInformation}</p>
                </ElevatedCard>
              ) : null}
              {dyn.careerOpportunities ? (
                <ElevatedCard>
                  <h2 className="text-lg font-bold text-on-surface">Career Opportunities</h2>
                  <p className="mt-2 text-sm leading-6 text-on-surface-variant">{dyn.careerOpportunities}</p>
                </ElevatedCard>
              ) : null}
            </div>
          ) : null}

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-on-surface">Curriculum &amp; Subjects</h2>
            {dyn.curriculumYears.length === 0 && dyn.unassignedSubjects.length === 0 ? (
              <EmptyState
                title="Curriculum details pending"
                description="Official academic years, semesters, subjects, and syllabus resources will appear here once published."
              />
            ) : (
              <div className="space-y-5">
                {dyn.curriculumYears.map((yr) => (
                  <ElevatedCard key={yr.id} className="space-y-4">
                    <div>
                      <h3 className="text-lg font-bold text-on-surface">
                        Year {yr.yearNumber}: {yr.yearTitle}
                      </h3>
                      {yr.description ? (
                        <p className="mt-1 text-xs text-on-surface-variant">{yr.description}</p>
                      ) : null}
                    </div>
                    {yr.semesters.map((sm) => (
                      <div key={sm.id} className="rounded-xl border border-outline-variant/60 bg-surface-container-low p-4">
                        <h4 className="text-sm font-bold text-on-surface">
                          Semester {sm.semesterNumber}: {sm.semesterName}
                        </h4>
                        <ul className="mt-2 space-y-2">
                          {sm.subjects.map((sub) => (
                            <li key={sub.id} className="rounded-lg bg-surface-container-lowest p-3 text-xs">
                              <p className="font-bold text-on-surface">
                                {sub.code} — {sub.title} ({sub.subjectType})
                              </p>
                              {sub.description ? (
                                <p className="mt-1 text-on-surface-variant">{sub.description}</p>
                              ) : null}
                              {sub.resources.length > 0 ? (
                                <div className="mt-2 flex flex-wrap gap-2">
                                  {sub.resources.map((res) => {
                                    const href = resolvePublicMediaUrl(res.resourceUrl);
                                    return href ? (
                                      <a
                                        key={res.id}
                                        href={href}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="font-semibold text-primary underline"
                                      >
                                        {res.resourceTitle} ({res.resourceType})
                                      </a>
                                    ) : (
                                      <span key={res.id} className="text-on-surface-variant">
                                        {res.resourceTitle}
                                      </span>
                                    );
                                  })}
                                </div>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                    {yr.subjects.length > 0 ? (
                      <ul className="space-y-2">
                        {yr.subjects.map((sub) => (
                          <li key={sub.id} className="rounded-lg bg-surface-container-low p-3 text-xs">
                            <p className="font-bold text-on-surface">
                              {sub.code} — {sub.title} ({sub.subjectType})
                            </p>
                            {sub.description ? (
                              <p className="mt-1 text-on-surface-variant">{sub.description}</p>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </ElevatedCard>
                ))}
              </div>
            )}
          </section>

          {(dyn.trainingOverview || dyn.internshipDescription || dyn.training.length > 0) ? (
            <section className="space-y-4">
              <h2 className="text-2xl font-bold text-on-surface">Training &amp; Internship</h2>
              {dyn.trainingOverview ? (
                <p className="text-sm leading-6 text-on-surface-variant">{dyn.trainingOverview}</p>
              ) : null}
              {dyn.internshipDescription ? (
                <ElevatedCard>
                  <h3 className="text-base font-bold text-on-surface">Internship</h3>
                  <p className="mt-1 text-sm text-on-surface-variant">{dyn.internshipDescription}</p>
                </ElevatedCard>
              ) : null}
              {dyn.training.length > 0 ? (
                <div className="grid gap-4 md:grid-cols-2">
                  {dyn.training.map((t) => (
                    <ElevatedCard key={t.id}>
                      <p className="text-xs font-semibold text-primary">{t.trainingType}</p>
                      <h3 className="mt-1 text-base font-bold text-on-surface">{t.trainingTitle}</h3>
                      {t.trainingDescription ? (
                        <p className="mt-1 text-xs leading-5 text-on-surface-variant">{t.trainingDescription}</p>
                      ) : null}
                      {t.duration || t.trainingLocation ? (
                        <p className="mt-2 text-xs font-medium text-on-surface">
                          {[t.duration, t.trainingLocation].filter(Boolean).join(" · ")}
                        </p>
                      ) : null}
                    </ElevatedCard>
                  ))}
                </div>
              ) : null}
            </section>
          ) : null}

          {dyn.images.length > 0 ? (
            <section>
              <h2 className="mb-4 text-2xl font-bold text-on-surface">Training &amp; Lab Photographs</h2>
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
                          className="h-44 w-full rounded-xl object-cover"
                        />
                      ) : null}
                      <h3 className="mt-2 text-sm font-bold text-on-surface">{img.imageTitle}</h3>
                      {img.imageDescription ? (
                        <p className="mt-1 text-xs text-on-surface-variant">{img.imageDescription}</p>
                      ) : null}
                    </ElevatedCard>
                  );
                })}
              </div>
            </section>
          ) : null}

          <Link href="/courses" className="inline-block text-sm font-semibold text-primary hover:underline">
            ← Back to courses
          </Link>
        </div>
      </div>
    );
  }

  const course = getPublicCourseBySlug(slug);
  if (!course) notFound();

  return (
    <div>
      <PageHeader
        eyebrow={<CollegeBadge slug={course.collegeSlug} />}
        title={course.title}
        description={course.summary ?? "Official course summary pending publication."}
      />
      <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-12 sm:px-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-5">
            <p className="text-xs font-semibold text-on-surface-variant">Duration</p>
            <p className="mt-1 text-base font-semibold text-on-surface">
              {course.durationText ?? "Pending verification"}
            </p>
          </div>
          <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-5">
            <p className="text-xs font-semibold text-on-surface-variant">Intake</p>
            <p className="mt-1 text-base font-semibold text-on-surface">
              {course.intakeText ?? "Pending verification"}
            </p>
          </div>
          <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-5">
            <p className="text-xs font-semibold text-on-surface-variant">Eligibility</p>
            <p className="mt-1 text-base font-semibold text-on-surface">
              {course.eligibilityText ?? "Pending verification"}
            </p>
          </div>
        </div>
        {course.syllabusHighlights.length === 0 ? (
          <EmptyState
            title="Syllabus details pending"
            description="Official syllabus documents will be linked here once published by the institution."
          />
        ) : null}
        <Link href="/courses" className="inline-block text-sm font-semibold text-primary hover:underline">
          ← Back to courses
        </Link>
      </div>
    </div>
  );
}
