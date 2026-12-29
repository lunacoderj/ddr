import { COLLEGE_LABELS, ROLE_LABELS } from "@ddr/contracts";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { FadeInView } from "@/components/fade-in-view";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { StatusBanner } from "@/components/status-states";
import { StudentProfileCard } from "@/components/student/student-profile-card";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useAuth } from "@/hooks/use-auth";

export default function StudentProfileScreen() {
  const { theme, soft, font } = useAppTheme();
  const { user, sessionStatus, sessionError, restoreSession, logout } = useAuth();
  const [verifying, setVerifying] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/student/more" as never);
  };

  const handleVerifySession = async () => {
    setVerifying(true);
    setStatusNote(null);
    const snap = await restoreSession();
    setVerifying(false);
    if (snap.status === "authenticated" && !snap.errorMessage) {
      setStatusNote("Session verified against the campus server.");
    }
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

  const collegeSlug = user?.student?.collegeSlug ?? user?.collegeSlugs[0] ?? null;

  return (
    <ScreenContainer
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Student Profile"
          subtitle="Authoritative account details & session security."
          showBack
          onBack={handleBack}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        {sessionError ? <StatusBanner tone="warning" icon="wifi-off" text={sessionError} /> : null}
        {statusNote ? <StatusBanner tone="success" text={statusNote} /> : null}

        {user ? <StudentProfileCard user={user} /> : null}

        {user ? (
          <AppCard tone="pure" style={{ padding: 18, gap: 4 }}>
            <Text style={{ color: theme.colors.onSurface, fontSize: 15.5, marginBottom: 4, ...font("displayBold") }}>
              Account Information
            </Text>
            {detailRow("Full Name", user.fullName)}
            {detailRow("Role", ROLE_LABELS[user.primaryRole])}
            {detailRow("Account Status", user.accountStatus)}
            {detailRow("Admission Number", user.student?.admissionNumber ?? "Not assigned")}
            {detailRow("Roll Number", user.student?.activeEnrollment?.rollNumber ?? "Not assigned")}
            {detailRow("College", collegeSlug ? `DDR ${COLLEGE_LABELS[collegeSlug]} College` : "Not assigned")}
            {detailRow("Enrollment Status", user.student?.activeEnrollment?.status ?? "Not available")}
          </AppCard>
        ) : null}

        <StatusBanner
          tone="info"
          icon="lock-outline"
          text="For institutional security, students cannot edit role, college, course, admission number, registered mobile number, fees, or attendance. Contact administration or raise a Support Ticket for corrections."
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
              onPress={() => void handleVerifySession()}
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
