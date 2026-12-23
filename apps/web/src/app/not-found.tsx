import { FileQuestion } from "lucide-react";
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-[640px] px-4 py-20 text-center sm:px-6">
      <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full bg-accent-container text-on-accent-container">
        <FileQuestion className="h-7 w-7" aria-hidden="true" />
      </span>
      <p className="font-mono-tabular mt-4 text-sm font-medium text-primary">404</p>
      <h1 className="mt-1 text-[28px] font-bold leading-[34px] text-on-surface sm:text-[36px] sm:leading-[42px]">
        Page not found
      </h1>
      <p className="mt-3 text-base text-on-surface-variant">
        The page you requested does not exist or has not been published yet.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-primary px-6 text-sm font-semibold text-on-primary transition-colors duration-120 hover:bg-primary-container"
        >
          Go to Homepage
        </Link>
        <Link
          href="/colleges"
          className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-outline-variant bg-surface-container-lowest px-6 text-sm font-semibold text-primary transition-colors duration-120 hover:bg-surface-container-low"
        >
          Explore Colleges
        </Link>
      </div>
    </div>
  );
}
