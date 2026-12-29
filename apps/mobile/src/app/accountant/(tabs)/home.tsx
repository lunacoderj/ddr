import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { FadeInView } from "@/components/fade-in-view";
import { AttendanceProgressBar } from "@/components/principal/attendance-progress-bar";
import { PrincipalStatCard } from "@/components/principal/stat-card";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";
import { extractAccountantError, useAccountantApi } from "@/hooks/use-accountant-api";
import {
  getAccountantCollegeMeta,
  parseAccountantCollegeOverview,
  type AccountantCollegeOverviewSummary,
} from "@/lib/accountant-portal";
import { formatDisplayDateTime } from "@/lib/student-portal";

export default function AccountantHomeScreen() {
  const { theme, soft, font } = useAppTheme();
  const {
    liveUser,
    assignedCollege,
    verifiedAtIso,
    reverifyNow,
    runAccountantRequest,
  } = useAccountantApi();

  const seqRef = useRef(0);
  const mountedRef = useRef(false);

  const [summary, setSummary] = useState<AccountantCollegeOverviewSummary | null>(null);
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastLoadedIso, setLastLoadedIso] = useState<string | null>(null);

  const colMeta = assignedCollege ? getAccountantCollegeMeta(assignedCollege) : null;

  const loadDashboard = useCallback(
    async (isPull = false) => {
      if (!assignedCollege) {
        setSummary(null);
        setLoading(false);
        setRefreshing(false);
        return;
      }
      const seq = ++seqRef.current;
      if (isPull) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const [feeRes, notifRes] = await Promise.allSettled([
          runAccountantRequest((c) => c.getCollegeFeeOverview(assignedCollege)),
          runAccountantRequest((c) => c.listMyNotifications({ page: 1, limit: 1 })),
        ]);
        if (seq !== seqRef.current) return;

        if (feeRes.status === "fulfilled") {
          const parsed = parseAccountantCollegeOverview(feeRes.value.data, assignedCollege);
          if (!parsed) {
            setSummary(null);
            setError(
              "The fee overview response could not be validated for your assigned college. No placeholder figures are shown.",
            );
          } else {
            setSummary(parsed);
            setLastLoadedIso(new Date().toISOString());
          }
        } else {
          setSummary(null);
          const info = extractAccountantError(
            feeRes.reason,
            "Unable to load college fee overview.",
          );
          setError(info.message);
          if (info.isForbidden || info.isAuthError) {
            void reverifyNow();
          }
        }

        if (notifRes.status === "fulfilled") {
          setUnreadCount(notifRes.value.data.unreadCount);
        }
      } catch (err) {
        if (seq !== seqRef.current) return;
        setSummary(null);
        setError(extractAccountantError(err, "Unable to load dashboard.").message);
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [assignedCollege, reverifyNow, runAccountantRequest],
  );

  useEffect(() => {
    void loadDashboard(false);
  }, [loadDashboard]);

  useFocusEffect(
    useCallback(() => {
      if (!mountedRef.current) {
        mountedRef.current = true;
        return;
      }
      void loadDashboard(true);
    }, [loadDashboard]),
  );

  const missingData = !summary;
  const accent = colMeta?.accentHex ?? theme.colors.primary;

  return (
    <ScreenContainer
      hasFloatingTabBar
      refreshing={refreshing}
      onRefresh={() => void loadDashboard(true)}
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Welcome, Accountant"
          subtitle={colMeta ? colMeta.fullName : "Assigned college fee desk"}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        {colMeta ? (
          <AppCard tone="pure" accentColor={accent} style={{ padding: 14, gap: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <CollegeBadge slug={colMeta.slug} />
              <StatusPill label="Workstation Verified" tone="success" compact />
            </View>
            <Text style={{ color: theme.colors.onSurface, fontSize: 13.5, ...font("bodySemiBold") }}>
              {liveUser?.fullName ?? "Accountant"}
            </Text>
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
              College-scoped view only · Verified{" "}
              {verifiedAtIso ? formatDisplayDateTime(verifiedAtIso) : "live"}
              {lastLoadedIso ? ` · Updated ${formatDisplayDateTime(lastLoadedIso)}` : ""}
            </Text>
          </AppCard>
        ) : null}

        {error ? (
          <View style={{ gap: 8 }}>
            <StatusBanner tone="warning" icon="sync-problem" text={error} />
            <AppButton
              label="Retry"
              variant="secondary"
              icon="refresh"
              onPress={() => void loadDashboard(true)}
            />
          </View>
        ) : null}

        {summary?.hasDataAnomaly ? (
          <StatusBanner
            tone="warning"
            icon="error-outline"
            text={
              summary.hasNegativeValue
                ? "Backend returned a negative INR aggregate. Collection percentage is withheld pending ledger review."
                : `Captured payments exceed assigned net fees by ${summary.overpaidFormatted}. Verify refunds or pending adjustments.`
            }
          />
        ) : null}

        {loading && !summary && !error ? (
          <LoadingSkeleton count={4} />
        ) : (
          <>
            <View style={{ gap: 10 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                College Fee Aggregates
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                <PrincipalStatCard
                  label="Total Assigned (Net)"
                  value={missingData ? "—" : summary.totalAssignedFormatted}
                  sublabel={
                    missingData
                      ? "Data unavailable"
                      : `${summary.assignmentCount} fee assignment(s)`
                  }
                  icon="assignment"
                  accentColor={accent}
                />
                <PrincipalStatCard
                  label="Captured Payments"
                  value={missingData ? "—" : summary.totalCapturedFormatted}
                  sublabel={
                    missingData
                      ? "Data unavailable"
                      : `${summary.paymentCount} captured payment(s)`
                  }
                  icon="payments"
                  accentColor="#0F766E"
                />
                <PrincipalStatCard
                  label="Uncollected Balance"
                  value={missingData ? "—" : summary.uncollectedFormatted}
                  sublabel={
                    missingData
                      ? "Data unavailable"
                      : summary.overpaidPaise > 0n
                        ? `Overpaid by ${summary.overpaidFormatted}`
                        : "Assigned minus captured"
                  }
                  icon="account-balance-wallet"
                  accentColor="#6D28D9"
                />
                <PrincipalStatCard
                  label="Receipts Issued"
                  value={missingData ? "—" : String(summary.receiptCount)}
                  sublabel={
                    missingData
                      ? "Data unavailable"
                      : "Aggregate count (list/PDF unavailable)"
                  }
                  icon="receipt-long"
                  accentColor="#1D4ED8"
                />
              </View>

              <AppCard tone="pure" style={{ padding: 14, gap: 8 }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <Text style={{ color: theme.colors.onSurface, fontSize: 13.5, ...font("bodyBold") }}>
                    Collection Progress
                  </Text>
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodySemiBold") }}>
                    {missingData || summary.collectionPct === null
                      ? "Unavailable"
                      : `${summary.collectionPct.toFixed(2)}%`}
                  </Text>
                </View>
                <AttendanceProgressBar
                  label="Captured vs Assigned Net"
                  pct={missingData ? null : summary.collectionPct}
                  color={accent}
                  meta={
                    missingData
                      ? "Fee overview unavailable — pull down to retry."
                      : summary.collectionPct === null
                        ? summary.hasNegativeValue
                          ? "Percentage withheld due to negative backend value."
                          : "No assigned net fees yet (zero denominator)."
                        : "Exact integer-paise calculation from GET /api/v1/fees/college/:slug/overview."
                  }
                />
              </AppCard>
            </View>

            <View style={{ gap: 10 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                Quick Actions
              </Text>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <AppButton
                    label={
                      unreadCount !== null && unreadCount > 0
                        ? `Alerts (${unreadCount})`
                        : "Alerts"
                    }
                    variant="secondary"
                    icon="notifications"
                    onPress={() => router.push("/accountant/notifications" as never)}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <AppButton
                    label="Device Security"
                    variant="secondary"
                    icon="verified-user"
                    onPress={() => router.push("/accountant/security" as never)}
                  />
                </View>
              </View>
            </View>

            <AppCard tone="pure" style={{ padding: 16, gap: 8 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 14.5, ...font("displayBold") }}>
                Metrics Not Available Yet
              </Text>
              <Text
                style={{
                  color: theme.colors.onSurfaceVariant,
                  fontSize: 12.5,
                  lineHeight: 18,
                  ...font("bodyRegular"),
                }}
              >
                Today&apos;s collection, overdue amount, pending payment counts, daily/monthly
                trends, and recent transaction lists are not returned by the current backend API.
                They are omitted rather than shown as ₹0.00.
              </Text>
              <View
                style={{
                  height: 1,
                  backgroundColor: soft.borderSubtle,
                  marginVertical: 2,
                }}
              />
              <Text
                style={{
                  color: theme.colors.onSurfaceVariant,
                  fontSize: 12,
                  lineHeight: 17,
                  ...font("bodyRegular"),
                }}
              >
                Fee rules (/api/v1/admin/fees/*) remain restricted until backend workstation
                verification is enforced.
              </Text>
            </AppCard>
          </>
        )}
      </FadeInView>
    </ScreenContainer>
  );
}
