import {
  ATTENDANCE_SESSION_STATUS_LABELS,
  type StudentAttendanceSummary,
} from "@ddr/contracts";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { EmptyState } from "@/components/empty-state";
import { FadeInView } from "@/components/fade-in-view";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftIconWell, SoftThemeToggle } from "@/components/soft-surface";
import { LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { AttendanceCalendar } from "@/components/student/attendance-calendar";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";
import { extractStudentError, useStudentApi } from "@/hooks/use-student-api";
import {
  classifyDailySession,
  computeMonthlyAttendanceSummary,
  formatAttendancePct,
  formatDisplayDate,
  getAttendanceTone,
  getCurrentIstYearMonth,
  getMonthBounds,
  groupDailySessionsByDate,
  shiftMonth,
  type StudentDailySession,
} from "@/lib/student-portal";

export default function StudentAttendanceScreen() {
  const { theme, soft, font } = useAppTheme();
  const { runStudentRequest } = useStudentApi();
  const reqSeqRef = useRef(0);

  const initialYm = useMemo(() => getCurrentIstYearMonth(), []);
  const [year, setYear] = useState(initialYm.year);
  const [month, setMonth] = useState(initialYm.month);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const [summary, setSummary] = useState<StudentAttendanceSummary | null>(null);
  const [dailySessions, setDailySessions] = useState<StudentDailySession[]>([]);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [loadingMonth, setLoadingMonth] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    try {
      const res = await runStudentRequest((c) => c.attendanceStudentMe());
      setSummary(res.data);
    } catch (err) {
      setError(extractStudentError(err, "Unable to load attendance summary.").message);
    } finally {
      setLoadingSummary(false);
    }
  }, [runStudentRequest]);

  const loadMonth = useCallback(
    async (targetYear: number, targetMonth: number) => {
      const seq = ++reqSeqRef.current;
      const bounds = getMonthBounds(targetYear, targetMonth);
      setLoadingMonth(true);
      setError(null);
      try {
        const res = await runStudentRequest((c) =>
          c.getStudentDailyAttendance({
            fromDate: bounds.fromDate,
            toDate: bounds.toDate,
          }),
        );
        if (seq !== reqSeqRef.current) return;
        setDailySessions(res.data);
        setSelectedDate((prev) => {
          if (prev && prev.startsWith(`${bounds.year}-${String(bounds.month).padStart(2, "0")}-`)) {
            return prev;
          }
          return res.data[0]?.sessionDate ?? null;
        });
      } catch (err) {
        if (seq !== reqSeqRef.current) return;
        setError(extractStudentError(err, "Unable to load monthly attendance.").message);
      } finally {
        if (seq === reqSeqRef.current) {
          setLoadingMonth(false);
        }
      }
    },
    [runStudentRequest],
  );

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    void loadMonth(year, month);
  }, [year, month, loadMonth]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadSummary(), loadMonth(year, month)]);
    setRefreshing(false);
  };

  const byDate = useMemo(() => groupDailySessionsByDate(dailySessions), [dailySessions]);
  const monthlyStats = useMemo(
    () => computeMonthlyAttendanceSummary(dailySessions, year, month),
    [dailySessions, year, month],
  );

  const selectedSlots = selectedDate ? byDate.get(selectedDate) ?? null : null;

  const renderSlotCard = (slotLabel: string, session: StudentDailySession | null) => {
    const meta = classifyDailySession(session);
    return (
      <AppCard tone="inset" style={{ padding: 13, gap: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 13.5, ...font("bodyBold") }}>
            {slotLabel}
          </Text>
          <StatusPill label={meta.label} tone={getAttendanceTone(meta.kind)} compact />
        </View>
        {session ? (
          <>
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyMedium") }}>
              {session.courseTitle} · {ATTENDANCE_SESSION_STATUS_LABELS[session.sessionStatus]}
            </Text>
            <Text
              style={{
                color:
                  meta.kind === "not_given"
                    ? theme.semantic.warning.onContainer
                    : theme.colors.onSurfaceVariant,
                fontSize: 12,
                lineHeight: 17,
                ...font(meta.kind === "not_given" ? "bodySemiBold" : "bodyRegular"),
              }}
            >
              {meta.detailText}
            </Text>
            {meta.isCorrectionRelated ? (
              <StatusPill label="Correction Activity Recorded" tone="info" compact />
            ) : null}
          </>
        ) : (
          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
            No session recorded for this slot. Missing records are never counted as Absent.
          </Text>
        )}
      </AppCard>
    );
  };

  return (
    <ScreenContainer
      hasFloatingTabBar
      refreshing={refreshing}
      onRefresh={() => void onRefresh()}
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Attendance"
          subtitle="Morning & afternoon records with aggregate class average."
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        {error ? (
          <View style={{ gap: 8 }}>
            <StatusBanner tone="warning" icon="error-outline" text={error} />
            <AppButton
              label="Retry"
              variant="secondary"
              icon="refresh"
              onPress={() => void onRefresh()}
            />
          </View>
        ) : null}

        <StatusBanner
          tone="info"
          icon="info-outline"
          text="Attendance Not Given means your college attendant has not submitted that session yet — it is NEVER marked Absent. Only your own records and anonymous class averages are shown."
        />

        {/* Overall Backend Summary */}
        {loadingSummary && !summary ? (
          <LoadingSkeleton count={1} />
        ) : summary ? (
          <AppCard tone="pure" accentColor={theme.college.physiotherapy.primary} style={{ padding: 18, gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <SoftIconWell icon="insights" tone="blue" size={48} radius={16} filled />
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyMedium") }}>
                  Overall Attendance
                </Text>
                <Text style={{ color: theme.colors.onSurface, fontSize: 28, ...font("displayBold") }}>
                  {formatAttendancePct(summary.overall.attendancePct)}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyMedium") }}>
                  Class Average
                </Text>
                <Text style={{ color: theme.colors.primary, fontSize: 17, ...font("displayBold") }}>
                  {formatAttendancePct(summary.overall.classOverallAveragePct)}
                </Text>
              </View>
            </View>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                paddingTop: 10,
                borderTopWidth: 1,
                borderTopColor: soft.borderSubtle,
              }}
            >
              <View style={{ alignItems: "center", flex: 1 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
                  {summary.overall.totalSessions}
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyRegular") }}>
                  Counted Sessions
                </Text>
              </View>
              <View style={{ alignItems: "center", flex: 1 }}>
                <Text style={{ color: theme.semantic.success.onContainer, fontSize: 16, ...font("displayBold") }}>
                  {summary.overall.presentEquivalent}
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyRegular") }}>
                  Present Equivalent
                </Text>
              </View>
              <View style={{ alignItems: "center", flex: 1 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
                  {summary.subjects.length}
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyRegular") }}>
                  Subjects / Courses
                </Text>
              </View>
            </View>
          </AppCard>
        ) : (
          <EmptyState
            icon="fact-check"
            tone="blue"
            title="Attendance summary unavailable"
            description="Your attendance summary will appear once your enrollment is active and sessions are submitted."
          />
        )}

        {/* Monthly Calendar */}
        <AttendanceCalendar
          year={year}
          month={month}
          byDate={byDate}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          onPrevMonth={() => {
            const next = shiftMonth(year, month, -1);
            setYear(next.year);
            setMonth(next.month);
          }}
          onNextMonth={() => {
            const next = shiftMonth(year, month, 1);
            setYear(next.year);
            setMonth(next.month);
          }}
          loading={loadingMonth}
        />

        {/* Monthly Counts (Explicitly separating Not Given from Absent) */}
        <AppCard tone="pure" style={{ padding: 16, gap: 10 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
            Selected Month Breakdown
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <StatusPill label={`Present: ${monthlyStats.presentCount}`} tone="success" />
            <StatusPill label={`Absent: ${monthlyStats.absentCount}`} tone="error" />
            <StatusPill label={`Late: ${monthlyStats.lateCount}`} tone="gold" />
            <StatusPill label={`Excused: ${monthlyStats.excusedCount}`} tone="blue" />
            <StatusPill label={`Not Given: ${monthlyStats.notGivenCount}`} tone="warning" />
            {monthlyStats.correctedCount > 0 ? (
              <StatusPill label={`Corrected: ${monthlyStats.correctedCount}`} tone="info" />
            ) : null}
          </View>
        </AppCard>

        {/* Selected Date Details */}
        {selectedDate ? (
          <AppCard tone="pure" style={{ padding: 16, gap: 10 }}>
            <Text style={{ color: theme.colors.onSurface, fontSize: 15.5, ...font("displayBold") }}>
              {formatDisplayDate(selectedDate)}
            </Text>
            {renderSlotCard("Morning Session", selectedSlots?.morning ?? null)}
            {renderSlotCard("Afternoon Session", selectedSlots?.afternoon ?? null)}
            {selectedSlots?.other.map((extra) => (
              <View key={extra.sessionId}>
                {renderSlotCard(extra.periodLabel || "Additional Session", extra)}
              </View>
            ))}
          </AppCard>
        ) : !loadingMonth && dailySessions.length === 0 ? (
          <EmptyState
            icon="event-note"
            tone="gold"
            title="No sessions this month"
            description="No attendance sessions were published for this month. Holidays and days without sessions are never marked absent."
          />
        ) : null}

        {/* Subject-Wise Breakdown */}
        <View style={{ gap: 10 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 16.5, ...font("displayBold") }}>
            Course &amp; Subject Breakdown
          </Text>
          {summary && summary.subjects.length > 0 ? (
            summary.subjects.map((subj) => (
              <AppCard
                key={`${subj.courseId}:${subj.subjectId ?? "none"}`}
                tone="pure"
                style={{ padding: 15, gap: 8 }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ color: theme.colors.onSurface, fontSize: 14.5, ...font("bodyBold") }}>
                      {subj.subjectName ?? subj.courseTitle}
                    </Text>
                    {subj.subjectName ? (
                      <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                        {subj.courseTitle}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={{ color: theme.colors.primary, fontSize: 17, ...font("displayBold") }}>
                    {formatAttendancePct(subj.attendancePct)}
                  </Text>
                </View>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  <StatusPill label={`P: ${subj.presentCount}`} tone="success" compact />
                  <StatusPill label={`A: ${subj.absentCount}`} tone="error" compact />
                  <StatusPill label={`L: ${subj.lateCount}`} tone="gold" compact />
                  <StatusPill label={`E: ${subj.excusedCount}`} tone="blue" compact />
                  <StatusPill label={`Class Avg: ${formatAttendancePct(subj.classAveragePct)}`} tone="neutral" compact />
                </View>
              </AppCard>
            ))
          ) : (
            <EmptyState
              icon="menu-book"
              tone="neutral"
              title="No subject breakdown yet"
              description="Subject-wise statistics will populate as attendance sessions are submitted."
            />
          )}
        </View>

        <StatusBanner
          tone="info"
          icon="verified-user"
          text="Need an attendance correction? Under DDR campus policy, correction requests are raised by your college attendant and approved by the Principal. You may also report an issue via Feedback & Support."
        />
      </FadeInView>
    </ScreenContainer>
  );
}
