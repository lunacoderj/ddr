export function CardGridSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading content"
      className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          aria-hidden="true"
          className="animate-pulse rounded-lg border border-outline-variant/60 bg-surface-container-lowest p-6"
        >
          <div className="h-6 w-24 rounded-full bg-surface-container-high" />
          <div className="mt-4 h-6 w-3/4 rounded-sm bg-surface-container-high" />
          <div className="mt-3 h-4 w-full rounded-sm bg-surface-container" />
          <div className="mt-2 h-4 w-5/6 rounded-sm bg-surface-container" />
          <div className="mt-6 h-11 w-36 rounded-md bg-surface-container-high" />
        </div>
      ))}
    </div>
  );
}
