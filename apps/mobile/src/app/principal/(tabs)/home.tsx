import type {
  AttendanceCorrectionRequestItem,
  AttendanceSessionDetail,
  AuditEventSummary,
  CollegeAttendanceRule,
  CollegeFeeOverview,
  PrincipalAttendanceSummary,
} from "@ddr/contracts";
import { MaterialIcons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { FadeInView } from "@/components/fade-in-view";
import { InfoRow } from "@/components/info-row";
import { AttendanceProgressBar } from "@/components/principal/attendance-progress-bar";
import { CollegeSelector } from "@/components/principal/college-selector";
import { PrincipalStatCard } from "@/components/principal/stat-card";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftIconWell, SoftThemeToggle } from "@/components/soft-surface";
import { LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";
import { extractPrincipalError, usePrincipalApi } from "@/hooks/use-principal-api";
import { getCurrentIstDate } from "@/lib/attendant-portal";
import {
  combineFinanceTotals,
  computeCollegeFinanceTotals,
  computePrincipalAttendanceRollup,
  computeWeightedSummaryAttendancePct,
  PRINCIPAL_COLLEGES,
  type PrincipalCollegeFilter,
} from "@/lib/principal-portal";
import { formatDisplayDate, formatDisplayDateTime } from "@/lib/student-portal";

interface DashboardSnapshot {
  date: string;
  rules: CollegeAttendanceRule[];
  sessions: AttendanceSessionDetail[];
  pendingCorrections: AttendanceCorrectionRequestItem[];
  summary: PrincipalAttendanceSummary | null;
  feeOverviews: CollegeFeeOverview[];
  recentAudit: AuditEventSummary[];
  unreadNotifications: number;
  partialNotes: string[];
}

export default function PrincipalDashboardScreen() {
  const { theme, soft, font } = useAppTheme();
  const { user, sessionError, isRefreshing, runPrincipalRequest } = usePrincipalApi();
  const seqRef = useRef(0);
  const mountedRef = useRef(false);

  const todayIst = useMemo(() => getCurrentIstDate(), []);
  const [collegeFilter, setCollegeFilter] = useState<PrincipalCollegeFilter>("all");
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(
    async (isPull = false) => {
      const seq = ++seqRef.current;
      if (isPull) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const [ovRes, corrRes, notifRes] = await Promise.all([
          runPrincipalRequest((c) => c.getPrincipalAttendanceOverview({ date: todayIst })),
          runPrincipalRequest((c) => c.listAttendanceCorrectionRequests({ status: "pending" })),
          runPrincipalRequest((c) => c.listMyNotifications({ page: 1, limit: 1 })),
        ]);

        const partialNotes: string[] = [];

        const [sumRes, auditRes, ...feeResults] = await Promise.allSettled([
          runPrincipalRequest((c) => c.getPrincipalAttendanceSummary()),
          runPrincipalRequest((c) => c.adminListAuditEvents({ page: 1, limit: 6 })),
          ...PRINCIPAL_COLLEGES.map((col) =>
            runPrincipalRequest((c) => c.getCollegeFeeOverview(col.slug)),
          ),
        ]);

        const summary = sumRes.status === "fulfilled" ? sumRes.value.data : null;
        if (sumRes.status === "rejected") partialNotes.push("Attendance summary unavailable");

        const recentAudit = auditRes.status === "fulfilled" ? auditRes.value.data.items : [];
        if (auditRes.status === "rejected") partialNotes.push("Recent audit feed unavailable");

        const feeOverviews: CollegeFeeOverview[] = [];
        for (const fr of feeResults) {
          if (fr.status === "fulfilled") feeOverviews.push(fr.value.data);
        }
        if (feeOverviews.length < PRINCIPAL_COLLEGES.length) {
          partialNotes.push("Some college fee summaries could not be loaded");
        }

        if (seq !== seqRef.current) return;
        setSnapshot({
          date: todayIst,
          rules: ovRes.data.rules,
          sessions: ovRes.data.sessions,
          pendingCorrections: corrRes.data,
          summary,
          feeOverviews,
          recentAudit,
          unreadNotifications: notifRes.data.unreadCount,
          partialNotes,
        });
      } catch (err) {
        if (seq !== seqRef.current) return;
        setError(extractPrincipalError(err, "Unable to load Principal dashboard.").message);
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [todayIst, runPrincipalRequest],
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

  const filteredSessions = useMemo(() => {
    if (!snapshot) return [];
    return collegeFilter === "all"
      ? snapshot.sessions
      : snapshot.sessions.filter((s) => s.collegeSlug === collegeFilter);
  }, [snapshot, collegeFilter]);

  const filteredCorrections = useMemo(() => {
    if (!snapshot) return [];
    return collegeFilter === "all"
      ? snapshot.pendingCorrections
      : snapshot.pendingCorrections.filter((r) => r.collegeSlug === collegeFilter);
  }, [snapshot, collegeFilter]);

  const rollup = useMemo(
    () => computePrincipalAttendanceRollup(filteredSessions),
    [filteredSessions],
  );
  const overallSummary = useMemo(
    () => computeWeightedSummaryAttendancePct(snapshot?.summary, collegeFilter),
    [snapshot?.summary, collegeFilter],
  );
  const financeTotals = useMemo(
    () => combineFinanceTotals(snapshot?.feeOverviews ?? [], collegeFilter),
    [snapshot?.feeOverviews, collegeFilter],
  );

  const heroTrailing = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Notifications${snapshot?.unreadNotifications ? `, ${snapshot.unreadNotifications} unread` : ""}`}
        onPress={() => router.push("/principal/notifications" as never)}
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: "rgba(255,255,255,0.16)",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <MaterialIcons name="notifications-none" size={20} color="#FFFFFF" />
        {snapshot && snapshot.unreadNotifications > 0 ? (
          <View
            style={{
              position: "absolute",
              top: 4,
              right: 4,
              minWidth: 16,
              height: 16,
              borderRadius: 8,
              paddingHorizontal: 3,
              backgroundColor: theme.semantic.coralRose.primary,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ color: "#FFFFFF", fontSize: 9.5, ...font("bodyBold") }}>
              {snapshot.unreadNotifications > 99 ? "99+" : snapshot.unreadNotifications}
            </Text>
          </View>
        ) : null}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Principal profile"
        onPress={() => router.push("/principal/profile" as never)}
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: "rgba(255,255,255,0.16)",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <MaterialIcons name="person-outline" size={20} color="#FFFFFF" />
      </Pressable>
      <SoftThemeToggle onHero />
    </View>
  );

  return (
    <ScreenContainer
      hasFloatingTabBar
      refreshing={refreshing}
      onRefresh={() => void loadDashboard(true)}
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Welcome, Principal"
          subtitle={
            isRefreshing
              ? "Refreshing secure session…"
              : `${formatDisplayDate(todayIst)} · DDR Group of Institutions`
          }
          trailing={heroTrailing}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        {sessionError ? <StatusBanner tone="warning" icon="wifi-off" text={sessionError} /> : null}

        {error ? (
          <View style={{ gap: 8 }}>
            <StatusBanner tone="warning" icon="sync-problem" text={error} />
            <AppButton
              label="Retry Dashboard"
              variant="secondary"
              icon="refresh"
              onPress={() => void loadDashboard(true)}
            />
          </View>
        ) : null}

        {snapshot && snapshot.partialNotes.length > 0 ? (
          <StatusBanner
            tone="info"
            icon="info-outline"
            text={`Partial sync: ${snapshot.partialNotes.join(" · ")}.`}
          />
        ) : null}

        <CollegeSelector value={collegeFilter} onChange={setCollegeFilter} />

        {loading && !snapshot ? (
          <LoadingSkeleton count={4} />
        ) : snapshot ? (
          <>
            {/* KPI Grid */}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              <PrincipalStatCard
                label="Attendance (Today)"
                value={
                  rollup.overallAttendancePct === null
                    ? "—"
                    : `${rollup.overallAttendancePct.toFixed(1)}%`
                }
                sublabel={
                  overallSummary.avgAttendancePct !== null
                    ? `Cumulative: ${overallSummary.avgAttendancePct.toFixed(1)}%`
                    : `${rollup.totalRecorded} marks recorded today`
                }
                icon="fact-check"
                accentColor={
                  collegeFilter === "all"
                    ? theme.colors.primary
                    : theme.college[collegeFilter].primary
                }
                onPress={() => router.push("/principal/attendance" as never)}
              />
              <PrincipalStatCard
                label="Fee Assignments"
                value={String(financeTotals.assignmentCount)}
                sublabel="Total enrollment count requires Admin API"
                icon="assignment"
                onPress={() => router.push("/principal/finance" as never)}
              />
              <PrincipalStatCard
                label="Fee Collection"
                value={financeTotals.collectedFormatted}
                sublabel={
                  financeTotals.collectionPct !== null
                    ? `${financeTotals.collectionPct.toFixed(1)}% of ${financeTotals.assignedFormatted}`
                    : `${financeTotals.paymentCount} captured payments`
                }
                icon="payments"
                accentColor={theme.semantic.success.primary}
                onPress={() => router.push("/principal/finance" as never)}
              />
              <PrincipalStatCard
                label="Uncollected Fees"
                value={financeTotals.outstandingFormatted}
                sublabel="Overdue breakdown not exposed by API"
                icon="account-balance-wallet"
                accentColor={theme.semantic.warning.primary}
                onPress={() => router.push("/principal/finance" as never)}
              />
            </View>

            {/* Attendance Overview (Morning & Afternoon independent; Not Given != Absent) */}
            <AppCard tone="pure" style={{ padding: 16, gap: 12 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 15.5, ...font("displayBold") }}>
                  Attendance Overview (Today)
                </Text>
                <StatusPill
                  label={`${rollup.totalSessions} session${rollup.totalSessions === 1 ? "" : "s"}`}
                  tone="info"
                  compact
                />
              </View>

              <AttendanceProgressBar
                label="Morning Sessions"
                pct={rollup.morning.attendancePct}
                meta={`Present ${rollup.morning.presentCount} · Absent ${rollup.morning.absentCount} · Submitted/Locked ${rollup.morning.submittedOrLockedCount} · Not Given ${rollup.morning.notGivenCount}`}
                color={theme.college.physiotherapy.primary}
              />
              <AttendanceProgressBar
                label="Afternoon Sessions"
                pct={rollup.afternoon.attendancePct}
                meta={`Present ${rollup.afternoon.presentCount} · Absent ${rollup.afternoon.absentCount} · Submitted/Locked ${rollup.afternoon.submittedOrLockedCount} · Not Given ${rollup.afternoon.notGivenCount}`}
                color={theme.college.nursing.primary}
              />

              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, paddingTop: 4 }}>
                <StatusPill label={`Submitted: ${rollup.submittedCount}`} tone="blue" compact />
                <StatusPill label={`Locked: ${rollup.lockedCount}`} tone="success" compact />
                <StatusPill label={`Not Given: ${rollup.notGivenCount}`} tone="neutral" compact />
                <StatusPill
                  label={`Pending Corrections: ${filteredCorrections.length}`}
                  tone={filteredCorrections.length > 0 ? "warning" : "neutral"}
                  compact
                />
              </View>
              <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyRegular") }}>
                Attendance Not Given is never counted as Absent.
              </Text>
            </AppCard>

            {/* Pending Actions */}
            <AppCard tone="pure" style={{ padding: 0, overflow: "hidden" }}>
              <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 15.5, ...font("displayBold") }}>
                  Pending Actions
                </Text>
              </View>
              <InfoRow
                icon="rule"
                tone={filteredCorrections.length > 0 ? "gold" : "teal"}
                title="Attendance Correction Requests"
                subtitle={
                  filteredCorrections.length > 0
                    ? `${filteredCorrections.length} pending Principal approval`
                    : "No pending correction requests"
                }
                trailingLabel={filteredCorrections.length > 0 ? String(filteredCorrections.length) : undefined}
                showDivider
                onPress={() => router.push("/principal/corrections" as never)}
              />
              <InfoRow
                icon="event-busy"
                tone={rollup.notGivenCount > 0 ? "coral" : "teal"}
                title="Attendance Not Given Today"
                subtitle={
                  rollup.notGivenCount > 0
                    ? `${rollup.notGivenCount} slot(s) missed deadline (not marked absent)`
                    : "No missed-deadline slots today"
                }
                trailingLabel={rollup.notGivenCount > 0 ? String(rollup.notGivenCount) : undefined}
                showDivider
                onPress={() => router.push("/principal/attendance" as never)}
              />
              <InfoRow
                icon="tune"
                tone="purple"
                title="Attendance Submission Rules"
                subtitle="Configure Flexible, Fixed (12/4 PM), or Custom deadlines"
                showDivider
                onPress={() => router.push("/principal/attendance-rules" as never)}
              />
              <InfoRow
                icon="receipt-long"
                tone="blue"
                title="Fee Structures & Fine Policies"
                subtitle="Read-only oversight (Super Admin manages edits)"
                onPress={() => router.push("/principal/fee-rules" as never)}
              />
            </AppCard>

            {/* College Comparison */}
            <View style={{ gap: 10 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
                College Comparison
              </Text>
              {PRINCIPAL_COLLEGES.filter(
                (col) => collegeFilter === "all" || col.slug === collegeFilter,
              ).map((col) => {
                const colSessions = snapshot.sessions.filter((s) => s.collegeSlug === col.slug);
                const colRollup = computePrincipalAttendanceRollup(colSessions);
                const colFeeOverview = snapshot.feeOverviews.find((f) => f.collegeSlug === col.slug);
                const colFinance = colFeeOverview ? computeCollegeFinanceTotals(colFeeOverview) : null;
                const colPending = snapshot.pendingCorrections.filter(
                  (r) => r.collegeSlug === col.slug,
                ).length;

                return (
                  <AppCard
                    key={col.slug}
                    tone="pure"
                    accentColor={col.accentHex}
                    onPress={() => router.push(`/principal/college/${col.slug}` as never)}
                    style={{ padding: 15, gap: 10 }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                          {col.fullName}
                        </Text>
                        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                          {colFinance ? `${colFinance.assignmentCount} fee assignments` : "Fee data unavailable"} · {colSessions.length} session(s) today
                        </Text>
                      </View>
                      <CollegeBadge slug={col.slug} />
                    </View>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyMedium") }}>
                          Attendance
                        </Text>
                        <Text style={{ color: theme.colors.onSurface, fontSize: 14, fontVariant: ["tabular-nums"], ...font("bodyBold") }}>
                          {colRollup.overallAttendancePct === null
                            ? "—"
                            : `${colRollup.overallAttendancePct.toFixed(1)}%`}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyMedium") }}>
                          Collected
                        </Text>
                        <Text style={{ color: theme.colors.onSurface, fontSize: 14, fontVariant: ["tabular-nums"], ...font("bodyBold") }}>
                          {colFinance ? colFinance.collectedFormatted : "—"}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyMedium") }}>
                          Pending
                        </Text>
                        <Text style={{ color: theme.colors.onSurface, fontSize: 14, fontVariant: ["tabular-nums"], ...font("bodyBold") }}>
                          {colPending} req · {colRollup.notGivenCount} N/G
                        </Text>
                      </View>
                    </View>
                  </AppCard>
                );
              })}
            </View>

            {/* Recent Institutional Activity (from read-only redacted audit stream) */}
            {snapshot.recentAudit.length > 0 ? (
              <View style={{ gap: 10 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
                  Recent Activity
                </Text>
                <AppCard tone="pure" style={{ padding: 14, gap: 10 }}>
                  {snapshot.recentAudit.slice(0, 5).map((ev, idx) => (
                    <View
                      key={ev.id}
                      style={{
                        flexDirection: "row",
                        gap: 10,
                        paddingBottom: idx < Math.min(snapshot.recentAudit.length, 5) - 1 ? 10 : 0,
                        borderBottomWidth: idx < Math.min(snapshot.recentAudit.length, 5) - 1 ? 1 : 0,
                        borderBottomColor: soft.borderSubtle,
                      }}
                    >
                      <SoftIconWell icon="history" tone="blue" size={34} radius={10} />
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text numberOfLines={1} style={{ color: theme.colors.onSurface, fontSize: 13, ...font("bodyBold") }}>
                          {ev.action.replace(/[._]/g, " ")}
                        </Text>
                        <Text numberOfLines={1} style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                          {ev.actorName ?? ev.actorRole ?? "System"} · {formatDisplayDateTime(ev.createdAtIso)}
                        </Text>
                      </View>
                      <StatusPill
                        label={ev.outcome}
                        tone={ev.outcome === "success" ? "success" : "warning"}
                        compact
                      />
                    </View>
                  ))}
                </AppCard>
              </View>
            ) : null}

            {/* Account context footer */}
            {user ? (
              <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, textAlign: "center", ...font("bodyRegular") }}>
                Signed in as {user.fullName} · Group-wide Principal (read-only on admin config)
              </Text>
            ) : null}
          </>
        ) : null}
      </FadeInView>
    </ScreenContainer>
  );
}
