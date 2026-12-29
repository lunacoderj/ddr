import {
  ATTENDANCE_SESSION_SLOT_LABELS,
  type AttendanceSessionSlot,
} from "@ddr/contracts";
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
  getCorrectionStatusMeta,
  getCurrentIstDate,
  getSessionActionPermissions,
  getSessionStatusMeta,
  isValidIsoDate,
  shiftIsoDate,
  type AttendantDashboardData,
} from "@/lib/attendant-portal";
import { formatDisplayDate, formatDisplayDateTime } from "@/lib/student-portal";

type HistoryTab = "sessions" | "corrections";

export default function AttendantHistoryScreen() {
  const { theme, soft, font } = useAppTheme();
  const { runAttendantRequest } = useAttendantApi();
  const seqRef = useRef(0);

  const todayIst = useMemo(() => getCurrentIstDate(), []);
  const [tab, setTab] = useState<HistoryTab>("sessions");
  const [date, setDate] = useState(shiftIsoDate(todayIst, -1));
  const [dateInput, setDateInput] = useState(shiftIsoDate(todayIst, -1));
  const [data, setData] = useState<AttendantDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(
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
        setError(extractAttendantError(err, "Unable to load attendance history.").message);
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
    void loadHistory(date, false);
  }, [date, loadHistory]);

  const applyDate = (next: string) => {
    if (!isValidIsoDate(next)) {
      setError("Enter a valid date in YYYY-MM-DD format.");
      return;
    }
    setDate(next);
    setDateInput(next);
  };

  const quickDates = [
    { label: "Today", value: todayIst },
    { label: "Yesterday", value: shiftIsoDate(todayIst, -1) },
    { label: "2d ago", value: shiftIsoDate(todayIst, -2) },
    { label: "7d ago", value: shiftIsoDate(todayIst, -7) },
  ];

  return (
    <ScreenContainer
      hasFloatingTabBar
      refreshing={refreshing}
      onRefresh={() => void loadHistory(date, true)}
      keyboardShouldPersistTaps="handled"
      gap={16}
      fixedHeader={
        <CurvedHero
          title="History & Corrections"
          subtitle="Authorized session records & Principal approval status."
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        {error ? (
          <View style={{ gap: 8 }}>
            <StatusBanner tone="warning" icon="error-outline" text={error} />
            <AppButton label="Retry" variant="secondary" icon="refresh" onPress={() => void loadHistory(date, true)} />
          </View>
        ) : null}

        <View
          accessibilityRole="tablist"
          style={{
            flexDirection: "row",
            backgroundColor: soft.surfaceInset,
            borderRadius: 16,
            padding: 4,
            gap: 4,
          }}
        >
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === "sessions" }}
            onPress={() => setTab("sessions")}
            style={{
              flex: 1,
              minHeight: 44,
              borderRadius: 12,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: tab === "sessions" ? soft.surfacePure : "transparent",
              boxShadow: tab === "sessions" ? soft.shadowRaisedSm : undefined,
            }}
          >
            <Text
              style={{
                fontSize: 13,
                color: tab === "sessions" ? theme.colors.primary : theme.colors.onSurfaceVariant,
                ...font(tab === "sessions" ? "bodyBold" : "bodyMedium"),
              }}
            >
              Daily Sessions
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === "corrections" }}
            onPress={() => setTab("corrections")}
            style={{
              flex: 1,
              minHeight: 44,
              borderRadius: 12,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: tab === "corrections" ? soft.surfacePure : "transparent",
              boxShadow: tab === "corrections" ? soft.shadowRaisedSm : undefined,
            }}
          >
            <Text
              style={{
                fontSize: 13,
                color: tab === "corrections" ? theme.colors.primary : theme.colors.onSurfaceVariant,
                ...font(tab === "corrections" ? "bodyBold" : "bodyMedium"),
              }}
            >
              Corrections ({data?.myCorrectionRequests.length ?? 0})
            </Text>
          </Pressable>
        </View>

        {tab === "sessions" ? (
          <>
            <AppCard tone="pure" style={{ padding: 14, gap: 10 }}>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TextInput
                  value={dateInput}
                  onChangeText={setDateInput}
                  onSubmitEditing={() => applyDate(dateInput.trim())}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={theme.colors.onSurfaceVariant}
                  accessibilityLabel="History date YYYY-MM-DD"
                  autoCorrect={false}
                  style={{
                    flex: 1,
                    minHeight: 44,
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    backgroundColor: soft.surfaceInset,
                    color: theme.colors.onSurface,
                    fontSize: 14,
                    ...font("bodyBold"),
                  }}
                />
                <View style={{ width: 82 }}>
                  <AppButton label="Load" variant="secondary" onPress={() => applyDate(dateInput.trim())} />
                </View>
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {quickDates.map((q) => (
                  <Pressable
                    key={q.label}
                    onPress={() => applyDate(q.value)}
                    style={{
                      minHeight: 36,
                      paddingHorizontal: 12,
                      justifyContent: "center",
                      borderRadius: 10,
                      backgroundColor: date === q.value ? theme.accent.container : soft.surfaceInset,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        color: date === q.value ? theme.accent.onContainer : theme.colors.onSurfaceVariant,
                        ...font(date === q.value ? "bodyBold" : "bodyMedium"),
                      }}
                    >
                      {q.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </AppCard>

            <StatusBanner
              tone="info"
              icon="info-outline"
              text="The backend currently exposes attendance history per date (`GET /attendant/dashboard?date=`). Use the date selector above to review any past day."
            />

            {loading && !data ? (
              <LoadingSkeleton count={3} />
            ) : !data || data.sections.length === 0 ? (
              <EmptyState
                icon="history"
                tone="blue"
                title="No sections for this date"
                description="No attendance sections were returned for your assigned college."
              />
            ) : (
              <View style={{ gap: 10 }}>
                {data.sections.map((sec) => (
                  <AppCard key={sec.sectionId} tone="pure" style={{ padding: 15, gap: 10 }}>
                    <Text style={{ color: theme.colors.onSurface, fontSize: 14.5, ...font("bodyBold") }}>
                      {sec.courseTitle} — {sec.className} (Section {sec.sectionLabel})
                    </Text>
                    {(["morning", "afternoon"] as AttendanceSessionSlot[]).map((slot) => {
                      const sess = slot === "morning" ? sec.morningSession : sec.afternoonSession;
                      const meta = getSessionStatusMeta(sess?.sessionStatus ?? null);
                      const perms = getSessionActionPermissions(sess, data.rule.mode);
                      return (
                        <AppCard key={slot} tone="inset" style={{ padding: 12, gap: 6 }}>
                          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                            <Text style={{ color: theme.colors.onSurface, fontSize: 13.5, ...font("bodyBold") }}>
                              {ATTENDANCE_SESSION_SLOT_LABELS[slot]} · {formatDisplayDate(date)}
                            </Text>
                            <StatusPill label={meta.label} tone={meta.tone} compact />
                          </View>
                          {sess ? (
                            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                              P: {sess.presentCount} · A: {sess.absentCount} · L: {sess.lateCount} · E: {sess.excusedCount}
                              {sess.lockedAtIso ? ` · Locked ${formatDisplayDateTime(sess.lockedAtIso)}` : ""}
                            </Text>
                          ) : (
                            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                              No record submitted for this slot.
                            </Text>
                          )}
                          <View style={{ flexDirection: "row", gap: 8 }}>
                            <View style={{ flex: 1 }}>
                              <AppButton
                                label={perms.mode === "apply_correction" ? "Apply Correction" : "View Roster"}
                                variant={perms.mode === "apply_correction" ? "primary" : "secondary"}
                                onPress={() =>
                                  router.push(
                                    `/attendant/roster/${encodeURIComponent(sec.sectionId)}?date=${encodeURIComponent(date)}&slot=${slot}` as never,
                                  )
                                }
                              />
                            </View>
                            {perms.canRequestCorrection && sess ? (
                              <View style={{ flex: 1 }}>
                                <AppButton
                                  label="Correction"
                                  variant="secondary"
                                  icon="lock-open"
                                  onPress={() =>
                                    router.push(
                                      `/attendant/correction/${encodeURIComponent(sess.id)}?date=${encodeURIComponent(date)}&slot=${slot}&sectionLabel=${encodeURIComponent(sec.sectionLabel)}&courseTitle=${encodeURIComponent(sec.courseTitle)}&className=${encodeURIComponent(sec.className)}` as never,
                                    )
                                  }
                                />
                              </View>
                            ) : null}
                          </View>
                        </AppCard>
                      );
                    })}
                  </AppCard>
                ))}
              </View>
            )}
          </>
        ) : !data || data.myCorrectionRequests.length === 0 ? (
          <EmptyState
            icon="rule"
            tone="purple"
            title="No correction requests"
            description="Requests sent to the Principal for locked or missed sessions will appear here with approval outcomes."
          />
        ) : (
          <View style={{ gap: 10 }}>
            {data.myCorrectionRequests.map((req) => {
              const meta = getCorrectionStatusMeta(req.status);
              return (
                <AppCard
                  key={req.id}
                  tone="pure"
                  accentColor={
                    req.status === "approved"
                      ? theme.semantic.goldCrest.primary
                      : req.status === "rejected"
                        ? theme.colors.error
                        : undefined
                  }
                  style={{ padding: 15, gap: 6 }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                    <Text style={{ color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
                      {formatDisplayDate(req.sessionDate)} · {ATTENDANCE_SESSION_SLOT_LABELS[req.sessionSlot]}
                    </Text>
                    <StatusPill label={meta.label} tone={meta.tone} compact />
                  </View>
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyMedium") }}>
                    {req.courseTitle} — {req.className} (Section {req.sectionLabel})
                  </Text>
                  <Text style={{ color: theme.colors.onSurface, fontSize: 13, lineHeight: 18, ...font("bodyRegular") }}>
                    Reason: {req.reason}
                  </Text>
                  {req.decisionReason ? (
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, lineHeight: 17, ...font("bodySemiBold") }}>
                      Principal remark: {req.decisionReason}
                    </Text>
                  ) : null}
                  {req.status === "approved" ? (
                    <AppButton
                      label="Open Session & Apply Correction"
                      icon="edit"
                      onPress={() => {
                        const sec = data.sections.find(
                          (s) =>
                            s.sectionLabel === req.sectionLabel &&
                            s.className === req.className &&
                            s.courseTitle === req.courseTitle,
                        );
                        if (sec) {
                          router.push(
                            `/attendant/roster/${encodeURIComponent(sec.sectionId)}?date=${encodeURIComponent(req.sessionDate)}&slot=${req.sessionSlot}` as never,
                          );
                        } else {
                          applyDate(req.sessionDate);
                          setTab("sessions");
                        }
                      }}
                    />
                  ) : null}
                </AppCard>
              );
            })}
          </View>
        )}
      </FadeInView>
    </ScreenContainer>
  );
}
