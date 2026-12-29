import type { NotificationItem, PublicNotice } from "@ddr/contracts";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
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
import { isSafeExternalUrl, publicApi, resolveMediaUrl } from "@/lib/public-api";
import {
  formatDisplayDate,
  formatDisplayDateTime,
  getNotificationCategoryMeta,
} from "@/lib/student-portal";

export default function AttendantNotificationsScreen() {
  const { theme, soft, font } = useAppTheme();
  const { user, runAttendantRequest } = useAttendantApi();
  const seqRef = useRef(0);

  const [tab, setTab] = useState<"inbox" | "notices">("inbox");
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [notices, setNotices] = useState<PublicNotice[]>([]);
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
        const res = await runAttendantRequest((c) =>
          c.listMyNotifications({ page: targetPage, limit: 20 }),
        );
        if (seq !== seqRef.current) return;
        setItems((prev) => (append ? [...prev, ...res.data.items] : res.data.items));
        setUnreadCount(res.data.unreadCount);
        setPage(res.data.page);
        setHasMore(res.data.hasMore);
      } catch (err) {
        if (seq !== seqRef.current) return;
        setError(extractAttendantError(err, "Unable to load notifications.").message);
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [runAttendantRequest],
  );

  const loadNotices = useCallback(async () => {
    try {
      const res = await publicApi.fetchNotices({
        collegeSlug: user?.attendant?.collegeSlug,
        limit: 30,
      });
      setNotices(res);
    } catch {
      // Non-fatal alongside inbox
    }
  }, [user]);

  useEffect(() => {
    void Promise.all([loadInbox(1, false), loadNotices()]);
  }, [loadInbox, loadNotices]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadInbox(1, false), loadNotices()]);
    setRefreshing(false);
  };

  const handleMarkRead = async (id: string) => {
    if (busyId) return;
    setBusyId(id);
    try {
      await runAttendantRequest((c) => c.markNotificationRead(id));
      setItems((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true, readAtIso: new Date().toISOString() } : n)),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch (err) {
      setError(extractAttendantError(err, "Unable to mark notification read.").message);
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    try {
      await runAttendantRequest((c) => c.markAllNotificationsRead());
      const nowIso = new Date().toISOString();
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true, readAtIso: n.readAtIso ?? nowIso })));
      setUnreadCount(0);
    } catch (err) {
      setError(extractAttendantError(err, "Unable to mark all read.").message);
    } finally {
      setMarkingAll(false);
    }
  };

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/attendant/more" as never);
  };

  return (
    <ScreenContainer
      refreshing={refreshing}
      onRefresh={() => void onRefresh()}
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Notifications"
          subtitle={unreadCount > 0 ? `${unreadCount} unread update(s)` : "In-app inbox & college notices"}
          showBack
          onBack={handleBack}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        {error ? <StatusBanner tone="warning" text={error} /> : null}

        <View
          accessibilityRole="tablist"
          style={{ flexDirection: "row", backgroundColor: soft.surfaceInset, borderRadius: 16, padding: 4, gap: 4 }}
        >
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === "inbox" }}
            onPress={() => setTab("inbox")}
            style={{
              flex: 1,
              minHeight: 44,
              borderRadius: 12,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: tab === "inbox" ? soft.surfacePure : "transparent",
              boxShadow: tab === "inbox" ? soft.shadowRaisedSm : undefined,
            }}
          >
            <Text
              style={{
                fontSize: 13,
                color: tab === "inbox" ? theme.colors.primary : theme.colors.onSurfaceVariant,
                ...font(tab === "inbox" ? "bodyBold" : "bodyMedium"),
              }}
            >
              My Inbox{unreadCount > 0 ? ` (${unreadCount})` : ""}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === "notices" }}
            onPress={() => setTab("notices")}
            style={{
              flex: 1,
              minHeight: 44,
              borderRadius: 12,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: tab === "notices" ? soft.surfacePure : "transparent",
              boxShadow: tab === "notices" ? soft.shadowRaisedSm : undefined,
            }}
          >
            <Text
              style={{
                fontSize: 13,
                color: tab === "notices" ? theme.colors.primary : theme.colors.onSurfaceVariant,
                ...font(tab === "notices" ? "bodyBold" : "bodyMedium"),
              }}
            >
              Announcements
            </Text>
          </Pressable>
        </View>

        {tab === "inbox" ? (
          <>
            {unreadCount > 0 ? (
              <AppButton
                label={markingAll ? "Marking All…" : "Mark All as Read"}
                variant="secondary"
                icon="done-all"
                loading={markingAll}
                disabled={markingAll}
                onPress={() => void handleMarkAllRead()}
              />
            ) : null}

            {loading && items.length === 0 ? (
              <LoadingSkeleton count={3} />
            ) : items.length === 0 ? (
              <EmptyState
                icon="notifications-none"
                tone="gold"
                title="No notifications yet"
                description="Principal instructions and correction approval updates will appear here."
              />
            ) : (
              <View style={{ gap: 10 }}>
                {items.map((n) => {
                  const meta = getNotificationCategoryMeta(n.notificationType);
                  return (
                    <AppCard
                      key={n.id}
                      tone="pure"
                      accentColor={!n.isRead ? theme.colors.primary : undefined}
                      style={{ padding: 15, gap: 8 }}
                    >
                      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <View style={{ flexDirection: "row", gap: 6 }}>
                          <StatusPill label={meta.label} tone={meta.tone} compact />
                          {!n.isRead ? <StatusPill label="Unread" tone="violet" compact /> : null}
                        </View>
                        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyMedium") }}>
                          {formatDisplayDateTime(n.createdAtIso)}
                        </Text>
                      </View>
                      <Text style={{ color: theme.colors.onSurface, fontSize: 14.5, ...font("bodyBold") }}>
                        {n.title}
                      </Text>
                      <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13, lineHeight: 19, ...font("bodyRegular") }}>
                        {n.body}
                      </Text>
                      {!n.isRead ? (
                        <AppButton
                          label={busyId === n.id ? "Saving…" : "Mark as Read"}
                          variant="secondary"
                          icon="check"
                          loading={busyId === n.id}
                          disabled={busyId === n.id}
                          onPress={() => void handleMarkRead(n.id)}
                        />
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
            <StatusBanner
              tone="info"
              icon="notifications-paused"
              text="OS push notifications are not yet configured in this build. Pull down to refresh your in-app inbox."
            />
          </>
        ) : notices.length === 0 ? (
          <EmptyState
            icon="campaign"
            tone="purple"
            title="No announcements yet"
            description="Published college notices and circulars will appear here."
          />
        ) : (
          <View style={{ gap: 10 }}>
            {notices.map((notice) => (
              <AppCard key={notice.id} tone="pure" style={{ padding: 15, gap: 8 }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <StatusPill label={notice.category} tone="purple" compact />
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyMedium") }}>
                    {formatDisplayDate(notice.publishedAtIso)}
                  </Text>
                </View>
                <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("bodyBold") }}>
                  {notice.title}
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13, lineHeight: 19, ...font("bodyRegular") }}>
                  {notice.summary}
                </Text>
                {notice.attachmentUrl ? (
                  <AppButton
                    label="Open Attachment"
                    variant="secondary"
                    icon="open-in-new"
                    onPress={() => {
                      const resolved = resolveMediaUrl(notice.attachmentUrl);
                      if (resolved && isSafeExternalUrl(resolved)) {
                        void Linking.openURL(resolved).catch(() =>
                          setError("Unable to open attachment link."),
                        );
                      } else {
                        setError("Attachment link is unavailable or invalid.");
                      }
                    }}
                  />
                ) : null}
              </AppCard>
            ))}
          </View>
        )}
      </FadeInView>
    </ScreenContainer>
  );
}
