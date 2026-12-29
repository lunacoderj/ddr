import type { CollegeSlug, PublicNotice } from "@ddr/contracts";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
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
import { isSafeExternalUrl, publicApi } from "@/lib/public-api";

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function NoticesScreen() {
  const { theme, soft, font } = useAppTheme();
  const [selected, setSelected] = useState<CollegeSlug | "all">("all");
  const [category, setCategory] = useState<string>("all");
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
      const data = await publicApi.fetchNotices({ limit: 50 });
      setNotices(data);
    } catch {
      setError("Unable to load published notices right now. Please check your connection and try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  const categories = useMemo(() => {
    const uniq = new Set<string>();
    for (const n of notices) {
      if (n.category?.trim()) uniq.add(n.category.trim());
    }
    return ["all", ...Array.from(uniq).sort()];
  }, [notices]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notices.filter((n) => {
      if (selected !== "all" && n.collegeSlug !== "group" && n.collegeSlug !== selected) {
        return false;
      }
      if (category !== "all" && n.category.trim() !== category) {
        return false;
      }
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.summary.toLowerCase().includes(q) ||
        n.category.toLowerCase().includes(q)
      );
    });
  }, [notices, selected, category, query]);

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
      <SoftSurface variant="pure" radius={24} style={{ padding: 14, gap: 10 }}>
        <FilterBar
          selected={selected}
          onSelect={setSelected}
          query={query}
          onQuery={setQuery}
          placeholder="Search notices and circulars…"
        />
        {categories.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {categories.map((cat) => {
              const active = category === cat;
              return (
                <Pressable
                  key={cat}
                  onPress={() => setCategory(cat)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={{
                    minHeight: 40,
                    paddingHorizontal: 14,
                    borderRadius: theme.radii.full,
                    backgroundColor: active ? soft.brandViolet : soft.surfaceInset,
                    borderWidth: 1,
                    borderColor: active ? "rgba(255,255,255,0.22)" : soft.borderSubtle,
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={{
                      color: active ? "#FFFFFF" : theme.colors.onSurface,
                      fontSize: 12,
                      ...font("bodyBold"),
                    }}
                  >
                    {cat === "all" ? "All Categories" : cat}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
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
                : "Try clearing your search or selecting another college or category filter."
            }
            actionLabel={notices.length > 0 ? "Clear Filters" : undefined}
            onAction={
              notices.length > 0
                ? () => {
                    setSelected("all");
                    setCategory("all");
                    setQuery("");
                  }
                : undefined
            }
          />
        </FadeInView>
      ) : (
        filtered.map((item) => {
          const dateLabel = formatDate(item.publishedAtIso);
          const attachment = publicApi.resolveMediaUrl(item.attachmentUrl);
          return (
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
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodySemiBold") }}>
                  {item.category}
                </Text>
              </View>
              <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
                {item.title}
              </Text>
              {dateLabel ? (
                <Text style={{ color: theme.colors.primary, fontSize: 12, ...font("bodySemiBold") }}>
                  Published {dateLabel}
                </Text>
              ) : null}
              <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 14, lineHeight: 20, ...font("bodyRegular") }}>
                {item.summary}
              </Text>
              {attachment && isSafeExternalUrl(attachment) ? (
                <Pressable
                  onPress={() => void Linking.openURL(attachment)}
                  accessibilityRole="button"
                  style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}
                >
                  <Text style={{ color: soft.brandBlue, fontSize: 13, ...font("bodyBold") }}>
                    Open attachment →
                  </Text>
                </Pressable>
              ) : null}
            </AppCard>
          );
        })
      )}
    </ScreenContainer>
  );
}
