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
  icon: "school" | "fact-check" | "account-balance" | "receipt-long" | "admin-panel-settings";
  tone: SoftTone;
}> = [
  { title: "Student", desc: "Username + activation → email OTP → password", icon: "school", tone: "violet" },
  { title: "Attendant", desc: "College-assigned username + email + password", icon: "fact-check", tone: "blue" },
  { title: "Principal", desc: "Provisioned username + email + password", icon: "account-balance", tone: "purple" },
  { title: "Accountant", desc: "Username + password + enrolled workstation", icon: "receipt-long", tone: "teal" },
  { title: "Super Admin", desc: "Direct Firebase email/password bootstrap", icon: "admin-panel-settings", tone: "gold" },
];

export function LoginInfoScreen() {
  const { theme, font, soft } = useAppTheme();
  const {
    isBackendConfigured,
    loginWithPassword,
    activationStart,
    activationVerifyEmail,
    activationComplete,
    passwordResetRequest,
    passwordResetConfirm,
  } = useAuth();

  const [mode, setMode] = useState<"login" | "activate" | "reset">("login");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");

  // Activation state
  const [actStep, setActStep] = useState<"start" | "verify" | "password">("start");
  const [actUsername, setActUsername] = useState("");
  const [actCredential, setActCredential] = useState("");
  const [actEmail, setActEmail] = useState("");
  const [actChallengeId, setActChallengeId] = useState<string | null>(null);
  const [actSessionToken, setActSessionToken] = useState<string | null>(null);
  const [actOtp, setActOtp] = useState("");
  const [actPassword, setActPassword] = useState("");
  const [actConfirm, setActConfirm] = useState("");

  // Password reset state (Auth V2 email OTP recovery)
  const [resetStep, setResetStep] = useState<"request" | "confirm">("request");
  const [resetEmail, setResetEmail] = useState("");
  const [resetChallengeId, setResetChallengeId] = useState<string | null>(null);
  const [resetOtp, setResetOtp] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [resetConfirm, setResetConfirm] = useState("");

  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  const onLogin = async () => {
    setError(null);
    setMessage(null);
    setBusy(true);
    const res = await loginWithPassword({ identifier: identifier.trim(), password });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.replace(res.data.user.portalPath as never);
  };

  const onActStart = async () => {
    setError(null);
    setMessage(null);
    setBusy(true);
    const res = await activationStart({
      username: actUsername.trim().toLowerCase(),
      activationCredential: actCredential.trim(),
      email: actEmail.trim().toLowerCase(),
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setActChallengeId(res.data.emailChallengeId);
    setActSessionToken(res.data.activationSessionToken);
    setDevPreviewCode(res.data.devPreviewCode ?? null);
    setMessage(res.data.message);
    setActStep("verify");
  };

  const onActVerify = async () => {
    if (!actChallengeId || !actSessionToken) return;
    setError(null);
    setBusy(true);
    const res = await activationVerifyEmail({
      emailChallengeId: actChallengeId,
      activationSessionToken: actSessionToken,
      code: actOtp.trim(),
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setDevPreviewCode(null);
    setMessage("Email verified. Choose your permanent password.");
    setActStep("password");
  };

  const onActComplete = async () => {
    if (!actSessionToken) return;
    setError(null);
    setBusy(true);
    const res = await activationComplete({
      activationSessionToken: actSessionToken,
      password: actPassword,
      confirmPassword: actConfirm,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setMode("login");
    setIdentifier(actUsername.trim().toLowerCase());
    setPassword("");
    setActStep("start");
    setMessage(res.data.message);
  };

  const onResetRequest = async () => {
    setError(null);
    setMessage(null);
    setBusy(true);
    const res = await passwordResetRequest({ email: resetEmail.trim().toLowerCase() });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setDevPreviewCode(res.data.devPreviewCode ?? null);
    setMessage(res.data.message);
    if (res.data.emailChallengeId) {
      setResetChallengeId(res.data.emailChallengeId);
      setResetStep("confirm");
    }
  };

  const onResetConfirm = async () => {
    if (!resetChallengeId) return;
    setError(null);
    setBusy(true);
    const res = await passwordResetConfirm({
      emailChallengeId: resetChallengeId,
      code: resetOtp.trim(),
      newPassword: resetPassword,
      confirmPassword: resetConfirm,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setMode("login");
    setResetStep("request");
    setResetOtp("");
    setResetPassword("");
    setResetConfirm("");
    setDevPreviewCode(null);
    setMessage(`Password updated (${res.data.revokedSessions} session(s) revoked). You may now sign in.`);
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
      keyboardShouldPersistTaps="handled"
      fixedHeader={
        <CurvedHero
          title="Account Login"
          subtitle="Username or verified email sign-in. No Google sign-in or SMS OTP."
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
                  No mock login is simulated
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
              Set EXPO_PUBLIC_API_BASE_URL to connect this screen to the Hono Auth V2 API. Public
              campus browsing remains fully available without login.
            </Text>
          </AppCard>
        ) : (
          <AppCard tone="pure" style={{ padding: 20, gap: 14 }}>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <AppButton
                  label="Sign In"
                  variant={mode === "login" ? "primary" : "secondary"}
                  onPress={() => {
                    setMode("login");
                    setError(null);
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <AppButton
                  label="Activate"
                  variant={mode === "activate" ? "primary" : "secondary"}
                  onPress={() => {
                    setMode("activate");
                    setError(null);
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <AppButton
                  label="Reset"
                  variant={mode === "reset" ? "primary" : "secondary"}
                  onPress={() => {
                    setMode("reset");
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
                {devPreviewCode ? `\nDEV ONLY EMAIL OTP: ${devPreviewCode}` : ""}
              </Text>
            ) : null}

            {mode === "login" ? (
              <>
                <TextInput
                  style={inputStyle}
                  placeholder="Username or verified email"
                  placeholderTextColor={theme.colors.onSurfaceVariant}
                  value={identifier}
                  onChangeText={setIdentifier}
                  autoCapitalize="none"
                />
                <TextInput
                  style={inputStyle}
                  placeholder="Password"
                  placeholderTextColor={theme.colors.onSurfaceVariant}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                />
                <AppButton
                  label={busy ? "Signing in..." : "Sign In"}
                  onPress={() => void onLogin()}
                  disabled={busy}
                />
              </>
            ) : mode === "reset" ? (
              resetStep === "request" ? (
                <>
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
                    For Student, Attendant, and Principal accounts with a verified email. Accountants contact Super Admin. Faculty profiles are publicly viewable without login.
                  </Text>
                  <TextInput
                    style={inputStyle}
                    placeholder="Verified email address"
                    placeholderTextColor={theme.colors.onSurfaceVariant}
                    value={resetEmail}
                    onChangeText={setResetEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                  <AppButton
                    label={busy ? "Requesting..." : "Send Recovery OTP"}
                    onPress={() => void onResetRequest()}
                    disabled={busy}
                  />
                </>
              ) : (
                <>
                  <TextInput
                    style={inputStyle}
                    placeholder="6-digit recovery OTP"
                    placeholderTextColor={theme.colors.onSurfaceVariant}
                    value={resetOtp}
                    onChangeText={setResetOtp}
                    keyboardType="number-pad"
                    maxLength={6}
                  />
                  <TextInput
                    style={inputStyle}
                    placeholder="New password (10+ chars)"
                    placeholderTextColor={theme.colors.onSurfaceVariant}
                    value={resetPassword}
                    onChangeText={setResetPassword}
                    secureTextEntry
                  />
                  <TextInput
                    style={inputStyle}
                    placeholder="Confirm new password"
                    placeholderTextColor={theme.colors.onSurfaceVariant}
                    value={resetConfirm}
                    onChangeText={setResetConfirm}
                    secureTextEntry
                  />
                  <AppButton
                    label={busy ? "Updating..." : "Reset Password"}
                    onPress={() => void onResetConfirm()}
                    disabled={busy}
                  />
                </>
              )
            ) : actStep === "start" ? (
              <>
                <TextInput
                  style={inputStyle}
                  placeholder="Assigned username"
                  placeholderTextColor={theme.colors.onSurfaceVariant}
                  value={actUsername}
                  onChangeText={setActUsername}
                  autoCapitalize="none"
                />
                <TextInput
                  style={inputStyle}
                  placeholder="One-time activation credential"
                  placeholderTextColor={theme.colors.onSurfaceVariant}
                  value={actCredential}
                  onChangeText={setActCredential}
                  secureTextEntry
                />
                <TextInput
                  style={inputStyle}
                  placeholder="Your active email address"
                  placeholderTextColor={theme.colors.onSurfaceVariant}
                  value={actEmail}
                  onChangeText={setActEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
                <AppButton
                  label={busy ? "Sending OTP..." : "Send Email OTP"}
                  onPress={() => void onActStart()}
                  disabled={busy}
                />
              </>
            ) : actStep === "verify" ? (
              <>
                <TextInput
                  style={inputStyle}
                  placeholder="6-digit email OTP"
                  placeholderTextColor={theme.colors.onSurfaceVariant}
                  value={actOtp}
                  onChangeText={setActOtp}
                  keyboardType="number-pad"
                  maxLength={6}
                />
                <AppButton
                  label={busy ? "Verifying..." : "Verify Email"}
                  onPress={() => void onActVerify()}
                  disabled={busy}
                />
              </>
            ) : (
              <>
                <TextInput
                  style={inputStyle}
                  placeholder="New permanent password (10+ chars)"
                  placeholderTextColor={theme.colors.onSurfaceVariant}
                  value={actPassword}
                  onChangeText={setActPassword}
                  secureTextEntry
                />
                <TextInput
                  style={inputStyle}
                  placeholder="Confirm password"
                  placeholderTextColor={theme.colors.onSurfaceVariant}
                  value={actConfirm}
                  onChangeText={setActConfirm}
                  secureTextEntry
                />
                <AppButton
                  label={busy ? "Activating..." : "Activate Account"}
                  onPress={() => void onActComplete()}
                  disabled={busy}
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
