import {
  ATTENDANCE_SESSION_SLOT_LABELS,
  ATTENDANCE_SESSION_STATUS_LABELS,
  type AttendanceSessionDetail,
  type AttendanceSessionSlot,
  type AttendanceSessionStatus,
} from "@ddr/contracts";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { EmptyState } from "@/components/empty-state";
import { CollegeSelector } from "@/components/principal/college-selector";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";
import { extractPrincipalError, usePrincipalApi } from "@/hooks/use-principal-api";
import {
  getCurrentIstDate,
  getSessionStatusMeta,
  isValidIsoDate,
  shiftIsoDate,
} from "@/lib/attendant-portal";
import {
  computePrincipalAttendanceRollup,
  filterPrincipalSessions,
  getPrincipalCollegeMeta,
  type PrincipalCollegeFilter,
} from "@/lib/principal-portal";
import { formatDisplayDate } from "@/lib/student-portal";

const STATUS_FILTERS: Array<"all" | AttendanceSessionStatus> = [
  "all",
  "draft",
  "submitted",
  "locked",
  "attendance_not_given",
  "correction_requested",
  "reopened_for_correction",
  "correction_rejected",
  "locked_after_correction",
];

export default function PrincipalAttendanceScreen() {
  const { theme, soft, font } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { runPrincipalRequest } = usePrincipalApi();
  const seqRef = useRef(0);

  const todayIst = useMemo(() => getCurrentIstDate(), []);
  const [date, setDate] = useState(todayIst);
  const [dateInput, setDateInput] = useState(todayIst);
  const [college, setCollege] = useState<PrincipalCollegeFilter>("all");
  const [slot, setSlot] = useState<"all" | AttendanceSessionSlot>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | AttendanceSessionStatus>("all");
  const [search, setSearch] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);

  const [sessions, setSessions] = useState<AttendanceSessionDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSessions = useCallback(
    async (targetDate: string, isPull = false) => {
      const seq = ++seqRef.current;
      if (isPull) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await runPrincipalRequest((c) =>
          c.getPrincipalAttendanceOverview({
            date: targetDate,
            collegeSlug: college === "all" ? undefined : college,
            status: statusFilter === "all" ? undefined : statusFilter,
          }),
        );
        if (seq !== seqRef.current) return;
        setSessions(res.data.sessions);
      } catch (err) {
        if (seq !== seqRef.current) return;
        setError(extractPrincipalError(err, "Unable to load attendance sessions.").message);
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [college, statusFilter, runPrincipalRequest],
  );

  useEffect(() => {
    void loadSessions(date, false);
  }, [date, loadSessions]);

  const applyDate = (next: string) => {
    if (!isValidIsoDate(next)) {
      setError("Enter a valid date in YYYY-MM-DD format.");
      return;
    }
    setDate(next);
    setDateInput(next);
  };

  const filtered = useMemo(
    () => filterPrincipalSessions(sessions, { college, slot, status: statusFilter, search }),
    [sessions, college, slot, statusFilter, search],
  );
  const rollup = useMemo(() => computePrincipalAttendanceRollup(filtered), [filtered]);
  const activeFilterCount = (slot !== "all" ? 1 : 0) + (statusFilter !== "all" ? 1 : 0);

  const renderSession = useCallback(
    ({ item }: { item: AttendanceSessionDetail }) => {
      const meta = getSessionStatusMeta(item.sessionStatus);
      const colMeta = getPrincipalCollegeMeta(item.collegeSlug);
      const slotLabel = item.sessionSlot
        ? ATTENDANCE_SESSION_SLOT_LABELS[item.sessionSlot]
        : "Session";
      const isNotGiven =
        item.sessionStatus === "attendance_not_given" ||
        item.sessionStatus === "not_submitted";

      return (
        <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
          <AppCard
            tone="pure"
            accentColor={colMeta.accentHex}
            onPress={() =>
              router.push(
                `/principal/attendance/${encodeURIComponent(item.id)}?date=${encodeURIComponent(item.sessionDate)}&collegeSlug=${item.collegeSlug}&sectionId=${encodeURIComponent(item.sectionId)}&courseId=${encodeURIComponent(item.courseId)}` as never,
              )
            }
            style={{ padding: 14, gap: 8 }}
          >
            <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 14.5, ...font("bodyBold") }}>
                  {item.courseTitle} — {item.className} (Sec {item.sectionLabel})
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                  {slotLabel} · {formatDisplayDate(item.sessionDate)}
                </Text>
              </View>
              <CollegeBadge slug={item.collegeSlug} />
            </View>

            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
              <StatusPill label={meta.label} tone={meta.tone} compact />
              {item.autoLocked ? <StatusPill label="Auto-Locked" tone="info" compact /> : null}
            </View>

            {isNotGiven ? (
              <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyMedium") }}>
                Attendance not submitted before deadline (never marked Absent).
              </Text>
            ) : (
              <Text
                style={{
                  color: theme.colors.onSurfaceVariant,
                  fontSize: 12,
                  fontVariant: ["tabular-nums"],
                  ...font("bodyMedium"),
                }}
              >
                Present: {item.presentCount} · Absent: {item.absentCount} · Late: {item.lateCount} · Excused: {item.excusedCount} ({item.totalRecords} recorded)
              </Text>
            )}
          </AppCard>
        </View>
      );
    },
    [theme, font],
  );

  const headerContent = (
    <View style={{ padding: 16, gap: 12 }}>
      {error ? (
        <View style={{ gap: 8 }}>
          <StatusBanner tone="warning" icon="sync-problem" text={error} />
          <AppButton label="Retry" variant="secondary" icon="refresh" onPress={() => void loadSessions(date, true)} />
        </View>
      ) : null}

      <CollegeSelector value={college} onChange={setCollege} />

      {/* Compact Date Bar */}
      <AppCard tone="pure" style={{ padding: 12, gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous date"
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
              paddingHorizontal: 10,
              textAlign: "center",
              backgroundColor: soft.surfaceInset,
              color: theme.colors.onSurface,
              fontSize: 14,
              fontVariant: ["tabular-nums"],
              ...font("bodyBold"),
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next date"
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
          <View style={{ flex: 0.8 }}>
            <AppButton
              label="Go"
              variant="secondary"
              onPress={() => applyDate(dateInput.trim())}
            />
          </View>
          <View style={{ flex: 1 }}>
            <AppButton label="Today" variant={date === todayIst ? "primary" : "secondary"} onPress={() => applyDate(todayIst)} />
          </View>
          <View style={{ flex: 1.1 }}>
            <AppButton
              label={activeFilterCount > 0 ? `Filters (${activeFilterCount})` : "Filters"}
              variant="secondary"
              icon="filter-list"
              onPress={() => setFilterOpen(true)}
            />
          </View>
        </View>
      </AppCard>

      {/* Search */}
      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder="Search course, class, or section…"
        placeholderTextColor={theme.colors.onSurfaceVariant}
        accessibilityLabel="Search attendance sessions"
        autoCorrect={false}
        style={{
          minHeight: 46,
          borderRadius: 14,
          paddingHorizontal: 14,
          backgroundColor: soft.surfaceInset,
          color: theme.colors.onSurface,
          fontSize: 14,
          ...font("bodyRegular"),
        }}
      />

      {/* Slot Segmented Switch */}
      <View style={{ flexDirection: "row", gap: 6 }}>
        {(["all", "morning", "afternoon"] as const).map((opt) => {
          const active = slot === opt;
          return (
            <Pressable
              key={opt}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setSlot(opt)}
              style={{
                flex: 1,
                minHeight: 40,
                borderRadius: 12,
                alignItems: "center",
                justifyContent: "center",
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
                {opt === "all" ? "Both Slots" : ATTENDANCE_SESSION_SLOT_LABELS[opt]}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Summary Badges */}
      <AppCard tone="inset" style={{ padding: 12, gap: 6 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          <StatusPill
            label={`Attendance: ${rollup.overallAttendancePct === null ? "—" : `${rollup.overallAttendancePct.toFixed(1)}%`}`}
            tone="info"
            compact
          />
          <StatusPill label={`P: ${rollup.presentCount}`} tone="success" compact />
          <StatusPill label={`A: ${rollup.absentCount}`} tone="error" compact />
          <StatusPill label={`L: ${rollup.lateCount}`} tone="gold" compact />
          <StatusPill label={`E: ${rollup.excusedCount}`} tone="blue" compact />
          <StatusPill label={`Not Given: ${rollup.notGivenCount}`} tone="neutral" compact />
          <StatusPill label={`Draft: ${rollup.draftCount}`} tone="neutral" compact />
        </View>
        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyRegular") }}>
          Attendance Not Given and Draft sessions are excluded from Absent totals.
        </Text>
      </AppCard>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: soft.canvas }}>
      <View style={{ zIndex: 20 }}>
        <CurvedHero
          title="Attendance"
          subtitle={`${formatDisplayDate(date)} · Monitoring (read-only)`}
          trailing={<SoftThemeToggle onHero />}
        />
      </View>

      {loading && sessions.length === 0 ? (
        <View style={{ padding: 16 }}>
          <LoadingSkeleton count={4} />
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={renderSession}
          ListHeaderComponent={headerContent}
          ListFooterComponent={
            <View style={{ height: Math.max(110, insets.bottom + 96) }} />
          }
          ListEmptyComponent={
            <View style={{ paddingHorizontal: 16 }}>
              <EmptyState
                icon="fact-check"
                tone="blue"
                title="No attendance records found"
                description="No sessions match the selected college, date, slot, or status filters."
              />
            </View>
          }
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={7}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadSessions(date, true)}
              tintColor={theme.colors.primary}
              colors={[theme.colors.primary]}
            />
          }
        />
      )}

      {/* Filter Modal */}
      <Modal
        visible={filterOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setFilterOpen(false)}
      >
        <Pressable
          onPress={() => setFilterOpen(false)}
          style={{ flex: 1, backgroundColor: "rgba(15, 23, 42, 0.5)", justifyContent: "flex-end" }}
        >
          <Pressable
            onPress={() => {}}
            style={{
              backgroundColor: soft.surfacePure,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 20,
              paddingBottom: Math.max(24, insets.bottom + 16),
              gap: 14,
              maxHeight: "75%",
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 17, ...font("displayBold") }}>
                Filter Sessions
              </Text>
              <Pressable onPress={() => setFilterOpen(false)} accessibilityLabel="Close filters">
                <MaterialIcons name="close" size={24} color={theme.colors.onSurface} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ gap: 8 }}>
              <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyBold") }}>
                Session Status
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {STATUS_FILTERS.map((st) => {
                  const selected = statusFilter === st;
                  return (
                    <Pressable
                      key={st}
                      onPress={() => setStatusFilter(st)}
                      style={{
                        minHeight: 40,
                        paddingHorizontal: 12,
                        borderRadius: 12,
                        justifyContent: "center",
                        backgroundColor: selected ? theme.colors.primary : soft.surfaceInset,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          color: selected ? "#FFFFFF" : theme.colors.onSurface,
                          ...font(selected ? "bodyBold" : "bodyMedium"),
                        }}
                      >
                        {st === "all" ? "All Statuses" : ATTENDANCE_SESSION_STATUS_LABELS[st]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <AppButton
                  label="Clear Filters"
                  variant="secondary"
                  onPress={() => {
                    setStatusFilter("all");
                    setSlot("all");
                    setSearch("");
                    setFilterOpen(false);
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <AppButton label="Apply" onPress={() => setFilterOpen(false)} />
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
