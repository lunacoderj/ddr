import type { Metadata } from "next";
import { CoursesExplorer } from "@/components/FilterViews";
import { PageHeader } from "@/components/StatusState";
import { getPublicCourses } from "@/lib/public-data";

export const metadata: Metadata = {
  title: "Courses",
  description: "Published courses across DDR Paramedical, Nursing, and Physiotherapy colleges.",
};

export default function CoursesPage() {
  const courses = getPublicCourses();
  return (
    <div>
      <PageHeader
        title="Courses & Programs"
        description="Search and filter verified programs across Paramedical, Nursing, and Physiotherapy."
      />
      <div className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6">
        <CoursesExplorer courses={courses} />
      </div>
    </div>
  );
}
