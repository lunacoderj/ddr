import { FacultyDetailView } from "@/components/faculty/FacultyDetailView";

export default async function FacultyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <FacultyDetailView facultyId={id} />;
}
