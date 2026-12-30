import type { NotificationItem } from "@ddr/contracts";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { EmptyState } from "@/components/empty-state";
import { FadeInView } from "@/components/fade-in-view";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";
import { extractSuperAdminError, useSuperAdminApi } from "@/hooks/use-super-admin-api";
import { markNotificationItemRead, mergeUniqueById } from "@/lib/super-admin-portal";
import { formatDisplayDateTime, getNotificationCategoryMeta } from "@/lib/student-portal";

export default function SuperAdminNotificationsScreen() {
  const { theme, soft, font } = useAppTheme();
  const { runSuperAdminRequest, reverifyNow } = useSuperAdminApi();
  const seqRef = useRef(0);

  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadInbox = useCallback(
    async (targetPage = 1, append = false) => {
      const seq = ++seqRef.current;
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await runSuperAdminRequest((c) =>
          c.listMyNotifications({ page: targetPage, limit: 20 }),
        );
        if (seq !== seqRef.current) return;
        setItems((prev) =>
          append ? mergeUniqueById(prev, res.data.items) : res.data.items,
        );
        setUnreadCount(res.data.unreadCount);
        setPage(res.data.page);
        setHasMore(res.data.hasMore);
      } catch (err) {
        if (seq !== seqRef.current) return;
        const info = extractSuperAdminError(err, "Unable to load notifications.");
        setError(info.message);
        if (info.isAuthError || info.isForbidden) void reverifyNow();
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [reverifyNow, runSuperAdminRequest],
  );

  useEffect(() => {
    void loadInbox(1, false);
  }, [loadInbox]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadInbox(1, false);
    setRefreshing(false);
  };

  const handleMarkRead = async (id: string) => {
    if (busyId) return;
    const seqAtStart = seqRef.current;
    setBusyId(id);
    setError(null);
    try {
      await runSuperAdminRequest((c) => c.markNotificationRead(id));
      // Guard against stale overwrites if refresh/pagination completed mid-flight.
      if (seqAtStart !== seqRef.current) {
        void loadInbox(1, false);
        return;
      }
      const nowIso = new Date().toISOString();
      const wasUnread = items.some((n) => n.id === id && !n.isRead);
      setItems((prev) => markNotificationItemRead(prev, id, nowIso).items);
      if (wasUnread) {
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }
    } catch (err) {
      const info = extractSuperAdminError(err, "Unable to mark notification as read.");
      setError(info.message);
      if (info.isAuthError || info.isForbidden) void reverifyNow();
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    if (markingAll || unreadCount === 0) return;
    const seqAtStart = seqRef.current;
    setMarkingAll(true);
    setError(null);
    try {
      await runSuperAdminRequest((c) => c.markAllNotificationsRead());
      if (seqAtStart !== seqRef.current) {
        void loadInbox(1, false);
        return;
      }
      const nowIso = new Date().toISOString();
      setItems((prev) =>
        prev.map((n) => (n.isRead ? n : { ...n, isRead: true, readAtIso: n.readAtIso ?? nowIso })),
      );
      setUnreadCount(0);
    } catch (err) {
      const info = extractSuperAdminError(err, "Unable to mark all notifications as read.");
      setError(info.message);
      if (info.isAuthError || info.isForbidden) void reverifyNow();
    } finally {
      setMarkingAll(false);
    }
  };

  const visibleItems = filter === "unread" ? items.filter((n) => !n.isRead) : items;

  return (
    <ScreenContainer
      hasFloatingTabBar
      refreshing={refreshing}
      onRefresh={() => void onRefresh()}
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Alerts"
          subtitle={`${unreadCount} unread in-app notification${unreadCount === 1 ? "" : "s"}`}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 14 }}>
        <StatusBanner
          tone="info"
          icon="notifications-none"
          text="In-app inbox only, scoped to your Super Admin account. Broadcast authoring, templates, and OS push (FCM/APNs) are not implemented in the backend."
        />

        {error ? (
          <View style={{ gap: 8 }}>
            <StatusBanner tone="warning" icon="sync-problem" text={error} />
            <AppButton
              label="Retry"
              variant="secondary"
              icon="refresh"
              onPress={() => void loadInbox(1, false)}
            />
          </View>
        ) : null}

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View
            accessibilityRole="tablist"
            style={{
              flex: 1,
              flexDirection: "row",
              backgroundColor: soft.surfaceInset,
              borderRadius: 12,
              padding: 4,
              gap: 4,
            }}
          >
            {(["all", "unread"] as const).map((k) => {
              const active = filter === k;
              return (
                <Pressable
                  key={k}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => setFilter(k)}
                  style={{
                    flex: 1,
                    minHeight: 38,
                    borderRadius: 9,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: active ? soft.surfacePure : "transparent",
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12.5,
                      color: active ? theme.colors.primary : theme.colors.onSurfaceVariant,
                      ...font(active ? "bodyBold" : "bodyMedium"),
                    }}
                  >
                    {k === "all" ? "All" : `Unread (${unreadCount})`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {unreadCount > 0 ? (
            <AppButton
              label={markingAll ? "Marking…" : "Mark All Read"}
              variant="secondary"
              fullWidth={false}
              loading={markingAll}
              disabled={markingAll}
              onPress={() => void handleMarkAllRead()}
            />
          ) : null}
        </View>

        {loading && items.length === 0 ? (
          <LoadingSkeleton count={4} />
        ) : visibleItems.length === 0 ? (
          <EmptyState
            icon="notifications-none"
            tone="blue"
            title={filter === "unread" ? "All caught up" : "No notifications"}
            description="Notifications delivered to your Super Admin account will appear here."
          />
        ) : (
          <View style={{ gap: 10 }}>
            {visibleItems.map((n) => {
              const cat = getNotificationCategoryMeta(n.notificationType);
              return (
                <AppCard
                  key={n.id}
                  tone="pure"
                  accentColor={n.isRead ? undefined : theme.colors.primary}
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
                    <StatusPill label={cat.label} tone={cat.tone} compact />
                    {!n.isRead ? <StatusPill label="Unread" tone="warning" compact /> : null}
                  </View>
                  <Text style={{ color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
                    {n.title}
                  </Text>
                  <Text
                    style={{
                      color: theme.colors.onSurfaceVariant,
                      fontSize: 12.5,
                      lineHeight: 18,
                      ...font("bodyRegular"),
                    }}
                  >
                    {n.body}
                  </Text>
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyRegular") }}>
                    {formatDisplayDateTime(n.createdAtIso)}
                    {n.collegeSlug ? ` · ${n.collegeSlug}` : ""}
                  </Text>
                  {!n.isRead ? (
                    <View style={{ marginTop: 4 }}>
                      <AppButton
                        label={busyId === n.id ? "Marking…" : "Mark as Read"}
                        variant="secondary"
                        fullWidth={false}
                        loading={busyId === n.id}
                        disabled={Boolean(busyId) || markingAll}
                        onPress={() => void handleMarkRead(n.id)}
                      />
                    </View>
                  ) : null}
                </AppCard>
              );
            })}
          </View>
        )}

        {hasMore && !loading ? (
          <AppButton
            label={loadingMore ? "Loading…" : "Load More"}
            variant="secondary"
            loading={loadingMore}
            disabled={loadingMore}
            onPress={() => void loadInbox(page + 1, true)}
          />
        ) : null}
      </FadeInView>
    </ScreenContainer>
  );
}
