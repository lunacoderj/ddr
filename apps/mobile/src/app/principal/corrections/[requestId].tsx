import {
  ATTENDANCE_SESSION_SLOT_LABELS,
  AttendanceCorrectionDecisionSchema,
  type AttendanceCorrectionRequestItem,
} from "@ddr/contracts";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { EmptyState } from "@/components/empty-state";
import { FadeInView } from "@/components/fade-in-view";
import { confirmPrincipalAction } from "@/components/principal/confirm-dialog";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";
import { extractPrincipalError, usePrincipalApi } from "@/hooks/use-principal-api";
import { getCorrectionStatusMeta } from "@/lib/attendant-portal";
import { getPrincipalCollegeMeta } from "@/lib/principal-portal";
import { formatDisplayDate, formatDisplayDateTime } from "@/lib/student-portal";

export default function PrincipalCorrectionDetailScreen() {
  const params = useLocalSearchParams<{ requestId: string }>();
  const { theme, soft, font } = useAppTheme();
  const { runPrincipalRequest } = usePrincipalApi();
  const decidingRef = useRef(false);
  const seqRef = useRef(0);

  const [item, setItem] = useState<AttendanceCorrectionRequestItem | null>(null);
  const [decisionReason, setDecisionReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadRequest = useCallback(async () => {
    const seq = ++seqRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await runPrincipalRequest((c) => c.listAttendanceCorrectionRequests());
      if (seq !== seqRef.current) return;
      setItem(res.data.find((r) => r.id === params.requestId) ?? null);
    } catch (err) {
      if (seq !== seqRef.current) return;
      setError(extractPrincipalError(err, "Unable to load correction request.").message);
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  }, [params.requestId, runPrincipalRequest]);

  useEffect(() => {
    void loadRequest();
  }, [loadRequest]);

  const performDecision = async (decision: "approve" | "reject") => {
    if (!item || item.status !== "pending" || decidingRef.current) return;
    const parsed = AttendanceCorrectionDecisionSchema.safeParse({
      decision,
      decisionReason: decisionReason.trim() || undefined,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid decision payload.");
      return;
    }

    decidingRef.current = true;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await runPrincipalRequest((c) =>
        c.decideAttendanceCorrectionRequest(item.id, parsed.data),
      );
      setItem(res.data);
      setDecisionReason("");
      setNotice(
        decision === "approve"
          ? "Request approved. The session is now unlocked for a single-use attendant edit and will relock immediately upon save."
          : "Request rejected. The attendant has been notified and the session remains locked.",
      );
    } catch (err) {
      const info = extractPrincipalError(err, "Unable to record decision.");
      setError(
        info.isConflict || info.isOffline
          ? `${info.message} Refresh to inspect whether this request was already decided.`
          : info.message,
      );
    } finally {
      decidingRef.current = false;
      setBusy(false);
    }
  };

  const confirmDecision = (decision: "approve" | "reject") => {
    if (decision === "reject" && decisionReason.trim().length < 3) {
      setError("Provide a brief reason before rejecting this correction request.");
      return;
    }
    confirmPrincipalAction(
      decision === "approve" ? "Approve Correction?" : "Reject Correction?",
      decision === "approve"
        ? "Approving unlocks this session temporarily for a single save by the college attendant, after which it automatically relocks."
        : "Rejecting leaves the attendance session locked and notifies the attendant with your remark.",
      decision === "approve" ? "Approve" : "Reject",
      () => void performDecision(decision),
      decision === "reject",
    );
  };

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/principal/corrections" as never);
  };

  const statusMeta = item ? getCorrectionStatusMeta(item.status) : null;
  const colMeta = item ? getPrincipalCollegeMeta(item.collegeSlug) : null;

  return (
    <ScreenContainer
      keyboardShouldPersistTaps="handled"
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Correction Detail"
          subtitle="Principal decision workflow (no OTP)."
          showBack
          onBack={handleBack}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        {error ? <StatusBanner tone="error" text={error} /> : null}
        {notice ? <StatusBanner tone="success" text={notice} /> : null}

        {loading && !item ? (
          <LoadingSkeleton count={3} />
        ) : !item ? (
          <EmptyState
            icon="rule"
            tone="purple"
            title="Correction request not found"
            description="This request may have been removed or is unavailable."
          />
        ) : (
          <>
            <AppCard tone="pure" accentColor={colMeta?.accentHex} style={{ padding: 16, gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <Text style={{ flex: 1, color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
                  {item.courseTitle} — {item.className} (Sec {item.sectionLabel})
                </Text>
                <CollegeBadge slug={item.collegeSlug} />
              </View>
              {statusMeta ? <StatusPill label={statusMeta.label} tone={statusMeta.tone} compact /> : null}
              <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyMedium") }}>
                {formatDisplayDate(item.sessionDate)} · {ATTENDANCE_SESSION_SLOT_LABELS[item.sessionSlot]}
              </Text>
              <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                Requested by: {item.requestedByName} · {formatDisplayDateTime(item.createdAtIso)}
              </Text>
              <View
                style={{
                  marginTop: 6,
                  padding: 12,
                  borderRadius: 12,
                  backgroundColor: soft.surfaceInset,
                  gap: 4,
                }}
              >
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyBold") }}>
                  Attendant&apos;s Reason
                </Text>
                <Text style={{ color: theme.colors.onSurface, fontSize: 13.5, lineHeight: 20, ...font("bodyRegular") }}>
                  {item.reason}
                </Text>
              </View>
              {item.decidedByName ? (
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyMedium") }}>
                  Decided by {item.decidedByName}
                  {item.decidedAtIso ? ` on ${formatDisplayDateTime(item.decidedAtIso)}` : ""}
                </Text>
              ) : null}
              {item.decisionReason ? (
                <Text style={{ color: theme.colors.onSurface, fontSize: 12.5, ...font("bodySemiBold") }}>
                  Decision remark: {item.decisionReason}
                </Text>
              ) : null}
              {item.relockedAtIso ? (
                <Text style={{ color: theme.semantic.success.onContainer, fontSize: 12, ...font("bodyMedium") }}>
                  Relocked after correction: {formatDisplayDateTime(item.relockedAtIso)}
                </Text>
              ) : null}
            </AppCard>

            <StatusBanner
              tone="info"
              icon="verified-user"
              text="Security policy: Only Principal or Super Admin may decide requests. Approvals are strictly single-use unlocks — saving the correction automatically relocks the session with an immutable audit trail."
            />

            {item.status === "pending" ? (
              <AppCard tone="pure" style={{ padding: 16, gap: 12 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 14.5, ...font("displayBold") }}>
                  Principal Decision
                </Text>
                <TextInput
                  value={decisionReason}
                  onChangeText={setDecisionReason}
                  placeholder="Decision remark (optional for approve, recommended/required for reject)…"
                  placeholderTextColor={theme.colors.onSurfaceVariant}
                  accessibilityLabel="Decision remark"
                  multiline
                  maxLength={1000}
                  editable={!busy}
                  style={{
                    minHeight: 96,
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    backgroundColor: soft.surfaceInset,
                    color: theme.colors.onSurface,
                    textAlignVertical: "top",
                    fontSize: 13.5,
                    ...font("bodyRegular"),
                  }}
                />
                <AppButton
                  label={busy ? "Processing…" : "Approve Request"}
                  icon="check-circle"
                  loading={busy}
                  disabled={busy}
                  onPress={() => confirmDecision("approve")}
                />
                <AppButton
                  label="Reject Request"
                  variant="destructive"
                  icon="cancel"
                  disabled={busy}
                  onPress={() => confirmDecision("reject")}
                />
              </AppCard>
            ) : null}

            <AppButton
              label="View Session Overview"
              variant="secondary"
              icon="fact-check"
              onPress={() =>
                router.push(
                  `/principal/attendance/${encodeURIComponent(item.sessionId)}?date=${encodeURIComponent(item.sessionDate)}&collegeSlug=${item.collegeSlug}` as never,
                )
              }
            />
          </>
        )}
      </FadeInView>
    </ScreenContainer>
  );
}
