import { FeedbackDetailView } from "@/components/feedback/FeedbackDetailView";

export default async function FeedbackDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <FeedbackDetailView ticketId={id} />;
}
