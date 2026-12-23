import type { Metadata } from "next";
import { NoticesExplorer } from "@/components/FilterViews";
import { PageHeader } from "@/components/StatusState";
import { getPublicNotices } from "@/lib/public-data";

export const metadata: Metadata = {
  title: "Notices & Announcements",
  description: "Official public notices and circulars from DDR Group of Institutions.",
};

export default function NoticesPage() {
  const notices = getPublicNotices();
  return (
    <div>
      <PageHeader
        title="Notices & Announcements"
        description="Stay informed with published circulars, admission updates, and academic announcements."
      />
      <div className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6">
        <NoticesExplorer notices={notices} />
      </div>
    </div>
  );
}
