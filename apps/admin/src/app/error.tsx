"use client";

import { ErrorState } from "@/components/StatusStates";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <ErrorState
        title="Something went wrong"
        description="An unexpected error occurred in the Super Admin console. No placeholder data is shown."
        onRetry={reset}
      />
    </div>
  );
}
