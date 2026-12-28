"use client";

import { COLLEGE_LABELS, ROLE_LABELS, type UserRole } from "@ddr/contracts";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";
import { AttendantPortal } from "@/components/portal/AttendantPortal";
import { PrincipalAttendancePortal } from "@/components/portal/PrincipalAttendancePortal";
import { StudentAttendancePortal } from "@/components/portal/StudentAttendancePortal";
import { PaymentFeedbackModal } from "@/components/PaymentFeedbackModal";
import { ElevatedCard, SoftButton, softButtonClasses } from "@/components/SoftUi";
import { useAuth } from "@/lib/auth-context";

const SLUG_TO_ROLE: Record<string, UserRole> = {
  "super-admin": "super_admin",
  principal: "principal",
  accountant: "accountant",
  attendant: "attendant",
  student: "student",
};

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
        <ElevatedCard accentTone="rose">
          <h1 className="text-xl font-bold text-on-surface">Access Restricted</h1>
          <p className="mt-2 text-sm text-on-surface-variant">
            Your active account role ({ROLE_LABELS[user.primaryRole]}) does not grant access to
            this portal route.
          </p>
          <Link href={user.portalPath} className={`${softButtonClasses("primary", "md")} mt-5`}>
            Go to Your Portal
          </Link>
        </ElevatedCard>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1080px] space-y-6 px-4 py-10 sm:px-6">
      {expectedRole === "student" ? <PaymentFeedbackModal /> : null}
      <ElevatedCard accentTone="purple" className="p-6 sm:p-8">
        <p className="text-xs font-bold uppercase tracking-wider text-primary">
          {ROLE_LABELS[expectedRole]} Portal
        </p>
        <h1 className="mt-1.5 text-2xl font-bold text-on-surface sm:text-3xl">
          Welcome, {user.fullName}
        </h1>
        <p className="mt-2 text-sm leading-6 text-on-surface-variant">
          Your session is authenticated against the centralized backend using the approved
          five-role access model.
        </p>

        <dl className="mt-6 grid gap-3 sm:grid-cols-3">
          <div className="soft-inset rounded-2xl p-4">
            <dt className="text-xs font-semibold text-on-surface-variant">Primary Role</dt>
            <dd className="mt-0.5 text-sm font-bold text-on-surface">{ROLE_LABELS[user.primaryRole]}</dd>
          </div>
          <div className="soft-inset rounded-2xl p-4">
            <dt className="text-xs font-semibold text-on-surface-variant">Account Status</dt>
            <dd className="mt-0.5 text-sm font-bold capitalize text-on-surface">{user.accountStatus}</dd>
          </div>
          <div className="soft-inset rounded-2xl p-4">
            <dt className="text-xs font-semibold text-on-surface-variant">Assigned Colleges</dt>
            <dd className="mt-0.5 text-sm font-bold text-on-surface">
              {user.collegeSlugs.length > 0
                ? user.collegeSlugs.map((s) => COLLEGE_LABELS[s]).join(", ")
                : expectedRole === "principal"
                  ? "All 3 Colleges"
                  : "Platform-wide / Pending"}
            </dd>
          </div>
          {user.student ? (
            <div className="soft-inset rounded-2xl p-4">
              <dt className="text-xs font-semibold text-on-surface-variant">Admission Number</dt>
              <dd className="font-mono-tabular mt-0.5 text-sm font-bold text-on-surface">{user.student.admissionNumber}</dd>
            </div>
          ) : null}
          {user.attendant ? (
            <div className="soft-inset rounded-2xl p-4">
              <dt className="text-xs font-semibold text-on-surface-variant">Attendance Scope</dt>
              <dd className="mt-0.5 text-sm font-bold text-on-surface">
                {COLLEGE_LABELS[user.attendant.collegeSlug]} Only
              </dd>
            </div>
          ) : null}
          {user.accountant ? (
            <div className="soft-inset rounded-2xl p-4">
              <dt className="text-xs font-semibold text-on-surface-variant">Workstation Verified</dt>
              <dd className="mt-0.5 text-sm font-bold text-on-surface">
                {user.accountant.workstationVerified ? "Verified" : "Not verified"}
              </dd>
            </div>
          ) : null}
        </dl>

        <div className="mt-6 flex flex-wrap gap-3">
          {expectedRole === "student" || expectedRole === "attendant" ? (
            <Link href="/portal/support" className={softButtonClasses("primary", "md")}>
              Feedback &amp; Support
            </Link>
          ) : null}
          <Link href="/faculty" className={softButtonClasses("secondary", "md")}>
            Public Faculty Directory
          </Link>
          <Link href="/" className={softButtonClasses("secondary", "md")}>
            Back to Public Website
          </Link>
          <SoftButton
            type="button"
            onClick={() => void logout().then(() => router.replace("/login"))}
          >
            Sign Out
          </SoftButton>
        </div>
      </ElevatedCard>

      {expectedRole === "principal" ? <PrincipalAttendancePortal /> : null}
      {expectedRole === "attendant" ? <AttendantPortal /> : null}
      {expectedRole === "student" ? <StudentAttendancePortal /> : null}
    </div>
  );
}
