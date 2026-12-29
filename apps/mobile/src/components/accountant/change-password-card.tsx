import { useRef, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { StatusBanner } from "@/components/status-states";
import { useAppTheme } from "@/hooks/use-app-theme";
import { runAccountantPasswordChange } from "@/lib/accountant-portal";

export function ChangePasswordCard({
  title = "Change Password",
  subtitle = "Accountant accounts do not use email OTP recovery. Updating your password revokes active sessions on all devices.",
  forced = false,
  onSubmitChange,
  onSignOutAfterSuccess,
}: {
  title?: string;
  subtitle?: string;
  forced?: boolean;
  onSubmitChange: (input: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => Promise<{ changed: true; revokedSessions: number }>;
  onSignOutAfterSuccess: () => Promise<void>;
}) {
  const { theme, soft, font } = useAppTheme();
  const busyRef = useRef(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const inputStyle = {
    backgroundColor: soft.surfaceInset,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: soft.borderSubtle,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 48,
    color: theme.colors.onSurface,
    fontSize: 14,
    ...font("bodyRegular"),
  };

  const handleSubmit = async () => {
    if (busyRef.current) return;
    setError(null);
    setSuccess(null);
    busyRef.current = true;
    setSaving(true);
    try {
      const result = await runAccountantPasswordChange({
        input: { currentPassword, newPassword, confirmPassword },
        submit: onSubmitChange,
        logout: onSignOutAfterSuccess,
      });
      if (!result.ok) {
        // Preserve entered values on recoverable error so user can correct them.
        setError(result.error);
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccess(
        `Password updated (${result.revokedSessions} session(s) revoked). Please sign in again.`,
      );
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  };

  return (
    <AppCard
      tone="pure"
      accentColor={forced ? theme.colors.error : theme.colors.primary}
      style={{ padding: 18, gap: 12 }}
    >
      <View style={{ gap: 4 }}>
        <Text style={{ color: theme.colors.onSurface, fontSize: 15.5, ...font("displayBold") }}>
          {title}
        </Text>
        <Text
          style={{
            color: theme.colors.onSurfaceVariant,
            fontSize: 12.5,
            lineHeight: 18,
            ...font("bodyRegular"),
          }}
        >
          {subtitle}
        </Text>
      </View>

      {error ? <StatusBanner tone="warning" icon="error-outline" text={error} /> : null}
      {success ? <StatusBanner tone="success" text={success} /> : null}

      <View style={{ gap: 6 }}>
        <Text style={{ color: theme.colors.onSurface, fontSize: 12.5, ...font("bodySemiBold") }}>
          Current Password
        </Text>
        <TextInput
          value={currentPassword}
          onChangeText={setCurrentPassword}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          editable={!saving}
          placeholder="Enter current password"
          placeholderTextColor={theme.colors.onSurfaceVariant}
          accessibilityLabel="Current Password"
          style={inputStyle}
        />
      </View>

      <View style={{ gap: 6 }}>
        <Text style={{ color: theme.colors.onSurface, fontSize: 12.5, ...font("bodySemiBold") }}>
          New Password
        </Text>
        <TextInput
          value={newPassword}
          onChangeText={setNewPassword}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          editable={!saving}
          placeholder="Minimum 10 characters with letters and a number"
          placeholderTextColor={theme.colors.onSurfaceVariant}
          accessibilityLabel="New Password"
          style={inputStyle}
        />
      </View>

      <View style={{ gap: 6 }}>
        <Text style={{ color: theme.colors.onSurface, fontSize: 12.5, ...font("bodySemiBold") }}>
          Confirm New Password
        </Text>
        <TextInput
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          editable={!saving}
          placeholder="Re-enter new password"
          placeholderTextColor={theme.colors.onSurfaceVariant}
          accessibilityLabel="Confirm New Password"
          style={inputStyle}
        />
      </View>

      <AppButton
        label={saving ? "Updating Password…" : "Update Password"}
        icon="lock-outline"
        loading={saving}
        disabled={saving}
        onPress={() => void handleSubmit()}
      />
    </AppCard>
  );
}
