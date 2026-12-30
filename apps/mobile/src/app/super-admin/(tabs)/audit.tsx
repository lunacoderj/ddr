import {
  AUDIT_MODULE_LABELS,
  type AccountStatus,
  type AccountStatusHistoryRecord,
  type AdminActionHistoryRecord,
  type AuditEventSummary,
  type AuditModule,
  type AuditOutcome,
  type AuditOverviewStats,
  type CollegeSlug,
} from "@ddr/contracts";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { EmptyState } from "@/components/empty-state";
import { FadeInView } from "@/components/fade-in-view";
import { PrincipalStatCard } from "@/components/principal/stat-card";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";
import { extractSuperAdminError, useSuperAdminApi } from "@/hooks/use-super-admin-api";
import {
  SUPER_ADMIN_COLLEGES,
  formatCount,
  getAuditOutcomeMeta,
  mergeUniqueById,
} from "@/lib/super-admin-portal";
import { formatDisplayDateTime } from "@/lib/student-portal";

type AuditTab = "events" | "actions" | "status";

const OUTCOME_FILTERS: ReadonlyArray<{ value: AuditOutcome | "all"; label: string }> = [
  { value: "all", label: "All" },
  { value: "success", label: "Success" },
  { value: "failure", label: "Failure" },
  { value: "info", label: "Info" },
];

const MODULE_FILTERS: ReadonlyArray<{ value: AuditModule | "all"; label: string }> = [
  { value: "all", label: "All" },
  { value: "auth", label: "Auth" },
  { value: "academic", label: "Academic" },
  { value: "students", label: "Students" },
  { value: "faculty", label: "Faculty" },
  { value: "attendance", label: "Attendance" },
  { value: "fees", label: "Fees" },
  { value: "administration", label: "Admin" },
  { value: "workstations", label: "Workstations" },
  { value: "imports", label: "Imports" },
];

const STATUS_FILTERS: ReadonlyArray<{ value: AccountStatus | "all"; label: string }> = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "pending", label: "Pending" },
  { value: "suspended", label: "Suspended" },
  { value: "deactivated", label: "Deactivated" },
];

