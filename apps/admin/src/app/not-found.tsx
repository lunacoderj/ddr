import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
      <div className="soft-card max-w-md rounded-2xl p-8">
        <p className="font-mono-tabular text-sm font-bold text-primary">404</p>
        <h1 className="mt-2 text-2xl font-bold text-on-surface">Page not found</h1>
        <p className="mt-2 text-sm text-on-surface-variant">
          The requested Super Admin console page does not exist.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-[44px] items-center rounded-xl bg-primary px-5 text-sm font-semibold text-on-primary"
        >
          Back to Dashboard
        </Link>
      </div>
    </div>
  );
}
