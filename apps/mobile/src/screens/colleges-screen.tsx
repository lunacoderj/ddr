import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import type { ComponentProps } from "react";
import { Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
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
import { useResponsive } from "@/hooks/use-responsive";
import { getPublicColleges } from "@/lib/public-data";

type IconName = ComponentProps<typeof MaterialIcons>["name"];

const COLLEGE_ICONS: Record<"paramedical" | "nursing" | "physiotherapy", { icon: IconName; tone: SoftTone }> = {
  paramedical: { icon: "biotech", tone: "purple" },
  nursing: { icon: "local-hospital", tone: "teal" },
  physiotherapy: { icon: "accessibility-new", tone: "blue" },
};

export function CollegesScreen() {
  const { theme, font } = useAppTheme();
  const { isTablet } = useResponsive();
  const colleges = getPublicColleges();

  return (
    <ScreenContainer
      hasFloatingTabBar
      hero={
        <CurvedHero
          title="Our Colleges"
          subtitle="Select a constituent college to view verified programs, faculty, facilities, and circulars."
          eyebrow={<CollegeBadge slug="group" onHero />}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView
        style={{
          flexDirection: isTablet ? "row" : "column",
          flexWrap: isTablet ? "wrap" : "nowrap",
          alignItems: isTablet ? "stretch" : undefined,
          gap: 16,
        }}
      >
        {colleges.map((college) => {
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
        })}
      </FadeInView>
    </ScreenContainer>
  );
}
