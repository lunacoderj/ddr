import type {
  AdministrationOverview,
  AuditOverviewStats,
  V1HealthData,
} from "@ddr/contracts";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { FadeInView } from "@/components/fade-in-view";
import { PrincipalStatCard } from "@/components/principal/stat-card";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";
import { extractSuperAdminError, useSuperAdminApi } from "@/hooks/use-super-admin-api";
import { buildHealthPostureRows, formatCount } from "@/lib/super-admin-portal";
import { formatDisplayDateTime } from "@/lib/student-portal";

export default function SuperAdminSystemScreen() {
  const { theme, soft, font } = useAppTheme();
  const { runPublicHealthRequest, runSuperAdminRequest, reverifyNow } = useSuperAdminApi();

  const seqRef = useRef(0);
  const mountedRef = useRef(false);

  const [health, setHealth] = useState<V1HealthData | null>(null);
  const [adminOverview, setAdminOverview] = useState<AdministrationOverview | null>(null);
  const [auditOverview, setAuditOverview] = useState<AuditOverviewStats | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadSystem = useCallback(
    async (isPull = false) => {
      const seq = ++seqRef.current;
      if (isPull) setRefreshing(true);
      else setLoading(true);
      const nextWarnings: string[] = [];
      let sawAuthFailure = false;

      const trackErr = (label: string, reason: unknown) => {
        const info = extractSuperAdminError(reason, `Unable to load ${label}.`);
        if (info.isAuthError || info.isForbidden) sawAuthFailure = true;
        nextWarnings.push(`${label}: ${info.message}`);
      };

      try {
        const [hRes, adminRes, auditRes] = await Promise.allSettled([
          runPublicHealthRequest(),
          runSuperAdminRequest((c) => c.adminGetAdministrationOverview()),
          runSuperAdminRequest((c) => c.adminGetAuditOverview()),
        ]);
        if (seq !== seqRef.current) return;

        if (hRes.status === "fulfilled") {
          setHealth(hRes.value.data);
        } else {
          setHealth(null);
          trackErr("API health", hRes.reason);
        }

        if (adminRes.status === "fulfilled") {
          setAdminOverview(adminRes.value.data);
        } else {
          setAdminOverview(null);
          trackErr("Administration overview", adminRes.reason);
        }

        if (auditRes.status === "fulfilled") {
          setAuditOverview(auditRes.value.data);
        } else {
          setAuditOverview(null);
          trackErr("Audit overview", auditRes.reason);
        }

        setWarnings(nextWarnings);
        if (sawAuthFailure) void reverifyNow();
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [reverifyNow, runPublicHealthRequest, runSuperAdminRequest],
  );

  useEffect(() => {
    void loadSystem(false);
  }, [loadSystem]);

  useFocusEffect(
    useCallback(() => {
      if (!mountedRef.current) {
        mountedRef.current = true;
        return;
      }
      void loadSystem(true);
    }, [loadSystem]),
  );

  const postureRows = buildHealthPostureRows(health, adminOverview);

  return (
    <ScreenContainer
      hasFloatingTabBar
      refreshing={refreshing}
      onRefresh={() => void loadSystem(true)}
      gap={16}
      fixedHeader={
        <CurvedHero
          title="System Posture"
          subtitle="Live health, adapter modes & deferred config gaps."
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 14 }}>
        <StatusBanner
          tone="info"
          icon="dns"
          text="Adapter diagnostics come strictly from /api/v1/health and /api/v1/admin/administration/overview. Raw /api/v1/meta/adapters is intentionally not called (dev-only/restricted in production). No secrets or env vars are displayed."
        />

        {warnings.length > 0 ? (
          <View style={{ gap: 8 }}>
            <StatusBanner
              tone="warning"
              icon="sync-problem"
              text={`Some diagnostics could not be loaded (${warnings.length}). Unavailable values are shown honestly.`}
            />
            <AppButton
              label="Retry"
              variant="secondary"
              icon="refresh"
              onPress={() => void loadSystem(true)}
            />
          </View>
        ) : null}

        {loading && !health && !adminOverview ? (
          <LoadingSkeleton count={4} />
        ) : (
          <>
            <AppCard tone="pure" style={{ padding: 16, gap: 6 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                Runtime & Adapter Posture
              </Text>
              {health?.timestamp ? (
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                  Health timestamp: {formatDisplayDateTime(health.timestamp)}
                </Text>
              ) : null}
              <View style={{ marginTop: 4 }}>
                {postureRows.map((row, idx) => (
                  <View
                    key={row.label}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                      paddingVertical: 8,
                      borderBottomWidth: idx === postureRows.length - 1 ? 0 : 1,
                      borderBottomColor: soft.borderSubtle,
                    }}
                  >
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
                      {row.label}
                    </Text>
                    {row.tone ? (
                      <StatusPill label={row.value} tone={row.tone} compact />
                    ) : (
                      <Text
                        selectable
                        style={{
                          color: theme.colors.onSurface,
                          fontSize: 12.5,
                          textAlign: "right",
                          flexShrink: 1,
                          ...font("bodySemiBold"),
                        }}
                      >
                        {row.value}
                      </Text>
                    )}
                  </View>
                ))}
              </View>
            </AppCard>

            <View style={{ gap: 10 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                Security & Account Counts
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                <PrincipalStatCard
                  label="Active Sessions"
                  value={formatCount(adminOverview?.security.activeSessions)}
                  sublabel={
                    adminOverview
                      ? `${formatCount(adminOverview.users.active)} active users`
                      : "Unavailable"
                  }
                  icon="verified-user"
                  accentColor="#0F766E"
                />
                <PrincipalStatCard
                  label="Workstations"
                  value={formatCount(adminOverview?.security.activeWorkstations)}
                  sublabel={
                    adminOverview
                      ? `${formatCount(adminOverview.security.pendingWorkstations)} pending`
                      : "Unavailable"
                  }
                  icon="laptop-mac"
                  accentColor="#1D4ED8"
                />
                <PrincipalStatCard
                  label="Mobile Changes"
                  value={formatCount(adminOverview?.security.pendingMobileChanges)}
                  sublabel="Pending review"
                  icon="phone-android"
                  accentColor="#6D28D9"
                />
                <PrincipalStatCard
                  label="Audit Failures (7d)"
                  value={formatCount(auditOverview?.failureEventsLast7d)}
                  sublabel={
                    auditOverview
                      ? `${formatCount(auditOverview.totalEvents)} total events`
                      : "Unavailable"
                  }
                  icon="error-outline"
                  accentColor="#B91C1C"
                />
              </View>
            </View>

            {adminOverview ? (
              <AppCard tone="pure" style={{ padding: 16, gap: 6 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                  Five-Role Account Breakdown
                </Text>
                {(
                  [
                    ["Super Admin", adminOverview.roles.super_admin],
                    ["Principal", adminOverview.roles.principal],
                    ["Accountant", adminOverview.roles.accountant],
                    ["Attendant", adminOverview.roles.attendant],
                    ["Student", adminOverview.roles.student],
                  ] as const
                ).map(([label, count], idx, arr) => (
                  <View
                    key={label}
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      paddingVertical: 7,
                      borderBottomWidth: idx === arr.length - 1 ? 0 : 1,
                      borderBottomColor: soft.borderSubtle,
                    }}
                  >
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
                      {label}
                    </Text>
                    <Text style={{ color: theme.colors.onSurface, fontSize: 13, ...font("bodyBold") }}>
                      {formatCount(count)}
                    </Text>
                  </View>
                ))}
              </AppCard>
            ) : null}

            <View style={{ gap: 10 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                Deferred Configuration Gaps
              </Text>
              <AppCard tone="pure" style={{ padding: 14, gap: 10 }}>
                {!adminOverview ? (
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
                    Deferred configuration list unavailable.
                  </Text>
                ) : adminOverview.deferredConfigGaps.length === 0 ? (
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
                    No deferred configuration gaps reported.
                  </Text>
                ) : (
                  adminOverview.deferredConfigGaps.map((gap, idx) => (
                    <View
                      key={gap.key}
                      style={{
                        gap: 3,
                        paddingBottom: idx === adminOverview.deferredConfigGaps.length - 1 ? 0 : 10,
                        borderBottomWidth:
                          idx === adminOverview.deferredConfigGaps.length - 1 ? 0 : 1,
                        borderBottomColor: soft.borderSubtle,
                      }}
                    >
                      <Text style={{ color: theme.colors.onSurface, fontSize: 13, ...font("bodyBold") }}>
                        {gap.title}
                      </Text>
                      <Text
                        style={{
                          color: theme.colors.onSurfaceVariant,
                          fontSize: 11.5,
                          lineHeight: 16,
                          ...font("bodyRegular"),
                        }}
                      >
                        {gap.reason}
                      </Text>
                    </View>
                  ))
                )}
              </AppCard>
            </View>
          </>
        )}
      </FadeInView>
    </ScreenContainer>
  );
}
