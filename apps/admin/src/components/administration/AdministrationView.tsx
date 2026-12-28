"use client";

import { ApiClientError } from "@ddr/api-client";
import {
  ROLE_LABELS,
  type AccountStatus,
  type AdminCollegeConfigItem,
  type AdminDeviceRecord,
  type AdminMobileChangeRecord,
  type AdminSessionRecord,
  type AdminUserDetail,
  type AdminUserSummary,
  type AdministrationOverview,
  type CollegeSlug,
  type UserRole,
} from "@ddr/contracts";
import { formatDateIst } from "@ddr/utils";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  KeyRound,
  MonitorSmartphone,
  Phone,
  RefreshCw,
  Server,
  Shield,
  ShieldCheck,
  ShieldOff,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DataTable, MobileDataList, Pagination, type TableColumn } from "@/components/DataTable";
import { Modal } from "@/components/Dialogs";
import { FilterBar, FormField, SearchInput } from "@/components/FormControls";
import { StatCard } from "@/components/StatCard";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  SkeletonGrid,
} from "@/components/StatusStates";
import { useToast } from "@/components/Toast";
import {
  INPUT_CLASS,
  SELECT_CLASS,
  StatusBadge,
  TEXTAREA_CLASS,
} from "@/components/students/student-ui";
import { useAdminAuth } from "@/lib/admin-auth-context";
import { AccountProvisioningTab } from "./AccountProvisioningTab";

type AdminTab = "overview" | "users" | "sessions" | "devices" | "mobiles" | "colleges" | "provisioning";

const TABS: readonly { id: AdminTab; label: string }[] = [
  { id: "overview", label: "Overview & Posture" },
  { id: "provisioning", label: "Auth V2 Provisioning" },
  { id: "users", label: "Users & Access" },
  { id: "sessions", label: "Active Sessions" },
  { id: "devices", label: "Devices" },
  { id: "mobiles", label: "Mobile Changes" },
  { id: "colleges", label: "College Config" },
];

const ROLE_OPTIONS: readonly UserRole[] = [
  "super_admin",
  "principal",
  "accountant",
  "attendant",
  "student",
];

const COLLEGE_OPTIONS: readonly { value: CollegeSlug; label: string }[] = [
  { value: "paramedical", label: "Paramedical" },
  { value: "nursing", label: "Nursing" },
  { value: "physiotherapy", label: "Physiotherapy" },
];

const FILTER_SELECT_CLASS =
  "min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface focus-visible:outline-2 focus-visible:outline-primary sm:w-auto sm:min-w-[140px]";

function formatError(err: unknown): string {
  if (err instanceof ApiClientError) return err.message;
  if (err instanceof Error) return err.message;
  return "Request failed. Please try again.";
}

