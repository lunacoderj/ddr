import { router } from "expo-router";
import { Text, View } from "react-native";
import { CollegeBadge } from "@/components/college-badge";
import { FadeInView } from "@/components/fade-in-view";
import { InfoRow } from "@/components/info-row";
import { ScreenContainer } from "@/components/screen-container";
import {
  CurvedHero,
  SoftSurface,
  SoftThemeToggle,
} from "@/components/soft-surface";
import { useAppTheme } from "@/hooks/use-app-theme";

function SectionGroup({ title, children }: { title: string; children: React.ReactNode }) {
  const { theme, font } = useAppTheme();
  return (
    <View style={{ gap: 9 }}>
      <Text
        style={{
          color: theme.colors.onSurfaceVariant,
          fontSize: 12.5,
          letterSpacing: 0.4,
          textTransform: "uppercase",
          paddingHorizontal: 6,
          ...font("bodyBold"),
        }}
      >
        {title}
      </Text>
      <SoftSurface variant="pure" radius={24} style={{ overflow: "hidden" }}>
        {children}
      </SoftSurface>
    </View>
  );
}

export function MoreScreen() {
  const { scheme, toggleScheme } = useAppTheme();

  return (
    <ScreenContainer
      hasFloatingTabBar
      overlapHero={false}
      hero={
        <CurvedHero
          title="More"
          subtitle="Explore campus information, policies, appearance settings, and account options."
          eyebrow={<CollegeBadge slug="group" onHero />}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 22 }}>
        <SectionGroup title="Institution">
          <InfoRow icon="info" tone="purple" title="About the Institution" onPress={() => router.push("/info/about")} showDivider />
          <InfoRow icon="how-to-reg" tone="blue" title="Admission Enquiry" subtitle="Submit an enquiry for any college" onPress={() => router.push("/admissions")} showDivider />
          <InfoRow icon="people" tone="violet" title="Faculty Directory" onPress={() => router.push("/info/faculty")} showDivider />
          <InfoRow icon="domain" tone="teal" title="Facilities" onPress={() => router.push("/info/facilities")} showDivider />
          <InfoRow icon="event" tone="gold" title="Events & Achievements" onPress={() => router.push("/info/events")} showDivider />
          <InfoRow icon="photo-library" tone="coral" title="Gallery" onPress={() => router.push("/info/gallery")} showDivider />
          <InfoRow icon="location-on" tone="blue" title="Contact & Location" onPress={() => router.push("/info/contact")} />
        </SectionGroup>

        <SectionGroup title="Policies">
          <InfoRow icon="privacy-tip" tone="teal" title="Privacy Policy" onPress={() => router.push("/info/privacy")} showDivider />
          <InfoRow icon="description" tone="violet" title="Terms & Conditions" onPress={() => router.push("/info/terms")} showDivider />
          <InfoRow icon="receipt-long" tone="gold" title="Fee Policy" onPress={() => router.push("/info/fee-policy")} />
        </SectionGroup>

        <SectionGroup title="Account & Preferences">
          <InfoRow
            icon={scheme === "dark" ? "light-mode" : "dark-mode"}
            tone={scheme === "dark" ? "gold" : "purple"}
            title="Appearance"
            subtitle={scheme === "dark" ? "Dark theme active" : "Light theme active"}
            trailingLabel="Switch"
            onPress={toggleScheme}
            showDivider
          />
          <InfoRow
            icon="login"
            tone="blue"
            title="Login to Your Account"
            subtitle="Student, Attendant, Principal, Accountant & Super Admin"
            onPress={() => router.push("/login-info")}
            showDivider
          />
          <InfoRow
            icon="swap-horiz"
            tone="neutral"
            title="Welcome Screen"
            subtitle="Return to Public / Login choice"
            onPress={() => router.replace("/")}
          />
        </SectionGroup>
      </FadeInView>
    </ScreenContainer>
  );
}
