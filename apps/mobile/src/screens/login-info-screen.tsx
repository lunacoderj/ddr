import {
  ActivationCompleteSchema,
  ActivationStartSchema,
  ActivationVerifyEmailSchema,
  PasswordLoginSchema,
  PasswordResetConfirmSchema,
  PasswordResetRequestSchema,
  ROLE_LABELS,
} from "@ddr/contracts";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, TextInput, View } from "react-native";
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
import { StatusBanner } from "@/components/status-states";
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
  { title: "Accountant", desc: "Username + password + backend-verified workstation", icon: "receipt-long", tone: "teal" },
  { title: "Super Admin", desc: "Direct Firebase email/password bootstrap", icon: "admin-panel-settings", tone: "gold" },
];

const DEFAULT_RESEND_COOLDOWN_SEC = 60;

function computeCooldownSeconds(resendAvailableAtIso?: string): number {
  if (!resendAvailableAtIso) return DEFAULT_RESEND_COOLDOWN_SEC;
  const targetMs = Date.parse(resendAvailableAtIso);
  if (!Number.isFinite(targetMs)) return DEFAULT_RESEND_COOLDOWN_SEC;
  const remaining = Math.ceil((targetMs - Date.now()) / 1000);
  return remaining > 0 ? remaining : DEFAULT_RESEND_COOLDOWN_SEC;
}

function firstZodError(result: {
  error: { issues: Array<{ message: string }> };
}): string {
  return result.error.issues[0]?.message ?? "Please check the entered details and try again.";
}

