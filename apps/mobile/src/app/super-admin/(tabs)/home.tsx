import type {
  AdminDashboardSummary,
  AttendantCollegeSlot,
  CollegeFeeOverview,
  StudentSummary,
} from "@ddr/contracts";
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
import { extractSuperAdminError, useSuperAdminApi } from "@/hooks/use-super-admin-api";
import {
  SUPER_ADMIN_COLLEGES,
  buildStudentCountCards,
  computeAttendantSlotCounts,
  formatCollectionPct,
  formatCount,
  parseSuperAdminCollegeFeeOverview,
  type SuperAdminCollegeFeeSummary,
} from "@/lib/super-admin-portal";
import { formatDisplayDateTime } from "@/lib/student-portal";

interface AttendanceOverviewLite {
  attendanceNotGivenCount: number;
  pendingCorrectionsCount: number;
  lockedSessionsCount: number;
  submittedSessionsCount: number;
}

export default function SuperAdminHomeScreen() {
  const { theme, soft, font } = useAppTheme();
  const {
    liveUser,
    verifiedAtIso,
    reverifyNow,
    runSuperAdminRequest,
  } = useSuperAdminApi();

  const seqRef = useRef(0);
  const mountedRef = useRef(false);

  const [dashboard, setDashboard] = useState<AdminDashboardSummary | null>(null);
  const [attendants, setAttendants] = useState<AttendantCollegeSlot[] | null>(null);
  const [studentSummary, setStudentSummary] = useState<StudentSummary | null>(null);
  const [attendance, setAttendance] = useState<AttendanceOverviewLite | null>(null);
  const [feeMap, setFeeMap] = useState<Partial<Record<string, SuperAdminCollegeFeeSummary | null>>>(
    {},
  );
  const [unreadCount, setUnreadCount] = useState<number | null>(null);

  const [warnings, setWarnings] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastLoadedIso, setLastLoadedIso] = useState<string | null>(null);

  const loadExecutiveDashboard = useCallback(
    async (isPull = false) => {
      const seq = ++seqRef.current;
      if (isPull) setRefreshing(true);
      else setLoading(true);

      const nextWarnings: string[] = [];
      let sawAuthFailure = false;

      const noteError = (label: string, reason: unknown) => {
        const info = extractSuperAdminError(reason, `Unable to load ${label}.`);
        if (info.isAuthError || info.isForbidden) sawAuthFailure = true;
        nextWarnings.push(`${label}: ${info.message}`);
      };

      try {
        const [dashRes, attRes, stuRes, attendanceRes, notifRes, ...feeResults] =
          await Promise.allSettled([
            runSuperAdminRequest((c) => c.getAdminDashboardSummary()),
            runSuperAdminRequest((c) => c.adminListAttendants()),
            runSuperAdminRequest((c) => c.adminStudentSummary()),
            runSuperAdminRequest((c) => c.getPrincipalAttendanceOverview()),
            runSuperAdminRequest((c) => c.listMyNotifications({ page: 1, limit: 1 })),
            ...SUPER_ADMIN_COLLEGES.map((col) =>
              runSuperAdminRequest((c) => c.getCollegeFeeOverview(col.slug)),
            ),
          ]);

        if (seq !== seqRef.current) return;

        if (dashRes.status === "fulfilled") {
          setDashboard(dashRes.value.data);
        } else {
          setDashboard(null);
          noteError("Dashboard summary", dashRes.reason);
        }

        if (attRes.status === "fulfilled") {
          setAttendants(attRes.value.data);
        } else {
          setAttendants(null);
          noteError("Attendant slots", attRes.reason);
        }

        if (stuRes.status === "fulfilled") {
          setStudentSummary(stuRes.value.data);
        } else {
          setStudentSummary(null);
          noteError("Student summary", stuRes.reason);
        }

        if (attendanceRes.status === "fulfilled") {
          setAttendance({
            attendanceNotGivenCount: attendanceRes.value.data.attendanceNotGivenCount,
            pendingCorrectionsCount: attendanceRes.value.data.pendingCorrectionsCount,
            lockedSessionsCount: attendanceRes.value.data.lockedSessionsCount,
            submittedSessionsCount: attendanceRes.value.data.submittedSessionsCount,
          });
        } else {
          setAttendance(null);
          noteError("Attendance overview", attendanceRes.reason);
        }

        if (notifRes.status === "fulfilled") {
          setUnreadCount(notifRes.value.data.unreadCount);
        } else {
          setUnreadCount(null);
        }

        const nextFeeMap: Partial<Record<string, SuperAdminCollegeFeeSummary | null>> = {};
        SUPER_ADMIN_COLLEGES.forEach((col, idx) => {
          const res = feeResults[idx];
          if (res && res.status === "fulfilled") {
            const payload = (res.value as { data: CollegeFeeOverview }).data;
            const parsed = parseSuperAdminCollegeFeeOverview(payload, col.slug);
            nextFeeMap[col.slug] = parsed;
            if (!parsed) {
              nextWarnings.push(`${col.shortLabel} fee overview returned unexpected values.`);
            }
          } else {
            nextFeeMap[col.slug] = null;
            if (res && res.status === "rejected") {
              noteError(`${col.shortLabel} fee overview`, res.reason);
            }
          }
        });
        setFeeMap(nextFeeMap);
        setWarnings(nextWarnings);
        setLastLoadedIso(new Date().toISOString());

        if (sawAuthFailure) {
          void reverifyNow();
        }
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [reverifyNow, runSuperAdminRequest],
  );

  useEffect(() => {
    void loadExecutiveDashboard(false);
  }, [loadExecutiveDashboard]);

  useFocusEffect(
    useCallback(() => {
      if (!mountedRef.current) {
        mountedRef.current = true;
        return;
      }
      void loadExecutiveDashboard(true);
    }, [loadExecutiveDashboard]),
  );

  const attendantCounts = computeAttendantSlotCounts(attendants);

  return (
    <ScreenContainer
      hasFloatingTabBar
      refreshing={refreshing}
      onRefresh={() => void loadExecutiveDashboard(true)}
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Super Admin Oversight"
          subtitle="DDR Group of Institutions · Read-only executive view"
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        <AppCard tone="pure" accentColor={theme.colors.primary} style={{ padding: 14, gap: 6 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
            }}
          >
            <Text style={{ color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
              {liveUser?.fullName ?? "Super Admin"}
            </Text>
            <StatusPill label="Live Verified" tone="success" compact />
          </View>
          <Text
            style={{
              color: theme.colors.onSurfaceVariant,
              fontSize: 11.5,
              lineHeight: 16,
              ...font("bodyRegular"),
            }}
          >
            Phase 2 oversight only (read-only) · Verified{" "}
            {verifiedAtIso ? formatDisplayDateTime(verifiedAtIso) : "live"}
            {lastLoadedIso ? ` · Refreshed ${formatDisplayDateTime(lastLoadedIso)}` : ""}
          </Text>
        </AppCard>

        {warnings.length > 0 ? (
          <View style={{ gap: 8 }}>
            <StatusBanner
              tone="warning"
              icon="sync-problem"
              text={`Some metrics could not be loaded (${warnings.length}). Unavailable values show "—" instead of zero.`}
            />
            <AppButton
              label="Retry Failed Metrics"
              variant="secondary"
              icon="refresh"
              onPress={() => void loadExecutiveDashboard(true)}
            />
          </View>
        ) : null}

        {loading && !dashboard && !attendants && !studentSummary ? (
          <LoadingSkeleton count={5} />
        ) : (
          <>
            <View style={{ gap: 10 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                Institution & People
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                <PrincipalStatCard
                  label="Colleges"
                  value={formatCount(dashboard?.institutions.total)}
                  sublabel="3 constituent colleges"
                  icon="school"
                  accentColor="#4C1D95"
                />
                {buildStudentCountCards(dashboard?.people.students, studentSummary).map((card) => (
                  <PrincipalStatCard
                    key={card.key}
                    label={card.label}
                    value={card.value}
                    sublabel={card.sublabel}
                    icon={card.key === "active_accounts" ? "groups" : "person-search"}
                    accentColor="#1D4ED8"
                  />
                ))}
                <PrincipalStatCard
                  label="Faculty Profiles"
                  value={formatCount(dashboard?.people.faculty)}
                  sublabel="Non-login academic profiles"
                  icon="badge"
                  accentColor="#6D28D9"
                />
                <PrincipalStatCard
                  label="Principals"
                  value={formatCount(dashboard?.people.principals)}
                  sublabel="Group leadership"
                  icon="admin-panel-settings"
                  accentColor="#0F766E"
                />
                <PrincipalStatCard
                  label="Accountants"
                  value={formatCount(dashboard?.people.accountants)}
                  sublabel="College fee desks"
                  icon="account-balance-wallet"
                  accentColor="#0F766E"
                />
                <PrincipalStatCard
                  label="Attendants"
                  value={attendantCounts ? formatCount(attendantCounts.activeAssigned) : "—"}
                  sublabel={
                    attendantCounts
                      ? `${attendantCounts.vacantSlots} vacant of ${attendantCounts.totalSlots} slot(s)`
                      : "Unavailable"
                  }
                  icon="fact-check"
                  accentColor="#7C3AED"
                />
              </View>
            </View>

            <View style={{ gap: 10 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                Academic & Import Counts
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                <PrincipalStatCard
                  label="Courses"
                  value={formatCount(dashboard?.academic.courses)}
                  sublabel="From dashboard summary"
                  icon="menu-book"
                  accentColor="#6D28D9"
                />
                <PrincipalStatCard
                  label="Academic Years"
                  value={formatCount(dashboard?.academic.academicYears)}
                  sublabel={
                    dashboard
                      ? `${formatCount(dashboard.academic.classes)} classes · ${formatCount(dashboard.academic.sections)} sections`
                      : "Unavailable"
                  }
                  icon="calendar-today"
                  accentColor="#1D4ED8"
                />
                <PrincipalStatCard
                  label="Subjects"
                  value={formatCount(dashboard?.academic.subjects)}
                  sublabel="Read-only count"
                  icon="subject"
                  accentColor="#0F766E"
                />
                <PrincipalStatCard
                  label="Bulk Imports"
                  value={formatCount(dashboard?.imports.total)}
                  sublabel={
                    dashboard
                      ? `${formatCount(dashboard.imports.completed)} done · ${formatCount(dashboard.imports.pending)} pending · ${formatCount(dashboard.imports.failed)} failed`
                      : "Unavailable"
                  }
                  icon="upload-file"
                  accentColor="#4C1D95"
                />
              </View>
            </View>

            <View style={{ gap: 10 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                Attendance Workflow Snapshot
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                <PrincipalStatCard
                  label="Submitted Sessions"
                  value={formatCount(attendance?.submittedSessionsCount)}
                  sublabel="All colleges"
                  icon="check-circle-outline"
                  accentColor="#0F766E"
                />
                <PrincipalStatCard
                  label="Locked Sessions"
                  value={formatCount(attendance?.lockedSessionsCount)}
                  sublabel="Read-only archive"
                  icon="lock-outline"
                  accentColor="#4C1D95"
                />
                <PrincipalStatCard
                  label="Not Given"
                  value={formatCount(attendance?.attendanceNotGivenCount)}
                  sublabel="Distinct from absent"
                  icon="schedule"
                  accentColor="#1D4ED8"
                />
                <PrincipalStatCard
                  label="Pending Corrections"
                  value={formatCount(attendance?.pendingCorrectionsCount)}
                  sublabel="Awaiting Principal decision"
                  icon="edit-note"
                  accentColor="#6D28D9"
                />
              </View>
            </View>

            <View style={{ gap: 10 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                Aggregate Fee Overview (Read-Only)
              </Text>
              <StatusBanner
                tone="info"
                icon="info-outline"
                text="Aggregate ledger totals only. Operational payment collection, Razorpay checkout, PDF receipts, and refunds are not yet implemented in the backend."
              />
              {SUPER_ADMIN_COLLEGES.map((col) => {
                const fee = feeMap[col.slug];
                return (
                  <AppCard
                    key={col.slug}
                    tone="pure"
                    accentColor={col.accentHex}
                    onPress={() => router.push(`/super-admin/college/${col.slug}` as never)}
                    accessibilityLabel={`Open ${col.fullName}`}
                    style={{ padding: 14, gap: 10 }}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                      }}
                    >
                      <CollegeBadge slug={col.slug} />
                      <StatusPill
                        label={
                          fee === undefined || fee === null
                            ? "Unavailable"
                            : fee.collectionPct === null
                              ? "No denominator"
                              : formatCollectionPct(fee.collectionPct)
                        }
                        tone={
                          fee?.hasDataAnomaly
                            ? "warning"
                            : fee && fee.collectionPct !== null
                              ? "success"
                              : "neutral"
                        }
                        compact
                      />
                    </View>
                    {fee ? (
                      <>
                        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                          <View style={{ flex: 1 }}>
                            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyRegular") }}>
                              Assigned (Net)
                            </Text>
                            <Text style={{ color: theme.colors.onSurface, fontSize: 13.5, ...font("bodyBold") }}>
                              {fee.assignedFormatted}
                            </Text>
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyRegular") }}>
                              Captured
                            </Text>
                            <Text style={{ color: theme.colors.onSurface, fontSize: 13.5, ...font("bodyBold") }}>
                              {fee.capturedFormatted}
                            </Text>
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyRegular") }}>
                              Uncollected
                            </Text>
                            <Text style={{ color: theme.colors.onSurface, fontSize: 13.5, ...font("bodyBold") }}>
                              {fee.uncollectedFormatted}
                            </Text>
                          </View>
                        </View>
                        <AttendanceProgressBar
                          label="Captured vs Assigned Net"
                          pct={fee.collectionPct}
                          color={col.accentHex}
                          meta={`${fee.assignmentCount} assignment(s) · ${fee.paymentCount} payment(s) · ${fee.receiptCount} receipt(s)`}
                        />
                        {fee.hasDataAnomaly ? (
                          <StatusBanner
                            tone="warning"
                            icon="error-outline"
                            text={
                              fee.hasNegativeValue
                                ? "Negative INR aggregate returned; percentage withheld."
                                : `Captured payments exceed assigned net by ${fee.overpaidFormatted}.`
                            }
                          />
                        ) : null}
                      </>
                    ) : (
                      <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
                        — Aggregate fee figures unavailable right now.
                      </Text>
                    )}
                  </AppCard>
                );
              })}
            </View>

            <View style={{ gap: 10 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                Recent Admin Activity
              </Text>
              <AppCard tone="pure" style={{ padding: 14, gap: 10 }}>
                {!dashboard ? (
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
                    Dashboard activity unavailable.
                  </Text>
                ) : dashboard.recentActivity.length === 0 ? (
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
                    No recent admin actions recorded yet.
                  </Text>
                ) : (
                  dashboard.recentActivity.slice(0, 5).map((item, idx) => (
                    <View
                      key={item.id}
                      style={{
                        gap: 2,
                        paddingBottom: idx === Math.min(4, dashboard.recentActivity.length - 1) ? 0 : 8,
                        borderBottomWidth:
                          idx === Math.min(4, dashboard.recentActivity.length - 1) ? 0 : 1,
                        borderBottomColor: soft.borderSubtle,
                      }}
                    >
                      <Text style={{ color: theme.colors.onSurface, fontSize: 13, ...font("bodySemiBold") }}>
                        {item.actionType}
                      </Text>
                      <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                        {formatDisplayDateTime(item.performedAtIso)}
                      </Text>
                    </View>
                  ))
                )}
                <AppButton
                  label="Open Audit History"
                  variant="secondary"
                  icon="history"
                  onPress={() => router.push("/super-admin/audit" as never)}
                />
              </AppCard>
            </View>

            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <AppButton
                  label={unreadCount !== null ? `Alerts (${unreadCount})` : "Alerts"}
                  variant="secondary"
                  icon="notifications-none"
                  onPress={() => router.push("/super-admin/notifications" as never)}
                />
              </View>
              <View style={{ flex: 1 }}>
                <AppButton
                  label="System Health"
                  variant="secondary"
                  icon="dns"
                  onPress={() => router.push("/super-admin/system" as never)}
                />
              </View>
            </View>
          </>
        )}
      </FadeInView>
    </ScreenContainer>
  );
}
