import { ImportJobDetailView } from "@/components/imports/ImportJobDetailView";

export default async function BulkImportJobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ImportJobDetailView id={id} />;
}
