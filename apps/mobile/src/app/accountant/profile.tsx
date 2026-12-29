import { ROLE_LABELS } from "@ddr/contracts";
import Constants from "expo-constants";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, Text, View } from "react-native";
import { ChangePasswordCard } from "@/components/accountant/change-password-card";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { FadeInView } from "@/components/fade-in-view";
import { confirmPrincipalAction } from "@/components/principal/confirm-dialog";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftIconWell, SoftThemeToggle } from "@/components/soft-surface";
import { StatusBanner } from "@/components/status-states";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useAccountantApi } from "@/hooks/use-accountant-api";
import { getAccountantCollegeMeta } from "@/lib/accountant-portal";
import { formatDisplayDateTime } from "@/lib/student-portal";

export default function AccountantProfileScreen() {
  const { theme, soft, font } = useAppTheme();
  const {
    liveUser,
    assignedCollege,
    sessionStatus,
    sessionError,
    isLiveVerified,
    verifiedAtIso,
    verifying,
    reverifyNow,
    runAccountantRequest,
    logout,
  } = useAccountantApi();

  const [signingOut, setSigningOut] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const appVersion = Constants.expoConfig?.version ?? "0.1.0";
  const colMeta = assignedCollege ? getAccountantCollegeMeta(assignedCollege) : null;

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/accountant/more" as never);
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
    setStatusNote("Live session and workstation verification requested from server.");
  };

  const handleSignOut = () => {
    confirmPrincipalAction(
      "Sign Out",
      "Sign out of your Accountant account on this device?",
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
          subtitle="Accountant identity, password change & session."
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
          <AppCard tone="pure" accentColor={colMeta?.accentHex} style={{ padding: 18, gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <SoftIconWell icon="receipt-long" tone="teal" size={48} radius={16} filled />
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
              {detailRow("Assigned College", colMeta ? colMeta.fullName : "Not assigned")}
              {detailRow("Account Status", liveUser.accountStatus)}
              {detailRow("Email Address", "Not configured (by design)")}
              {detailRow("Email OTP Recovery", "Unavailable (contact Super Admin)")}
              {detailRow("User ID", liveUser.userId)}
              {detailRow("App Version", appVersion)}
            </View>
          </AppCard>
        ) : null}

        <ChangePasswordCard
          onSubmitChange={async (input) => {
            const res = await runAccountantRequest(
              (c) => c.authV2AccountantChangePassword(input),
              { allowMustChangePassword: true, allowUnverifiedWorkstation: true },
            );
            return res.data;
          }}
          onSignOutAfterSuccess={async () => {
            await logout();
            router.replace("/login-info");
          }}
        />

        <AppCard tone="pure" style={{ padding: 18, gap: 8 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 15.5, ...font("displayBold") }}>
            Session Information
          </Text>
          {detailRow("Session State", sessionStatus)}
          {detailRow(
            "Live Server Verification",
            isLiveVerified && verifiedAtIso
              ? formatDisplayDateTime(verifiedAtIso)
              : "Not confirmed",
          )}
          {detailRow(
            "Workstation Verified",
            isLiveVerified &&
              liveUser?.workstationVerified &&
              liveUser.accountant?.workstationVerified
              ? "Yes (backend confirmed)"
              : "No / Unavailable",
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
              label="Device Security"
              variant="secondary"
              icon="security"
              disabled={signingOut}
              onPress={() => router.push("/accountant/security" as never)}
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
