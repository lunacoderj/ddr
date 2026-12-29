import { COLLEGE_LABELS, ROLE_LABELS } from "@ddr/contracts";
import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { FadeInView } from "@/components/fade-in-view";
import { InfoRow } from "@/components/info-row";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useAuth } from "@/hooks/use-auth";

export default function StudentMoreScreen() {
  const { theme, font } = useAppTheme();
  const { user, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  const collegeSlug = user?.student?.collegeSlug ?? user?.collegeSlugs[0] ?? null;

  return (
    <ScreenContainer
      hasFloatingTabBar
      gap={16}
      fixedHeader={
        <CurvedHero
          title="More"
          subtitle="Profile, support tickets, policies & account actions."
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        {user ? (
          <AppCard tone="pure" style={{ padding: 16, gap: 4 }}>
            <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
              {user.fullName}
            </Text>
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyMedium") }}>
              {ROLE_LABELS[user.primaryRole]}
              {collegeSlug ? ` · DDR ${COLLEGE_LABELS[collegeSlug]} College` : ""}
            </Text>
            {user.student?.admissionNumber ? (
              <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                Admission No.: {user.student.admissionNumber}
              </Text>
            ) : null}
          </AppCard>
        ) : null}

        <AppCard tone="pure" style={{ padding: 0, overflow: "hidden" }}>
          <InfoRow
            icon="person-outline"
            tone="violet"
            title="Profile & Account"
            subtitle="Academic details, session security & password recovery"
            showDivider
            onPress={() => router.push("/student/profile" as never)}
          />
          <InfoRow
            icon="support-agent"
            tone="blue"
            title="Feedback & Support Tickets"
            subtitle="Submit feedback, report issues & view replies"
            showDivider
            onPress={() => router.push("/student/feedback" as never)}
          />
          <InfoRow
            icon="explore"
            tone="teal"
            title="Public Campus Browser"
            subtitle="Colleges, courses, faculty directory & events"
            onPress={() => router.replace("/(public)/home")}
          />
        </AppCard>

        <View style={{ gap: 8 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 15.5, ...font("displayBold") }}>
            Institutional Policies
          </Text>
          <AppCard tone="pure" style={{ padding: 0, overflow: "hidden" }}>
            <InfoRow
              icon="privacy-tip"
              tone="purple"
              title="Privacy Policy"
              showDivider
              onPress={() => router.push("/info/privacy" as never)}
            />
            <InfoRow
              icon="gavel"
              tone="gold"
              title="Terms and Conditions"
              showDivider
              onPress={() => router.push("/info/terms" as never)}
            />
            <InfoRow
              icon="receipt-long"
              tone="teal"
              title="Fee Policy"
              onPress={() => router.push("/info/fees" as never)}
            />
          </AppCard>
        </View>

        <AppButton
          label={signingOut ? "Signing Out…" : "Sign Out"}
          icon="logout"
          loading={signingOut}
          disabled={signingOut}
          onPress={() => {
            setSigningOut(true);
            void logout().finally(() => {
              setSigningOut(false);
              router.replace("/login-info");
            });
          }}
        />
      </FadeInView>
    </ScreenContainer>
  );
}