export default function SuperAdminAuditScreen() {
  const { theme, soft, font } = useAppTheme();
  const { runSuperAdminRequest, reverifyNow } = useSuperAdminApi();

  const seqRef = useRef(0);
  const mountedRef = useRef(false);

  const [tab, setTab] = useState<AuditTab>("events");
  const [searchDraft, setSearchDraft] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [outcomeFilter, setOutcomeFilter] = useState<AuditOutcome | "all">("all");
  const [moduleFilter, setModuleFilter] = useState<AuditModule | "all">("all");
  const [collegeFilter, setCollegeFilter] = useState<CollegeSlug | "all">("all");
  const [statusFilter, setStatusFilter] = useState<AccountStatus | "all">("all");

  const [overview, setOverview] = useState<AuditOverviewStats | null>(null);
  const [events, setEvents] = useState<AuditEventSummary[]>([]);
  const [actions, setActions] = useState<AdminActionHistoryRecord[]>([]);
  const [statusHistory, setStatusHistory] = useState<AccountStatusHistoryRecord[]>([]);

  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const res = await runSuperAdminRequest((c) => c.adminGetAuditOverview());
      setOverview(res.data);
    } catch {
      setOverview(null);
    }
  }, [runSuperAdminRequest]);

  const loadList = useCallback(
    async (targetPage = 1, append = false) => {
      const seq = ++seqRef.current;
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      try {
        if (tab === "events") {
          const res = await runSuperAdminRequest((c) =>
            c.adminListAuditEvents({
              page: targetPage,
              limit: 20,
              search: searchQuery || undefined,
              module: moduleFilter === "all" ? undefined : moduleFilter,
              outcome: outcomeFilter === "all" ? undefined : outcomeFilter,
              collegeSlug: collegeFilter === "all" ? undefined : collegeFilter,
            }),
          );
          if (seq !== seqRef.current) return;
          setEvents((prev) =>
            append ? mergeUniqueById(prev, res.data.items) : res.data.items,
          );
          setPage(res.data.page);
          setHasMore(res.data.hasMore);
        } else if (tab === "actions") {
          const res = await runSuperAdminRequest((c) =>
            c.adminListAdminActionHistory({
              page: targetPage,
              limit: 20,
              search: searchQuery || undefined,
              collegeSlug: collegeFilter === "all" ? undefined : collegeFilter,
            }),
          );
          if (seq !== seqRef.current) return;
          setActions((prev) =>
            append ? mergeUniqueById(prev, res.data.items) : res.data.items,
          );
          setPage(res.data.page);
          setHasMore(res.data.hasMore);
        } else {
          const res = await runSuperAdminRequest((c) =>
            c.adminListAccountStatusHistory({
              page: targetPage,
              limit: 20,
              search: searchQuery || undefined,
              newStatus: statusFilter === "all" ? undefined : statusFilter,
            }),
          );
          if (seq !== seqRef.current) return;
          setStatusHistory((prev) =>
            append ? mergeUniqueById(prev, res.data.items) : res.data.items,
          );
          setPage(res.data.page);
          setHasMore(res.data.hasMore);
        }
      } catch (err) {
        if (seq !== seqRef.current) return;
        const info = extractSuperAdminError(err, "Unable to load audit history.");
        setError(info.message);
        if (info.isAuthError || info.isForbidden) void reverifyNow();
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [collegeFilter, moduleFilter, outcomeFilter, reverifyNow, runSuperAdminRequest, searchQuery, statusFilter, tab],
  );

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    void loadList(1, false);
  }, [loadList]);

  useFocusEffect(
    useCallback(() => {
      if (!mountedRef.current) {
        mountedRef.current = true;
        return;
      }
      void loadOverview();
    }, [loadOverview]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadOverview(), loadList(1, false)]);
    setRefreshing(false);
  };

  const renderChip = (label: string, active: boolean, onPress: () => void, key: string) => (
    <Pressable
      key={key}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={{
        minHeight: 34,
        paddingHorizontal: 11,
        borderRadius: 999,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: active ? theme.colors.primary : soft.surfaceInset,
        borderWidth: 1,
        borderColor: active ? theme.colors.primary : soft.borderSubtle,
      }}
    >
      <Text
        style={{
          fontSize: 11.5,
          color: active ? "#FFFFFF" : theme.colors.onSurfaceVariant,
          ...font(active ? "bodyBold" : "bodyMedium"),
        }}
      >
        {label}
      </Text>
    </Pressable>
  );

  return (
    <ScreenContainer
      hasFloatingTabBar
      refreshing={refreshing}
      onRefresh={() => void onRefresh()}
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Audit History"
          subtitle="Append-only institutional event log (read-only)."
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 14 }}>
        <StatusBanner
          tone="info"
          icon="shield"
          text="Audit records are strictly append-only and redacted server-side. Editing or deleting logs is not permitted."
        />

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          <PrincipalStatCard
            label="Total Events"
            value={formatCount(overview?.totalEvents)}
            sublabel={
              overview ? `${formatCount(overview.eventsLast24h)} in last 24h` : "Unavailable"
            }
            icon="history"
            accentColor="#4C1D95"
          />
          <PrincipalStatCard
            label="Failures (7d)"
            value={formatCount(overview?.failureEventsLast7d)}
            sublabel={
              overview
                ? `${formatCount(overview.distinctActorsLast30d)} actors (30d)`
                : "Unavailable"
            }
            icon="error-outline"
            accentColor="#B91C1C"
          />
        </View>

        <View
          accessibilityRole="tablist"
          style={{
            flexDirection: "row",
            backgroundColor: soft.surfaceInset,
            borderRadius: 12,
            padding: 4,
            gap: 4,
          }}
        >
          {(
            [
              { id: "events", label: "Events" },
              { id: "actions", label: "Admin Actions" },
              { id: "status", label: "Status History" },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setTab(item.id)}
                style={{
                  flex: 1,
                  minHeight: 40,
                  borderRadius: 9,
                  alignItems: "center",
                  justifyContent: "center",
                  paddingHorizontal: 6,
                  backgroundColor: active ? soft.surfacePure : "transparent",
                }}
              >
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={{
                    fontSize: 12,
                    color: active ? theme.colors.primary : theme.colors.onSurfaceVariant,
                    ...font(active ? "bodyBold" : "bodyMedium"),
                  }}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <AppCard tone="pure" style={{ padding: 12, gap: 10 }}>
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <TextInput
              value={searchDraft}
              onChangeText={setSearchDraft}
              placeholder="Search action, actor, or reason…"
              placeholderTextColor={theme.colors.onSurfaceVariant}
              returnKeyType="search"
              onSubmitEditing={() => setSearchQuery(searchDraft.trim())}
              style={{
                flex: 1,
                minHeight: 42,
                paddingHorizontal: 12,
                borderRadius: 10,
                backgroundColor: soft.surfaceInset,
                color: theme.colors.onSurface,
                fontSize: 13,
                ...font("bodyRegular"),
              }}
            />
            <AppButton
              label="Apply"
              fullWidth={false}
              variant="secondary"
              onPress={() => setSearchQuery(searchDraft.trim())}
            />
          </View>

          {tab === "events" ? (
            <>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {OUTCOME_FILTERS.map((f) =>
                  renderChip(f.label, outcomeFilter === f.value, () => setOutcomeFilter(f.value), `o-${f.value}`),
                )}
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {MODULE_FILTERS.map((f) =>
                  renderChip(f.label, moduleFilter === f.value, () => setModuleFilter(f.value), `m-${f.value}`),
                )}
              </View>
            </>
          ) : null}

          {tab === "events" || tab === "actions" ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {renderChip("All Colleges", collegeFilter === "all", () => setCollegeFilter("all"), "c-all")}
              {SUPER_ADMIN_COLLEGES.map((col) =>
                renderChip(
                  col.shortLabel,
                  collegeFilter === col.slug,
                  () => setCollegeFilter(col.slug),
                  `c-${col.slug}`,
                ),
              )}
            </View>
          ) : null}

          {tab === "status" ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {STATUS_FILTERS.map((f) =>
                renderChip(f.label, statusFilter === f.value, () => setStatusFilter(f.value), `s-${f.value}`),
              )}
            </View>
          ) : null}
        </AppCard>

        {error ? (
          <View style={{ gap: 8 }}>
            <StatusBanner tone="warning" icon="sync-problem" text={error} />
            <AppButton
              label="Retry"
              variant="secondary"
              icon="refresh"
              onPress={() => void loadList(1, false)}
            />
          </View>
        ) : null}

        {loading ? (
          <LoadingSkeleton count={4} />
        ) : tab === "events" ? (
          events.length === 0 ? (
            <EmptyState
              icon="history"
              tone="purple"
              title="No audit events match"
              description="Try adjusting your search or filter selections."
            />
          ) : (
            <View style={{ gap: 10 }}>
              {events.map((ev) => {
                const outcome = getAuditOutcomeMeta(ev.outcome);
                return (
                  <AppCard
                    key={ev.id}
                    tone="pure"
                    onPress={() => router.push(`/super-admin/audit/${ev.id}` as never)}
                    accessibilityLabel={`View audit event ${ev.action}`}
                    style={{ padding: 14, gap: 6 }}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                      }}
                    >
                      <StatusPill
                        label={AUDIT_MODULE_LABELS[ev.module] ?? ev.module}
                        tone="info"
                        compact
                      />
                      <StatusPill label={outcome.label} tone={outcome.tone} compact />
                    </View>
                    <Text style={{ color: theme.colors.onSurface, fontSize: 13.5, ...font("bodyBold") }}>
                      {ev.action}
                    </Text>
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                      {ev.entityType}
                      {ev.actorName ? ` · Actor: ${ev.actorName}` : ""}
                      {ev.collegeSlug ? ` · ${ev.collegeSlug}` : ""}
                    </Text>
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyRegular") }}>
                      {formatDisplayDateTime(ev.createdAtIso)}
                      {ev.hasPreviousState || ev.hasNewState ? " · Has state snapshot" : ""}
                    </Text>
                  </AppCard>
                );
              })}
            </View>
          )
        ) : tab === "actions" ? (
          actions.length === 0 ? (
            <EmptyState
              icon="admin-panel-settings"
              tone="blue"
              title="No admin actions found"
              description="Recorded administrative actions matching your filters will appear here."
            />
          ) : (
            <View style={{ gap: 10 }}>
              {actions.map((item) => (
                <AppCard key={item.id} tone="pure" style={{ padding: 14, gap: 6 }}>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <Text
                      style={{
                        flex: 1,
                        color: theme.colors.onSurface,
                        fontSize: 13.5,
                        ...font("bodyBold"),
                      }}
                    >
                      {item.actionType}
                    </Text>
                    {item.collegeSlug ? (
                      <StatusPill label={item.collegeSlug} tone="neutral" compact />
                    ) : null}
                  </View>
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
                    {item.reason}
                  </Text>
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                    {item.actorName ? `By: ${item.actorName}` : "System"}
                    {item.targetName ? ` → ${item.targetName}` : ""}
                    {` · ${formatDisplayDateTime(item.performedAtIso)}`}
                  </Text>
                </AppCard>
              ))}
            </View>
          )
        ) : statusHistory.length === 0 ? (
          <EmptyState
            icon="manage-accounts"
            tone="teal"
            title="No account status changes"
            description="Account activation, suspension, and deactivation history will appear here."
          />
        ) : (
          <View style={{ gap: 10 }}>
            {statusHistory.map((item) => (
              <AppCard key={item.id} tone="pure" style={{ padding: 14, gap: 6 }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <Text
                    style={{
                      flex: 1,
                      color: theme.colors.onSurface,
                      fontSize: 13.5,
                      ...font("bodyBold"),
                    }}
                  >
                    {item.userName}
                  </Text>
                  <StatusPill
                    label={item.newStatus}
                    tone={item.newStatus === "active" ? "success" : "warning"}
                    compact
                  />
                </View>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyMedium") }}>
                  {item.previousStatus ?? "initial"} → {item.newStatus}
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                  {item.reason}
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyRegular") }}>
                  {item.changedByName ? `Changed by: ${item.changedByName}` : "System"} ·{" "}
                  {formatDisplayDateTime(item.changedAtIso)}
                </Text>
              </AppCard>
            ))}
          </View>
        )}

        {hasMore && !loading ? (
          <AppButton
            label={loadingMore ? "Loading…" : "Load More"}
            variant="secondary"
            loading={loadingMore}
            disabled={loadingMore}
            onPress={() => void loadList(page + 1, true)}
          />
        ) : null}
      </FadeInView>
    </ScreenContainer>
  );
}
