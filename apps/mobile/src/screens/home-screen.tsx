import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { EmptyState } from "@/components/empty-state";
import { useAppTheme } from "@/hooks/use-app-theme";
import { getPublicColleges, getPublicEvents, getPublicNotices } from "@/lib/public-data";

export function HomeScreen() {
  const { theme } = useAppTheme();
  const colleges = getPublicColleges();
  const notices = getPublicNotices();
  const events = getPublicEvents();

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={{
        padding: theme.spacing.mobilePageMargin,
        gap: theme.spacing.gutterLg,
        paddingBottom: 32,
      }}
    >
      <AppCard tone="low" style={{ padding: 20, gap: 12 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          <CollegeBadge slug="group" />
        </View>
        <Text
          style={{
            color: theme.colors.onSurface,
            fontSize: theme.typography.headlineMd.fontSize,
            fontWeight: "700",
            lineHeight: theme.typography.headlineMd.lineHeight,
          }}
        >
          Welcome to DDR Campus
        </Text>
        <Text
          style={{
            color: theme.colors.onSurfaceVariant,
            fontSize: theme.typography.bodyMd.fontSize,
            lineHeight: theme.typography.bodyMd.lineHeight,
          }}
        >
          Explore Paramedical, Nursing, and Physiotherapy openly. Verified institutional
          details are published as supplied by DDR Group of Institutions.
        </Text>
        <AppButton
          label="Admission Enquiry"
          icon="how-to-reg"
          variant="primary"
          onPress={() => router.push("/(public)/admissions")}
        />
      </AppCard>

      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text
            style={{
              color: theme.colors.onSurface,
              fontSize: theme.typography.titleLg.fontSize,
              fontWeight: "700",
            }}
          >
            Our Three Colleges
          </Text>
          <Pressable
            onPress={() => router.push("/(public)/colleges")}
            accessibilityRole="button"
            style={{ minHeight: 36, justifyContent: "center" }}
          >
            <Text style={{ color: theme.colors.secondary, fontSize: 13, fontWeight: "600" }}>
              See all
            </Text>
          </Pressable>
        </View>

        {colleges.map((college) => (
          <Pressable
            key={college.slug}
            onPress={() => router.push(`/college/${college.slug}`)}
            accessibilityRole="button"
            accessibilityLabel={`Open ${college.name}`}
            style={({ pressed }) => ({ opacity: pressed ? 0.88 : 1 })}
          >
            <AppCard>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <CollegeBadge slug={college.slug} />
                <MaterialIcons
                  name="arrow-forward"
                  size={20}
                  color={theme.colors.primary}
                />
              </View>
              <Text
                style={{
                  color: theme.colors.onSurface,
                  fontSize: theme.typography.titleMd.fontSize,
                  fontWeight: "600",
                }}
              >
                {college.name}
              </Text>
              <Text
                style={{
                  color: theme.colors.onSurfaceVariant,
                  fontSize: theme.typography.bodySm.fontSize,
                }}
              >
                {college.overview ??
                  "Official overview, affiliation, and courses awaiting verified publication."}
              </Text>
            </AppCard>
          </Pressable>
        ))}
      </View>

      <View style={{ gap: 12 }}>
        <Text
          style={{
            color: theme.colors.onSurface,
            fontSize: theme.typography.titleLg.fontSize,
            fontWeight: "700",
          }}
        >
          Notices & Announcements
        </Text>
        {notices.length === 0 ? (
          <EmptyState
            icon="notifications-none"
            title="No public notices yet"
            description="Official circulars and admission announcements will appear here once published."
          />
        ) : null}
      </View>

      <View style={{ gap: 12 }}>
        <Text
          style={{
            color: theme.colors.onSurface,
            fontSize: theme.typography.titleLg.fontSize,
            fontWeight: "700",
          }}
        >
          Events & Achievements
        </Text>
        {events.length === 0 ? (
          <EmptyState
            icon="event"
            title="No events published yet"
            description="Verified campus events and milestones will be listed here—no fabricated statistics are shown."
          />
        ) : null}
      </View>
    </ScrollView>
  );
}
