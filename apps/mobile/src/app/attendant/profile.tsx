import { COLLEGE_LABELS, ROLE_LABELS } from "@ddr/contracts";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { FadeInView } from "@/components/fade-in-view";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftIconWell, SoftThemeToggle } from "@/components/soft-surface";
import { StatusBanner } from "@/components/status-states";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useAuth } from "@/hooks/use-auth";

export default function AttendantProfileScreen() {
  const { theme, soft, font } = useAppTheme();
  const { user, sessionStatus, sessionError, restoreSession, logout } = useAuth();
  const [verifying, setVerifying] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/attendant/more" as never);
  };

  const detailRow = (label: string, value: string) => (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        gap: 12,
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: soft.borderSubtle,
      }}
    >
      <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13, ...font("bodyRegular") }}>
        {label}
      </Text>
      <Text
        selectable
        style={{
          color: theme.colors.onSurface,
          fontSize: 13,
          textAlign: "right",
          flexShrink: 1,
          ...font("bodyBold"),
        }}
      >
        {value}
      </Text>
    </View>
  );

  const collegeSlug = user?.attendant?.collegeSlug ?? null;

  return (
    <ScreenContainer
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Attendant Profile"
          subtitle="Assigned college & session security."
          showBack
          onBack={handleBack}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        {sessionError ? <StatusBanner tone="warning" icon="wifi-off" text={sessionError} /> : null}
        {statusNote ? <StatusBanner tone="success" text={statusNote} /> : null}

        {user ? (
          <AppCard tone="pure" style={{ padding: 18, gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <SoftIconWell icon="fact-check" tone="blue" size={48} radius={16} filled />
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 17, ...font("displayBold") }}>
                  {user.fullName}
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyMedium") }}>
                  {ROLE_LABELS[user.primaryRole]}
                </Text>
              </View>
              {collegeSlug ? <CollegeBadge slug={collegeSlug} /> : null}
            </View>
            <View>
              {detailRow("Account Status", user.accountStatus)}
              {detailRow(
                "Assigned College",
                collegeSlug ? `DDR ${COLLEGE_LABELS[collegeSlug]} College` : "Not assigned",
              )}
              {detailRow("Scope", "Single-college attendance management")}
            </View>
          </AppCard>
        ) : null}

        <StatusBanner
          tone="info"
          icon="lock-outline"
          text="College assignment, role permissions, and attendance mode rules are controlled server-side by the Super Admin and Principal. Attendants cannot approve their own correction requests."
        />

        <AppCard tone="pure" style={{ padding: 18, gap: 8 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 15.5, ...font("displayBold") }}>
            Session &amp; Security
          </Text>
          {detailRow("Session State", sessionStatus)}
          {detailRow(
            "Credential Storage",
            Platform.OS === "web"
              ? "In-memory only (Web preview)"
              : "Encrypted Keystore (expo-secure-store)",
          )}
          <View style={{ gap: 10, marginTop: 8 }}>
            <AppButton
              label={verifying ? "Verifying…" : "Verify Session Now"}
              variant="secondary"
              icon="verified-user"
              loading={verifying}
              disabled={verifying || signingOut}
              onPress={() => {
                setVerifying(true);
                setStatusNote(null);
                void restoreSession()
                  .then((snap) => {
                    if (snap.status === "authenticated" && !snap.errorMessage) {
                      setStatusNote("Session verified against the campus server.");
                    }
                  })
                  .finally(() => setVerifying(false));
              }}
            />
            <AppButton
              label="Password Recovery (Email OTP)"
              variant="secondary"
              icon="lock-reset"
              disabled={signingOut}
              onPress={() => router.push("/login-info")}
            />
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
          </View>
        </AppCard>
      </FadeInView>
    </ScreenContainer>
  );
}
