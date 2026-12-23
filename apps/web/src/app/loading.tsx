import { CardGridSkeleton } from "@/components/Skeletons";

export default function Loading() {
  return (
    <div className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6">
      <div className="mb-8 h-9 w-64 animate-pulse rounded-md bg-surface-container-high" />
      <CardGridSkeleton count={3} />
    </div>
  );
}