export function LoginInfoScreen() {
  const { theme, font, soft } = useAppTheme();
  const {
    user,
    sessionStatus,
    sessionError,
    isRestoring,
    isBackendConfigured,
    restoreSession,
    clearSessionError,
    loginWithPassword,
    activationStart,
    activationVerifyEmail,
    activationComplete,
    passwordResetRequest,
    passwordResetConfirm,
    logout,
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
  const [actCooldown, setActCooldown] = useState(0);

  // Password reset state (Auth V2 email OTP recovery)
  const [resetStep, setResetStep] = useState<"request" | "confirm">("request");
  const [resetEmail, setResetEmail] = useState("");
  const [resetChallengeId, setResetChallengeId] = useState<string | null>(null);
  const [resetOtp, setResetOtp] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [resetConfirm, setResetConfirm] = useState("");
  const [resetCooldown, setResetCooldown] = useState(0);

  type RetryTarget =
    | "login"
    | "act_start"
    | "act_verify"
    | "act_complete"
    | "reset_request"
    | "reset_confirm";

  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isNetworkError, setIsNetworkError] = useState(false);
  const [retryTarget, setRetryTarget] = useState<RetryTarget | null>(null);
  const [busy, setBusy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (actCooldown <= 0 && resetCooldown <= 0) return;
    const timer = setInterval(() => {
      setActCooldown((c) => (c > 0 ? c - 1 : 0));
      setResetCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [actCooldown, resetCooldown]);

  const clearFeedback = () => {
    setError(null);
    setMessage(null);
    setDevPreviewCode(null);
    setIsNetworkError(false);
    setRetryTarget(null);
  };

  const clearSensitiveInputs = () => {
    setPassword("");
    setActCredential("");
    setActOtp("");
    setActPassword("");
    setActConfirm("");
    setResetOtp("");
    setResetPassword("");
    setResetConfirm("");
    setDevPreviewCode(null);
  };

  const clearTransientFlows = () => {
    setActStep("start");
    setActChallengeId(null);
    setActSessionToken(null);
    setActCooldown(0);
    setResetStep("request");
    setResetChallengeId(null);
    setResetCooldown(0);
  };

  const switchMode = (nextMode: "login" | "activate" | "reset") => {
    if (nextMode === mode) return;
    clearFeedback();
    clearSensitiveInputs();
    clearTransientFlows();
    setMode(nextMode);
  };

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  const handleActionFailure = (
    res: { error: string; isNetworkError?: boolean },
    target: RetryTarget,
  ) => {
    setError(res.error);
    const network = Boolean(res.isNetworkError);
    setIsNetworkError(network);
    setRetryTarget(network ? target : null);
  };

  const onLogin = async () => {
    clearFeedback();
    clearSessionError();
    const parsed = PasswordLoginSchema.safeParse({
      identifier: identifier.trim(),
      password,
    });
    if (!parsed.success) {
      setError(firstZodError(parsed));
      return;
    }

    setBusy(true);
    const res = await loginWithPassword(parsed.data);
    setBusy(false);
    if (!res.ok) {
      handleActionFailure(res, "login");
      return;
    }
    setPassword("");
    router.replace(res.data.user.portalPath as never);
  };

  const onActStart = async () => {
    clearFeedback();
    const parsed = ActivationStartSchema.safeParse({
      username: actUsername.trim().toLowerCase(),
      activationCredential: actCredential.trim(),
      email: actEmail.trim().toLowerCase(),
    });
    if (!parsed.success) {
      setError(firstZodError(parsed));
      return;
    }

    setBusy(true);
    const res = await activationStart(parsed.data);
    setBusy(false);
    if (!res.ok) {
      handleActionFailure(res, "act_start");
      return;
    }
    setActChallengeId(res.data.emailChallengeId);
    setActSessionToken(res.data.activationSessionToken);
    setActOtp("");
    setDevPreviewCode(res.data.devPreviewCode ?? null);
    setActCooldown(computeCooldownSeconds(res.data.resendAvailableAtIso));
    setMessage(res.data.message);
    setActStep("verify");
  };

  const onActVerify = async () => {
    if (!actChallengeId || !actSessionToken) {
      setError("Activation session missing. Please start again.");
      setActStep("start");
      return;
    }
    clearFeedback();
    const parsed = ActivationVerifyEmailSchema.safeParse({
      emailChallengeId: actChallengeId,
      activationSessionToken: actSessionToken,
      code: actOtp.trim(),
    });
    if (!parsed.success) {
      setError(firstZodError(parsed));
      return;
    }

    setBusy(true);
    const res = await activationVerifyEmail(parsed.data);
    setBusy(false);
    if (!res.ok) {
      handleActionFailure(res, "act_verify");
      return;
    }
    setActOtp("");
    setDevPreviewCode(null);
    setMessage("Email verified. Choose your permanent password.");
    setActStep("password");
  };

  const onActComplete = async () => {
    if (!actSessionToken) {
      setError("Activation session missing. Please start again.");
      setActStep("start");
      return;
    }
    clearFeedback();
    const parsed = ActivationCompleteSchema.safeParse({
      activationSessionToken: actSessionToken,
      password: actPassword,
      confirmPassword: actConfirm,
    });
    if (!parsed.success) {
      setError(firstZodError(parsed));
      return;
    }

    setBusy(true);
    const res = await activationComplete(parsed.data);
    setBusy(false);
    if (!res.ok) {
      handleActionFailure(res, "act_complete");
      return;
    }
    const activatedUsername = actUsername.trim().toLowerCase();
    clearSensitiveInputs();
    clearTransientFlows();
    setMode("login");
    setIdentifier(activatedUsername);
    setMessage(res.data.message);
  };

  const onResetRequest = async () => {
    clearFeedback();
    const parsed = PasswordResetRequestSchema.safeParse({
      email: resetEmail.trim().toLowerCase(),
    });
    if (!parsed.success) {
      setError(firstZodError(parsed));
      return;
    }

    setBusy(true);
    const res = await passwordResetRequest(parsed.data);
    setBusy(false);
    if (!res.ok) {
      handleActionFailure(res, "reset_request");
      return;
    }
    setResetOtp("");
    setDevPreviewCode(res.data.devPreviewCode ?? null);
    setMessage(res.data.message);
    if (res.data.emailChallengeId) {
      setResetChallengeId(res.data.emailChallengeId);
      setResetCooldown(DEFAULT_RESEND_COOLDOWN_SEC);
      setResetStep("confirm");
    }
  };

  const onResetConfirm = async () => {
    if (!resetChallengeId) {
      setError("Recovery challenge missing. Please request a new OTP.");
      setResetStep("request");
      return;
    }
    clearFeedback();
    const parsed = PasswordResetConfirmSchema.safeParse({
      emailChallengeId: resetChallengeId,
      code: resetOtp.trim(),
      newPassword: resetPassword,
      confirmPassword: resetConfirm,
    });
    if (!parsed.success) {
      setError(firstZodError(parsed));
      return;
    }

    setBusy(true);
    const res = await passwordResetConfirm(parsed.data);
    setBusy(false);
    if (!res.ok) {
      handleActionFailure(res, "reset_confirm");
      return;
    }
    clearSensitiveInputs();
    clearTransientFlows();
    setMode("login");
    setMessage(
      `Password updated (${res.data.revokedSessions} session(s) revoked). You may now sign in.`,
    );
  };

  const runRetry = async () => {
    switch (retryTarget) {
      case "login":
        await onLogin();
        return;
      case "act_start":
        await onActStart();
        return;
      case "act_verify":
        await onActVerify();
        return;
      case "act_complete":
        await onActComplete();
        return;
      case "reset_request":
        await onResetRequest();
        return;
      case "reset_confirm":
        await onResetConfirm();
        return;
      default:
        return;
    }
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
        ) : isRestoring ? (
          <AppCard tone="pure" style={{ padding: 22, alignItems: "center", gap: 12 }}>
            <ActivityIndicator size="small" color={theme.colors.primary} />
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13.5, ...font("bodyMedium") }}>
              Checking saved secure session…
            </Text>
          </AppCard>
        ) : sessionStatus === "authenticated" && user ? (
          <AppCard tone="pure" style={{ padding: 20, gap: 14 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <SoftIconWell icon="verified-user" tone="teal" size={48} radius={16} filled />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 18, ...font("displayBold") }}>
                  Signed In
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13, ...font("bodyMedium") }}>
                  {user.fullName} · {ROLE_LABELS[user.primaryRole]}
                </Text>
              </View>
            </View>
            {sessionError ? (
              <StatusBanner
                tone="warning"
                icon="wifi-off"
                text={sessionError}
              />
            ) : null}
            <AppButton
              label={`Open ${ROLE_LABELS[user.primaryRole]} Portal`}
              icon="arrow-forward"
              onPress={() => router.replace(user.portalPath as never)}
            />
            {sessionError ? (
              <AppButton
                label="Retry Session Sync"
                variant="secondary"
                icon="refresh"
                onPress={() => void restoreSession()}
              />
            ) : null}
            <AppButton
              label={signingOut ? "Signing Out…" : "Sign Out"}
              variant="secondary"
              icon="logout"
              loading={signingOut}
              disabled={signingOut}
              onPress={() => {
                setSigningOut(true);
                clearFeedback();
                void logout().finally(() => setSigningOut(false));
              }}
            />
          </AppCard>
        ) : (
          <AppCard tone="pure" style={{ padding: 20, gap: 14 }}>
            {sessionStatus === "expired" && sessionError ? (
              <StatusBanner tone="warning" icon="history" text={sessionError} />
            ) : null}

            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <AppButton
                  label="Sign In"
                  variant={mode === "login" ? "primary" : "secondary"}
                  onPress={() => switchMode("login")}
                />
              </View>
              <View style={{ flex: 1 }}>
                <AppButton
                  label="Activate"
                  variant={mode === "activate" ? "primary" : "secondary"}
                  onPress={() => switchMode("activate")}
                />
              </View>
              <View style={{ flex: 1 }}>
                <AppButton
                  label="Reset"
                  variant={mode === "reset" ? "primary" : "secondary"}
                  onPress={() => switchMode("reset")}
                />
              </View>
            </View>

            {error ? (
              <View style={{ gap: 8 }}>
                <StatusBanner
                  tone={isNetworkError ? "warning" : "error"}
                  icon={isNetworkError ? "wifi-off" : "error-outline"}
                  text={error}
                />
                {isNetworkError && retryTarget ? (
                  <AppButton
                    label="Retry Request"
                    variant="secondary"
                    icon="refresh"
                    onPress={() => void runRetry()}
                    disabled={busy}
                  />
                ) : null}
              </View>
            ) : null}
            {message ? (
              <StatusBanner
                tone="info"
                icon="mark-email-read"
                text={devPreviewCode ? `${message}\nDEV ONLY EMAIL OTP: ${devPreviewCode}` : message}
              />
            ) : null}

            {mode === "login" ? (
              <>
                <TextInput
                  style={inputStyle}
                  placeholder="Username or verified email"
                  placeholderTextColor={theme.colors.onSurfaceVariant}
                  accessibilityLabel="Username or verified email"
                  value={identifier}
                  onChangeText={setIdentifier}
                  autoCapitalize="none"
                  autoCorrect={false}
                  textContentType="username"
                  editable={!busy}
                />
                <TextInput
                  style={inputStyle}
                  placeholder="Password"
                  placeholderTextColor={theme.colors.onSurfaceVariant}
                  accessibilityLabel="Password"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  textContentType="password"
                  editable={!busy}
                />
                <Text
                  style={{
                    color: theme.colors.onSurfaceVariant,
                    fontSize: 12,
                    lineHeight: 17,
                    ...font("bodyRegular"),
                  }}
                >
                  Sessions are stored encrypted on this device and refreshed automatically.
                  Accountant logins require backend-enforced workstation verification.
                </Text>
                <AppButton
                  label={busy ? "Signing in..." : "Sign In"}
                  onPress={() => void onLogin()}
                  disabled={busy}
                  loading={busy}
                />
              </>
            ) : mode === "reset" ? (
              resetStep === "request" ? (
                <>
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
                    For Student, Attendant, and Principal accounts with a verified email.
                    Accountants contact Super Admin. Faculty profiles are publicly viewable without login.
                  </Text>
                  <TextInput
                    style={inputStyle}
                    placeholder="Verified email address"
                    placeholderTextColor={theme.colors.onSurfaceVariant}
                    accessibilityLabel="Verified email address"
                    value={resetEmail}
                    onChangeText={setResetEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    textContentType="emailAddress"
                    editable={!busy}
                  />
                  <AppButton
                    label={busy ? "Requesting..." : "Send Recovery OTP"}
                    onPress={() => void onResetRequest()}
                    disabled={busy}
                    loading={busy}
                  />
                </>
              ) : (
                <>
                  <TextInput
                    style={inputStyle}
                    placeholder="6-digit recovery OTP"
                    placeholderTextColor={theme.colors.onSurfaceVariant}
                    accessibilityLabel="6-digit recovery OTP"
                    value={resetOtp}
                    onChangeText={setResetOtp}
                    keyboardType="number-pad"
                    maxLength={6}
                    textContentType="oneTimeCode"
                    editable={!busy}
                  />
                  <TextInput
                    style={inputStyle}
                    placeholder="New password (10+ chars, letter + number)"
                    placeholderTextColor={theme.colors.onSurfaceVariant}
                    accessibilityLabel="New password"
                    value={resetPassword}
                    onChangeText={setResetPassword}
                    secureTextEntry
                    textContentType="newPassword"
                    editable={!busy}
                  />
                  <TextInput
                    style={inputStyle}
                    placeholder="Confirm new password"
                    placeholderTextColor={theme.colors.onSurfaceVariant}
                    accessibilityLabel="Confirm new password"
                    value={resetConfirm}
                    onChangeText={setResetConfirm}
                    secureTextEntry
                    textContentType="newPassword"
                    editable={!busy}
                  />
                  <AppButton
                    label={busy ? "Updating..." : "Reset Password"}
                    onPress={() => void onResetConfirm()}
                    disabled={busy}
                    loading={busy}
                  />
                  <View style={{ flexDirection: "row", gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <AppButton
                        label={resetCooldown > 0 ? `Resend (${resetCooldown}s)` : "Resend OTP"}
                        variant="secondary"
                        onPress={() => void onResetRequest()}
                        disabled={busy || resetCooldown > 0}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <AppButton
                        label="Change Email"
                        variant="secondary"
                        onPress={() => {
                          clearFeedback();
                          setResetOtp("");
                          setResetPassword("");
                          setResetConfirm("");
                          setResetChallengeId(null);
                          setDevPreviewCode(null);
                          setResetStep("request");
                        }}
                        disabled={busy}
                      />
                    </View>
                  </View>
                </>
              )
            ) : actStep === "start" ? (
              <>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
                  First-login activation verifies your assigned username and one-time credential,
                  confirms your email via OTP, and lets you create a permanent password.
                </Text>
                <TextInput
                  style={inputStyle}
                  placeholder="Assigned username"
                  placeholderTextColor={theme.colors.onSurfaceVariant}
                  accessibilityLabel="Assigned username"
                  value={actUsername}
                  onChangeText={setActUsername}
                  autoCapitalize="none"
                  autoCorrect={false}
                  textContentType="username"
                  editable={!busy}
                />
                <TextInput
                  style={inputStyle}
                  placeholder="One-time activation credential"
                  placeholderTextColor={theme.colors.onSurfaceVariant}
                  accessibilityLabel="One-time activation credential"
                  value={actCredential}
                  onChangeText={setActCredential}
                  secureTextEntry
                  editable={!busy}
                />
                <TextInput
                  style={inputStyle}
                  placeholder="Your active email address"
                  placeholderTextColor={theme.colors.onSurfaceVariant}
                  accessibilityLabel="Active email address"
                  value={actEmail}
                  onChangeText={setActEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  textContentType="emailAddress"
                  editable={!busy}
                />
                <AppButton
                  label={busy ? "Sending OTP..." : "Send Email OTP"}
                  onPress={() => void onActStart()}
                  disabled={busy}
                  loading={busy}
                />
              </>
            ) : actStep === "verify" ? (
              <>
                <TextInput
                  style={inputStyle}
                  placeholder="6-digit email OTP"
                  placeholderTextColor={theme.colors.onSurfaceVariant}
                  accessibilityLabel="6-digit email OTP"
                  value={actOtp}
                  onChangeText={setActOtp}
                  keyboardType="number-pad"
                  maxLength={6}
                  textContentType="oneTimeCode"
                  editable={!busy}
                />
                <AppButton
                  label={busy ? "Verifying..." : "Verify Email"}
                  onPress={() => void onActVerify()}
                  disabled={busy}
                  loading={busy}
                />
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <AppButton
                      label={actCooldown > 0 ? `Resend (${actCooldown}s)` : "Resend OTP"}
                      variant="secondary"
                      onPress={() => void onActStart()}
                      disabled={busy || actCooldown > 0}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppButton
                      label="Edit Details"
                      variant="secondary"
                      onPress={() => {
                        clearFeedback();
                        setActOtp("");
                        setActChallengeId(null);
                        setActSessionToken(null);
                        setDevPreviewCode(null);
                        setActStep("start");
                      }}
                      disabled={busy}
                    />
                  </View>
                </View>
              </>
            ) : (
              <>
                <TextInput
                  style={inputStyle}
                  placeholder="New permanent password (10+ chars, letter + number)"
                  placeholderTextColor={theme.colors.onSurfaceVariant}
                  accessibilityLabel="New permanent password"
                  value={actPassword}
                  onChangeText={setActPassword}
                  secureTextEntry
                  textContentType="newPassword"
                  editable={!busy}
                />
                <TextInput
                  style={inputStyle}
                  placeholder="Confirm password"
                  placeholderTextColor={theme.colors.onSurfaceVariant}
                  accessibilityLabel="Confirm password"
                  value={actConfirm}
                  onChangeText={setActConfirm}
                  secureTextEntry
                  textContentType="newPassword"
                  editable={!busy}
                />
                <AppButton
                  label={busy ? "Activating..." : "Activate Account"}
                  onPress={() => void onActComplete()}
                  disabled={busy}
                  loading={busy}
                />
                <AppButton
                  label="Start Over"
                  variant="secondary"
                  onPress={() => {
                    clearFeedback();
                    clearSensitiveInputs();
                    setActChallengeId(null);
                    setActSessionToken(null);
                    setActStep("start");
                  }}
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
