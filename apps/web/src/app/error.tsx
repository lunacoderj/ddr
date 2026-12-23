"use client";

import { ErrorState } from "@/components/StatusState";
import Link from "next/link";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-[640px] px-4 py-16 sm:px-6">
      <ErrorState
        title="Unable to load this page"
        description="A temporary issue prevented this page from rendering. Please try again or return to the homepage."
        onRetry={reset}
      />
      <div className="mt-4">
        <Link href="/" className="text-sm font-semibold text-primary hover:underline">
          ← Return to home
        </Link>
      </div>
    </div>
  );
}
