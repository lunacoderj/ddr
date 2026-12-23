import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CollegeBadge } from "@/components/CollegeBadge";
import { EmptyState, PageHeader } from "@/components/StatusState";
import { getPublicCourseBySlug } from "@/lib/public-data";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const course = getPublicCourseBySlug(slug);
  return { title: course ? course.title : "Course Not Found" };
}

export default async function CourseDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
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
