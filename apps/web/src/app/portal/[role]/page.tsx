"use client";

import { COLLEGE_LABELS, ROLE_LABELS, type UserRole } from "@ddr/contracts";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth-context";

const SLUG_TO_ROLE: Record<string, UserRole> = {
  "super-admin": "super_admin",
  principal: "principal",
  faculty: "faculty",
  student: "student",
  accountant: "accountant",
};

/**
 * Minimal Phase 5 protected route foundation.
 * Guards are supplementary UX only — actual security is enforced by backend API & PostgreSQL RLS.
 * Full role-specific dashboards are scheduled for later phases.
 */
export default function PortalRoleShellPage() {
  const params = useParams<{ role: string }>();
  const router = useRouter();
  const { user, isLoading, logout } = useAuth();

  const expectedRole = SLUG_TO_ROLE[params.role ?? ""];

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/login");
    }
  }, [isLoading, user, router]);

  if (isLoading || !user) {
    return (
      <div className="mx-auto max-w-[760px] px-4 py-12 text-sm text-on-surface-variant">
        Verifying session...
      </div>
    );
  }

  if (!expectedRole || !user.roles.includes(expectedRole)) {
    return (
      <div className="mx-auto max-w-[760px] px-4 py-12">
        <div className="rounded-xl border border-error bg-error-container p-6 text-on-error-container">
          <h1 className="font-display text-xl font-bold">Access Restricted</h1>
          <p className="mt-2 text-sm">
            Your active account role ({ROLE_LABELS[user.primaryRole]}) does not grant access to
            this portal route.
          </p>
          <Link
            href={user.portalPath}
            className="mt-4 inline-flex min-h-[44px] items-center rounded-md bg-primary px-4 text-sm font-semibold text-on-primary"
          >
            Go to Your Portal
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[820px] px-4 py-12 sm:px-6">
      <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">
          {ROLE_LABELS[expectedRole]} Portal Foundation
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold text-on-surface">
          Welcome, {user.fullName}
        </h1>
        <p className="mt-2 text-sm text-on-surface-variant">
          Your session is authenticated against the centralized backend. Full role-specific
          dashboards open in subsequent implementation phases.
        </p>

        <dl className="mt-6 grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3">
            <dt className="text-xs font-semibold text-on-surface-variant">Primary Role</dt>
            <dd className="text-sm font-bold text-on-surface">{ROLE_LABELS[user.primaryRole]}</dd>
          </div>
          <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3">
            <dt className="text-xs font-semibold text-on-surface-variant">Account Status</dt>
            <dd className="text-sm font-bold capitalize text-on-surface">{user.accountStatus}</dd>
          </div>
          <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3">
            <dt className="text-xs font-semibold text-on-surface-variant">Assigned Colleges</dt>
            <dd className="text-sm font-bold text-on-surface">
              {user.collegeSlugs.length > 0
                ? user.collegeSlugs.map((s) => COLLEGE_LABELS[s]).join(", ")
                : "Platform-wide / Pending"}
            </dd>
          </div>
          {user.student ? (
            <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3">
              <dt className="text-xs font-semibold text-on-surface-variant">Admission Number</dt>
              <dd className="text-sm font-bold text-on-surface">{user.student.admissionNumber}</dd>
            </div>
          ) : null}
          {user.faculty ? (
            <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3">
              <dt className="text-xs font-semibold text-on-surface-variant">Employee Code</dt>
              <dd className="text-sm font-bold text-on-surface">{user.faculty.employeeCode}</dd>
            </div>
          ) : null}
          {user.accountant ? (
            <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3">
              <dt className="text-xs font-semibold text-on-surface-variant">Workstation Verified</dt>
              <dd className="text-sm font-bold text-on-surface">
                {user.accountant.workstationVerified ? "Verified" : "Not verified"}
              </dd>
            </div>
          ) : null}
        </dl>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-md border border-outline-variant bg-surface-container-low px-4 text-sm font-semibold text-on-surface"
          >
            Back to Public Website
          </Link>
          <button
            type="button"
            onClick={() => void logout().then(() => router.replace("/login"))}
            className="inline-flex min-h-[44px] items-center rounded-md bg-primary px-4 text-sm font-semibold text-on-primary"
          >
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
