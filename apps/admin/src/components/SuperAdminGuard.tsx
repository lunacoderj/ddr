"use client";

import { ROLE_LABELS } from "@ddr/contracts";
import { Lock, ShieldOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useAdminAuth } from "@/lib/admin-auth-context";
import { LoadingState } from "./StatusStates";

/**
 * Protects every route in the Super Admin workspace.
 * Identity and role are resolved via `GET /api/v1/auth/me` on the backend.
 * Zero client-side role bypasses or mock authentication allowed.
 */
export function SuperAdminGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { status, user, publicWebUrl, deniedMessage, logout } = useAdminAuth();

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login");
    }
  }, [status, router]);

  if (status === "loading" || status === "unauthenticated") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <LoadingState
          label={
            status === "loading"
              ? "Verifying Super Admin session..."
              : "Redirecting to login..."
          }
        />
      </div>
    );
  }

  if (status === "unconfigured") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="soft-card max-w-lg rounded-2xl p-6">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-warning-container text-on-warning-container">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-lg font-bold text-on-surface">
                Authentication Backend Not Configured
              </h1>
              <p className="mt-2 text-sm leading-6 text-on-surface-variant">
                Set{" "}
                <code className="rounded bg-surface-container px-1.5 py-0.5 text-xs">
                  NEXT_PUBLIC_API_BASE_URL
                </code>{" "}
                to connect the Super Admin workspace to the centralized Hono API. No mock login or
                placeholder dashboard statistics are permitted.
              </p>
              <a
                href={publicWebUrl}
                className="mt-5 inline-flex min-h-[44px] items-center rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary"
              >
                Return to Public Website
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (status === "denied") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="soft-card max-w-lg rounded-2xl p-6" role="alert">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-error-container text-on-error-container">
              <ShieldOff className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-lg font-bold text-on-surface">Access Denied</h1>
              <p className="mt-2 text-sm leading-6 text-on-surface-variant">
                {deniedMessage ??
                  "Your account does not have Super Admin privileges for this workspace."}
              </p>
              {user ? (
                <p className="mt-2 text-xs text-on-surface-variant">
                  Signed in as <strong>{user.fullName}</strong> ({ROLE_LABELS[user.primaryRole]}).
                </p>
              ) : null}
              <div className="mt-5 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                    router.replace("/login");
                  }}
                  className="inline-flex min-h-[44px] items-center rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary"
                >
                  Sign out & Switch Account
                </button>
                <a
                  href={publicWebUrl}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-outline-variant bg-surface-container-low px-4 text-sm font-semibold text-on-surface"
                >
                  Public Website
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
