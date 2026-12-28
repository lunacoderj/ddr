import type { CollegeSlug, PublicDynamicCollegeDetail } from "@ddr/contracts";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import type { ComponentProps } from "react";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { EmptyState } from "@/components/empty-state";
import { FadeInView } from "@/components/fade-in-view";
import { ScreenContainer } from "@/components/screen-container";
import {
  CurvedHero,
  SoftIconWell,
  SoftSurface,
  SoftThemeToggle,
  type SoftTone,
} from "@/components/soft-surface";
import { useAppTheme } from "@/hooks/use-app-theme";
import { publicApi } from "@/lib/public-api";
import {
  getPublicCollegeBySlug,
  getPublicCourses,
  getPublicFacilities,
  getPublicFaculty,
  getPublicNotices,
} from "@/lib/public-data";

type IconName = ComponentProps<typeof MaterialIcons>["name"];

const COLLEGE_THEME_META: Record<
  CollegeSlug,
  { icon: IconName; tone: SoftTone; heroLight: string; heroDark: string }
> = {
  paramedical: {
    icon: "biotech",
    tone: "purple",
    heroLight: "#5B21B6",
    heroDark: "#311669",
  },
  nursing: {
    icon: "local-hospital",
    tone: "teal",
    heroLight: "#0F766E",
    heroDark: "#0D4A46",
  },
  physiotherapy: {
    icon: "accessibility-new",
    tone: "blue",
    heroLight: "#1D4ED8",
    heroDark: "#173482",
  },
};

function isKnownSlug(s: string): s is CollegeSlug {
  return s === "paramedical" || s === "nursing" || s === "physiotherapy";
}

