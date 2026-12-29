import {
  SubmitPaymentFeedbackSchema,
  type PaymentFeedbackRequirement,
} from "@ddr/contracts";
import { MaterialIcons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { SoftIconWell } from "@/components/soft-surface";
import { StatusBanner } from "@/components/status-states";
import { useAppTheme } from "@/hooks/use-app-theme";
import { extractStudentError, useStudentApi } from "@/hooks/use-student-api";
import { formatInrString } from "@/lib/student-portal";

/**
 * Shown strictly when the backend confirms a verified captured first fee payment
 * without submitted feedback (`required === true && !alreadySubmitted && pendingPayment`).
 * Dismissal hides it for the current session without blocking receipts or portal access.
 */
export function FirstPaymentFeedbackBanner({
  requirement,
  onSubmitted,
  onDismiss,
}: {
  requirement: PaymentFeedbackRequirement;
  onSubmitted: () => void;
  onDismiss: () => void;
}) {
  const { theme, soft, font } = useAppTheme();
  const { runStudentRequest } = useStudentApi();

  const [expanded, setExpanded] = useState(false);
  const [rating, setRating] = useState<number>(0);
  const [wasEasy, setWasEasy] = useState(true);
  const [wasFast, setWasFast] = useState(true);
  const [instructionsClear, setInstructionsClear] = useState(true);
  const [hadProblems, setHadProblems] = useState(false);
  const [comments, setComments] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (
    !requirement.required ||
    requirement.alreadySubmitted ||
    !requirement.pendingPayment
  ) {
    return null;
  }

  const payment = requirement.pendingPayment;

  const handleSubmit = async () => {
    setError(null);
    const parsed = SubmitPaymentFeedbackSchema.safeParse({
      paymentId: payment.paymentId,
      rating,
      wasEasy,
      wasFast,
      instructionsClear,
      hadProblems,
      comments: comments.trim() || undefined,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please complete your rating.");
      return;
    }

    setBusy(true);
    try {
      await runStudentRequest((client) => client.paymentFeedbackSubmit(parsed.data));
      onSubmitted();
    } catch (err) {
      setError(extractStudentError(err, "Unable to submit payment feedback.").message);
    } finally {
      setBusy(false);
    }
  };

  const toggleRow = (
    label: string,
    value: boolean,
    onToggle: (next: boolean) => void,
  ) => (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      onPress={() => onToggle(!value)}
      disabled={busy}
      style={{
        minHeight: 44,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 12,
        borderRadius: 12,
        backgroundColor: soft.surfaceInset,
      }}
    >
      <Text style={{ color: theme.colors.onSurface, fontSize: 13.5, ...font("bodyMedium") }}>
        {label}
      </Text>
      <MaterialIcons
        name={value ? "check-box" : "check-box-outline-blank"}
        size={22}
        color={value ? theme.colors.primary : theme.colors.onSurfaceVariant}
      />
    </Pressable>
  );

  return (
    <AppCard tone="pure" accentColor={theme.semantic.goldCrest.primary} style={{ padding: 16, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
        <SoftIconWell icon="rate-review" tone="gold" size={44} radius={14} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
            Share First Payment Feedback
          </Text>
          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, lineHeight: 18, ...font("bodyRegular") }}>
            Verified payment of {formatInrString(payment.amountInr)} (Ref: {payment.paymentReference})
            is complete. Your receipt is already available.
          </Text>
        </View>
      </View>

      {!expanded ? (
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <AppButton
              label="Give Feedback"
              icon="star-outline"
              onPress={() => setExpanded(true)}
            />
          </View>
          <View style={{ flex: 1 }}>
            <AppButton label="Later" variant="secondary" onPress={onDismiss} />
          </View>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {error ? <StatusBanner tone="error" text={error} /> : null}
          <Text style={{ color: theme.colors.onSurface, fontSize: 13, ...font("bodyBold") }}>
            Overall Rating (1–5)
          </Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {[1, 2, 3, 4, 5].map((star) => {
              const selected = star <= rating;
              return (
                <Pressable
                  key={star}
                  accessibilityRole="button"
                  accessibilityLabel={`Rate ${star} out of 5`}
                  accessibilityState={{ selected }}
                  onPress={() => setRating(star)}
                  disabled={busy}
                  style={{
                    flex: 1,
                    minHeight: 46,
                    borderRadius: 12,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: selected
                      ? theme.semantic.goldCrest.container
                      : soft.surfaceInset,
                  }}
                >
                  <MaterialIcons
                    name={selected ? "star" : "star-border"}
                    size={22}
                    color={
                      selected
                        ? theme.semantic.goldCrest.onContainer
                        : theme.colors.onSurfaceVariant
                    }
                  />
                </Pressable>
              );
            })}
          </View>

          {toggleRow("The payment process was easy", wasEasy, setWasEasy)}
          {toggleRow("The payment process was fast", wasFast, setWasFast)}
          {toggleRow("Instructions were clear", instructionsClear, setInstructionsClear)}
          {toggleRow("I encountered a problem", hadProblems, setHadProblems)}

          <TextInput
            value={comments}
            onChangeText={setComments}
            placeholder="Optional comments (max 2000 characters)"
            placeholderTextColor={theme.colors.onSurfaceVariant}
            accessibilityLabel="Optional feedback comments"
            multiline
            maxLength={2000}
            editable={!busy}
            style={{
              minHeight: 78,
              borderRadius: 14,
              paddingHorizontal: 14,
              paddingVertical: 10,
              backgroundColor: soft.surfaceInset,
              color: theme.colors.onSurface,
              textAlignVertical: "top",
              fontSize: 13.5,
              ...font("bodyRegular"),
            }}
          />

          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <AppButton
                label={busy ? "Submitting…" : "Submit"}
                loading={busy}
                disabled={busy}
                onPress={() => void handleSubmit()}
              />
            </View>
            <View style={{ flex: 1 }}>
              <AppButton
                label="Dismiss"
                variant="secondary"
                disabled={busy}
                onPress={onDismiss}
              />
            </View>
          </View>
        </View>
      )}
    </AppCard>
  );
}
