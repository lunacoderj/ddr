import { router } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { InfoRow } from "@/components/info-row";
import { useAppTheme } from "@/hooks/use-app-theme";

function SectionGroup({ title, children }: { title: string; children: React.ReactNode }) {
  const { theme } = useAppTheme();
  return (
    <View style={{ gap: 8 }}>
      <Text
        style={{
          color: theme.colors.onSurfaceVariant,
          fontSize: theme.typography.labelMd.fontSize,
          fontWeight: "600",
          paddingHorizontal: 4,
        }}
      >
        {title}
      </Text>
      <View
        style={{
          borderRadius: theme.radii.lg,
          borderCurve: "continuous",
          borderWidth: 1,
          borderColor: theme.colors.outlineVariant,
          overflow: "hidden",
          backgroundColor: theme.colors.surfaceContainerLowest,
        }}
      >
        {children}
      </View>
    </View>
  );
}

export function MoreScreen() {
  const { theme, scheme, toggleScheme } = useAppTheme();

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={{
        padding: theme.spacing.mobilePageMargin,
        gap: theme.spacing.gutterLg,
        paddingBottom: 36,
      }}
    >
      <SectionGroup title="Institution">
        <InfoRow icon="info" title="About & Governance" onPress={() => router.push("/info/about")} />
        <InfoRow icon="menu-book" title="Courses" onPress={() => router.push("/info/courses")} />
        <InfoRow icon="people" title="Faculty Profiles" onPress={() => router.push("/info/faculty")} />
        <InfoRow icon="domain" title="Infrastructure & Facilities" onPress={() => router.push("/info/facilities")} />
        <InfoRow icon="event" title="Events & Achievements" onPress={() => router.push("/info/events")} />
        <InfoRow icon="photo-library" title="Campus Gallery" onPress={() => router.push("/info/gallery")} />
        <InfoRow icon="location-on" title="Contact & Location" onPress={() => router.push("/info/contact")} />
      </SectionGroup>

      <SectionGroup title="Policies">
        <InfoRow icon="privacy-tip" title="Privacy Policy" onPress={() => router.push("/info/privacy")} />
        <InfoRow icon="description" title="Terms & Conditions" onPress={() => router.push("/info/terms")} />
        <InfoRow icon="receipt-long" title="Fee Policy" onPress={() => router.push("/info/fee-policy")} />
      </SectionGroup>

      <SectionGroup title="Account & Preferences">
        <InfoRow
          icon={scheme === "dark" ? "light-mode" : "dark-mode"}
          title="Appearance"
          subtitle={scheme === "dark" ? "Dark theme active" : "Light theme active"}
          trailingLabel="Switch"
          onPress={toggleScheme}
        />
        <InfoRow
          icon="login"
          title="Login to Your Account"
          subtitle="Student, Faculty & Staff portals (Phase 5+)"
          onPress={() => router.push("/login-info")}
        />
        <InfoRow
          icon="swap-horiz"
          title="Welcome Screen"
          subtitle="Return to Public / Login choice"
          onPress={() => router.replace("/")}
        />
      </SectionGroup>
    </ScrollView>
  );
}
