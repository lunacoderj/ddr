import type { CollegeSlug } from "@ddr/contracts";
import { useMemo, useState } from "react";
import { ScrollView, Text } from "react-native";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { EmptyState } from "@/components/empty-state";
import { FilterBar } from "@/components/filter-bar";
import { useAppTheme } from "@/hooks/use-app-theme";
import { getPublicNotices } from "@/lib/public-data";

export function NoticesScreen() {
  const { theme } = useAppTheme();
  const [selected, setSelected] = useState<CollegeSlug | "all">("all");
  const [query, setQuery] = useState("");
  const notices = getPublicNotices();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notices.filter((n) => {
      if (selected !== "all" && n.collegeSlug !== "group" && n.collegeSlug !== selected) {
        return false;
      }
      if (!q) return true;
      return n.title.toLowerCase().includes(q) || n.summary.toLowerCase().includes(q);
    });
  }, [notices, selected, query]);

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={{
        padding: theme.spacing.mobilePageMargin,
        gap: theme.spacing.gutterMd,
        paddingBottom: 32,
      }}
    >
      <FilterBar
        selected={selected}
        onSelect={setSelected}
        query={query}
        onQuery={setQuery}
        placeholder="Search notices and circulars…"
      />

      {filtered.length === 0 ? (
        <EmptyState
          icon="notifications-none"
          title="No public notices published yet"
          description="Official circulars, admission dates, and institutional announcements will appear here once published."
        />
      ) : (
        filtered.map((item) => (
          <AppCard key={item.id}>
            <CollegeBadge slug={item.collegeSlug} />
            <Text style={{ color: theme.colors.onSurface, fontSize: 16, fontWeight: "600" }}>
              {item.title}
            </Text>
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 14 }}>
              {item.summary}
            </Text>
          </AppCard>
        ))
      )}
    </ScrollView>
  );
}
