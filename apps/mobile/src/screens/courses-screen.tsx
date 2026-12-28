import type { CollegeSlug, PublicCourse } from "@ddr/contracts";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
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
  type SoftTone,
} from "@/components/soft-surface";
import { ErrorState, LoadingSkeleton } from "@/components/status-states";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useResponsive } from "@/hooks/use-responsive";
import { publicApi } from "@/lib/public-api";

const SLUG_TONE: Record<CollegeSlug, SoftTone> = {
  paramedical: "purple",
  nursing: "teal",
  physiotherapy: "blue",
};

export function CoursesScreen({ initialCollege }: { initialCollege?: string }) {
  const { theme, font } = useAppTheme();
  const { isTablet } = useResponsive();
  const validInitial =
    initialCollege === "paramedical" ||
    initialCollege === "nursing" ||
    initialCollege === "physiotherapy"
      ? initialCollege
      : "all";

  const [selected, setSelected] = useState<CollegeSlug | "all">(validInitial);
  const [query, setQuery] = useState("");
  const [courses, setCourses] = useState<PublicCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const dyn = await publicApi.fetchDynamicCourses();
      if (dyn !== null) {
        setCourses(
          dyn.map((c) => ({
            id: c.id,
            collegeSlug: (c.collegeSlug === "paramedical" ||
            c.collegeSlug === "nursing" ||
            c.collegeSlug === "physiotherapy"
              ? c.collegeSlug
              : "paramedical") as CollegeSlug,
            slug: c.slug,
            title: c.title,
            level: c.level,
            durationText:
              c.durationText ??
              (c.durationValue && c.durationUnit
                ? `${c.durationValue} ${c.durationUnit}`
                : null),
            intakeText: null,
            eligibilityText: c.eligibilityText,
            summary: c.summary,
            syllabusHighlights: [],
            isPublished: true,
          })),
        );
      } else {
        const data = await publicApi.fetchCourses();
        setCourses(data);
      }
    } catch {
      setError("Unable to load courses right now. Please try again.");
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
    return courses.filter((course) => {
      if (selected !== "all" && course.collegeSlug !== selected) return false;
      if (!q) return true;
      return (
        course.title.toLowerCase().includes(q) ||
        (course.summary?.toLowerCase().includes(q) ?? false) ||
        (course.level?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [courses, selected, query]);

  return (
    <ScreenContainer
      hasFloatingTabBar
      keyboardShouldPersistTaps="handled"
      refreshing={refreshing}
      onRefresh={() => void load(true)}
      hero={
        <CurvedHero
          title="Courses & Programs"
          subtitle="Browse verified programs offered across Paramedical, Nursing, and Physiotherapy."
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
          placeholder="Search courses and programs…"
        />
      </SoftSurface>

      {loading ? (
        <LoadingSkeleton count={3} />
      ) : error ? (
        <ErrorState description={error} onRetry={() => void load(false)} />
      ) : filtered.length === 0 ? (
        <FadeInView>
          <EmptyState
            icon="menu-book"
            tone={selected === "all" ? "violet" : SLUG_TONE[selected]}
            title={
              courses.length === 0
                ? "Information will be updated soon."
                : "No matching courses found"
            }
            description={
              courses.length === 0
                ? "Verified course titles, durations, intake capacities, and eligibility criteria across our three colleges will appear here once published."
                : "Try clearing your search or selecting another college filter."
            }
            actionLabel={courses.length === 0 ? "Admission Enquiry" : "Clear Filters"}
            onAction={() => {
              if (courses.length === 0) {
                router.push({
                  pathname: "/admissions",
                  params: selected !== "all" ? { college: selected } : undefined,
                });
              } else {
                setSelected("all");
                setQuery("");
              }
            }}
          />
        </FadeInView>
      ) : (
        <View
          style={{
            flexDirection: isTablet ? "row" : "column",
            flexWrap: isTablet ? "wrap" : "nowrap",
            gap: 14,
          }}
        >
          {filtered.map((course) => {
            const accent = theme.college[course.collegeSlug];
            return (
              <Pressable
                key={course.id}
                onPress={() => router.push(`/course/${course.slug}`)}
                accessibilityRole="button"
                accessibilityLabel={`View details for ${course.title}`}
                style={({ pressed }) => ({
                  width: isTablet ? "48.5%" : "100%",
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                })}
              >
                <AppCard
                  tone="pure"
                  accentColor={accent.primary}
                  style={{ gap: 12, paddingTop: 20 }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <SoftIconWell
                      icon="menu-book"
                      tone={SLUG_TONE[course.collegeSlug]}
                      size={42}
                      radius={14}
                    />
                    <CollegeBadge slug={course.collegeSlug} />
                  </View>
                  <Text
                    style={{
                      color: theme.colors.onSurface,
                      fontSize: 16.5,
                      ...font("displayBold"),
                    }}
                  >
                    {course.title}
                  </Text>
                  <Text
                    style={{
                      color: theme.colors.onSurfaceVariant,
                      fontSize: 13,
                      lineHeight: 19,
                      ...font("bodyRegular"),
                    }}
                  >
                    {course.summary ?? "Information will be updated soon."}
                  </Text>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <Text
                      style={{
                        color: theme.colors.onSurfaceVariant,
                        fontSize: 12,
                        ...font("bodySemiBold"),
                      }}
                    >
                      Duration: {course.durationText ?? "TBA"}
                    </Text>
                    <MaterialIcons name="arrow-forward" size={18} color={accent.primary} />
                  </View>
                </AppCard>
              </Pressable>
            );
          })}
        </View>
      )}
    </ScreenContainer>
  );
}
