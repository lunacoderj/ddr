import {
  ATTENDANCE_SESSION_SLOT_LABELS,
  type AttendanceCorrectionRequestItem,
  type AttendanceCorrectionStatus,
} from "@ddr/contracts";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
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
import { getCorrectionStatusMeta } from "@/lib/attendant-portal";
import { getPrincipalCollegeMeta, type PrincipalCollegeFilter } from "@/lib/principal-portal";
import { formatDisplayDate, formatDisplayDateTime } from "@/lib/student-portal";

const STATUS_TABS: Array<{ key: AttendanceCorrectionStatus; label: string }> = [
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "completed", label: "Completed" },
];

export default function PrincipalCorrectionsListScreen() {
  const { theme, soft, font } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { runPrincipalRequest } = usePrincipalApi();
  const seqRef = useRef(0);
  const mountedRef = useRef(false);

  const [statusTab, setStatusTab] = useState<AttendanceCorrectionStatus>("pending");
  const [college, setCollege] = useState<PrincipalCollegeFilter>("all");
  const [items, setItems] = useState<AttendanceCorrectionRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRequests = useCallback(
    async (isPull = false) => {
      const seq = ++seqRef.current;
      if (isPull) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await runPrincipalRequest((c) =>
          c.listAttendanceCorrectionRequests({
            collegeSlug: college === "all" ? undefined : college,
            status: statusTab,
          }),
        );
        if (seq !== seqRef.current) return;
        setItems(res.data);
      } catch (err) {
        if (seq !== seqRef.current) return;
        setError(extractPrincipalError(err, "Unable to load correction requests.").message);
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [college, statusTab, runPrincipalRequest],
  );

  useEffect(() => {
    void loadRequests(false);
  }, [loadRequests]);

  useFocusEffect(
    useCallback(() => {
      if (!mountedRef.current) {
        mountedRef.current = true;
        return;
      }
      void loadRequests(true);
    }, [loadRequests]),
  );

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/principal/more" as never);
  };

  const renderItem = useCallback(
    ({ item }: { item: AttendanceCorrectionRequestItem }) => {
      const meta = getCorrectionStatusMeta(item.status);
      const colMeta = getPrincipalCollegeMeta(item.collegeSlug);
      return (
        <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
          <AppCard
            tone="pure"
            accentColor={colMeta.accentHex}
            onPress={() =>
              router.push(`/principal/corrections/${encodeURIComponent(item.id)}` as never)
            }
            style={{ padding: 15, gap: 6 }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <Text style={{ flex: 1, color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
                {item.courseTitle} — {item.className} (Sec {item.sectionLabel})
              </Text>
              <CollegeBadge slug={item.collegeSlug} />
            </View>
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyMedium") }}>
              {formatDisplayDate(item.sessionDate)} · {ATTENDANCE_SESSION_SLOT_LABELS[item.sessionSlot]} · By {item.requestedByName}
            </Text>
            <Text numberOfLines={2} style={{ color: theme.colors.onSurface, fontSize: 13, lineHeight: 18, ...font("bodyRegular") }}>
              {item.reason}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingTop: 2 }}>
              <StatusPill label={meta.label} tone={meta.tone} compact />
              <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyRegular") }}>
                {formatDisplayDateTime(item.createdAtIso)}
              </Text>
            </View>
          </AppCard>
        </View>
      );
    },
    [theme, font],
  );

  const listHeader = (
    <View style={{ padding: 16, gap: 12 }}>
      {error ? (
        <View style={{ gap: 8 }}>
          <StatusBanner tone="warning" icon="sync-problem" text={error} />
          <AppButton label="Retry" variant="secondary" icon="refresh" onPress={() => void loadRequests(true)} />
        </View>
      ) : null}

      <CollegeSelector value={college} onChange={setCollege} />

      <View
        accessibilityRole="tablist"
        style={{
          flexDirection: "row",
          backgroundColor: soft.surfaceInset,
          borderRadius: 14,
          padding: 4,
          gap: 4,
        }}
      >
        {STATUS_TABS.map((t) => {
          const active = statusTab === t.key;
          return (
            <Pressable
              key={t.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => setStatusTab(t.key)}
              style={{
                flex: 1,
                minHeight: 40,
                borderRadius: 10,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: active ? soft.surfacePure : "transparent",
                boxShadow: active ? soft.shadowRaisedSm : undefined,
              }}
            >
              <Text
                numberOfLines={1}
                style={{
                  fontSize: 12,
                  color: active ? theme.colors.primary : theme.colors.onSurfaceVariant,
                  ...font(active ? "bodyBold" : "bodyMedium"),
                }}
              >
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: soft.canvas }}>
      <View style={{ zIndex: 20 }}>
        <CurvedHero
          title="Correction Requests"
          subtitle="Approve or reject attendant unlock requests."
          showBack
          onBack={handleBack}
          trailing={<SoftThemeToggle onHero />}
        />
      </View>

      {loading && items.length === 0 ? (
        <View style={{ padding: 16 }}>
          <LoadingSkeleton count={4} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          ListHeaderComponent={listHeader}
          ListFooterComponent={<View style={{ height: Math.max(36, insets.bottom + 24) }} />}
          ListEmptyComponent={
            <View style={{ paddingHorizontal: 16 }}>
              <EmptyState
                icon="rule"
                tone="purple"
                title={`No ${statusTab} correction requests`}
                description="Requests matching this status and college filter will appear here."
              />
            </View>
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadRequests(true)}
              tintColor={theme.colors.primary}
              colors={[theme.colors.primary]}
            />
          }
        />
      )}
    </View>
  );
}
