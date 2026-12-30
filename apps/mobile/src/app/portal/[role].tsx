import { ApiClientError, createApiClient } from "@ddr/api-client";
import {
  ATTENDANCE_MODE_LABELS,
  ATTENDANCE_SESSION_SLOT_LABELS,
  ATTENDANCE_SESSION_STATUS_LABELS,
  COLLEGE_LABELS,
  ROLE_LABELS,
  type NotificationItem,
  type UserRole,
} from "@ddr/contracts";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftIconWell, SoftThemeToggle } from "@/components/soft-surface";
import { StatusBanner } from "@/components/status-states";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useAuth } from "@/hooks/use-auth";
import { mobileConfig } from "@/lib/config";

const SLUG_TO_ROLE: Record<string, UserRole> = {
  "super-admin": "super_admin",
  principal: "principal",
  accountant: "accountant",
  attendant: "attendant",
  student: "student",
};

/**
 * Minimal Phase 5 protected mobile portal route shell.
 * Uses automatic secure session restoration and single-flight token refresh retries.
 * Full role-specific dashboards open in later phases.
 */
export default function MobilePortalShellScreen() {
  const { role } = useLocalSearchParams<{ role: string }>();
  const { theme, font } = useAppTheme();
  const {
    user,
    sessionStatus,
    sessionError,
    isRestoring,
    isRefreshing,
    executeWithAuthRetry,
    logout,
  } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [studentDaily, setStudentDaily] = useState<
    Array<{
      sessionId: string;
      sessionDate: string;
      sessionSlot: string | null;
      sessionStatus: string;
      studentStatus: string | null;
      notice: string | null;
    }>
  >([]);
  const [attendantSummary, setAttendantSummary] = useState<{
    collegeName: string;
    modeLabel: string;
    date: string;
    sectionCount: number;
  } | null>(null);
  const [principalSummary, setPrincipalSummary] = useState<{
    notGiven: number;
    pendingCorrections: number;
    locked: number;
  } | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const expectedRole = SLUG_TO_ROLE[role ?? ""];

  useEffect(() => {
    if (sessionStatus === "expired") {
      router.replace("/login-info");
      return;
    }
    if (
      !isRestoring &&
      expectedRole === "student" &&
      user &&
      user.roles.includes("student")
    ) {
      router.replace("/student/home" as never);
      return;
    }
    if (
      !isRestoring &&
      expectedRole === "attendant" &&
      user &&
      user.roles.includes("attendant") &&
      user.attendant
    ) {
      router.replace("/attendant/home" as never);
      return;
    }
    if (
      !isRestoring &&
      expectedRole === "principal" &&
      user &&
      user.accountStatus === "active" &&
      user.roles.includes("principal")
    ) {
      router.replace("/principal/home" as never);
      return;
    }
    if (
      !isRestoring &&
      expectedRole === "accountant" &&
      user &&
      user.accountStatus === "active" &&
      user.roles.includes("accountant")
    ) {
      router.replace("/accountant/home" as never);
      return;
    }
    if (
      !isRestoring &&
      expectedRole === "super_admin" &&
      user &&
      user.accountStatus === "active" &&
      user.roles.includes("super_admin")
    ) {
      router.replace("/super-admin/home" as never);
    }
  }, [sessionStatus, isRestoring, expectedRole, user]);

  const loadRoleData = useCallback(async () => {
    const baseUrl = mobileConfig.apiBaseUrl;
    if (!user || !baseUrl || !expectedRole || !user.roles.includes(expectedRole)) return;
    setSyncError(null);
    setSyncing(true);
    try {
      await executeWithAuthRetry(async (accessToken) => {
        const scopedClient = createApiClient({
          baseUrl,
          timeoutMs: mobileConfig.apiTimeoutMs,
          getAuthToken: () => accessToken,
        });

        const notifRes = await scopedClient.listMyNotifications({ limit: 10 });
        setNotifications(notifRes.data.items);

        if (expectedRole === "student") {
          const res = await scopedClient.getStudentDailyAttendance();
          setStudentDaily(res.data.slice(0, 10));
        } else if (expectedRole === "attendant") {
          const res = await scopedClient.getAttendantDashboard();
          setAttendantSummary({
            collegeName: res.data.college.name,
            modeLabel: ATTENDANCE_MODE_LABELS[res.data.rule.mode],
            date: res.data.date,
            sectionCount: res.data.sections.length,
          });
        } else if (expectedRole === "principal") {
          const res = await scopedClient.getPrincipalAttendanceOverview();
          setPrincipalSummary({
            notGiven: res.data.attendanceNotGivenCount,
            pendingCorrections: res.data.pendingCorrectionsCount,
            locked: res.data.lockedSessionsCount,
          });
        }
      });
    } catch (err) {
      if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
        setSyncError(err.message);
        return;
      }
      setSyncError(
        err instanceof Error ? err.message : "Unable to sync live attendance data.",
      );
    } finally {
      setSyncing(false);
    }
  }, [user, expectedRole, executeWithAuthRetry]);

  useEffect(() => {
    void loadRoleData();
  }, [loadRoleData]);

  if (isRestoring) {
    return (
      <ScreenContainer
        gap={16}
        fixedHeader={
          <CurvedHero
            title="Restoring Session"
            subtitle="Verifying your secure session on this device."
            showBack
            onBack={() => router.replace("/(public)/home")}
            trailing={<SoftThemeToggle onHero />}
          />
        }
      >
        <AppCard tone="pure" style={{ padding: 24, alignItems: "center", gap: 12 }}>
          <ActivityIndicator size="small" color={theme.colors.primary} />
          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13.5, ...font("bodyMedium") }}>
            Checking encrypted credentials…
          </Text>
        </AppCard>
      </ScreenContainer>
    );
  }

  if (!user) {
    return (
      <ScreenContainer
        gap={16}
        fixedHeader={
          <CurvedHero
            title="Sign In Required"
            subtitle="Please authenticate to access your institutional portal."
            showBack
            onBack={() => router.replace("/login-info")}
            trailing={<SoftThemeToggle onHero />}
          />
        }
      >
        <AppCard tone="pure" style={{ padding: 20, gap: 12 }}>
          {sessionError ? (
            <StatusBanner tone="warning" icon="history" text={sessionError} />
          ) : (
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 14, ...font("bodyRegular") }}>
              No active session found.
            </Text>
          )}
          <AppButton label="Login to Your Account" onPress={() => router.replace("/login-info")} />
          <AppButton
            label="Explore as Public"
            variant="secondary"
            onPress={() => router.replace("/(public)/home")}
          />
        </AppCard>
      </ScreenContainer>
    );
  }

  if (!expectedRole || !user.roles.includes(expectedRole)) {
    return (
      <ScreenContainer
        gap={16}
        fixedHeader={
          <CurvedHero
            title="Access Restricted"
            subtitle="Your account role cannot open this portal."
            showBack
            onBack={() => router.replace("/(public)/home")}
            trailing={<SoftThemeToggle onHero />}
          />
        }
      >
        <AppCard tone="pure" style={{ padding: 20, gap: 12 }}>
          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 14, ...font("bodyRegular") }}>
            Active role: {ROLE_LABELS[user.primaryRole]}
          </Text>
          <AppButton
            label="Open My Portal"
            onPress={() => router.replace(user.portalPath as never)}
          />
          <AppButton
            label="Explore as Public"
            variant="secondary"
            onPress={() => router.replace("/(public)/home")}
          />
        </AppCard>
      </ScreenContainer>
    );
  }

  const warningText = syncError
    ? `Live backend sync unavailable: ${syncError}. Check Wi-Fi/firewall or API availability and tap Refresh Live Status.`
    : sessionError;

  return (
    <ScreenContainer
      gap={16}
      fixedHeader={
        <CurvedHero
          title={ROLE_LABELS[expectedRole]}
          subtitle={`Welcome, ${user.fullName}`}
          showBack
          onBack={() => router.replace("/(public)/home")}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      {warningText ? (
        <StatusBanner tone="warning" icon="wifi-off" text={warningText} />
      ) : null}
      <AppCard tone="pure" style={{ padding: 20, gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <SoftIconWell icon="verified-user" tone="teal" size={46} radius={16} filled />
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.colors.onSurface, fontSize: 17, ...font("displayBold") }}>
              {isRefreshing ? "Refreshing Session…" : "Session Active"}
            </Text>
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
              Role: {ROLE_LABELS[user.primaryRole]} · Status: {user.accountStatus}
            </Text>
          </View>
        </View>
        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13.5, lineHeight: 20, ...font("bodyRegular") }}>
          Colleges:{" "}
          {user.collegeSlugs.length > 0
            ? user.collegeSlugs.map((s) => COLLEGE_LABELS[s]).join(", ")
            : expectedRole === "principal"
              ? "All 3 Colleges"
              : "Platform-wide / Pending assignment"}
        </Text>
      </AppCard>

      {expectedRole === "student" ? (
        <AppCard tone="pure" style={{ padding: 18, gap: 10 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 15.5, ...font("displayBold") }}>
            Morning &amp; Afternoon Attendance
          </Text>
          {studentDaily.length === 0 ? (
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
              No daily attendance sessions recorded yet.
            </Text>
          ) : (
            studentDaily.map((s) => (
              <View key={s.sessionId} style={{ paddingVertical: 6, borderBottomWidth: 0.5, borderBottomColor: theme.colors.outlineVariant }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 13, ...font("bodyBold") }}>
                  {s.sessionDate} ·{" "}
                  {s.sessionSlot ? ATTENDANCE_SESSION_SLOT_LABELS[s.sessionSlot as "morning" | "afternoon"] : "Session"}
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                  {s.sessionStatus === "attendance_not_given"
                    ? ATTENDANCE_SESSION_STATUS_LABELS.attendance_not_given + " (Not Absent)"
                    : `Status: ${s.studentStatus ?? "Pending"}`}
                </Text>
              </View>
            ))
          )}
        </AppCard>
      ) : null}

      {expectedRole === "attendant" && attendantSummary ? (
        <AppCard tone="pure" style={{ padding: 18, gap: 6 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 15.5, ...font("displayBold") }}>
            Attendant Attendance Desk
          </Text>
          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13, ...font("bodyRegular") }}>
            College: {attendantSummary.collegeName}
          </Text>
          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13, ...font("bodyRegular") }}>
            Active Rule: {attendantSummary.modeLabel}
          </Text>
          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
            Date: {attendantSummary.date} · {attendantSummary.sectionCount} section(s) assigned
          </Text>
        </AppCard>
      ) : null}

      {expectedRole === "principal" && principalSummary ? (
        <AppCard tone="pure" style={{ padding: 18, gap: 6 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 15.5, ...font("displayBold") }}>
            Principal Attendance Overview
          </Text>
          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13, ...font("bodyRegular") }}>
            Attendance Not Given: {principalSummary.notGiven}
          </Text>
          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13, ...font("bodyRegular") }}>
            Pending Correction Approvals: {principalSummary.pendingCorrections}
          </Text>
          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13, ...font("bodyRegular") }}>
            Locked Sessions: {principalSummary.locked}
          </Text>
        </AppCard>
      ) : null}

      {notifications.length > 0 ? (
        <AppCard tone="pure" style={{ padding: 18, gap: 8 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
            Recent Notifications ({notifications.filter((n) => !n.isRead).length} unread)
          </Text>
          {notifications.slice(0, 5).map((n) => (
            <View key={n.id} style={{ paddingVertical: 4 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 13, ...font("bodyBold") }}>
                {n.title}
              </Text>
              <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                {n.body}
              </Text>
            </View>
          ))}
        </AppCard>
      ) : null}

      <View style={{ gap: 10 }}>
        <AppButton
          label={syncing ? "Refreshing…" : "Refresh Live Status"}
          variant="secondary"
          icon="refresh"
          loading={syncing}
          disabled={syncing || signingOut}
          onPress={() => void loadRoleData()}
        />
        <AppButton
          label="Explore Public Campus"
          variant="secondary"
          onPress={() => router.replace("/(public)/home")}
          disabled={signingOut}
        />
        <AppButton
          label={signingOut ? "Signing Out…" : "Sign Out"}
          loading={signingOut}
          disabled={signingOut}
          onPress={() => {
            setSigningOut(true);
            void logout().finally(() => {
              setSigningOut(false);
              router.replace("/login-info");
            });
          }}
        />
      </View>
    </ScreenContainer>
  );
}
