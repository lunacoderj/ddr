import { ROLE_LABELS } from "@ddr/contracts";
import Constants from "expo-constants";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { FadeInView } from "@/components/fade-in-view";
import { confirmPrincipalAction } from "@/components/principal/confirm-dialog";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftIconWell, SoftThemeToggle } from "@/components/soft-surface";
import { StatusBanner } from "@/components/status-states";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useSuperAdminApi } from "@/hooks/use-super-admin-api";
import { formatDisplayDateTime } from "@/lib/student-portal";

export default function SuperAdminProfileScreen() {
  const { theme, soft, font } = useAppTheme();
  const {
    liveUser,
    sessionStatus,
    sessionError,
    isLiveVerified,
    verifiedAtIso,
    verifying,
    reverifyNow,
    logout,
  } = useSuperAdminApi();

  const [signingOut, setSigningOut] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const appVersion = Constants.expoConfig?.version ?? "0.1.0";

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/super-admin/more" as never);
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

  const handleVerify = async () => {
    setStatusNote(null);
    await reverifyNow();
    setStatusNote("Live session verification requested from backend.");
  };

  const handleSignOut = () => {
    confirmPrincipalAction(
      "Sign Out",
      "Sign out of your Super Admin account on this device?",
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
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Profile & Security"
          subtitle="Super Admin identity, live session & recovery."
          showBack
          onBack={handleBack}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        {sessionError ? <StatusBanner tone="warning" icon="wifi-off" text={sessionError} /> : null}
        {statusNote ? <StatusBanner tone="info" text={statusNote} /> : null}

        {liveUser ? (
          <AppCard tone="pure" accentColor={theme.colors.primary} style={{ padding: 18, gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <SoftIconWell icon="admin-panel-settings" tone="purple" size={48} radius={16} filled />
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 17, ...font("displayBold") }}>
                  {liveUser.fullName}
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyMedium") }}>
                  {ROLE_LABELS[liveUser.primaryRole]}
                </Text>
              </View>
            </View>
            <View>
              {detailRow("Scope", "Group-wide (all 3 colleges)")}
              {detailRow("Account Status", liveUser.accountStatus)}
              {detailRow("Roles", liveUser.roles.map((r) => ROLE_LABELS[r] ?? r).join(", "))}
              {detailRow("Workstation Lock", "Not required for Super Admin")}
              {detailRow("User ID", liveUser.userId)}
              {detailRow("App Version", appVersion)}
            </View>
          </AppCard>
        ) : null}

        <AppCard tone="pure" style={{ padding: 18, gap: 8 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 15.5, ...font("displayBold") }}>
            Session & Security
          </Text>
          {detailRow("Session State", sessionStatus)}
          {detailRow(
            "Live Server Verification",
            isLiveVerified && verifiedAtIso
              ? formatDisplayDateTime(verifiedAtIso)
              : "Not confirmed",
          )}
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
              onPress={() => void handleVerify()}
            />
            <AppButton
              label="Password Recovery & Auth Info"
              variant="secondary"
              icon="lock-reset"
              disabled={signingOut}
              onPress={() => router.push("/login-info")}
            />
            <AppButton
              label={signingOut ? "Signing Out…" : "Sign Out"}
              variant="destructive"
              icon="logout"
              loading={signingOut}
              disabled={signingOut}
              onPress={handleSignOut}
            />
          </View>
        </AppCard>
      </FadeInView>
    </ScreenContainer>
  );
}
