import { COLLEGE_LABELS, type StudentReceiptItem } from "@ddr/contracts";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Share, Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { EmptyState } from "@/components/empty-state";
import { FadeInView } from "@/components/fade-in-view";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftIconWell, SoftThemeToggle } from "@/components/soft-surface";
import { LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";
import { extractStudentError, useStudentApi } from "@/hooks/use-student-api";
import {
  formatDisplayDateTime,
  formatInrString,
  formatReceiptShareText,
} from "@/lib/student-portal";

/**
 * Authorized student receipt viewer.
 * Always resolves receipt strictly from the authenticated student's own
 * `GET /api/v1/fees/student/me` response (no predictable URLs or cross-student access).
 */
export default function StudentReceiptDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme, soft, font } = useAppTheme();
  const { user, runStudentRequest } = useStudentApi();

  const [receipt, setReceipt] = useState<StudentReceiptItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);

  const loadReceipt = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await runStudentRequest((c) => c.getStudentOwnFees());
      const found = res.data.receipts.find((r) => r.id === id) ?? null;
      setReceipt(found);
    } catch (err) {
      setError(extractStudentError(err, "Unable to verify receipt.").message);
    } finally {
      setLoading(false);
    }
  }, [id, runStudentRequest]);

  useEffect(() => {
    void loadReceipt();
  }, [loadReceipt]);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/student/fees" as never);
  };

  const handleShare = async () => {
    if (!receipt) return;
    setShareNote(null);
    const collegeSlug = user?.student?.collegeSlug ?? user?.collegeSlugs[0];
    const message = formatReceiptShareText({
      receiptNumber: receipt.receiptNumber,
      amount: receipt.amount,
      issuedAt: receipt.issuedAt,
      isVoided: receipt.isVoided,
      studentName: user?.fullName,
      admissionNumber: user?.student?.admissionNumber,
      collegeLabel: collegeSlug ? `DDR ${COLLEGE_LABELS[collegeSlug]} College` : undefined,
    });
    try {
      await Share.share({
        title: `DDR Receipt ${receipt.receiptNumber}`,
        message,
      });
    } catch {
      setShareNote("Unable to open share dialog on this device.");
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
          fontSize: 13.5,
          textAlign: "right",
          flexShrink: 1,
          ...font("bodyBold"),
        }}
      >
        {value}
      </Text>
    </View>
  );

  const collegeSlug = user?.student?.collegeSlug ?? user?.collegeSlugs[0];

  return (
    <ScreenContainer
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Receipt Details"
          subtitle="Verified from your authenticated student ledger."
          showBack
          onBack={handleBack}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        {loading ? (
          <LoadingSkeleton count={2} />
        ) : error ? (
          <View style={{ gap: 10 }}>
            <StatusBanner tone="error" text={error} />
            <AppButton label="Retry" icon="refresh" onPress={() => void loadReceipt()} />
          </View>
        ) : !receipt ? (
          <EmptyState
            icon="block"
            tone="coral"
            title="Receipt not found"
            description="This receipt does not exist or does not belong to your authenticated student account."
            actionLabel="Back to Fees"
            onAction={handleBack}
          />
        ) : (
          <>
            <AppCard
              tone="pure"
              accentColor={receipt.isVoided ? theme.colors.error : theme.semantic.success.primary}
              style={{ padding: 20, gap: 12 }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <SoftIconWell
                  icon={receipt.isVoided ? "cancel" : "verified"}
                  tone={receipt.isVoided ? "coral" : "success"}
                  size={48}
                  radius={16}
                  filled
                />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={{ color: theme.colors.onSurface, fontSize: 17, ...font("displayBold") }}>
                    {receipt.receiptNumber}
                  </Text>
                  <StatusPill
                    label={receipt.isVoided ? "VOIDED" : "Verified Receipt Record"}
                    tone={receipt.isVoided ? "error" : "success"}
                    compact
                  />
                </View>
              </View>

              <View style={{ paddingVertical: 8, alignItems: "center" }}>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyMedium") }}>
                  Receipt Amount
                </Text>
                <Text style={{ color: theme.colors.onSurface, fontSize: 30, ...font("displayBold") }}>
                  {formatInrString(receipt.amount)}
                </Text>
              </View>

              <View>
                {detailRow("Receipt Number", receipt.receiptNumber)}
                {detailRow("Issued On", formatDisplayDateTime(receipt.issuedAt))}
                {detailRow("Status", receipt.isVoided ? "Voided" : "Issued")}
                {user ? detailRow("Student", user.fullName) : null}
                {user?.student?.admissionNumber
                  ? detailRow("Admission Number", user.student.admissionNumber)
                  : null}
                {collegeSlug ? detailRow("College", `DDR ${COLLEGE_LABELS[collegeSlug]} College`) : null}
              </View>
            </AppCard>

            <StatusBanner
              tone="info"
              icon="info-outline"
              text="A downloadable official PDF receipt endpoint is not yet implemented on the backend. You can share this verified text summary below or request a signed institutional copy from the college accounts office."
            />

            {shareNote ? <StatusBanner tone="warning" text={shareNote} /> : null}

            <AppButton
              label="Share Verified Summary"
              icon="share"
              onPress={() => void handleShare()}
            />
            <AppButton label="Back to Fees" variant="secondary" onPress={handleBack} />
          </>
        )}
      </FadeInView>
    </ScreenContainer>
  );
}
