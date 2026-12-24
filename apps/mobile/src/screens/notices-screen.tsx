import type { CollegeSlug, PublicNotice } from "@ddr/contracts";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { EmptyState } from "@/components/empty-state";
import { FadeInView } from "@/components/fade-in-view";
import { FilterBar } from "@/components/filter-bar";
import { ScreenContainer } from "@/components/screen-container";
import {
  CurvedHero,
  SoftIconWell,
  SoftSurface,
  SoftThemeToggle,
} from "@/components/soft-surface";
import { ErrorState, LoadingSkeleton } from "@/components/status-states";
import { useAppTheme } from "@/hooks/use-app-theme";
import { publicApi } from "@/lib/public-api";

export function NoticesScreen() {
  const { theme, soft, font } = useAppTheme();
  const [selected, setSelected] = useState<CollegeSlug | "all">("all");
  const [query, setQuery] = useState("");
  const [notices, setNotices] = useState<PublicNotice[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await publicApi.fetchNotices();
      setNotices(data);
    } catch {
      setError("Unable to load notices right now. Please try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notices.filter((n) => {
      if (selected !== "all" && n.collegeSlug !== "group" && n.collegeSlug !== selected) {
        return false;
      }
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.summary.toLowerCase().includes(q) ||
        n.category.toLowerCase().includes(q)
      );
    });
  }, [notices, selected, query]);

  return (
    <ScreenContainer
      hasFloatingTabBar
      keyboardShouldPersistTaps="handled"
      refreshing={refreshing}
      onRefresh={() => void load(true)}
      hero={
        <CurvedHero
          title="Notices & Circulars"
          subtitle="Stay informed with verified announcements and academic updates."
          eyebrow={<CollegeBadge slug={selected === "all" ? "group" : selected} onHero />}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <SoftSurface variant="pure" radius={24} style={{ padding: 14 }}>
        <FilterBar
          selected={selected}
          onSelect={setSelected}
          query={query}
          onQuery={setQuery}
          placeholder="Search notices and circulars…"
        />
      </SoftSurface>

      {loading ? (
        <LoadingSkeleton count={3} />
      ) : error ? (
        <ErrorState description={error} onRetry={() => void load(false)} />
      ) : filtered.length === 0 ? (
        <FadeInView>
          <EmptyState
            icon="notifications-none"
            tone="gold"
            title={
              notices.length === 0
                ? "Information will be updated soon."
                : "No matching notices found"
            }
            description={
              notices.length === 0
                ? "Official circulars, admission dates, and institutional announcements will appear here once published."
                : "Try clearing your search or selecting another college filter."
            }
          />
        </FadeInView>
      ) : (
        filtered.map((item) => (
          <AppCard key={item.id} tone="pure" style={{ gap: 10 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <SoftIconWell icon="notifications" tone="gold" size={38} radius={13} />
                <CollegeBadge slug={item.collegeSlug} />
              </View>
              <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodySemiBold") }}>
                {item.category}
              </Text>
            </View>
            <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
              {item.title}
            </Text>
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 14, lineHeight: 20, ...font("bodyRegular") }}>
              {item.summary}
            </Text>
            {item.attachmentUrl ? (
              <Pressable
                onPress={() => void Linking.openURL(item.attachmentUrl!)}
                accessibilityRole="button"
                style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}
              >
                <Text style={{ color: soft.brandBlue, fontSize: 13, ...font("bodyBold") }}>
                  Open attachment →
                </Text>
              </Pressable>
            ) : null}
          </AppCard>
        ))
      )}
    </ScreenContainer>
  );
}
