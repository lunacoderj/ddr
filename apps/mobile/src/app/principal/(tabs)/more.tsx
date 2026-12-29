import { ROLE_LABELS } from "@ddr/contracts";
import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { FadeInView } from "@/components/fade-in-view";
import { InfoRow } from "@/components/info-row";
import { confirmPrincipalAction } from "@/components/principal/confirm-dialog";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftIconWell, SoftThemeToggle } from "@/components/soft-surface";
import { StatusBanner } from "@/components/status-states";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useAuth } from "@/hooks/use-auth";
import { PRINCIPAL_COLLEGES } from "@/lib/principal-portal";

export default function PrincipalMoreScreen() {
  const { theme, font } = useAppTheme();
  const { user, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = () => {
    confirmPrincipalAction(
      "Sign Out",
      "Sign out of your Principal session on this device?",
      "Sign Out",
      () => {
        setSigningOut(true);
        void logout().finally(() => {
          setSigningOut(false);
          router.replace("/login-info");
        });
      },
      true,
    );
  };

  return (
    <ScreenContainer
      hasFloatingTabBar
      gap={16}
      fixedHeader={
        <CurvedHero
          title="More"
          subtitle="Oversight modules, rules, security & campus tools."
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        {user ? (
          <AppCard tone="pure" style={{ padding: 16, flexDirection: "row", alignItems: "center", gap: 12 }}>
            <SoftIconWell icon="admin-panel-settings" tone="purple" size={48} radius={16} filled />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
                {user.fullName}
              </Text>
              <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyMedium") }}>
                {ROLE_LABELS[user.primaryRole]} · All 3 Colleges
              </Text>
            </View>
          </AppCard>
        ) : null}

        <AppCard tone="pure" style={{ padding: 0, overflow: "hidden" }}>
          <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6 }}>
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyBold") }}>
              OVERSIGHT &amp; RULES
            </Text>
          </View>
          <InfoRow
            icon="rule"
            tone="gold"
            title="Correction Requests"
            subtitle="Approve or reject attendant unlock requests (no OTP)"
            showDivider
            onPress={() => router.push("/principal/corrections" as never)}
          />
          <InfoRow
            icon="tune"
            tone="blue"
            title="Attendance Rules"
            subtitle="Flexible, Fixed (12/4 PM), or Custom deadlines per college"
            showDivider
            onPress={() => router.push("/principal/attendance-rules" as never)}
          />
          <InfoRow
            icon="receipt-long"
            tone="purple"
            title="Fee Rules & Structures"
            subtitle="Read-only fee structures, installments & fine policies"
            showDivider
            onPress={() => router.push("/principal/fee-rules" as never)}
          />
          <InfoRow
            icon="notifications"
            tone="teal"
            title="Notifications"
            subtitle="Correction requests, rule updates & in-app alerts"
            onPress={() => router.push("/principal/notifications" as never)}
          />
        </AppCard>

        <AppCard tone="pure" style={{ padding: 0, overflow: "hidden" }}>
          <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6 }}>
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyBold") }}>
              COLLEGE OVERVIEWS
            </Text>
          </View>
          {PRINCIPAL_COLLEGES.map((col, idx) => (
            <InfoRow
              key={col.slug}
              icon="school"
              tone={col.slug === "nursing" ? "teal" : col.slug === "paramedical" ? "purple" : "blue"}
              title={col.fullName}
              subtitle="Courses, faculty, attendance & finance summary"
              showDivider={idx < PRINCIPAL_COLLEGES.length - 1}
              onPress={() => router.push(`/principal/college/${col.slug}` as never)}
            />
          ))}
        </AppCard>

        <AppCard tone="pure" style={{ padding: 0, overflow: "hidden" }}>
          <InfoRow
            icon="person"
            tone="blue"
            title="Profile & Security"
            subtitle="Account status, session verification & password recovery"
            showDivider
            onPress={() => router.push("/principal/profile" as never)}
          />
          <InfoRow
            icon="public"
            tone="teal"
            title="Public Campus Website"
            subtitle="Browse published colleges, courses, faculty & notices"
            onPress={() => router.push("/(public)/home")}
          />
        </AppCard>

        <StatusBanner
          tone="info"
          icon="help-outline"
          text="Help & Support: For Super Admin changes (fee edits, enrollments, account resets), contact the DDR central administration desk. Private student/attendant support tickets (/api/v1/feedback) are restricted from Principal view by policy."
        />

        <AppButton
          label={signingOut ? "Signing Out…" : "Sign Out"}
          variant="destructive"
          icon="logout"
          loading={signingOut}
          disabled={signingOut}
          onPress={handleSignOut}
        />
      </FadeInView>
    </ScreenContainer>
  );
}
