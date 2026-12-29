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
import { extractAccountantError, useAccountantApi } from "@/hooks/use-accountant-api";
import {
  applyNotificationMarkAllRead,
  applyNotificationMarkRead,
  mergeUniqueNotifications,
} from "@/lib/accountant-portal";
import { formatDisplayDateTime, getNotificationCategoryMeta } from "@/lib/student-portal";

export default function AccountantNotificationsScreen() {
  const { theme, soft, font } = useAppTheme();
  const { runAccountantRequest } = useAccountantApi();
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
        const res = await runAccountantRequest((c) =>
          c.listMyNotifications({ page: targetPage, limit: 20 }),
        );
        if (seq !== seqRef.current) return;
        setItems((prev) =>
          append ? mergeUniqueNotifications(prev, res.data.items) : res.data.items,
        );
        setUnreadCount(res.data.unreadCount);
        setPage(res.data.page);
        setHasMore(res.data.hasMore);
      } catch (err) {
        if (seq !== seqRef.current) return;
        setError(extractAccountantError(err, "Unable to load notifications.").message);
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [runAccountantRequest],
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
    setBusyId(id);
    setError(null);
    try {
      await runAccountantRequest((c) => c.markNotificationRead(id));
      const nowIso = new Date().toISOString();
      const next = applyNotificationMarkRead(items, unreadCount, id, nowIso);
      setItems(next.items);
      if (next.didChange) {
        setUnreadCount(next.unreadCount);
      }
    } catch (err) {
      setError(extractAccountantError(err, "Unable to mark notification as read.").message);
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    setError(null);
    try {
      await runAccountantRequest((c) => c.markAllNotificationsRead());
      const next = applyNotificationMarkAllRead(items, new Date().toISOString());
      setItems(next.items);
      setUnreadCount(next.unreadCount);
    } catch (err) {
      setError(extractAccountantError(err, "Unable to mark all notifications as read.").message);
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
          title="Notifications"
          subtitle={`${unreadCount} unread in-app alert${unreadCount === 1 ? "" : "s"}`}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 14 }}>
        <StatusBanner
          tone="info"
          icon="notifications-none"
          text="In-app inbox only, scoped to your authenticated Accountant account. OS push notifications (FCM/APNs) are not configured."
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
            description="Account-scoped notifications delivered by the backend will appear here."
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
                  <Text
                    style={{
                      color: theme.colors.onSurfaceVariant,
                      fontSize: 11,
                      ...font("bodyRegular"),
                    }}
                  >
                    {formatDisplayDateTime(n.createdAtIso)}
                  </Text>
                  {!n.isRead ? (
                    <View style={{ flexDirection: "row", paddingTop: 4 }}>
                      <AppButton
                        label={busyId === n.id ? "Saving…" : "Mark Read"}
                        variant="secondary"
                        fullWidth={false}
                        loading={busyId === n.id}
                        disabled={busyId !== null}
                        onPress={() => void handleMarkRead(n.id)}
                      />
                    </View>
                  ) : null}
                </AppCard>
              );
            })}

            {hasMore ? (
              <AppButton
                label={loadingMore ? "Loading…" : "Load Older Notifications"}
                variant="secondary"
                loading={loadingMore}
                disabled={loadingMore}
                onPress={() => void loadInbox(page + 1, true)}
              />
            ) : null}
          </View>
        )}
      </FadeInView>
    </ScreenContainer>
  );
}
