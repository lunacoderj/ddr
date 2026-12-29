import {
  ATTENDANCE_MODE_LABELS,
  ATTENDANCE_SESSION_SLOT_LABELS,
  type AttendanceSessionSlot,
} from "@ddr/contracts";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { EmptyState } from "@/components/empty-state";
import { FadeInView } from "@/components/fade-in-view";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";
import { extractAttendantError, useAttendantApi } from "@/hooks/use-attendant-api";
import {
  getCurrentIstDate,
  getEffectiveSlotDeadlineTime,
  getSessionActionPermissions,
  getSessionStatusMeta,
  isValidIsoDate,
  shiftIsoDate,
  type AttendantDashboardData,
} from "@/lib/attendant-portal";
import { formatDisplayDate } from "@/lib/student-portal";

export default function AttendantAttendanceScreen() {
  const { theme, soft, font } = useAppTheme();
  const { runAttendantRequest } = useAttendantApi();
  const seqRef = useRef(0);

  const todayIst = useMemo(() => getCurrentIstDate(), []);
  const [date, setDate] = useState(todayIst);
  const [dateInput, setDateInput] = useState(todayIst);
  const [selectedCourseId, setSelectedCourseId] = useState<string>("all");

  const [data, setData] = useState<AttendantDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadForDate = useCallback(
    async (targetDate: string, isPull = false) => {
      const seq = ++seqRef.current;
      if (isPull) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await runAttendantRequest((c) => c.getAttendantDashboard(targetDate));
        if (seq !== seqRef.current) return;
        setData(res.data);
      } catch (err) {
        if (seq !== seqRef.current) return;
        setError(extractAttendantError(err, "Unable to load sessions for this date.").message);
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
    void loadForDate(date, false);
  }, [date, loadForDate]);

  const applyDate = (next: string) => {
    if (!isValidIsoDate(next)) {
      setError("Enter a valid date in YYYY-MM-DD format.");
      return;
    }
    setDate(next);
    setDateInput(next);
  };

  const courses = useMemo(() => {
    if (!data) return [];
    const seen = new Map<string, string>();
    for (const sec of data.sections) {
      if (!seen.has(sec.courseId)) seen.set(sec.courseId, sec.courseTitle);
    }
    return Array.from(seen.entries()).map(([id, title]) => ({ id, title }));
  }, [data]);

  const filteredSections = useMemo(() => {
    if (!data) return [];
    if (selectedCourseId === "all") return data.sections;
    return data.sections.filter((s) => s.courseId === selectedCourseId);
  }, [data, selectedCourseId]);

  return (
    <ScreenContainer
      hasFloatingTabBar
      refreshing={refreshing}
      onRefresh={() => void loadForDate(date, true)}
      keyboardShouldPersistTaps="handled"
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Mark Attendance"
          subtitle={
            data ? `${data.college.name} · ${formatDisplayDate(date)}` : "Select class & session slot"
          }
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        {/* Date Selector */}
        <AppCard tone="pure" style={{ padding: 14, gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous day"
              onPress={() => applyDate(shiftIsoDate(date, -1))}
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                backgroundColor: soft.surfaceInset,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <MaterialIcons name="chevron-left" size={22} color={theme.colors.onSurface} />
            </Pressable>

            <TextInput
              value={dateInput}
              onChangeText={setDateInput}
              onSubmitEditing={() => applyDate(dateInput.trim())}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={theme.colors.onSurfaceVariant}
              accessibilityLabel="Attendance date YYYY-MM-DD"
              autoCorrect={false}
              style={{
                flex: 1,
                minHeight: 44,
                borderRadius: 12,
                paddingHorizontal: 12,
                textAlign: "center",
                backgroundColor: soft.surfaceInset,
                color: theme.colors.onSurface,
                fontSize: 14,
                ...font("bodyBold"),
              }}
            />

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next day"
              onPress={() => applyDate(shiftIsoDate(date, 1))}
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                backgroundColor: soft.surfaceInset,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <MaterialIcons name="chevron-right" size={22} color={theme.colors.onSurface} />
            </Pressable>
          </View>

          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <AppButton
                label="Go"
                variant="secondary"
                onPress={() => applyDate(dateInput.trim())}
              />
            </View>
            <View style={{ flex: 1 }}>
              <AppButton
                label="Today"
                variant={date === todayIst ? "primary" : "secondary"}
                onPress={() => applyDate(todayIst)}
              />
            </View>
          </View>
        </AppCard>

        {data?.rule ? (
          <StatusBanner
            tone="info"
            icon="schedule"
            text={
              data.rule.mode === "flexible"
                ? `${ATTENDANCE_MODE_LABELS[data.rule.mode]} — submitting locks the session immediately.`
                : `${ATTENDANCE_MODE_LABELS[data.rule.mode]} · Morning: ${getEffectiveSlotDeadlineTime(data.rule, "morning")} · Afternoon: ${getEffectiveSlotDeadlineTime(data.rule, "afternoon")} (${data.rule.timezone}).`
            }
          />
        ) : null}

        {error ? (
          <View style={{ gap: 8 }}>
            <StatusBanner tone="warning" icon="error-outline" text={error} />
            <AppButton
              label="Retry"
              variant="secondary"
              icon="refresh"
              onPress={() => void loadForDate(date, true)}
            />
          </View>
        ) : null}

        {/* Course Filter Chips (dynamic from backend) */}
        {courses.length > 1 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: selectedCourseId === "all" }}
              onPress={() => setSelectedCourseId("all")}
              style={{
                minHeight: 40,
                paddingHorizontal: 14,
                justifyContent: "center",
                borderRadius: 12,
                backgroundColor:
                  selectedCourseId === "all" ? theme.accent.container : soft.surfaceInset,
              }}
            >
              <Text
                style={{
                  fontSize: 12.5,
                  color:
                    selectedCourseId === "all"
                      ? theme.accent.onContainer
                      : theme.colors.onSurfaceVariant,
                  ...font(selectedCourseId === "all" ? "bodyBold" : "bodyMedium"),
                }}
              >
                All Courses
              </Text>
            </Pressable>
            {courses.map((course) => {
              const active = selectedCourseId === course.id;
              return (
                <Pressable
                  key={course.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setSelectedCourseId(course.id)}
                  style={{
                    minHeight: 40,
                    paddingHorizontal: 14,
                    justifyContent: "center",
                    borderRadius: 12,
                    backgroundColor: active ? theme.accent.container : soft.surfaceInset,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12.5,
                      color: active ? theme.accent.onContainer : theme.colors.onSurfaceVariant,
                      ...font(active ? "bodyBold" : "bodyMedium"),
                    }}
                  >
                    {course.title}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {loading && !data ? (
          <LoadingSkeleton count={3} />
        ) : filteredSections.length === 0 ? (
          <EmptyState
            icon="class"
            tone="blue"
            title="No sections available"
            description="No academic sections were returned for your assigned college and filter."
          />
        ) : (
          <View style={{ gap: 12 }}>
            {filteredSections.map((sec) => (
              <AppCard key={sec.sectionId} tone="pure" style={{ padding: 16, gap: 12 }}>
                <View style={{ gap: 2 }}>
                  <Text style={{ color: theme.colors.onSurface, fontSize: 15.5, ...font("displayBold") }}>
                    {sec.courseTitle} — {sec.className}
                  </Text>
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyMedium") }}>
                    Section {sec.sectionLabel} · {sec.studentCount} enrolled student{sec.studentCount === 1 ? "" : "s"}
                  </Text>
                </View>

                <View style={{ gap: 10 }}>
                  {(["morning", "afternoon"] as AttendanceSessionSlot[]).map((slot) => {
                    const sess = slot === "morning" ? sec.morningSession : sec.afternoonSession;
                    const meta = getSessionStatusMeta(sess?.sessionStatus ?? null);
                    const perms = getSessionActionPermissions(sess, data?.rule.mode);

                    const openRoster = () =>
                      router.push(
                        `/attendant/roster/${encodeURIComponent(sec.sectionId)}?date=${encodeURIComponent(date)}&slot=${slot}` as never,
                      );

                    const openCorrection = () => {
                      if (!sess) return;
                      router.push(
                        `/attendant/correction/${encodeURIComponent(sess.id)}?date=${encodeURIComponent(date)}&slot=${slot}&sectionLabel=${encodeURIComponent(sec.sectionLabel)}&courseTitle=${encodeURIComponent(sec.courseTitle)}&className=${encodeURIComponent(sec.className)}` as never,
                      );
                    };

                    return (
                      <AppCard key={slot} tone="inset" style={{ padding: 13, gap: 8 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                          <Text style={{ color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
                            {ATTENDANCE_SESSION_SLOT_LABELS[slot]} Session
                          </Text>
                          <StatusPill label={meta.label} tone={meta.tone} compact />
                        </View>

                        {sess ? (
                          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                            P: {sess.presentCount} · A: {sess.absentCount} · L: {sess.lateCount} · E: {sess.excusedCount} ({sess.totalRecords} recorded)
                          </Text>
                        ) : (
                          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                            {perms.statusNote}
                          </Text>
                        )}

                        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                          <View style={{ flex: 1, minWidth: 140 }}>
                            <AppButton
                              label={
                                perms.mode === "apply_correction"
                                  ? "Apply Correction"
                                  : perms.mode === "edit_draft"
                                    ? "Continue Draft"
                                    : perms.mode === "edit_submitted"
                                      ? "Edit Submitted"
                                      : perms.canEditRoster
                                        ? "Mark Attendance"
                                        : "View Roster"
                              }
                              variant={perms.canEditRoster ? "primary" : "secondary"}
                              icon={perms.canEditRoster ? "edit" : "visibility"}
                              onPress={openRoster}
                            />
                          </View>
                          {perms.canRequestCorrection && sess ? (
                            <View style={{ flex: 1, minWidth: 140 }}>
                              <AppButton
                                label="Request Correction"
                                variant="secondary"
                                icon="lock"
                                onPress={openCorrection}
                              />
                            </View>
                          ) : null}
                        </View>
                      </AppCard>
                    );
                  })}
                </View>
              </AppCard>
            ))}
          </View>
        )}
      </FadeInView>
    </ScreenContainer>
  );
}