export function CollegeDetailScreen({ slug }: { slug: string }) {
  const { theme, scheme, font } = useAppTheme();
  const [dyn, setDyn] = useState<PublicDynamicCollegeDetail | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      try {
        const data = await publicApi.fetchDynamicCollegeDetail(slug);
        setDyn(data);
      } finally {
        setRefreshing(false);
      }
    },
    [slug],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(public)/colleges");
  };

  if (dyn) {
    const slugKey = isKnownSlug(dyn.slug) ? dyn.slug : "paramedical";
    const meta = COLLEGE_THEME_META[slugKey];
    const heroBg = scheme === "dark" ? meta.heroDark : meta.heroLight;
    return (
      <ScreenContainer
        gap={20}
        refreshing={refreshing}
        onRefresh={() => void load(true)}
        hero={
          <CurvedHero
            title={dyn.name}
            subtitle={
              dyn.overview ??
              dyn.shortDescription ??
              "Information will be updated soon. Official overview and affiliation records will appear here once verified."
            }
            accentColor={heroBg}
            showBack
            onBack={handleBack}
            eyebrow={isKnownSlug(dyn.slug) ? <CollegeBadge slug={dyn.slug} onHero /> : undefined}
            trailing={<SoftThemeToggle onHero />}
          >
            <View style={{ marginTop: 4 }}>
              <AppButton
                label="Enquire About Admissions"
                icon="how-to-reg"
                variant="heroLight"
                onPress={() =>
                  router.push({
                    pathname: "/admissions",
                    params: { college: dyn.slug },
                  })
                }
              />
            </View>
          </CurvedHero>
        }
      >
        <FadeInView style={{ gap: 20 }}>
          <SoftSurface variant="pure" radius={22} style={{ padding: 14 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-around", gap: 8 }}>
              {[
                { label: "Courses", value: String(dyn.courses.length), icon: "menu-book" as IconName, tone: meta.tone },
                { label: "Faculty", value: String(dyn.facultyCount), icon: "people-outline" as IconName, tone: "blue" as SoftTone },
                { label: "Photos", value: String(dyn.images.length), icon: "photo-library" as IconName, tone: "gold" as SoftTone },
              ].map((stat) => (
                <View key={stat.label} style={{ alignItems: "center", gap: 6, flex: 1 }}>
                  <SoftIconWell icon={stat.icon} tone={stat.tone} size={38} radius={13} />
                  <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                    {stat.value}
                  </Text>
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyMedium") }}>
                    {stat.label}
                  </Text>
                </View>
              ))}
            </View>
          </SoftSurface>

          {dyn.associatedHospitalName ? (
            <AppCard tone="pure" accentColor={heroBg} style={{ gap: 6 }}>
              <Text style={{ color: theme.colors.primary, fontSize: 11.5, ...font("bodyBold") }}>
                ASSOCIATED HOSPITAL
              </Text>
              <Text style={{ color: theme.colors.onSurface, fontSize: 18, ...font("displayBold") }}>
                {dyn.associatedHospitalName}
              </Text>
              {dyn.associatedHospitalDescription ? (
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13, lineHeight: 19, ...font("bodyRegular") }}>
                  {dyn.associatedHospitalDescription}
                </Text>
              ) : null}
            </AppCard>
          ) : null}

          <View style={{ gap: 10 }}>
            <Text style={{ color: theme.colors.onSurface, fontSize: 18, ...font("displayBold") }}>
              Courses Offered
            </Text>
            {dyn.courses.length === 0 ? (
              <EmptyState
                icon="menu-book"
                tone={meta.tone}
                title="Information will be updated soon."
                description={`Official course titles, durations, intake capacities, and eligibility criteria for ${dyn.name} are awaiting publication.`}
              />
            ) : (
              dyn.courses.map((course) => (
                <Pressable
                  key={course.id}
                  onPress={() => router.push(`/course/${course.slug}`)}
                  accessibilityRole="button"
                  style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] })}
                >
                  <AppCard
                    tone="pure"
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                    }}
                  >
                    <SoftIconWell icon="menu-book" tone={meta.tone} size={42} radius={14} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                        {course.title}
                      </Text>
                      <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
                        {course.durationText ??
                          (course.durationValue && course.durationUnit
                            ? `${course.durationValue} ${course.durationUnit}`
                            : "Duration pending verification")}
                      </Text>
                    </View>
                    <MaterialIcons name="chevron-right" size={22} color={theme.colors.onSurfaceVariant} />
                  </AppCard>
                </Pressable>
              ))
            )}
          </View>
        </FadeInView>
      </ScreenContainer>
    );
  }

  const college = getPublicCollegeBySlug(slug);
  if (!college) {
    return (
      <ScreenContainer
        hero={
          <CurvedHero
            title="College Not Found"
            subtitle="The requested college page does not exist or is not published."
            showBack
            onBack={handleBack}
            trailing={<SoftThemeToggle onHero />}
          />
        }
      >
        <EmptyState
          icon="error-outline"
          tone="coral"
          title="College not found"
          description="The requested college page does not exist or is not published."
          actionLabel="Back to Colleges"
          onAction={() => router.replace("/(public)/colleges")}
        />
      </ScreenContainer>
    );
  }

  const meta = COLLEGE_THEME_META[college.slug];
  const heroBg = scheme === "dark" ? meta.heroDark : meta.heroLight;
  const courses = getPublicCourses(college.slug);
  const faculty = getPublicFaculty(college.slug);
  const facilities = getPublicFacilities(college.slug);
  const notices = getPublicNotices(college.slug);

  return (
    <ScreenContainer
      gap={20}
      hero={
        <CurvedHero
          title={college.name}
          subtitle={
            college.overview ??
            "Information will be updated soon. Official overview and affiliation records will appear here once verified."
          }
          accentColor={heroBg}
          showBack
          onBack={handleBack}
          eyebrow={<CollegeBadge slug={college.slug} onHero />}
          trailing={<SoftThemeToggle onHero />}
        >
          <View style={{ marginTop: 4 }}>
            <AppButton
              label="Enquire About Admissions"
              icon="how-to-reg"
              variant="heroLight"
              onPress={() =>
                router.push({
                  pathname: "/admissions",
                  params: { college: college.slug },
                })
              }
            />
          </View>
        </CurvedHero>
      }
    >
      <FadeInView style={{ gap: 20 }}>
        <View style={{ gap: 10 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 18, ...font("displayBold") }}>
            Courses Offered
          </Text>
          {courses.length === 0 ? (
            <EmptyState
              icon="menu-book"
              tone={meta.tone}
              title="Information will be updated soon."
              description={`Official course titles, durations, intake capacities, and eligibility criteria for ${college.name} are awaiting publication.`}
            />
          ) : null}
        </View>
        <View style={{ gap: 10 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 18, ...font("displayBold") }}>
            Faculty Directory
          </Text>
          {faculty.length === 0 ? (
            <EmptyState
              icon="people-outline"
              tone="blue"
              title="Information will be updated soon."
              description={`Approved faculty profiles for ${college.name} will appear here once verified.`}
            />
          ) : null}
        </View>
        <View style={{ gap: 10 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 18, ...font("displayBold") }}>
            Infrastructure & Facilities
          </Text>
          {facilities.length === 0 ? (
            <EmptyState
              icon="domain"
              tone="teal"
              title="Information will be updated soon."
              description="Verified laboratory and facility details will be listed here once provided by the institution."
            />
          ) : null}
        </View>
        <View style={{ gap: 10 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 18, ...font("displayBold") }}>
            Notices & Circulars
          </Text>
          {notices.length === 0 ? (
            <EmptyState
              icon="notifications-none"
              tone="gold"
              title="Information will be updated soon."
              description={`Official circulars and announcements for ${college.name} will appear here.`}
            />
          ) : null}
        </View>
      </FadeInView>
    </ScreenContainer>
  );
}