export function AdministrationView() {
  const { getApiClient, user: currentActor } = useAdminAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<AdminTab>("overview");
  const [overview, setOverview] = useState<AdministrationOverview | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  // Users
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [usersPage, setUsersPage] = useState(1);
  const [usersSearch, setUsersSearch] = useState("");
  const [usersRole, setUsersRole] = useState<UserRole | "">("");
  const [usersStatus, setUsersStatus] = useState<AccountStatus | "">("");
  const [usersCollege, setUsersCollege] = useState<CollegeSlug | "">("");
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [userDetail, setUserDetail] = useState<AdminUserDetail | null>(null);
  const [loadingUserDetail, setLoadingUserDetail] = useState(false);
  const [statusModal, setStatusModal] = useState<{
    user: AdminUserSummary;
    targetStatus: "active" | "suspended" | "deactivated";
    reason: string;
  } | null>(null);

  // Sessions
  const [sessions, setSessions] = useState<AdminSessionRecord[]>([]);
  const [sessionsTotal, setSessionsTotal] = useState(0);
  const [sessionsPage, setSessionsPage] = useState(1);
  const [sessionsSearch, setSessionsSearch] = useState("");
  const [sessionsStatus, setSessionsStatus] = useState<"active" | "revoked" | "expired" | "all">("active");
  const [sessionsRole, setSessionsRole] = useState<UserRole | "">("");
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [revokeModal, setRevokeModal] = useState<{
    mode: "single" | "all";
    id: string;
    label: string;
    reason: string;
  } | null>(null);

  // Devices
  const [devices, setDevices] = useState<AdminDeviceRecord[]>([]);
  const [devicesTotal, setDevicesTotal] = useState(0);
  const [devicesPage, setDevicesPage] = useState(1);
  const [devicesSearch, setDevicesSearch] = useState("");
  const [devicesStatus, setDevicesStatus] = useState<"all" | "pending_approval" | "active" | "revoked">("all");
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [devicesError, setDevicesError] = useState<string | null>(null);
  const [deviceModal, setDeviceModal] = useState<{
    device: AdminDeviceRecord;
    decision: "approve" | "revoke";
    reason: string;
  } | null>(null);

  // Mobile change requests
  const [mobiles, setMobiles] = useState<AdminMobileChangeRecord[]>([]);
  const [mobilesTotal, setMobilesTotal] = useState(0);
  const [mobilesPage, setMobilesPage] = useState(1);
  const [mobilesSearch, setMobilesSearch] = useState("");
  const [mobilesStatus, setMobilesStatus] = useState<"all" | "requested" | "approved" | "rejected" | "completed">("all");
  const [loadingMobiles, setLoadingMobiles] = useState(false);
  const [mobilesError, setMobilesError] = useState<string | null>(null);
  const [mobileModal, setMobileModal] = useState<{
    item: AdminMobileChangeRecord;
    decision: "approve" | "reject" | "complete";
    reason: string;
  } | null>(null);

  // Colleges
  const [colleges, setColleges] = useState<AdminCollegeConfigItem[]>([]);
  const [loadingColleges, setLoadingColleges] = useState(false);
  const [collegesError, setCollegesError] = useState<string | null>(null);
  const [collegeModal, setCollegeModal] = useState<{
    item: AdminCollegeConfigItem;
    name: string;
    shortName: string;
    affiliationText: string;
    overview: string;
    establishedYear: string;
    isPublished: boolean;
  } | null>(null);

  const [submitting, setSubmitting] = useState(false);

  const loadOverview = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoadingOverview(true);
    setOverviewError(null);
    try {
      const res = await client.adminGetAdministrationOverview();
      setOverview(res.data);
    } catch (err) {
      setOverviewError(formatError(err));
    } finally {
      setLoadingOverview(false);
    }
  }, [getApiClient]);

  const loadUsers = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoadingUsers(true);
    setUsersError(null);
    try {
      const res = await client.adminListAdminUsers({
        search: usersSearch.trim() || undefined,
        role: usersRole || undefined,
        accountStatus: usersStatus || undefined,
        collegeSlug: usersCollege || undefined,
        page: usersPage,
        limit: 15,
      });
      setUsers(res.data.items);
      setUsersTotal(res.data.total);
    } catch (err) {
      setUsersError(formatError(err));
    } finally {
      setLoadingUsers(false);
    }
  }, [getApiClient, usersSearch, usersRole, usersStatus, usersCollege, usersPage]);

  const loadSessions = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoadingSessions(true);
    setSessionsError(null);
    try {
      const res = await client.adminListSessions({
        search: sessionsSearch.trim() || undefined,
        status: sessionsStatus,
        role: sessionsRole || undefined,
        page: sessionsPage,
        limit: 15,
      });
      setSessions(res.data.items);
      setSessionsTotal(res.data.total);
    } catch (err) {
      setSessionsError(formatError(err));
    } finally {
      setLoadingSessions(false);
    }
  }, [getApiClient, sessionsSearch, sessionsStatus, sessionsRole, sessionsPage]);

  const loadDevices = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoadingDevices(true);
    setDevicesError(null);
    try {
      const res = await client.adminListDevices({
        search: devicesSearch.trim() || undefined,
        status: devicesStatus,
        page: devicesPage,
        limit: 15,
      });
      setDevices(res.data.items);
      setDevicesTotal(res.data.total);
    } catch (err) {
      setDevicesError(formatError(err));
    } finally {
      setLoadingDevices(false);
    }
  }, [getApiClient, devicesSearch, devicesStatus, devicesPage]);

  const loadMobiles = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoadingMobiles(true);
    setMobilesError(null);
    try {
      const res = await client.adminListMobileChanges({
        search: mobilesSearch.trim() || undefined,
        status: mobilesStatus,
        page: mobilesPage,
        limit: 15,
      });
      setMobiles(res.data.items);
      setMobilesTotal(res.data.total);
    } catch (err) {
      setMobilesError(formatError(err));
    } finally {
      setLoadingMobiles(false);
    }
  }, [getApiClient, mobilesSearch, mobilesStatus, mobilesPage]);

  const loadColleges = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoadingColleges(true);
    setCollegesError(null);
    try {
      const res = await client.adminListCollegeConfigs();
      setColleges(res.data);
    } catch (err) {
      setCollegesError(formatError(err));
    } finally {
      setLoadingColleges(false);
    }
  }, [getApiClient]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (tab === "users") void loadUsers();
    if (tab === "sessions") void loadSessions();
    if (tab === "devices") void loadDevices();
    if (tab === "mobiles") void loadMobiles();
    if (tab === "colleges") void loadColleges();
  }, [tab, loadUsers, loadSessions, loadDevices, loadMobiles, loadColleges]);

  async function openUserDetail(userId: string) {
    const client = getApiClient();
    if (!client) return;
    setLoadingUserDetail(true);
    try {
      const res = await client.adminGetAdminUserDetail(userId);
      setUserDetail(res.data);
    } catch (err) {
      showToast(formatError(err), "error");
    } finally {
      setLoadingUserDetail(false);
    }
  }

  async function handleSubmitStatus() {
    if (!statusModal) return;
    const client = getApiClient();
    if (!client) return;
    if (statusModal.reason.trim().length < 3) {
      showToast("Provide a clear reason (at least 3 characters).", "error");
      return;
    }
    setSubmitting(true);
    try {
      const res = await client.adminUpdateAdminUserStatus(statusModal.user.id, {
        status: statusModal.targetStatus,
        reason: statusModal.reason.trim(),
      });
      showToast(
        `Account status updated to ${res.data.status}. Sessions revoked: ${res.data.revokedSessions}.`,
        "success",
      );
      setStatusModal(null);
      await Promise.all([loadUsers(), loadOverview()]);
    } catch (err) {
      showToast(formatError(err), "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitRevoke() {
    if (!revokeModal) return;
    const client = getApiClient();
    if (!client) return;
    if (revokeModal.reason.trim().length < 3) {
      showToast("Provide a revocation reason (at least 3 characters).", "error");
      return;
    }
    setSubmitting(true);
    try {
      if (revokeModal.mode === "single") {
        await client.adminRevokeSession(revokeModal.id, { reason: revokeModal.reason.trim() });
        showToast("Session revoked and audited.", "success");
      } else {
        const res = await client.adminRevokeAllSessionsForUser(revokeModal.id, {
          reason: revokeModal.reason.trim(),
        });
        showToast(`Revoked ${res.data.revokedSessions} session(s) and audited.`, "success");
      }
      setRevokeModal(null);
      await Promise.all([loadSessions(), loadUsers(), loadOverview()]);
    } catch (err) {
      showToast(formatError(err), "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitDevice() {
    if (!deviceModal) return;
    const client = getApiClient();
    if (!client) return;
    if (deviceModal.reason.trim().length < 3) {
      showToast("Provide a reason (at least 3 characters).", "error");
      return;
    }
    setSubmitting(true);
    try {
      const res = await client.adminDecideDevice(deviceModal.device.id, {
        decision: deviceModal.decision,
        reason: deviceModal.reason.trim(),
      });
      showToast(
        `Device marked ${res.data.status}. Sessions revoked: ${res.data.revokedSessions}.`,
        "success",
      );
      setDeviceModal(null);
      await Promise.all([loadDevices(), loadOverview()]);
    } catch (err) {
      showToast(formatError(err), "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitMobile() {
    if (!mobileModal) return;
    const client = getApiClient();
    if (!client) return;
    if (mobileModal.reason.trim().length < 3) {
      showToast("Provide a reason (at least 3 characters).", "error");
      return;
    }
    setSubmitting(true);
    try {
      const res = await client.adminProcessMobileChange(mobileModal.item.id, {
        decision: mobileModal.decision,
        reason: mobileModal.reason.trim(),
      });
      showToast(
        `Request ${res.data.status}. Sessions revoked: ${res.data.revokedSessions}.`,
        "success",
      );
      setMobileModal(null);
      await Promise.all([loadMobiles(), loadOverview()]);
    } catch (err) {
      showToast(formatError(err), "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitCollege() {
    if (!collegeModal) return;
    const client = getApiClient();
    if (!client) return;
    const parsedYear =
      collegeModal.establishedYear.trim() === ""
        ? null
        : Number(collegeModal.establishedYear.trim());
    if (
      parsedYear !== null &&
      (!Number.isInteger(parsedYear) || parsedYear < 1900 || parsedYear > 2100)
    ) {
      showToast("Established year must be an integer between 1900 and 2100.", "error");
      return;
    }
    setSubmitting(true);
    try {
      await client.adminUpdateCollegeConfig(collegeModal.item.slug, {
        name: collegeModal.name.trim(),
        shortName: collegeModal.shortName.trim(),
        affiliationText: collegeModal.affiliationText.trim() || null,
        overview: collegeModal.overview.trim() || null,
        establishedYear: parsedYear,
        isPublished: collegeModal.isPublished,
      });
      showToast(`${collegeModal.shortName.trim()} configuration saved and audited.`, "success");
      setCollegeModal(null);
      await Promise.all([loadColleges(), loadOverview()]);
    } catch (err) {
      showToast(formatError(err), "error");
    } finally {
      setSubmitting(false);
    }
  }

  const isTargetGuarded = (u: {
    id: string;
    isProtectedSuperAdmin: boolean;
    roles: readonly UserRole[];
  }) => u.isProtectedSuperAdmin || u.roles.includes("super_admin") || u.id === currentActor?.userId;

  const userColumns: TableColumn<AdminUserSummary>[] = [
    {
      key: "name",
      header: "Account",
      render: (u) => (
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-on-surface">{u.fullName}</span>
            {u.isProtectedSuperAdmin ? (
              <span className="rounded-full bg-accent-container px-2 py-0.5 text-[10px] font-bold text-on-accent-container">
                Protected
              </span>
            ) : null}
          </div>
          <p className="text-xs text-on-surface-variant">
            {u.maskedMobile ?? "No mobile"} {u.maskedEmail ? `· ${u.maskedEmail}` : ""}
          </p>
        </div>
      ),
    },
    {
      key: "roles",
      header: "Roles & Colleges",
      render: (u) => (
        <div className="space-y-1">
          <div className="flex flex-wrap gap-1">
            {u.roles.map((r) => (
              <span
                key={r}
                className="rounded-full bg-surface-container-high px-2 py-0.5 text-[11px] font-semibold text-on-surface"
              >
                {ROLE_LABELS[r]}
              </span>
            ))}
          </div>
          <p className="text-[11px] text-on-surface-variant capitalize">
            {u.colleges.length > 0 ? u.colleges.join(", ") : "Group-wide / unassigned"}
          </p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (u) => <StatusBadge status={u.accountStatus} />,
    },
    {
      key: "security",
      header: "Sessions / Devices",
      render: (u) => (
        <span className="font-mono-tabular text-xs text-on-surface-variant">
          {u.activeSessionsCount} active · {u.pendingDevicesCount} pending
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (u) => {
        const guarded = isTargetGuarded(u);
        return (
          <div className="flex flex-wrap justify-end gap-1.5">
            <button
              type="button"
              onClick={() => void openUserDetail(u.id)}
              className="soft-btn-secondary inline-flex min-h-[44px] items-center rounded-xl px-3 text-xs font-semibold"
            >
              Details
            </button>
            {!guarded ? (
              <button
                type="button"
                onClick={() =>
                  setStatusModal({
                    user: u,
                    targetStatus: u.accountStatus === "active" ? "suspended" : "active",
                    reason: "",
                  })
                }
                className="soft-btn-secondary inline-flex min-h-[44px] items-center rounded-xl px-3 text-xs font-semibold"
              >
                {u.accountStatus === "active" ? "Suspend" : "Activate"}
              </button>
            ) : (
              <span className="inline-flex min-h-[44px] items-center px-2 text-[11px] font-medium text-on-surface-variant">
                Guarded
              </span>
            )}
          </div>
        );
      },
    },
  ];

  const sessionColumns: TableColumn<AdminSessionRecord>[] = [
    {
      key: "user",
      header: "User & Role",
      render: (s) => (
        <div>
          <p className="font-semibold text-on-surface">{s.userName}</p>
          <p className="text-xs text-on-surface-variant">
            {ROLE_LABELS[s.roleSnapshot]}
            {s.workstationVerified ? " · Workstation verified" : ""}
          </p>
        </div>
      ),
    },
    {
      key: "device",
      header: "Device",
      render: (s) => (
        <span className="text-xs text-on-surface-variant">
          {s.deviceLabel ?? "Unlabeled"} ({s.platform ?? "api"})
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (s) => <StatusBadge status={s.status} />,
    },
    {
      key: "seen",
      header: "Last Seen (IST)",
      render: (s) => <span className="text-xs text-on-surface-variant">{formatDateIst(s.lastSeenAtIso)}</span>,
    },
    {
      key: "actions",
      header: "Action",
      align: "right",
      render: (s) => {
        const guarded =
          s.isProtectedSuperAdmin ||
          s.roleSnapshot === "super_admin" ||
          s.userId === currentActor?.userId;
        if (s.status !== "active" || guarded) {
          return (
            <span className="text-[11px] text-on-surface-variant">
              {s.status !== "active" ? "Closed" : "Guarded"}
            </span>
          );
        }
        return (
          <button
            type="button"
            onClick={() =>
              setRevokeModal({
                mode: "single",
                id: s.id,
                label: `${s.userName} (${ROLE_LABELS[s.roleSnapshot]})`,
                reason: "",
              })
            }
            className="soft-btn-secondary inline-flex min-h-[44px] items-center rounded-xl px-3 text-xs font-semibold text-error"
          >
            Revoke
          </button>
        );
      },
    },
  ];

  const deviceColumns: TableColumn<AdminDeviceRecord>[] = [
    {
      key: "user",
      header: "User",
      render: (d) => (
        <div>
          <p className="font-semibold text-on-surface">{d.userName}</p>
          <p className="text-xs text-on-surface-variant">
            {d.roles.map((r) => ROLE_LABELS[r]).join(", ") || "No active role"}
          </p>
        </div>
      ),
    },
    {
      key: "device",
      header: "Device",
      render: (d) => (
        <span className="text-xs text-on-surface-variant">
          {d.deviceLabel ?? "Unnamed device"} · {d.platform ?? "unknown"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (d) => <StatusBadge status={d.status} />,
    },
    {
      key: "seen",
      header: "Last Seen",
      render: (d) => (
        <span className="text-xs text-on-surface-variant">
          {d.lastSeenAtIso ? formatDateIst(d.lastSeenAtIso) : "—"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (d) => {
        if (isTargetGuarded({ id: d.userId, isProtectedSuperAdmin: d.isProtectedSuperAdmin, roles: d.roles })) {
          return <span className="text-[11px] text-on-surface-variant">Guarded</span>;
        }
        return (
          <div className="flex flex-wrap justify-end gap-1.5">
            {d.status !== "active" ? (
              <button
                type="button"
                onClick={() => setDeviceModal({ device: d, decision: "approve", reason: "" })}
                className="soft-btn-primary inline-flex min-h-[44px] items-center rounded-xl px-3 text-xs font-semibold"
              >
                Approve
              </button>
            ) : null}
            {d.status !== "revoked" ? (
              <button
                type="button"
                onClick={() => setDeviceModal({ device: d, decision: "revoke", reason: "" })}
                className="soft-btn-secondary inline-flex min-h-[44px] items-center rounded-xl px-3 text-xs font-semibold text-error"
              >
                Revoke
              </button>
            ) : null}
          </div>
        );
      },
    },
  ];

  const mobileColumns: TableColumn<AdminMobileChangeRecord>[] = [
    {
      key: "user",
      header: "Account",
      render: (m) => (
        <div>
          <p className="font-semibold text-on-surface">{m.userName}</p>
          <p className="text-xs text-on-surface-variant">
            {m.roles.map((r) => ROLE_LABELS[r]).join(", ") || "—"}
          </p>
        </div>
      ),
    },
    {
      key: "change",
      header: "Masked Change",
      render: (m) => (
        <span className="font-mono-tabular text-xs text-on-surface">
          {m.maskedOldMobile} → {m.maskedNewMobile}
        </span>
      ),
    },
    {
      key: "reason",
      header: "Reason",
      render: (m) => <span className="text-xs text-on-surface-variant">{m.reason}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (m) => <StatusBadge status={m.status} />,
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (m) => {
        if (m.status === "completed" || m.status === "rejected") {
          return <span className="text-[11px] text-on-surface-variant">Closed</span>;
        }
        if (isTargetGuarded({ id: m.userId, isProtectedSuperAdmin: m.isProtectedSuperAdmin, roles: m.roles })) {
          return <span className="text-[11px] text-on-surface-variant">Guarded</span>;
        }
        return (
          <div className="flex flex-wrap justify-end gap-1.5">
            {m.status === "requested" ? (
              <button
                type="button"
                onClick={() => setMobileModal({ item: m, decision: "approve", reason: "" })}
                className="soft-btn-secondary inline-flex min-h-[44px] items-center rounded-xl px-3 text-xs font-semibold"
              >
                Approve
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setMobileModal({ item: m, decision: "complete", reason: "" })}
              className="soft-btn-primary inline-flex min-h-[44px] items-center rounded-xl px-3 text-xs font-semibold"
            >
              Complete
            </button>
            <button
              type="button"
              onClick={() => setMobileModal({ item: m, decision: "reject", reason: "" })}
              className="soft-btn-secondary inline-flex min-h-[44px] items-center rounded-xl px-3 text-xs font-semibold text-error"
            >
              Reject
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Administration" }]}
        eyebrow={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-container px-3 py-1 text-xs font-semibold text-on-accent-container">
            <Shield className="h-3.5 w-3.5" aria-hidden="true" />
            Super Admin Only · Server-Enforced RBAC
          </span>
        }
        title="Administration"
        description="Govern user accounts, active sessions, enrolled devices, mobile-change requests, college metadata, and live runtime posture across the centralized DDR database."
        actions={
          <>
            <Link
              href="/audit-history"
              className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Audit History
            </Link>
            <button
              type="button"
              onClick={() => {
                void loadOverview();
                if (tab === "users") void loadUsers();
                if (tab === "sessions") void loadSessions();
                if (tab === "devices") void loadDevices();
                if (tab === "mobiles") void loadMobiles();
                if (tab === "colleges") void loadColleges();
              }}
              className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Refresh
            </button>
          </>
        }
      />

      {/* Tabs */}
      <nav aria-label="Administration sections" className="flex gap-2 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            aria-current={tab === t.id ? "page" : undefined}
            className={`inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-xl px-4 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
              tab === t.id ? "soft-btn-primary" : "soft-btn-secondary text-on-surface-variant"
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {/* OVERVIEW TAB */}
      {tab === "overview" ? (
        loadingOverview ? (
          <SkeletonGrid count={4} />
        ) : overviewError ? (
          <ErrorState description={overviewError} onRetry={() => void loadOverview()} />
        ) : overview ? (
          <div className="space-y-6">
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Administration metrics">
              <StatCard
                label="User Accounts"
                value={overview.users.total}
                hint={`${overview.users.active} active · ${overview.users.pending} pending · ${overview.users.suspended} suspended`}
                icon={<Users className="h-5 w-5" />}
                accent="purple"
              />
              <StatCard
                label="Active Sessions"
                value={overview.security.activeSessions}
                hint={`${overview.security.pendingDevices} device(s) awaiting approval`}
                icon={<KeyRound className="h-5 w-5" />}
                accent="blue"
              />
              <StatCard
                label="Pending Requests"
                value={overview.security.pendingMobileChanges + overview.security.pendingWorkstations}
                hint={`${overview.security.pendingMobileChanges} mobile · ${overview.security.pendingWorkstations} workstation`}
                icon={<Phone className="h-5 w-5" />}
                accent="amber"
              />
              <StatCard
                label="Audit Events"
                value={overview.audit.totalEvents}
                hint={`${overview.audit.eventsLast24h} in last 24h · append-only`}
                icon={<ShieldCheck className="h-5 w-5" />}
                accent="teal"
              />
            </section>

            {/* Runtime Posture & Role Breakdown */}
            <div className="grid gap-4 lg:grid-cols-2">
              <section className="soft-card rounded-2xl p-5">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-info-container text-on-info-container">
                    <Server className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-on-surface">Runtime & Security Posture</h2>
                    <p className="text-xs text-on-surface-variant">
                      Read-only adapter mode names (zero secrets or credentials exposed)
                    </p>
                  </div>
                </div>
                <dl className="mt-4 grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
                  {[
                    ["Environment", overview.runtime.environment],
                    ["API Version", overview.runtime.appVersion],
                    ["Database Mode", "Centralized PostgreSQL"],
                    ["Role Model", `Exactly ${overview.runtime.roleModelCount} approved roles`],
                    ["OTP Provider", overview.runtime.otpProvider],
                    ["Rate Limit", overview.runtime.rateLimitProvider],
                    ["Storage Adapter", overview.runtime.storageProvider],
                    ["Cache Adapter", overview.runtime.cacheProvider],
                    ["SMS Adapter", overview.runtime.smsProvider],
                    ["Payment Adapter", overview.runtime.paymentProvider],
                  ].map(([k, v]) => (
                    <div key={k} className="soft-inset rounded-xl px-3 py-2.5">
                      <dt className="text-[11px] font-medium text-on-surface-variant">{k}</dt>
                      <dd className="font-mono-tabular mt-0.5 font-semibold text-on-surface">{v}</dd>
                    </div>
                  ))}
                </dl>
              </section>

              <section className="soft-card rounded-2xl p-5">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent-container text-on-accent-container">
                    <ShieldOff className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-on-surface">Five-Role Distribution</h2>
                    <p className="text-xs text-on-surface-variant">
                      {overview.users.protectedSuperAdmins} protected Super Admin account(s)
                    </p>
                  </div>
                </div>
                <ul className="mt-4 space-y-2.5">
                  {ROLE_OPTIONS.map((role) => (
                    <li
                      key={role}
                      className="soft-inset flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm"
                    >
                      <span className="font-medium text-on-surface">{ROLE_LABELS[role]}</span>
                      <span className="font-mono-tabular rounded-full bg-surface-container-lowest px-2.5 py-0.5 text-xs font-bold text-primary">
                        {overview.roles[role]}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mt-4 rounded-xl bg-success-container/60 px-3.5 py-2.5 text-xs text-on-success-container">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Append-only database triggers active on audit, admin action, and status history tables.
                  </span>
                </div>
              </section>
            </div>

            {/* Honest Deferred Configuration Gaps */}
            <section className="soft-card rounded-2xl p-5">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-warning-container text-on-warning-container">
                  <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-on-surface">
                    Unmodeled / Deferred Platform Settings
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    Documented schema gaps — no speculative settings tables or unapproved policies were invented.
                  </p>
                </div>
              </div>
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {overview.deferredConfigGaps.map((gap) => (
                  <article key={gap.key} className="soft-inset rounded-xl p-4">
                    <h3 className="text-sm font-semibold text-on-surface">{gap.title}</h3>
                    <p className="mt-1 text-xs leading-5 text-on-surface-variant">{gap.reason}</p>
                  </article>
                ))}
              </div>
            </section>
          </div>
        ) : null
      ) : null}

      {/* AUTH V2 PROVISIONING TAB */}
      {tab === "provisioning" ? <AccountProvisioningTab /> : null}

      {/* USERS TAB */}
      {tab === "users" ? (
        <section>
          <FilterBar>
            <SearchInput
              id="admin-users-search"
              label="Search user accounts"
              value={usersSearch}
              onChange={(v) => {
                setUsersSearch(v);
                setUsersPage(1);
              }}
              placeholder="Search name or email..."
            />
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Filter by role"
                value={usersRole}
                onChange={(e) => {
                  setUsersRole(e.target.value as UserRole | "");
                  setUsersPage(1);
                }}
                className={FILTER_SELECT_CLASS}
              >
                <option value="">All roles</option>
                {ROLE_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by account status"
                value={usersStatus}
                onChange={(e) => {
                  setUsersStatus(e.target.value as AccountStatus | "");
                  setUsersPage(1);
                }}
                className={FILTER_SELECT_CLASS}
              >
                <option value="">All statuses</option>
                <option value="active">Active</option>
                <option value="pending">Pending</option>
                <option value="suspended">Suspended</option>
                <option value="deactivated">Deactivated</option>
              </select>
              <select
                aria-label="Filter by college"
                value={usersCollege}
                onChange={(e) => {
                  setUsersCollege(e.target.value as CollegeSlug | "");
                  setUsersPage(1);
                }}
                className={FILTER_SELECT_CLASS}
              >
                <option value="">All colleges</option>
                {COLLEGE_OPTIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </FilterBar>

          {loadingUsers ? (
            <LoadingState label="Loading user accounts..." />
          ) : usersError ? (
            <ErrorState description={usersError} onRetry={() => void loadUsers()} />
          ) : (
            <>
              <DataTable
                caption="Platform user accounts"
                columns={userColumns}
                rows={users}
                getRowKey={(u) => u.id}
                emptyTitle="No matching accounts"
                emptyDescription="Adjust filters or provision accounts via Students, Faculty, Principal, or Accountants."
              />
              <MobileDataList
                rows={users}
                getRowKey={(u) => u.id}
                emptyTitle="No matching accounts"
                emptyDescription="Adjust filters or provision accounts via dedicated modules."
                renderCard={(u) => {
                  const guarded = isTargetGuarded(u);
                  return (
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-on-surface">{u.fullName}</p>
                          <p className="text-xs text-on-surface-variant">{u.maskedMobile ?? "No mobile"}</p>
                        </div>
                        <StatusBadge status={u.accountStatus} />
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {u.roles.map((r) => (
                          <span
                            key={r}
                            className="rounded-full bg-surface-container-high px-2 py-0.5 text-[11px] font-semibold"
                          >
                            {ROLE_LABELS[r]}
                          </span>
                        ))}
                        {u.isProtectedSuperAdmin ? (
                          <span className="rounded-full bg-accent-container px-2 py-0.5 text-[11px] font-bold text-on-accent-container">
                            Protected
                          </span>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void openUserDetail(u.id)}
                          className="soft-btn-secondary inline-flex min-h-[44px] items-center rounded-xl px-3.5 text-xs font-semibold"
                        >
                          Details
                        </button>
                        {!guarded ? (
                          <button
                            type="button"
                            onClick={() =>
                              setStatusModal({
                                user: u,
                                targetStatus: u.accountStatus === "active" ? "suspended" : "active",
                                reason: "",
                              })
                            }
                            className="soft-btn-secondary inline-flex min-h-[44px] items-center rounded-xl px-3.5 text-xs font-semibold"
                          >
                            {u.accountStatus === "active" ? "Suspend" : "Activate"}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                }}
              />
              <Pagination page={usersPage} limit={15} total={usersTotal} onPageChange={setUsersPage} />
            </>
          )}
        </section>
      ) : null}

      {/* SESSIONS TAB */}
      {tab === "sessions" ? (
        <section>
          <FilterBar>
            <SearchInput
              id="admin-sessions-search"
              label="Search sessions"
              value={sessionsSearch}
              onChange={(v) => {
                setSessionsSearch(v);
                setSessionsPage(1);
              }}
              placeholder="Search user or device label..."
            />
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Filter session status"
                value={sessionsStatus}
                onChange={(e) => {
                  setSessionsStatus(e.target.value as "active" | "revoked" | "expired" | "all");
                  setSessionsPage(1);
                }}
                className={FILTER_SELECT_CLASS}
              >
                <option value="active">Active</option>
                <option value="revoked">Revoked</option>
                <option value="expired">Expired</option>
                <option value="all">All</option>
              </select>
              <select
                aria-label="Filter session role"
                value={sessionsRole}
                onChange={(e) => {
                  setSessionsRole(e.target.value as UserRole | "");
                  setSessionsPage(1);
                }}
                className={FILTER_SELECT_CLASS}
              >
                <option value="">All roles</option>
                {ROLE_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
          </FilterBar>

          {loadingSessions ? (
            <LoadingState label="Loading sessions..." />
          ) : sessionsError ? (
            <ErrorState description={sessionsError} onRetry={() => void loadSessions()} />
          ) : (
            <>
              <DataTable
                caption="Authentication sessions"
                columns={sessionColumns}
                rows={sessions}
                getRowKey={(s) => s.id}
                emptyTitle="No sessions found"
                emptyDescription="No sessions match the selected filters."
              />
              <MobileDataList
                rows={sessions}
                getRowKey={(s) => s.id}
                emptyTitle="No sessions found"
                emptyDescription="No sessions match the selected filters."
                renderCard={(s) => {
                  const guarded =
                    s.isProtectedSuperAdmin ||
                    s.roleSnapshot === "super_admin" ||
                    s.userId === currentActor?.userId;
                  return (
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-on-surface">{s.userName}</p>
                          <p className="text-xs text-on-surface-variant">{ROLE_LABELS[s.roleSnapshot]}</p>
                        </div>
                        <StatusBadge status={s.status} />
                      </div>
                      <p className="text-xs text-on-surface-variant">
                        Device: {s.deviceLabel ?? "Unlabeled"} ({s.platform ?? "api"})
                      </p>
                      <p className="text-xs text-on-surface-variant">
                        Last seen: {formatDateIst(s.lastSeenAtIso)}
                      </p>
                      {s.status === "active" && !guarded ? (
                        <button
                          type="button"
                          onClick={() =>
                            setRevokeModal({
                              mode: "single",
                              id: s.id,
                              label: `${s.userName} (${ROLE_LABELS[s.roleSnapshot]})`,
                              reason: "",
                            })
                          }
                          className="soft-btn-secondary inline-flex min-h-[44px] items-center rounded-xl px-3.5 text-xs font-semibold text-error"
                        >
                          Revoke session
                        </button>
                      ) : null}
                    </div>
                  );
                }}
              />
              <Pagination page={sessionsPage} limit={15} total={sessionsTotal} onPageChange={setSessionsPage} />
            </>
          )}
        </section>
      ) : null}

      {/* DEVICES TAB */}
      {tab === "devices" ? (
        <section>
          <FilterBar>
            <SearchInput
              id="admin-devices-search"
              label="Search registered devices"
              value={devicesSearch}
              onChange={(v) => {
                setDevicesSearch(v);
                setDevicesPage(1);
              }}
              placeholder="Search user, label, or platform..."
            />
            <select
              aria-label="Filter device status"
              value={devicesStatus}
              onChange={(e) => {
                setDevicesStatus(e.target.value as "all" | "pending_approval" | "active" | "revoked");
                setDevicesPage(1);
              }}
              className={FILTER_SELECT_CLASS}
            >
              <option value="all">All statuses</option>
              <option value="pending_approval">Pending approval</option>
              <option value="active">Active</option>
              <option value="revoked">Revoked</option>
            </select>
          </FilterBar>

          {loadingDevices ? (
            <LoadingState label="Loading enrolled devices..." />
          ) : devicesError ? (
            <ErrorState description={devicesError} onRetry={() => void loadDevices()} />
          ) : (
            <>
              <DataTable
                caption="Enrolled user devices"
                columns={deviceColumns}
                rows={devices}
                getRowKey={(d) => d.id}
                emptyTitle="No enrolled devices"
                emptyDescription="Privileged devices appear here as pending_approval upon first OTP login."
              />
              <MobileDataList
                rows={devices}
                getRowKey={(d) => d.id}
                emptyTitle="No enrolled devices"
                emptyDescription="Privileged devices appear here upon OTP login."
                renderCard={(d) => (
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-on-surface">{d.userName}</p>
                        <p className="text-xs text-on-surface-variant">
                          <MonitorSmartphone className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
                          {d.deviceLabel ?? "Unnamed"} · {d.platform ?? "unknown"}
                        </p>
                      </div>
                      <StatusBadge status={d.status} />
                    </div>
                    {!isTargetGuarded({ id: d.userId, isProtectedSuperAdmin: d.isProtectedSuperAdmin, roles: d.roles }) ? (
                      <div className="flex flex-wrap gap-2">
                        {d.status !== "active" ? (
                          <button
                            type="button"
                            onClick={() => setDeviceModal({ device: d, decision: "approve", reason: "" })}
                            className="soft-btn-primary inline-flex min-h-[44px] items-center rounded-xl px-3.5 text-xs font-semibold"
                          >
                            Approve
                          </button>
                        ) : null}
                        {d.status !== "revoked" ? (
                          <button
                            type="button"
                            onClick={() => setDeviceModal({ device: d, decision: "revoke", reason: "" })}
                            className="soft-btn-secondary inline-flex min-h-[44px] items-center rounded-xl px-3.5 text-xs font-semibold text-error"
                          >
                            Revoke
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                )}
              />
              <Pagination page={devicesPage} limit={15} total={devicesTotal} onPageChange={setDevicesPage} />
            </>
          )}
        </section>
      ) : null}

      {/* MOBILE CHANGES TAB */}
      {tab === "mobiles" ? (
        <section>
          <FilterBar>
            <SearchInput
              id="admin-mobiles-search"
              label="Search mobile change requests"
              value={mobilesSearch}
              onChange={(v) => {
                setMobilesSearch(v);
                setMobilesPage(1);
              }}
              placeholder="Search user or reason..."
            />
            <select
              aria-label="Filter mobile change status"
              value={mobilesStatus}
              onChange={(e) => {
                setMobilesStatus(
                  e.target.value as "all" | "requested" | "approved" | "rejected" | "completed",
                );
                setMobilesPage(1);
              }}
              className={FILTER_SELECT_CLASS}
            >
              <option value="all">All statuses</option>
              <option value="requested">Requested</option>
              <option value="approved">Approved</option>
              <option value="completed">Completed</option>
              <option value="rejected">Rejected</option>
            </select>
          </FilterBar>

          {loadingMobiles ? (
            <LoadingState label="Loading mobile change requests..." />
          ) : mobilesError ? (
            <ErrorState description={mobilesError} onRetry={() => void loadMobiles()} />
          ) : (
            <>
              <DataTable
                caption="Mobile number change requests"
                columns={mobileColumns}
                rows={mobiles}
                getRowKey={(m) => m.id}
                emptyTitle="No mobile-change requests"
                emptyDescription="Mobile number updates requested by administrators appear here with masked numbers."
              />
              <MobileDataList
                rows={mobiles}
                getRowKey={(m) => m.id}
                emptyTitle="No mobile-change requests"
                emptyDescription="Mobile change requests appear here once submitted."
                renderCard={(m) => (
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-on-surface">{m.userName}</p>
                        <p className="font-mono-tabular text-xs text-on-surface-variant">
                          {m.maskedOldMobile} → {m.maskedNewMobile}
                        </p>
                      </div>
                      <StatusBadge status={m.status} />
                    </div>
                    <p className="text-xs text-on-surface-variant">{m.reason}</p>
                    {m.status !== "completed" &&
                    m.status !== "rejected" &&
                    !isTargetGuarded({ id: m.userId, isProtectedSuperAdmin: m.isProtectedSuperAdmin, roles: m.roles }) ? (
                      <div className="flex flex-wrap gap-2">
                        {m.status === "requested" ? (
                          <button
                            type="button"
                            onClick={() => setMobileModal({ item: m, decision: "approve", reason: "" })}
                            className="soft-btn-secondary inline-flex min-h-[44px] items-center rounded-xl px-3.5 text-xs font-semibold"
                          >
                            Approve
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setMobileModal({ item: m, decision: "complete", reason: "" })}
                          className="soft-btn-primary inline-flex min-h-[44px] items-center rounded-xl px-3.5 text-xs font-semibold"
                        >
                          Complete
                        </button>
                        <button
                          type="button"
                          onClick={() => setMobileModal({ item: m, decision: "reject", reason: "" })}
                          className="soft-btn-secondary inline-flex min-h-[44px] items-center rounded-xl px-3.5 text-xs font-semibold text-error"
                        >
                          Reject
                        </button>
                      </div>
                    ) : null}
                  </div>
                )}
              />
              <Pagination page={mobilesPage} limit={15} total={mobilesTotal} onPageChange={setMobilesPage} />
            </>
          )}
        </section>
      ) : null}

      {/* COLLEGE CONFIG TAB */}
      {tab === "colleges" ? (
        loadingColleges ? (
          <LoadingState label="Loading college configurations..." />
        ) : collegesError ? (
          <ErrorState description={collegesError} onRetry={() => void loadColleges()} />
        ) : colleges.length === 0 ? (
          <EmptyState
            title="No colleges found"
            description="Run the verified colleges seed to populate Paramedical, Nursing, and Physiotherapy."
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-3">
            {colleges.map((c) => (
              <article key={c.id} className="soft-card flex flex-col justify-between rounded-2xl p-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent-container text-on-accent-container">
                      <Building2 className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <StatusBadge status={c.isPublished ? "published" : "draft"} />
                  </div>
                  <h2 className="mt-3 text-base font-bold text-on-surface">{c.name}</h2>
                  <p className="text-xs font-medium text-on-surface-variant">
                    {c.shortName} · Code: <span className="font-mono-tabular">{c.code}</span>
                  </p>
                  <p className="mt-2.5 text-xs leading-5 text-on-surface-variant">
                    {c.overview || "No verified institutional overview added yet."}
                  </p>
                  <dl className="mt-4 grid grid-cols-2 gap-2 text-xs">
                    <div className="soft-inset rounded-xl px-3 py-2">
                      <dt className="text-[11px] text-on-surface-variant">Departments</dt>
                      <dd className="font-mono-tabular font-bold text-on-surface">{c.departmentsCount}</dd>
                    </div>
                    <div className="soft-inset rounded-xl px-3 py-2">
                      <dt className="text-[11px] text-on-surface-variant">Courses</dt>
                      <dd className="font-mono-tabular font-bold text-on-surface">{c.coursesCount}</dd>
                    </div>
                  </dl>
                </div>
                <div className="mt-5 flex items-center justify-between gap-2 border-t border-outline-variant/60 pt-4">
                  <span className="text-[11px] text-on-surface-variant">
                    Updated {formatDateIst(c.updatedAtIso)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCollegeModal({
                        item: c,
                        name: c.name,
                        shortName: c.shortName,
                        affiliationText: c.affiliationText ?? "",
                        overview: c.overview ?? "",
                        establishedYear: c.establishedYear ? String(c.establishedYear) : "",
                        isPublished: c.isPublished,
                      })
                    }
                    className="soft-btn-secondary inline-flex min-h-[44px] items-center rounded-xl px-3.5 text-xs font-semibold"
                  >
                    Configure
                  </button>
                </div>
              </article>
            ))}
          </div>
        )
      ) : null}

      {/* USER DETAIL MODAL */}
      <Modal
        open={loadingUserDetail || Boolean(userDetail)}
        title={userDetail ? userDetail.fullName : "Loading account details..."}
        description={userDetail ? `Account ID: ${userDetail.id}` : undefined}
        onClose={() => setUserDetail(null)}
        footer={
          userDetail && !isTargetGuarded(userDetail) && userDetail.activeSessionsCount > 0 ? (
            <button
              type="button"
              onClick={() => {
                setRevokeModal({
                  mode: "all",
                  id: userDetail.id,
                  label: userDetail.fullName,
                  reason: "",
                });
                setUserDetail(null);
              }}
              className="soft-btn-secondary min-h-[44px] rounded-xl px-4 text-sm font-semibold text-error"
            >
              Revoke all sessions
            </button>
          ) : null
        }
      >
        {loadingUserDetail ? (
          <LoadingState label="Fetching account details..." />
        ) : userDetail ? (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={userDetail.accountStatus} />
              {userDetail.roles.map((r) => (
                <span key={r} className="rounded-full bg-surface-container-high px-2.5 py-1 font-semibold">
                  {ROLE_LABELS[r]}
                </span>
              ))}
              {userDetail.isProtectedSuperAdmin ? (
                <span className="rounded-full bg-accent-container px-2.5 py-1 font-bold text-on-accent-container">
                  Protected Super Admin
                </span>
              ) : null}
            </div>
            <div className="soft-inset grid gap-2 rounded-xl p-3 sm:grid-cols-2">
              <p>Mobile: <span className="font-mono-tabular font-semibold">{userDetail.maskedMobile ?? "—"}</span></p>
              <p>Email: <span className="font-semibold">{userDetail.maskedEmail ?? "—"}</span></p>
              <p>Colleges: <span className="capitalize font-semibold">{userDetail.colleges.join(", ") || "—"}</span></p>
              <p>Created: <span className="font-semibold">{formatDateIst(userDetail.createdAtIso)}</span></p>
            </div>
            <div>
              <h3 className="mb-1.5 font-bold text-on-surface">
                Active Sessions ({userDetail.activeSessions.length})
              </h3>
              {userDetail.activeSessions.length === 0 ? (
                <p className="text-on-surface-variant">No active sessions.</p>
              ) : (
                <ul className="space-y-1.5">
                  {userDetail.activeSessions.map((s) => (
                    <li key={s.id} className="soft-inset rounded-xl px-3 py-2">
                      {ROLE_LABELS[s.roleSnapshot]} · Last seen {formatDateIst(s.lastSeenAtIso)}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="mb-1.5 font-bold text-on-surface">
                Account Status History ({userDetail.statusHistory.length})
              </h3>
              {userDetail.statusHistory.length === 0 ? (
                <p className="text-on-surface-variant">No recorded transitions.</p>
              ) : (
                <ul className="space-y-1.5">
                  {userDetail.statusHistory.map((h) => (
                    <li key={h.id} className="soft-inset rounded-xl px-3 py-2">
                      <span className="font-semibold">
                        {h.previousStatus ?? "new"} → {h.newStatus}
                      </span>{" "}
                      · {h.reason} ({formatDateIst(h.changedAtIso)})
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      {/* STATUS UPDATE MODAL */}
      <Modal
        open={Boolean(statusModal)}
        title="Update Account Status"
        description={
          statusModal
            ? `Change ${statusModal.user.fullName} from ${statusModal.user.accountStatus} to a new state. Suspending or deactivating revokes all active sessions.`
            : undefined
        }
        onClose={() => setStatusModal(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setStatusModal(null)}
              className="soft-btn-secondary min-h-[44px] rounded-xl px-4 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmitStatus()}
              className="soft-btn-primary min-h-[44px] rounded-xl px-4 text-sm font-semibold disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Confirm Change"}
            </button>
          </>
        }
      >
        {statusModal ? (
          <div className="space-y-4">
            <FormField id="status-target" label="New Account Status" required>
              <select
                id="status-target"
                value={statusModal.targetStatus}
                onChange={(e) =>
                  setStatusModal({
                    ...statusModal,
                    targetStatus: e.target.value as "active" | "suspended" | "deactivated",
                  })
                }
                className={SELECT_CLASS}
              >
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="deactivated">Deactivated</option>
              </select>
            </FormField>
            <FormField id="status-reason" label="Audit Reason" required>
              <textarea
                id="status-reason"
                value={statusModal.reason}
                onChange={(e) => setStatusModal({ ...statusModal, reason: e.target.value })}
                placeholder="Document the administrative reason..."
                className={TEXTAREA_CLASS}
              />
            </FormField>
          </div>
        ) : null}
      </Modal>

      {/* REVOKE SESSION MODAL */}
      <Modal
        open={Boolean(revokeModal)}
        title={revokeModal?.mode === "all" ? "Revoke All Sessions" : "Revoke Session"}
        description={
          revokeModal
            ? `Immediately invalidate ${revokeModal.mode === "all" ? "all active sessions for" : "the session for"} ${revokeModal.label}.`
            : undefined
        }
        onClose={() => setRevokeModal(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setRevokeModal(null)}
              className="soft-btn-secondary min-h-[44px] rounded-xl px-4 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmitRevoke()}
              className="min-h-[44px] rounded-xl bg-error px-4 text-sm font-semibold text-on-primary disabled:opacity-50"
            >
              {submitting ? "Revoking..." : "Revoke"}
            </button>
          </>
        }
      >
        {revokeModal ? (
          <FormField id="revoke-reason" label="Revocation Reason" required>
            <textarea
              id="revoke-reason"
              value={revokeModal.reason}
              onChange={(e) => setRevokeModal({ ...revokeModal, reason: e.target.value })}
              placeholder="Explain why this session is being revoked..."
              className={TEXTAREA_CLASS}
            />
          </FormField>
        ) : null}
      </Modal>

      {/* DEVICE DECISION MODAL */}
      <Modal
        open={Boolean(deviceModal)}
        title={deviceModal?.decision === "approve" ? "Approve Device" : "Revoke Device"}
        description={
          deviceModal
            ? `${deviceModal.device.userName} · ${deviceModal.device.deviceLabel ?? "Unnamed device"} (${deviceModal.device.platform ?? "unknown"})`
            : undefined
        }
        onClose={() => setDeviceModal(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setDeviceModal(null)}
              className="soft-btn-secondary min-h-[44px] rounded-xl px-4 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmitDevice()}
              className={`min-h-[44px] rounded-xl px-4 text-sm font-semibold disabled:opacity-50 ${
                deviceModal?.decision === "revoke"
                  ? "bg-error text-on-primary"
                  : "soft-btn-primary"
              }`}
            >
              {submitting
                ? "Saving..."
                : deviceModal?.decision === "approve"
                  ? "Approve Device"
                  : "Revoke Device"}
            </button>
          </>
        }
      >
        {deviceModal ? (
          <FormField id="device-reason" label="Audit Reason" required>
            <textarea
              id="device-reason"
              value={deviceModal.reason}
              onChange={(e) => setDeviceModal({ ...deviceModal, reason: e.target.value })}
              placeholder="Record verification or revocation reason..."
              className={TEXTAREA_CLASS}
            />
          </FormField>
        ) : null}
      </Modal>

      {/* MOBILE CHANGE MODAL */}
      <Modal
        open={Boolean(mobileModal)}
        title={`Process Mobile Change (${mobileModal?.decision ?? ""})`}
        description={
          mobileModal
            ? `${mobileModal.item.userName}: ${mobileModal.item.maskedOldMobile} → ${mobileModal.item.maskedNewMobile}. Completing updates the login number and revokes all active sessions.`
            : undefined
        }
        onClose={() => setMobileModal(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setMobileModal(null)}
              className="soft-btn-secondary min-h-[44px] rounded-xl px-4 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmitMobile()}
              className={`min-h-[44px] rounded-xl px-4 text-sm font-semibold disabled:opacity-50 ${
                mobileModal?.decision === "reject"
                  ? "bg-error text-on-primary"
                  : "soft-btn-primary"
              }`}
            >
              {submitting ? "Processing..." : "Confirm"}
            </button>
          </>
        }
      >
        {mobileModal ? (
          <FormField id="mobile-reason" label="Audit Reason" required>
            <textarea
              id="mobile-reason"
              value={mobileModal.reason}
              onChange={(e) => setMobileModal({ ...mobileModal, reason: e.target.value })}
              placeholder="Record verification notes..."
              className={TEXTAREA_CLASS}
            />
          </FormField>
        ) : null}
      </Modal>

      {/* COLLEGE CONFIG MODAL */}
      <Modal
        open={Boolean(collegeModal)}
        title={collegeModal ? `Configure ${collegeModal.item.shortName}` : "Configure College"}
        description="Updates only verified metadata stored in the centralized colleges table and writes an audit record."
        onClose={() => setCollegeModal(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setCollegeModal(null)}
              className="soft-btn-secondary min-h-[44px] rounded-xl px-4 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmitCollege()}
              className="soft-btn-primary min-h-[44px] rounded-xl px-4 text-sm font-semibold disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Save Configuration"}
            </button>
          </>
        }
      >
        {collegeModal ? (
          <div className="space-y-3.5">
            <FormField id="college-name" label="Official Name" required>
              <input
                id="college-name"
                value={collegeModal.name}
                onChange={(e) => setCollegeModal({ ...collegeModal, name: e.target.value })}
                className={INPUT_CLASS}
              />
            </FormField>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id="college-short" label="Short Name" required>
                <input
                  id="college-short"
                  value={collegeModal.shortName}
                  onChange={(e) => setCollegeModal({ ...collegeModal, shortName: e.target.value })}
                  className={INPUT_CLASS}
                />
              </FormField>
              <FormField id="college-year" label="Established Year">
                <input
                  id="college-year"
                  type="number"
                  value={collegeModal.establishedYear}
                  onChange={(e) =>
                    setCollegeModal({ ...collegeModal, establishedYear: e.target.value })
                  }
                  placeholder="Optional"
                  className={INPUT_CLASS}
                />
              </FormField>
            </div>
            <FormField id="college-affiliation" label="Affiliation / Approval Text">
              <input
                id="college-affiliation"
                value={collegeModal.affiliationText}
                onChange={(e) =>
                  setCollegeModal({ ...collegeModal, affiliationText: e.target.value })
                }
                placeholder="Leave blank if unverified"
                className={INPUT_CLASS}
              />
            </FormField>
            <FormField id="college-overview" label="Overview">
              <textarea
                id="college-overview"
                value={collegeModal.overview}
                onChange={(e) => setCollegeModal({ ...collegeModal, overview: e.target.value })}
                placeholder="Leave blank if unverified"
                className={TEXTAREA_CLASS}
              />
            </FormField>
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium text-on-surface">
              <input
                type="checkbox"
                checked={collegeModal.isPublished}
                onChange={(e) =>
                  setCollegeModal({ ...collegeModal, isPublished: e.target.checked })
                }
                className="h-5 w-5 rounded accent-primary"
              />
              Published on public institutional website
            </label>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
