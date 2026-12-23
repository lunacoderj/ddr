import { router } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { useAppTheme } from "@/hooks/use-app-theme";
import { getPublicColleges } from "@/lib/public-data";

export function CollegesScreen() {
  const { theme } = useAppTheme();
  const colleges = getPublicColleges();

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={{
        padding: theme.spacing.mobilePageMargin,
        gap: theme.spacing.gutterMd,
        paddingBottom: 32,
      }}
    >
      <Text
        style={{
          color: theme.colors.onSurfaceVariant,
          fontSize: theme.typography.bodyMd.fontSize,
        }}
      >
        Select a constituent college to view published programs, faculty, facilities, and
        notices.
      </Text>

      {colleges.map((college) => (
        <AppCard key={college.slug} style={{ gap: 12, padding: 18 }}>
          <CollegeBadge slug={college.slug} />
          <Text
            style={{
              color: theme.colors.onSurface,
              fontSize: theme.typography.headlineSm.fontSize,
              fontWeight: "700",
            }}
          >
            {college.name}
          </Text>
          <View
            style={{
              borderRadius: theme.radii.md,
              borderWidth: 1,
              borderStyle: "dashed",
              borderColor: theme.colors.outline,
              backgroundColor: theme.colors.surfaceContainerLow,
              padding: 12,
            }}
          >
            <Text
              style={{
                color: theme.colors.onSurfaceVariant,
                fontSize: theme.typography.bodySm.fontSize,
              }}
            >
              {college.affiliationText ??
                "Official overview, regulatory approvals, and course directory awaiting verified publication."}
            </Text>
          </View>
          <View style={{ gap: 8 }}>
            <AppButton
              label="View College"
              icon="arrow-forward"
              onPress={() => router.push(`/college/${college.slug}`)}
            />
            <AppButton
              label="Admission Enquiry"
              variant="secondary"
              onPress={() =>
                router.push({
                  pathname: "/(public)/admissions",
                  params: { college: college.slug },
                })
              }
            />
          </View>
        </AppCard>
      ))}
    </ScrollView>
  );
}
