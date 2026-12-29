import {
  ATTENDANCE_MODE_LABELS,
  ATTENDANCE_SESSION_SLOT_LABELS,
} from "@ddr/contracts";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { EmptyState } from "@/components/empty-state";
import { FadeInView } from "@/components/fade-in-view";
import { InfoRow } from "@/components/info-row";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftIconWell, SoftThemeToggle } from "@/components/soft-surface";
import { LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";
import { extractAttendantError, useAttendantApi } from "@/hooks/use-attendant-api";
import {
  computeDashboardCounts,
  getCorrectionStatusMeta,
  getCurrentIstDate,
  getEffectiveSlotDeadlineTime,
  getSessionStatusMeta,
  type AttendantDashboardData,
} from "@/lib/attendant-portal";
import { formatDisplayDate } from "@/lib/student-portal";

export default function AttendantDashboardScreen() {
  const { theme, soft, font } = useAppTheme();
  const { user, sessionError, isRefreshing, runAttendantRequest } = useAttendantApi();
  const seqRef = useRef(0);

  const [data, setData] = useState<AttendantDashboardData | null>(null);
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
        const today = getCurrentIstDate();
        const res = await runAttendantRequest((c) => c.getAttendantDashboard(today));
        if (seq !== seqRef.current) return;
        setData(res.data);
      } catch (err) {
        if (seq !== seqRef.current) return;
        setError(extractAttendantError(err, "Unable to load attendant dashboard.").message);
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [runAttendantRequest],
  );

  useEffect(() => {
    void loadDashboard(false);
  }, [loadDashboard]);

  const counts = data
    ? computeDashboardCounts(data.sections, data.myCorrectionRequests)
    : null;
  const reopenedCorrections =
    data?.myCorrectionRequests.filter((c) => c.status === "approved") ?? [];

  return (
    <ScreenContainer
      hasFloatingTabBar
      refreshing={refreshing}
      onRefresh={() => void loadDashboard(true)}
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Attendant Desk"
          subtitle={
            isRefreshing
              ? "Refreshing secure session…"
              : user
                ? `Welcome, ${user.fullName.split(" ")[0]}`
                : "Daily Attendance Portal"
          }
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        {sessionError ? (
          <StatusBanner tone="warning" icon="wifi-off" text={sessionError} />
        ) : null}

        {error ? (
          <View style={{ gap: 8 }}>
            <StatusBanner tone="warning" icon="sync-problem" text={error} />
            <AppButton
              label="Retry Dashboard Sync"
              variant="secondary"
              icon="refresh"
              onPress={() => void loadDashboard(true)}
            />
          </View>
        ) : null}

        {/* Assigned College & Active Attendance Rule */}
        {user ? (
          <AppCard tone="pure" style={{ padding: 18, gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <SoftIconWell icon="fact-check" tone="blue" size={48} radius={16} filled />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 17, ...font("displayBold") }}>
                  {user.fullName}
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyMedium") }}>
                  {data?.college.name ?? user.attendant?.collegeName ?? "Assigned College"}
                </Text>
              </View>
              {user.attendant?.collegeSlug ? (
                <CollegeBadge slug={user.attendant.collegeSlug} />
              ) : null}
            </View>
            {data?.rule ? (
              <View
                style={{
                  paddingTop: 10,
                  borderTopWidth: 1,
                  borderTopColor: soft.borderSubtle,
                  gap: 3,
                }}
              >
                <Text style={{ color: theme.colors.onSurface, fontSize: 13, ...font("bodyBold") }}>
                  Rule: {ATTENDANCE_MODE_LABELS[data.rule.mode]}
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, lineHeight: 17, ...font("bodyRegular") }}>
                  {data.rule.mode === "flexible"
                    ? "Morning & Afternoon confirm and lock immediately on submission. Edits require Principal approval (no OTP)."
                    : `Morning deadline: ${getEffectiveSlotDeadlineTime(data.rule, "morning")} · Afternoon deadline: ${getEffectiveSlotDeadlineTime(data.rule, "afternoon")} (${data.rule.timezone}). Missed sessions become Attendance Not Given (never Absent).`}
                </Text>
              </View>
            ) : null}
          </AppCard>
        ) : null}

        {loading && !data ? (
          <LoadingSkeleton count={3} />
        ) : data && counts ? (
          <>
            {/* Urgent Approved Corrections Banner */}
            {reopenedCorrections.length > 0 ? (
              <AppCard tone="pure" accentColor={theme.semantic.goldCrest.primary} style={{ padding: 15, gap: 8 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 14.5, ...font("displayBold") }}>
                  {reopenedCorrections.length} Approved Correction{reopenedCorrections.length === 1 ? "" : "s"} Ready
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, lineHeight: 18, ...font("bodyRegular") }}>
                  The Principal unlocked a session for single-use correction editing. Saving
                  immediately relocks the session.
                </Text>
                <AppButton
                  label="Review Approved Corrections"
                  variant="secondary"
                  icon="edit"
                  onPress={() => router.push("/attendant/history" as never)}
                />
              </AppCard>
            ) : null}

            {/* KPI Summary Row */}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              <AppCard tone="pure" style={{ minWidth: "46%", flex: 1, padding: 14, gap: 4 }}>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyMedium") }}>
                  Awaiting Submission
                </Text>
                <Text style={{ color: theme.colors.onSurface, fontSize: 22, ...font("displayBold") }}>
                  {counts.unmarkedSlots + counts.draftSlots}
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyRegular") }}>
                  {counts.draftSlots} draft · {counts.unmarkedSlots} unmarked
                </Text>
              </AppCard>
              <AppCard tone="pure" style={{ minWidth: "46%", flex: 1, padding: 14, gap: 4 }}>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyMedium") }}>
                  Submitted / Locked
                </Text>
                <Text style={{ color: theme.semantic.success.onContainer, fontSize: 22, ...font("displayBold") }}>
                  {counts.submittedSlots + counts.lockedSlots}
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyRegular") }}>
                  {counts.lockedSlots} locked · {counts.submittedSlots} submitted
                </Text>
              </AppCard>
              <AppCard tone="pure" style={{ minWidth: "46%", flex: 1, padding: 14, gap: 4 }}>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyMedium") }}>
                  Not Given Today
                </Text>
                <Text style={{ color: theme.semantic.warning.onContainer, fontSize: 22, ...font("displayBold") }}>
                  {counts.notGivenSlots}
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyRegular") }}>
                  Never marked absent
                </Text>
              </AppCard>
              <AppCard tone="pure" style={{ minWidth: "46%", flex: 1, padding: 14, gap: 4 }}>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyMedium") }}>
                  Pending Corrections
                </Text>
                <Text style={{ color: theme.colors.primary, fontSize: 22, ...font("displayBold") }}>
                  {counts.pendingCorrectionRequests}
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyRegular") }}>
                  {counts.reopenedSlots} unlocked now
                </Text>
              </AppCard>
            </View>

            {/* Quick Links */}
            <AppCard tone="pure" style={{ padding: 0, overflow: "hidden" }}>
              <InfoRow
                icon="fact-check"
                tone="blue"
                title="Mark Daily Attendance"
                subtitle={`${data.sections.length} section(s) in ${data.college.name}`}
                trailingLabel="Open"
                showDivider
                onPress={() => router.push("/attendant/attendance" as never)}
              />
              <InfoRow
                icon="history"
                tone="purple"
                title="Attendance History & Corrections"
                subtitle="Browse past dates and track Principal approvals"
                showDivider
                onPress={() => router.push("/attendant/history" as never)}
              />
              <InfoRow
                icon="notifications"
                tone="gold"
                title="Notifications"
                subtitle="Correction approvals, rejections & instructions"
                trailingLabel={
                  data.unreadNotifications > 0
                    ? `${data.unreadNotifications} unread`
                    : undefined
                }
                onPress={() => router.push("/attendant/notifications" as never)}
              />
            </AppCard>

            {/* Today's Sections Snapshot */}
            <View style={{ gap: 10 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 16.5, ...font("displayBold") }}>
                Today&apos;s Sessions ({formatDisplayDate(data.date)})
              </Text>
              {data.sections.length === 0 ? (
                <EmptyState
                  icon="class"
                  tone="blue"
                  title="No sections configured yet"
                  description="Sections assigned to your college will appear here once configured by the Super Admin."
                />
              ) : (
                data.sections.slice(0, 6).map((sec) => {
                  const mMeta = getSessionStatusMeta(sec.morningSession?.sessionStatus ?? null);
                  const aMeta = getSessionStatusMeta(sec.afternoonSession?.sessionStatus ?? null);
                  return (
                    <AppCard key={sec.sectionId} tone="pure" style={{ padding: 14, gap: 8 }}>
                      <View>
                        <Text style={{ color: theme.colors.onSurface, fontSize: 14.5, ...font("bodyBold") }}>
                          {sec.courseTitle} — {sec.className} ({sec.sectionLabel})
                        </Text>
                        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                          {sec.studentCount} enrolled student{sec.studentCount === 1 ? "" : "s"}
                        </Text>
                      </View>
                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                        <StatusPill label={`Morning: ${mMeta.label}`} tone={mMeta.tone} compact />
                        <StatusPill label={`Afternoon: ${aMeta.label}`} tone={aMeta.tone} compact />
                      </View>
                    </AppCard>
                  );
                })
              )}
            </View>

            {/* Recent Correction Requests */}
            {data.myCorrectionRequests.length > 0 ? (
              <View style={{ gap: 10 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 16.5, ...font("displayBold") }}>
                  Recent Correction Requests
                </Text>
                {data.myCorrectionRequests.slice(0, 3).map((req) => {
                  const meta = getCorrectionStatusMeta(req.status);
                  return (
                    <AppCard key={req.id} tone="pure" style={{ padding: 14, gap: 4 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <Text style={{ color: theme.colors.onSurface, fontSize: 13.5, ...font("bodyBold") }}>
                          {formatDisplayDate(req.sessionDate)} · {ATTENDANCE_SESSION_SLOT_LABELS[req.sessionSlot]}
                        </Text>
                        <StatusPill label={meta.label} tone={meta.tone} compact />
                      </View>
                      <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyMedium") }}>
                        {req.courseTitle} — {req.className} ({req.sectionLabel})
                      </Text>
                      <Text numberOfLines={2} style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                        {req.reason}
                      </Text>
                    </AppCard>
                  );
                })}
              </View>
            ) : null}
          </>
        ) : null}
      </FadeInView>
    </ScreenContainer>
  );
}
