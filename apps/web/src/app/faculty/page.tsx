import type { Metadata } from "next";
import { FacultyExplorer } from "@/components/FilterViews";
import { PageHeader } from "@/components/StatusState";
import { getPublicFaculty } from "@/lib/public-data";

export const metadata: Metadata = {
  title: "Faculty Profiles",
  description: "Approved public faculty directory for DDR Group of Institutions.",
};

export default function FacultyPage() {
  const faculty = getPublicFaculty();
  return (
    <div>
      <PageHeader
        title="Faculty Profiles"
        description="Browse approved academic faculty across Paramedical, Nursing, and Physiotherapy."
      />
      <div className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6">
        <FacultyExplorer faculty={faculty} />
      </div>
    </div>
  );
}
