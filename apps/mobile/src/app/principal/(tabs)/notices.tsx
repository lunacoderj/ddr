import type { PublicNotice } from "@ddr/contracts";
import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, Text, TextInput, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { EmptyState } from "@/components/empty-state";
import { FadeInView } from "@/components/fade-in-view";
import { CollegeSelector } from "@/components/principal/college-selector";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";
import type { PrincipalCollegeFilter } from "@/lib/principal-portal";
import { isSafeExternalUrl, publicApi, resolveMediaUrl } from "@/lib/public-api";
import { formatDisplayDate } from "@/lib/student-portal";

export default function PrincipalNoticesScreen() {
  const { theme, soft, font } = useAppTheme();
  const seqRef = useRef(0);

  const [collegeFilter, setCollegeFilter] = useState<PrincipalCollegeFilter>("all");
  const [search, setSearch] = useState("");
  const [notices, setNotices] = useState<PublicNotice[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadNotices = useCallback(
    async (isPull = false) => {
      const seq = ++seqRef.current;
      if (isPull) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await publicApi.fetchNotices({
          collegeSlug: collegeFilter === "all" ? undefined : collegeFilter,
          search: search.trim() || undefined,
          limit: 50,
        });
        if (seq !== seqRef.current) return;
        setNotices(res);
      } catch (err) {
        if (seq !== seqRef.current) return;
        setError(err instanceof Error ? err.message : "Unable to load published notices.");
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [collegeFilter, search],
  );

  useEffect(() => {
    void loadNotices(false);
  }, [loadNotices]);

  return (
    <ScreenContainer
      hasFloatingTabBar
      refreshing={refreshing}
      onRefresh={() => void loadNotices(true)}
      keyboardShouldPersistTaps="handled"
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Notices & Circulars"
          subtitle="Published institutional announcements (read-only)."
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        <StatusBanner
          tone="info"
          icon="info-outline"
          text="Notice authoring (drafts, publishing, target audience) and Holiday announcements require backend write APIs that do not exist yet. Published notices are shown below from GET /api/v1/public/notices."
        />

        <CollegeSelector value={collegeFilter} onChange={setCollegeFilter} />

        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search published notices…"
          placeholderTextColor={theme.colors.onSurfaceVariant}
          accessibilityLabel="Search notices"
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

        {error ? (
          <View style={{ gap: 8 }}>
            <StatusBanner tone="warning" icon="sync-problem" text={error} />
            <AppButton label="Retry" variant="secondary" icon="refresh" onPress={() => void loadNotices(true)} />
          </View>
        ) : null}

        {loading && notices.length === 0 ? (
          <LoadingSkeleton count={3} />
        ) : notices.length === 0 ? (
          <EmptyState
            icon="campaign"
            tone="blue"
            title="No notices published"
            description="No published notices match the selected college or search filter."
          />
        ) : (
          <View style={{ gap: 12 }}>
            {notices.map((notice) => {
              const safeUrl = isSafeExternalUrl(resolveMediaUrl(notice.attachmentUrl));
              const resolvedUrl = resolveMediaUrl(notice.attachmentUrl);
              return (
                <AppCard key={notice.id} tone="pure" style={{ padding: 16, gap: 8 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                    <StatusPill label={notice.category} tone="info" compact />
                    <CollegeBadge slug={notice.collegeSlug ?? "group"} />
                  </View>
                  <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                    {notice.title}
                  </Text>
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13.5, lineHeight: 19, ...font("bodyRegular") }}>
                    {notice.summary}
                  </Text>
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyMedium") }}>
                    Published: {formatDisplayDate(notice.publishedAtIso)}
                  </Text>
                  {safeUrl && resolvedUrl ? (
                    <AppButton
                      label="Open Attachment"
                      variant="secondary"
                      icon="open-in-new"
                      onPress={() => void Linking.openURL(resolvedUrl)}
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
