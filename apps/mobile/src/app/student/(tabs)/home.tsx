import {
  ATTENDANCE_SESSION_SLOT_LABELS,
  type NotificationItem,
  type PaymentFeedbackRequirement,
  type PublicNotice,
  type StudentAttendanceSummary,
  type StudentFeesResponse,
} from "@ddr/contracts";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { EmptyState } from "@/components/empty-state";
import { FadeInView } from "@/components/fade-in-view";
import { InfoRow } from "@/components/info-row";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftIconWell, SoftThemeToggle } from "@/components/soft-surface";
import { LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { FirstPaymentFeedbackBanner } from "@/components/student/first-payment-feedback-banner";
import { StatusPill } from "@/components/student/status-pill";
import { StudentProfileCard } from "@/components/student/student-profile-card";
import { useAppTheme } from "@/hooks/use-app-theme";
import { extractStudentError, useStudentApi } from "@/hooks/use-student-api";
import { publicApi } from "@/lib/public-api";
import {
  classifyDailySession,
  computeStudentFeeTotals,
  formatAttendancePct,
  formatDisplayDate,
  formatDisplayDateTime,
  formatPaiseInr,
  getAttendanceTone,
  getNotificationCategoryMeta,
  type StudentDailySession,
} from "@/lib/student-portal";

export default function StudentDashboardScreen() {
  const { theme, soft, font } = useAppTheme();
  const { user, sessionError, isRefreshing, runStudentRequest } = useStudentApi();
  const seqRef = useRef(0);

  const [attendance, setAttendance] = useState<StudentAttendanceSummary | null>(null);
  const [daily, setDaily] = useState<StudentDailySession[]>([]);
  const [fees, setFees] = useState<StudentFeesResponse | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notices, setNotices] = useState<PublicNotice[]>([]);
  const [paymentFeedbackReq, setPaymentFeedbackReq] = useState<PaymentFeedbackRequirement | null>(null);
  const [feedbackDismissed, setFeedbackDismissed] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadWarning, setLoadWarning] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const loadDashboard = useCallback(
    async (isPull = false) => {
      if (!user) return;
      const reqId = ++seqRef.current;
      if (isPull) setRefreshing(true);
      else setLoading(true);
      setLoadWarning(null);

      const collegeSlug = user.student?.collegeSlug ?? user.collegeSlugs[0];

      const [attRes, dailyRes, feesRes, notifRes, pfRes, noticeRes] =
        await Promise.allSettled([
          runStudentRequest((c) => c.attendanceStudentMe()),
          runStudentRequest((c) => c.getStudentDailyAttendance()),
          runStudentRequest((c) => c.getStudentOwnFees()),
          runStudentRequest((c) => c.listMyNotifications({ page: 1, limit: 5 })),
          runStudentRequest((c) => c.paymentFeedbackRequirement()),
          publicApi.fetchNotices({ collegeSlug, limit: 3 }),
        ]);

      if (reqId !== seqRef.current) return;

      const failedSections: string[] = [];

      if (attRes.status === "fulfilled") setAttendance(attRes.value.data);
      else failedSections.push("attendance summary");

      if (dailyRes.status === "fulfilled") setDaily(dailyRes.value.data);
      else failedSections.push("daily sessions");

      if (feesRes.status === "fulfilled") setFees(feesRes.value.data);
      else failedSections.push("fees");

      if (notifRes.status === "fulfilled") {
        setNotifications(notifRes.value.data.items);
        setUnreadCount(notifRes.value.data.unreadCount);
      } else {
        failedSections.push("notifications");
      }

      if (pfRes.status === "fulfilled") {
        setPaymentFeedbackReq(pfRes.value.data);
      }

      if (noticeRes.status === "fulfilled") {
        setNotices(noticeRes.value.slice(0, 3));
      }

      if (failedSections.length > 0) {
        const firstErr = [attRes, dailyRes, feesRes, notifRes].find(
          (r) => r.status === "rejected",
        );
        const detail =
          firstErr && firstErr.status === "rejected"
            ? extractStudentError(firstErr.reason, "Unable to sync.").message
            : "Some sections could not be refreshed.";
        setLoadWarning(
          `Could not refresh ${failedSections.join(", ")}. ${detail}${lastSyncedAt ? " Showing previously loaded data." : ""}`,
        );
      } else {
        setLastSyncedAt(new Date().toISOString());
      }

      setLoading(false);
      setRefreshing(false);
    },
    [user, runStudentRequest, lastSyncedAt],
  );

  useEffect(() => {
    void loadDashboard(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.userId]);

  const feeTotals = fees ? computeStudentFeeTotals(fees) : null;
  const courseTitle = attendance?.subjects[0]?.courseTitle ?? daily[0]?.courseTitle ?? null;
  const recentDaily = daily.slice(0, 4);

  return (
    <ScreenContainer
      hasFloatingTabBar
      refreshing={refreshing}
      onRefresh={() => void loadDashboard(true)}
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Student Dashboard"
          subtitle={
            isRefreshing
              ? "Refreshing secure session…"
              : user
                ? `Welcome, ${user.fullName.split(" ")[0]}`
                : "DDR Student Portal"
          }
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        {sessionError ? (
          <StatusBanner tone="warning" icon="wifi-off" text={sessionError} />
        ) : null}

        {loadWarning ? (
          <View style={{ gap: 8 }}>
            <StatusBanner tone="warning" icon="sync-problem" text={loadWarning} />
            <AppButton
              label="Retry Dashboard Sync"
              variant="secondary"
              icon="refresh"
              onPress={() => void loadDashboard(true)}
            />
          </View>
        ) : null}

        {paymentFeedbackReq && !feedbackDismissed ? (
          <FirstPaymentFeedbackBanner
            requirement={paymentFeedbackReq}
            onSubmitted={() => {
              setPaymentFeedbackReq({
                ...paymentFeedbackReq,
                required: false,
                alreadySubmitted: true,
              });
            }}
            onDismiss={() => setFeedbackDismissed(true)}
          />
        ) : null}

        {user ? <StudentProfileCard user={user} courseTitle={courseTitle} /> : null}

        {loading ? (
          <LoadingSkeleton count={3} />
        ) : (
          <>
            {/* KPI Summary Row */}
            <View style={{ flexDirection: "row", gap: 12 }}>
              <AppCard
                tone="pure"
                accentColor={theme.college.physiotherapy.primary}
                style={{ flex: 1, padding: 15, gap: 6 }}
              >
                <SoftIconWell icon="fact-check" tone="blue" size={38} radius={12} />
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyMedium") }}>
                  Attendance
                </Text>
                <Text style={{ color: theme.colors.onSurface, fontSize: 22, ...font("displayBold") }}>
                  {attendance ? formatAttendancePct(attendance.overall.attendancePct) : "—"}
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                  {attendance
                    ? `${attendance.overall.presentEquivalent}/${attendance.overall.totalSessions} sessions`
                    : "Not available"}
                </Text>
              </AppCard>

              <AppCard
                tone="pure"
                accentColor={theme.college.nursing.primary}
                style={{ flex: 1, padding: 15, gap: 6 }}
              >
                <SoftIconWell icon="account-balance-wallet" tone="teal" size={38} radius={12} />
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyMedium") }}>
                  Outstanding Fee
                </Text>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={{ color: theme.colors.onSurface, fontSize: 20, ...font("displayBold") }}
                >
                  {feeTotals ? formatPaiseInr(feeTotals.outstandingPaise) : "—"}
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                  {feeTotals
                    ? `Paid: ${formatPaiseInr(feeTotals.totalPaidPaise)}`
                    : "Record unavailable"}
                </Text>
              </AppCard>
            </View>

            {/* Quick Navigation */}
            <AppCard tone="pure" style={{ padding: 0, overflow: "hidden" }}>
              <InfoRow
                icon="fact-check"
                tone="blue"
                title="Attendance Calendar"
                subtitle="Morning & afternoon sessions, class average & history"
                trailingLabel={attendance ? formatAttendancePct(attendance.overall.attendancePct) : undefined}
                showDivider
                onPress={() => router.push("/student/attendance" as never)}
              />
              <InfoRow
                icon="account-balance-wallet"
                tone="teal"
                title="Fees, Payments & Receipts"
                subtitle="Assigned fees, payment history & verified receipts"
                showDivider
                onPress={() => router.push("/student/fees" as never)}
              />
              <InfoRow
                icon="notifications"
                tone="gold"
                title="Notifications Inbox"
                subtitle="Attendance alerts, fee updates & college notices"
                trailingLabel={unreadCount > 0 ? `${unreadCount} unread` : undefined}
                showDivider
                onPress={() => router.push("/student/notifications" as never)}
              />
              <InfoRow
                icon="support-agent"
                tone="violet"
                title="Feedback & Support"
                subtitle="Submit a ticket or view replies"
                onPress={() => router.push("/student/feedback" as never)}
              />
            </AppCard>

            {/* Latest Morning / Afternoon Attendance */}
            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 16.5, ...font("displayBold") }}>
                  Recent Attendance
                </Text>
                <AppButton
                  label="View All"
                  variant="secondary"
                  fullWidth={false}
                  onPress={() => router.push("/student/attendance" as never)}
                />
              </View>

              {recentDaily.length === 0 ? (
                <EmptyState
                  icon="event-available"
                  tone="blue"
                  title="No daily sessions yet"
                  description="Morning and afternoon attendance records will appear here once submitted by your college attendant."
                />
              ) : (
                recentDaily.map((s) => {
                  const meta = classifyDailySession(s);
                  return (
                    <AppCard key={s.sessionId} tone="pure" style={{ padding: 14, gap: 6 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={{ color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
                            {formatDisplayDate(s.sessionDate)} ·{" "}
                            {s.sessionSlot ? ATTENDANCE_SESSION_SLOT_LABELS[s.sessionSlot] : s.periodLabel}
                          </Text>
                          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                            {s.courseTitle}
                          </Text>
                        </View>
                        <StatusPill label={meta.label} tone={getAttendanceTone(meta.kind)} compact />
                      </View>
                      {s.notice ? (
                        <Text style={{ color: theme.semantic.warning.onContainer, fontSize: 12, ...font("bodySemiBold") }}>
                          {s.notice}
                        </Text>
                      ) : null}
                    </AppCard>
                  );
                })
              )}
            </View>

            {/* Recent Notifications */}
            <View style={{ gap: 10 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 16.5, ...font("displayBold") }}>
                Recent Notifications
              </Text>
              {notifications.length === 0 ? (
                <EmptyState
                  icon="notifications-none"
                  tone="gold"
                  title="All caught up"
                  description="No personal notifications have been delivered yet."
                />
              ) : (
                notifications.slice(0, 3).map((n) => {
                  const meta = getNotificationCategoryMeta(n.notificationType);
                  return (
                    <AppCard
                      key={n.id}
                      tone="pure"
                      accentColor={!n.isRead ? theme.colors.primary : undefined}
                      style={{ padding: 14, gap: 4 }}
                    >
                      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <StatusPill label={meta.label} tone={meta.tone} compact />
                        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyMedium") }}>
                          {formatDisplayDateTime(n.createdAtIso)}
                        </Text>
                      </View>
                      <Text style={{ color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
                        {n.title}
                      </Text>
                      <Text
                        numberOfLines={2}
                        style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, lineHeight: 18, ...font("bodyRegular") }}
                      >
                        {n.body}
                      </Text>
                    </AppCard>
                  );
                })
              )}
            </View>

            {/* Important College Announcements */}
            {notices.length > 0 ? (
              <View style={{ gap: 10 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 16.5, ...font("displayBold") }}>
                  College Announcements
                </Text>
                {notices.map((notice) => (
                  <AppCard key={notice.id} tone="pure" style={{ padding: 14, gap: 4 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <StatusPill label={notice.category} tone="purple" compact />
                      <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyMedium") }}>
                        {formatDisplayDate(notice.publishedAtIso)}
                      </Text>
                    </View>
                    <Text style={{ color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
                      {notice.title}
                    </Text>
                    <Text
                      numberOfLines={2}
                      style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, lineHeight: 18, ...font("bodyRegular") }}
                    >
                      {notice.summary}
                    </Text>
                  </AppCard>
                ))}
              </View>
            ) : null}

            {lastSyncedAt ? (
              <View
                style={{
                  paddingVertical: 6,
                  borderTopWidth: 1,
                  borderTopColor: soft.borderSubtle,
                  alignItems: "center",
                }}
              >
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                  Last synced: {formatDisplayDateTime(lastSyncedAt)}
                </Text>
              </View>
            ) : null}
          </>
        )}
      </FadeInView>
    </ScreenContainer>
  );
}
