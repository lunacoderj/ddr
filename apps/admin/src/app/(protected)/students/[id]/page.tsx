import { StudentDetailView } from "@/components/students/StudentDetailView";

export default async function StudentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <StudentDetailView studentId={id} />;
}
