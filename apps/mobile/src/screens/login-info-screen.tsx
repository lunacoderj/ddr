import { router } from "expo-router";
import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { FadeInView } from "@/components/fade-in-view";
import { ScreenContainer } from "@/components/screen-container";
import {
  CurvedHero,
  SoftIconWell,
  SoftThemeToggle,
  type SoftTone,
} from "@/components/soft-surface";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useAuth } from "@/hooks/use-auth";

const ROLES: Array<{
  title: string;
  desc: string;
  icon: "school" | "badge" | "account-balance" | "receipt-long" | "admin-panel-settings";
  tone: SoftTone;
}> = [
  { title: "Student", desc: "Attendance, notices & verified fee ledger", icon: "school", tone: "violet" },
  { title: "Faculty", desc: "Attendance marking & academic tools", icon: "badge", tone: "blue" },
  { title: "Principal", desc: "Group-wide institutional oversight", icon: "account-balance", tone: "purple" },
  { title: "Accountant", desc: "Fee collection, receipts & reconciliation", icon: "receipt-long", tone: "teal" },
  { title: "Super Admin", desc: "Platform security & integrations", icon: "admin-panel-settings", tone: "gold" },
];

export function LoginInfoScreen() {
  const { theme, font, soft } = useAppTheme();
  const { isBackendConfigured, requestOtp, verifyOtp } = useAuth();
  const [loginType, setLoginType] = useState<"student" | "staff">("student");
  const [identifier, setIdentifier] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  const onRequestOtp = async () => {
    setError(null);
    setMessage(null);
    setBusy(true);
    const res = await requestOtp(
      loginType === "student"
        ? { loginType: "student", identifier, phone }
        : { loginType: "staff", phone },
    );
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setChallengeId(res.data.challengeId);
    setMessage(res.data.message);
    setDevPreviewCode(res.data.devPreviewCode ?? null);
  };

  const onVerifyOtp = async () => {
    if (!challengeId) return;
    setError(null);
    setBusy(true);
    const res = await verifyOtp({ challengeId, code });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.replace(res.data.user.portalPath as never);
  };

  const inputStyle = {
    minHeight: 48,
    borderRadius: 14,
    paddingHorizontal: 14,
    backgroundColor: soft.surfaceInset,
    color: theme.colors.onSurface,
    fontSize: 14.5,
    ...font("bodyRegular"),
  };

  return (
    <ScreenContainer
      gap={18}
      hero={
        <CurvedHero
          title="Account Login"
          subtitle="Secure OTP sign-in for authorized Students, Faculty, and Staff."
          showBack
          onBack={handleBack}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 18 }}>
        {!isBackendConfigured ? (
          <AppCard tone="pure" style={{ padding: 20, gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <SoftIconWell icon="lock-outline" tone="blue" size={48} radius={16} filled />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 18, ...font("displayBold") }}>
                  Backend Not Connected
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyMedium") }}>
                  No mock login or fake OTP is simulated
                </Text>
              </View>
            </View>
            <Text
              style={{
                color: theme.colors.onSurfaceVariant,
                fontSize: 13.5,
                lineHeight: 20,
                ...font("bodyRegular"),
              }}
            >
              Set EXPO_PUBLIC_API_BASE_URL to connect this screen to the Phase 5 authentication
              API. Public campus browsing remains fully available without login.
            </Text>
          </AppCard>
        ) : (
          <AppCard tone="pure" style={{ padding: 20, gap: 14 }}>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <AppButton
                  label="Student"
                  variant={loginType === "student" ? "primary" : "secondary"}
                  onPress={() => {
                    setLoginType("student");
                    setChallengeId(null);
                    setError(null);
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <AppButton
                  label="Faculty / Staff"
                  variant={loginType === "staff" ? "primary" : "secondary"}
                  onPress={() => {
                    setLoginType("staff");
                    setChallengeId(null);
                    setError(null);
                  }}
                />
              </View>
            </View>

            {error ? (
              <Text style={{ color: theme.colors.error, fontSize: 13, ...font("bodyMedium") }}>
                {error}
              </Text>
            ) : null}
            {message ? (
              <Text style={{ color: theme.colors.primary, fontSize: 13, ...font("bodyMedium") }}>
                {message}
                {devPreviewCode ? `\nDEV ONLY OTP: ${devPreviewCode}` : ""}
              </Text>
            ) : null}

            {!challengeId ? (
              <>
                {loginType === "student" ? (
                  <TextInput
                    style={inputStyle}
                    placeholder="Admission or Roll Number"
                    placeholderTextColor={theme.colors.onSurfaceVariant}
                    value={identifier}
                    onChangeText={setIdentifier}
                    autoCapitalize="characters"
                  />
                ) : null}
                <TextInput
                  style={inputStyle}
                  placeholder="Registered 10-digit mobile number"
                  placeholderTextColor={theme.colors.onSurfaceVariant}
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                />
                <AppButton
                  label={busy ? "Sending OTP..." : "Send OTP"}
                  onPress={() => void onRequestOtp()}
                  disabled={busy}
                />
              </>
            ) : (
              <>
                <TextInput
                  style={inputStyle}
                  placeholder="6-digit OTP code"
                  placeholderTextColor={theme.colors.onSurfaceVariant}
                  value={code}
                  onChangeText={setCode}
                  keyboardType="number-pad"
                  maxLength={6}
                />
                <AppButton
                  label={busy ? "Verifying..." : "Verify & Continue"}
                  onPress={() => void onVerifyOtp()}
                  disabled={busy}
                />
                <AppButton
                  label="Change Number"
                  variant="secondary"
                  onPress={() => {
                    setChallengeId(null);
                    setCode("");
                  }}
                />
              </>
            )}
          </AppCard>
        )}

        <View style={{ gap: 10 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 17, ...font("displayBold") }}>
            Approved Five-Role Architecture
          </Text>
          {ROLES.map((role) => (
            <AppCard
              key={role.title}
              tone="pure"
              style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }}
            >
              <SoftIconWell icon={role.icon} tone={role.tone} size={42} radius={14} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 14.5, ...font("bodyBold") }}>
                  {role.title}
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
                  {role.desc}
                </Text>
              </View>
            </AppCard>
          ))}
        </View>

        <View style={{ gap: 10 }}>
          <AppButton
            label="Explore as Public"
            icon="explore"
            onPress={() => router.replace("/(public)/home")}
          />
          <AppButton label="Back to Welcome" variant="secondary" onPress={handleBack} />
        </View>
      </FadeInView>
    </ScreenContainer>
  );
}
