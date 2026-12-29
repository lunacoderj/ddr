import {
  ATTENDANCE_SESSION_SLOT_LABELS,
  AttendanceCorrectionRequestCreateSchema,
} from "@ddr/contracts";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { FadeInView } from "@/components/fade-in-view";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { StatusBanner } from "@/components/status-states";
import { useAppTheme } from "@/hooks/use-app-theme";
import { extractAttendantError, useAttendantApi } from "@/hooks/use-attendant-api";
import { formatDisplayDate } from "@/lib/student-portal";

export default function AttendantCorrectionRequestScreen() {
  const params = useLocalSearchParams<{
    sessionId: string;
    date?: string;
    slot?: string;
    sectionLabel?: string;
    courseTitle?: string;
    className?: string;
  }>();
  const sessionId = params.sessionId ?? "";
  const slotLabel =
    params.slot === "afternoon"
      ? ATTENDANCE_SESSION_SLOT_LABELS.afternoon
      : params.slot === "morning"
        ? ATTENDANCE_SESSION_SLOT_LABELS.morning
        : "Session";

  const { theme, soft, font } = useAppTheme();
  const { runAttendantRequest } = useAttendantApi();
  const submitRef = useRef(false);

  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/attendant/history" as never);
  };

  const handleSubmit = async () => {
    if (submitRef.current) return;
    setError(null);
    const parsed = AttendanceCorrectionRequestCreateSchema.safeParse({
      sessionId,
      reason: reason.trim(),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Provide a valid correction reason (min 5 chars).");
      return;
    }

    submitRef.current = true;
    setBusy(true);
    try {
      const res = await runAttendantRequest((c) =>
        c.createAttendanceCorrectionRequest(parsed.data),
      );
      setSubmittedId(res.data.id);
    } catch (err) {
      const info = extractAttendantError(err, "Unable to submit correction request.");
      setError(
        info.isConflict || info.isOffline
          ? `${info.message} Check History & Corrections to verify whether the request was already logged before retrying.`
          : info.message,
      );
    } finally {
      submitRef.current = false;
      setBusy(false);
    }
  };

  return (
    <ScreenContainer
      keyboardShouldPersistTaps="handled"
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Request Correction"
          subtitle="Requires Principal approval (no OTP)."
          showBack
          onBack={handleBack}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        <AppCard tone="pure" style={{ padding: 16, gap: 4 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
            {params.courseTitle || "Attendance Session"}
            {params.className ? ` — ${params.className}` : ""}
          </Text>
          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyMedium") }}>
            {params.sectionLabel ? `Section ${params.sectionLabel} · ` : ""}
            {slotLabel}
            {params.date ? ` · ${formatDisplayDate(params.date)}` : ""}
          </Text>
        </AppCard>

        <StatusBanner
          tone="info"
          icon="verified-user"
          text="Under DDR policy, locked attendance sessions cannot be edited directly. Once the Principal approves this request, the session unlocks temporarily for a single save and then relocks automatically."
        />

        {error ? <StatusBanner tone="error" text={error} /> : null}

        {submittedId ? (
          <AppCard tone="pure" accentColor={theme.semantic.success.primary} style={{ padding: 18, gap: 12 }}>
            <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
              Request Sent to Principal
            </Text>
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13.5, lineHeight: 20, ...font("bodyRegular") }}>
              Your correction request has been logged and the Principal has been notified. You will
              receive an in-app notification once it is approved or rejected.
            </Text>
            <AppButton
              label="View History & Corrections"
              icon="history"
              onPress={() => router.replace("/attendant/history" as never)}
            />
            <AppButton label="Back" variant="secondary" onPress={handleBack} />
          </AppCard>
        ) : (
          <AppCard tone="pure" style={{ padding: 18, gap: 12 }}>
            <Text style={{ color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
              Reason for Correction (min 5 characters)
            </Text>
            <TextInput
              value={reason}
              onChangeText={setReason}
              placeholder="Clearly explain why this submitted or locked session requires adjustment…"
              placeholderTextColor={theme.colors.onSurfaceVariant}
              accessibilityLabel="Correction reason"
              multiline
              maxLength={1000}
              editable={!busy}
              style={{
                minHeight: 120,
                borderRadius: 14,
                paddingHorizontal: 14,
                paddingVertical: 12,
                backgroundColor: soft.surfaceInset,
                color: theme.colors.onSurface,
                textAlignVertical: "top",
                fontSize: 14,
                ...font("bodyRegular"),
              }}
            />
            <AppButton
              label={busy ? "Submitting…" : "Submit Correction Request"}
              icon="send"
              loading={busy}
              disabled={busy}
              onPress={() => void handleSubmit()}
            />
            <AppButton label="Cancel" variant="secondary" disabled={busy} onPress={handleBack} />
          </AppCard>
        )}
      </FadeInView>
    </ScreenContainer>
  );
}
