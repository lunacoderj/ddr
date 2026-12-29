import type { CollegeSlug, PublicDynamicCollegeSummary } from "@ddr/contracts";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import type { ComponentProps } from "react";
import { useCallback, useEffect, useState } from "react";
import { Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { EmptyState } from "@/components/empty-state";
import { FadeInView } from "@/components/fade-in-view";
import { SafeImage } from "@/components/safe-image";
import { ScreenContainer } from "@/components/screen-container";
import {
  CurvedHero,
  SoftIconWell,
  SoftSurface,
  SoftThemeToggle,
  type SoftTone,
} from "@/components/soft-surface";
import { LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useResponsive } from "@/hooks/use-responsive";
import { publicApi } from "@/lib/public-api";
import { getPublicColleges } from "@/lib/public-data";

type IconName = ComponentProps<typeof MaterialIcons>["name"];

const COLLEGE_ICONS: Record<CollegeSlug, { icon: IconName; tone: SoftTone }> = {
  paramedical: { icon: "biotech", tone: "purple" },
  nursing: { icon: "local-hospital", tone: "teal" },
  physiotherapy: { icon: "accessibility-new", tone: "blue" },
};

function isKnownSlug(s: string): s is CollegeSlug {
  return s === "paramedical" || s === "nursing" || s === "physiotherapy";
}

export function CollegesScreen() {
  const { theme, font } = useAppTheme();
  const { isTablet } = useResponsive();
  const [dynamicColleges, setDynamicColleges] = useState<PublicDynamicCollegeSummary[] | null>(null);
  const [loading, setLoading] = useState(publicApi.isBackendConfigured);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (!publicApi.isBackendConfigured) {
      setDynamicColleges(null);
      setLoading(false);
      return;
    }
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await publicApi.fetchDynamicColleges();
      setDynamicColleges(data);
    } catch {
      setDynamicColleges(null);
      setError("Live college details could not be loaded right now. Showing baseline college list.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  const fallback = dynamicColleges === null ? getPublicColleges() : [];

  return (
    <ScreenContainer
      hasFloatingTabBar
      refreshing={refreshing}
      onRefresh={() => void load(true)}
      hero={
        <CurvedHero
          title="Our Colleges"
          subtitle="Select a constituent college to view verified programs, galleries, faculty, facilities, and circulars."
          eyebrow={<CollegeBadge slug="group" onHero />}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      {error ? <StatusBanner tone="warning" icon="cloud-off" text={error} /> : null}

      {loading ? (
        <LoadingSkeleton count={3} />
      ) : (
        <FadeInView
          style={{
            flexDirection: isTablet ? "row" : "column",
            flexWrap: isTablet ? "wrap" : "nowrap",
            alignItems: isTablet ? "stretch" : undefined,
            gap: 16,
          }}
        >
          {dynamicColleges !== null ? (
            dynamicColleges.length === 0 ? (
              <EmptyState
                icon="domain"
                tone="violet"
                title="No colleges published yet"
                description="Published colleges will appear here automatically once approved by the institution."
              />
            ) : (
              dynamicColleges.map((college) => {
                const slugKey = isKnownSlug(college.slug) ? college.slug : null;
                const accent = slugKey ? theme.college[slugKey].primary : theme.colors.primary;
                const meta = slugKey
                  ? COLLEGE_ICONS[slugKey]
                  : { icon: "domain" as IconName, tone: "violet" as SoftTone };
                const cover = publicApi.resolveMediaUrl(college.coverImageUrl);
                return (
                  <AppCard
                    key={college.id}
                    tone="pure"
                    accentColor={accent}
                    style={{
                      gap: 14,
                      padding: 20,
                      paddingTop: 22,
                      width: isTablet ? "48.5%" : "100%",
                    }}
                  >
                    {cover ? <SafeImage uri={cover} alt={college.name} height={150} /> : null}
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                      <SoftIconWell icon={meta.icon} tone={meta.tone} size={50} radius={16} filled />
                      {slugKey ? <CollegeBadge slug={slugKey} /> : null}
                    </View>

                    <Text
                      style={{
                        color: theme.colors.onSurface,
                        fontSize: 20,
                        lineHeight: 26,
                        ...font("displayBold"),
                      }}
                    >
                      {college.name}
                    </Text>

                    {college.associatedHospitalName ? (
                      <Text style={{ color: accent, fontSize: 12.5, ...font("bodySemiBold") }}>
                        Associated Hospital: {college.associatedHospitalName}
                      </Text>
                    ) : null}

                    <SoftSurface variant="inset" radius={16} style={{ padding: 13 }}>
                      <Text
                        style={{
                          color: theme.colors.onSurfaceVariant,
                          fontSize: 13,
                          lineHeight: 19,
                          ...font("bodyRegular"),
                        }}
                      >
                        {college.shortDescription ??
                          college.affiliationText ??
                          "Information will be updated soon. Official overview, approvals, and courses are awaiting verified publication."}
                      </Text>
                    </SoftSurface>

                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyMedium") }}>
                      {college.coursesCount} published course(s)
                      {college.imagesCount > 0 ? ` · ${college.imagesCount} photo(s)` : ""}
                    </Text>

                    <View style={{ gap: 10 }}>
                      <AppButton
                        label="View College Details"
                        icon="arrow-forward"
                        onPress={() => router.push(`/college/${college.slug}`)}
                      />
                      <AppButton
                        label="Admission Enquiry"
                        variant="secondary"
                        onPress={() =>
                          router.push({
                            pathname: "/admissions",
                            params: { college: college.slug },
                          })
                        }
                      />
                    </View>
                  </AppCard>
                );
              })
            )
          ) : (
            fallback.map((college) => {
              const accent = theme.college[college.slug];
              const meta = COLLEGE_ICONS[college.slug];
              return (
                <AppCard
                  key={college.slug}
                  tone="pure"
                  accentColor={accent.primary}
                  style={{
                    gap: 14,
                    padding: 20,
                    paddingTop: 22,
                    width: isTablet ? "48.5%" : "100%",
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                    <SoftIconWell icon={meta.icon} tone={meta.tone} size={50} radius={16} filled />
                    <CollegeBadge slug={college.slug} />
                  </View>
                  <Text
                    style={{
                      color: theme.colors.onSurface,
                      fontSize: 20,
                      lineHeight: 26,
                      ...font("displayBold"),
                    }}
                  >
                    {college.name}
                  </Text>
                  <SoftSurface variant="inset" radius={16} style={{ padding: 13 }}>
                    <Text
                      style={{
                        color: theme.colors.onSurfaceVariant,
                        fontSize: 13,
                        lineHeight: 19,
                        ...font("bodyRegular"),
                      }}
                    >
                      {college.affiliationText ??
                        "Information will be updated soon. Official overview, approvals, and courses are awaiting verified publication."}
                    </Text>
                  </SoftSurface>
                  <View style={{ gap: 10 }}>
                    <AppButton
                      label="View College Details"
                      icon="arrow-forward"
                      onPress={() => router.push(`/college/${college.slug}`)}
                    />
                    <AppButton
                      label="Admission Enquiry"
                      variant="secondary"
                      onPress={() =>
                        router.push({
                          pathname: "/admissions",
                          params: { college: college.slug },
                        })
                      }
                    />
                  </View>
                </AppCard>
              );
            })
          )}
        </FadeInView>
      )}
    </ScreenContainer>
  );
}
