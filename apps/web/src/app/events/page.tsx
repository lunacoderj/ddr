import type { Metadata } from "next";
import { EventsExplorer } from "@/components/FilterViews";
import { PageHeader } from "@/components/StatusState";
import { getPublicEvents } from "@/lib/public-data";

export const metadata: Metadata = {
  title: "Events & Achievements",
  description: "Verified events, milestones, and institutional achievements.",
};

export default function EventsPage() {
  const events = getPublicEvents();
  return (
    <div>
      <PageHeader
        title="Events & Achievements"
        description="Verified academic events, workshops, and institutional milestones."
      />
      <div className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6">
        <EventsExplorer events={events} />
      </div>
    </div>
  );
}
