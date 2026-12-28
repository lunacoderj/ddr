import type { Metadata } from "next";
import Link from "next/link";
import { CoursesExplorer } from "@/components/FilterViews";
import { ElevatedCard, softButtonClasses } from "@/components/SoftUi";
import { EmptyState, PageHeader } from "@/components/StatusState";
import { fetchDynamicPublicCourses, resolvePublicMediaUrl } from "@/lib/dynamic-academic-api";
import { getPublicCourses } from "@/lib/public-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Courses",
  description: "Published courses across DDR constituent colleges.",
};

export default async function CoursesPage() {
  const dynamicCourses = await fetchDynamicPublicCourses();
  const fallbackCourses = dynamicCourses === null ? getPublicCourses() : [];

  return (
    <div>
      <PageHeader
        title="Courses & Programs"
        description="Search and filter verified programs published by DDR Group of Institutions."
      />
      <div className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6">
        {dynamicCourses !== null ? (
          dynamicCourses.length === 0 ? (
            <EmptyState
              title="No published courses yet"
              description="Courses will appear here automatically once verified and published through the Super Admin portal."
            />
          ) : (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {dynamicCourses.map((course) => {
                const cover = resolvePublicMediaUrl(course.courseCoverImageUrl);
                return (
                  <ElevatedCard key={course.id} interactive className="flex flex-col justify-between">
                    <div>
                      {cover ? (
                        <div className="mb-3 overflow-hidden rounded-xl border border-outline-variant/60">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={cover} alt={course.title} className="h-36 w-full object-cover" />
                        </div>
                      ) : null}
                      <p className="text-xs font-semibold text-primary">{course.collegeName}</p>
                      <h2 className="mt-1 text-lg font-bold text-on-surface">{course.title}</h2>
                      {course.summary ? (
                        <p className="mt-2 text-xs leading-5 text-on-surface-variant">{course.summary}</p>
                      ) : null}
                      <p className="mt-3 text-xs font-medium text-on-surface-variant">
                        Duration:{" "}
                        {course.durationText ??
                          (course.durationValue && course.durationUnit
                            ? `${course.durationValue} ${course.durationUnit}`
                            : "Pending verification")}
                      </p>
                    </div>
                    <div className="mt-4">
                      <Link href={`/courses/${course.slug}`} className={softButtonClasses("primary", "md")}>
                        View Curriculum &amp; Details
                      </Link>
                    </div>
                  </ElevatedCard>
                );
              })}
            </div>
          )
        ) : (
          <CoursesExplorer courses={fallbackCourses} />
        )}
      </div>
    </div>
  );
}
