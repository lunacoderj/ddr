import type { NotificationItem, PublicNotice } from "@ddr/contracts";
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
import { extractStudentError, useStudentApi } from "@/hooks/use-student-api";
import { isSafeExternalUrl, publicApi, resolveMediaUrl } from "@/lib/public-api";
import {
  formatDisplayDate,
  formatDisplayDateTime,
  getNotificationCategoryMeta,
} from "@/lib/student-portal";

type InboxTab = "inbox" | "notices";
const PAGE_SIZE = 20;

export default function StudentNotificationsScreen() {
  const { theme, soft, font } = useAppTheme();
  const { user, runStudentRequest } = useStudentApi();
  const seqRef = useRef(0);

  const [tab, setTab] = useState<InboxTab>("inbox");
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
        const res = await runStudentRequest((c) =>
          c.listMyNotifications({ page: targetPage, limit: PAGE_SIZE }),
        );
        if (seq !== seqRef.current) return;
        setItems((prev) => (append ? [...prev, ...res.data.items] : res.data.items));
        setUnreadCount(res.data.unreadCount);
        setPage(res.data.page);
        setHasMore(res.data.hasMore);
      } catch (err) {
        if (seq !== seqRef.current) return;
        setError(extractStudentError(err, "Unable to load notifications.").message);
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [runStudentRequest],
  );

  const loadNotices = useCallback(async () => {
    setError(null);
    const collegeSlug = user?.student?.collegeSlug ?? user?.collegeSlugs[0];
    try {
      const res = await publicApi.fetchNotices({ collegeSlug, limit: 30 });
      setNotices(res);
    } catch (err) {
      setError(extractStudentError(err, "Unable to load college notices.").message);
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

  const handleMarkRead = async (notificationId: string) => {
    if (busyId) return;
    setBusyId(notificationId);
    setError(null);
    try {
      await runStudentRequest((c) => c.markNotificationRead(notificationId));
      setItems((prev) =>
        prev.map((n) =>
          n.id === notificationId && !n.isRead
            ? { ...n, isRead: true, readAtIso: new Date().toISOString() }
            : n,
        ),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch (err) {
      setError(extractStudentError(err, "Unable to mark notification read.").message);
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    setError(null);
    try {
      await runStudentRequest((c) => c.markAllNotificationsRead());
      const nowIso = new Date().toISOString();
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true, readAtIso: n.readAtIso ?? nowIso })));
      setUnreadCount(0);
    } catch (err) {
      setError(extractStudentError(err, "Unable to mark all notifications read.").message);
    } finally {
      setMarkingAll(false);
    }
  };

  const openSafeAttachment = async (rawUrl: string | null) => {
    const resolved = resolveMediaUrl(rawUrl);
    if (!resolved || !isSafeExternalUrl(resolved)) {
      setError("Attachment link is unavailable or invalid.");
      return;
    }
    try {
      await Linking.openURL(resolved);
    } catch {
      setError("Unable to open attachment link on this device.");
    }
  };

  return (
    <ScreenContainer
      hasFloatingTabBar
      refreshing={refreshing}
      onRefresh={() => void onRefresh()}
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Notifications"
          subtitle={
            unreadCount > 0
              ? `${unreadCount} unread campus alert${unreadCount === 1 ? "" : "s"}`
              : "In-app inbox & college announcements."
          }
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        {error ? (
          <View style={{ gap: 8 }}>
            <StatusBanner tone="warning" icon="error-outline" text={error} />
            <AppButton label="Retry" variant="secondary" icon="refresh" onPress={() => void onRefresh()} />
          </View>
        ) : null}

        {/* Segmented Control */}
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
                description="Attendance updates, fee confirmations, and support replies will appear here."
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
                        <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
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
              text="OS push notifications (background alerts) are not yet configured in this build. Pull down to refresh your in-app inbox anytime."
            />
          </>
        ) : notices.length === 0 ? (
          <EmptyState
            icon="campaign"
            tone="purple"
            title="No published announcements"
            description="Official college notices and circulars will appear here once published."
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
                    onPress={() => void openSafeAttachment(notice.attachmentUrl)}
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
