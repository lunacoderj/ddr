import type {
  PaymentFeedbackRequirement,
  StudentFeesResponse,
} from "@ddr/contracts";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { EmptyState } from "@/components/empty-state";
import { FadeInView } from "@/components/fade-in-view";
import { InfoRow } from "@/components/info-row";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftIconWell, SoftThemeToggle } from "@/components/soft-surface";
import { LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { FirstPaymentFeedbackBanner } from "@/components/student/first-payment-feedback-banner";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";
import { extractStudentError, useStudentApi } from "@/hooks/use-student-api";
import {
  computeStudentFeeTotals,
  formatDisplayDateTime,
  formatInrString,
  formatPaiseInr,
  getAssignmentStatusMeta,
  getLedgerEntryMeta,
  getPaymentModeLabel,
  getPaymentStatusMeta,
} from "@/lib/student-portal";

type FeeTab = "assignments" | "payments" | "receipts" | "ledger";

export default function StudentFeesScreen() {
  const { theme, soft, font } = useAppTheme();
  const { runStudentRequest } = useStudentApi();
  const reqSeqRef = useRef(0);

  const [tab, setTab] = useState<FeeTab>("assignments");
  const [fees, setFees] = useState<StudentFeesResponse | null>(null);
  const [pfReq, setPfReq] = useState<PaymentFeedbackRequirement | null>(null);
  const [pfDismissed, setPfDismissed] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFees = useCallback(
    async (isPull = false) => {
      const seq = ++reqSeqRef.current;
      if (isPull) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const [feeRes, pfRes] = await Promise.allSettled([
          runStudentRequest((c) => c.getStudentOwnFees()),
          runStudentRequest((c) => c.paymentFeedbackRequirement()),
        ]);
        if (seq !== reqSeqRef.current) return;

        if (feeRes.status === "fulfilled") {
          setFees(feeRes.value.data);
        } else {
          setError(extractStudentError(feeRes.reason, "Unable to load your fee records.").message);
        }

        if (pfRes.status === "fulfilled") {
          setPfReq(pfRes.value.data);
        }
      } finally {
        if (seq === reqSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [runStudentRequest],
  );

  useEffect(() => {
    void loadFees(false);
  }, [loadFees]);

  const totals = fees ? computeStudentFeeTotals(fees) : null;

  const tabs: Array<{ key: FeeTab; label: string }> = [
    { key: "assignments", label: "Fees" },
    { key: "payments", label: "Payments" },
    { key: "receipts", label: "Receipts" },
    { key: "ledger", label: "Ledger" },
  ];

  return (
    <ScreenContainer
      hasFloatingTabBar
      refreshing={refreshing}
      onRefresh={() => void loadFees(true)}
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Fees & Payments"
          subtitle="Assigned fee records, payment history & verified receipts."
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        {error ? (
          <View style={{ gap: 8 }}>
            <StatusBanner tone="warning" icon="error-outline" text={error} />
            <AppButton
              label="Retry"
              variant="secondary"
              icon="refresh"
              onPress={() => void loadFees(true)}
            />
          </View>
        ) : null}

        {pfReq && !pfDismissed ? (
          <FirstPaymentFeedbackBanner
            requirement={pfReq}
            onSubmitted={() => {
              setPfReq({ ...pfReq, required: false, alreadySubmitted: true });
            }}
            onDismiss={() => setPfDismissed(true)}
          />
        ) : null}

        {loading && !fees ? (
          <LoadingSkeleton count={3} />
        ) : !fees || !totals ? (
          <EmptyState
            icon="account-balance-wallet"
            tone="teal"
            title="Fee record unavailable"
            description="No fee record was returned for your account yet. Contact the college accounts office if you believe this is an error."
            actionLabel="Refresh"
            onAction={() => void loadFees(true)}
          />
        ) : (
          <>
            {/* Summary Card (exact integer-paise arithmetic) */}
            <AppCard tone="pure" accentColor={theme.college.nursing.primary} style={{ padding: 18, gap: 12 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <SoftIconWell icon="account-balance-wallet" tone="teal" size={48} radius={16} filled />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyMedium") }}>
                    Estimated Outstanding Balance
                  </Text>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={{ color: theme.colors.onSurface, fontSize: 26, ...font("displayBold") }}
                  >
                    {formatPaiseInr(totals.outstandingPaise)}
                  </Text>
                </View>
              </View>

              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  gap: 10,
                  paddingTop: 10,
                  borderTopWidth: 1,
                  borderTopColor: soft.borderSubtle,
                }}
              >
                <View style={{ minWidth: "44%", flex: 1, gap: 2 }}>
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                    Total Assigned (Net)
                  </Text>
                  <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                    {formatPaiseInr(totals.totalNetPaise)}
                  </Text>
                </View>
                <View style={{ minWidth: "44%", flex: 1, gap: 2 }}>
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                    Total Paid (Captured)
                  </Text>
                  <Text style={{ color: theme.semantic.success.onContainer, fontSize: 15, ...font("displayBold") }}>
                    {formatPaiseInr(totals.totalPaidPaise)}
                  </Text>
                </View>
                {totals.totalConcessionPaise > 0n ? (
                  <View style={{ minWidth: "44%", flex: 1, gap: 2 }}>
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                      Concessions
                    </Text>
                    <Text style={{ color: theme.college.nursing.primary, fontSize: 14, ...font("bodyBold") }}>
                      {formatPaiseInr(totals.totalConcessionPaise)}
                    </Text>
                  </View>
                ) : null}
                {totals.totalFinesPaise > 0n ? (
                  <View style={{ minWidth: "44%", flex: 1, gap: 2 }}>
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                      Applicable Fines
                    </Text>
                    <Text style={{ color: theme.colors.error, fontSize: 14, ...font("bodyBold") }}>
                      {formatPaiseInr(totals.totalFinesPaise)}
                    </Text>
                  </View>
                ) : null}
                {totals.totalPendingPaise > 0n ? (
                  <View style={{ minWidth: "44%", flex: 1, gap: 2 }}>
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                      Pending / Verifying
                    </Text>
                    <Text style={{ color: theme.semantic.warning.onContainer, fontSize: 14, ...font("bodyBold") }}>
                      {formatPaiseInr(totals.totalPendingPaise)}
                    </Text>
                  </View>
                ) : null}
                {totals.totalRefundedPaise > 0n ? (
                  <View style={{ minWidth: "44%", flex: 1, gap: 2 }}>
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                      Refunded
                    </Text>
                    <Text style={{ color: theme.college.paramedical.primary, fontSize: 14, ...font("bodyBold") }}>
                      {formatPaiseInr(totals.totalRefundedPaise)}
                    </Text>
                  </View>
                ) : null}
              </View>
            </AppCard>

            {/* Honest Razorpay integration status — zero simulated payments */}
            <StatusBanner
              tone="info"
              icon="lock-outline"
              text="Online Razorpay checkout is not enabled in this build yet (server order creation, signature verification, and webhook endpoints are pending approval). No payment is ever marked paid from the mobile app alone — use your authorized college accounts desk for payments until enabled."
            />

            {/* Segmented Tab Bar */}
            <View
              accessibilityRole="tablist"
              style={{
                flexDirection: "row",
                backgroundColor: soft.surfaceInset,
                borderRadius: 16,
                padding: 4,
                gap: 4,
              }}
            >
              {tabs.map((item) => {
                const active = tab === item.key;
                return (
                  <Pressable
                    key={item.key}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    onPress={() => setTab(item.key)}
                    style={{
                      flex: 1,
                      minHeight: 44,
                      borderRadius: 12,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: active ? soft.surfacePure : "transparent",
                      boxShadow: active ? soft.shadowRaisedSm : undefined,
                    }}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        fontSize: 12.5,
                        color: active ? theme.colors.primary : theme.colors.onSurfaceVariant,
                        ...font(active ? "bodyBold" : "bodyMedium"),
                      }}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Tab Content */}
            {tab === "assignments" ? (
              fees.assignments.length === 0 ? (
                <EmptyState
                  icon="receipt-long"
                  tone="teal"
                  title="No fee assignments yet"
                  description="Fee assignments for your academic year will appear here once published by the college accounts office."
                />
              ) : (
                <View style={{ gap: 10 }}>
                  {fees.assignments.map((a, idx) => {
                    const meta = getAssignmentStatusMeta(a.status);
                    return (
                      <AppCard key={a.id} tone="pure" style={{ padding: 15, gap: 8 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                          <Text style={{ color: theme.colors.onSurface, fontSize: 14.5, ...font("bodyBold") }}>
                            Fee Assignment #{idx + 1}
                          </Text>
                          <StatusPill label={meta.label} tone={meta.tone} compact />
                        </View>
                        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
                            Gross Amount
                          </Text>
                          <Text style={{ color: theme.colors.onSurface, fontSize: 13, ...font("bodySemiBold") }}>
                            {formatInrString(a.grossAmount)}
                          </Text>
                        </View>
                        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
                            Concession
                          </Text>
                          <Text style={{ color: theme.colors.onSurface, fontSize: 13, ...font("bodySemiBold") }}>
                            {formatInrString(a.concessionAmount)}
                          </Text>
                        </View>
                        <View
                          style={{
                            flexDirection: "row",
                            justifyContent: "space-between",
                            paddingTop: 6,
                            borderTopWidth: 1,
                            borderTopColor: soft.borderSubtle,
                          }}
                        >
                          <Text style={{ color: theme.colors.onSurface, fontSize: 13.5, ...font("bodyBold") }}>
                            Net Payable
                          </Text>
                          <Text style={{ color: theme.colors.primary, fontSize: 14.5, ...font("displayBold") }}>
                            {formatInrString(a.netAmount)}
                          </Text>
                        </View>
                      </AppCard>
                    );
                  })}
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, lineHeight: 16, ...font("bodyRegular") }}>
                    Detailed per-component names and installment due dates are not yet exposed by
                    the student fees API.
                  </Text>
                </View>
              )
            ) : tab === "payments" ? (
              fees.payments.length === 0 ? (
                <EmptyState
                  icon="payments"
                  tone="blue"
                  title="No payments recorded"
                  description="Your verified online and accounts-desk payments will appear here once processed."
                />
              ) : (
                <View style={{ gap: 10 }}>
                  {fees.payments.map((p) => {
                    const meta = getPaymentStatusMeta(p.status);
                    return (
                      <AppCard key={p.id} tone="pure" style={{ padding: 15, gap: 6 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                          <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
                            {formatInrString(p.amount)}
                          </Text>
                          <StatusPill label={meta.label} tone={meta.tone} compact />
                        </View>
                        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyMedium") }}>
                          Ref: {p.paymentReference} · {getPaymentModeLabel(p.mode)}
                        </Text>
                        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                          {p.paidAt ? `Paid: ${formatDisplayDateTime(p.paidAt)}` : "Payment date pending verification"}
                        </Text>
                      </AppCard>
                    );
                  })}
                </View>
              )
            ) : tab === "receipts" ? (
              fees.receipts.length === 0 ? (
                <EmptyState
                  icon="receipt"
                  tone="violet"
                  title="No receipts issued yet"
                  description="Verified receipts become available here automatically after a payment is confirmed by the backend."
                />
              ) : (
                <AppCard tone="pure" style={{ padding: 0, overflow: "hidden" }}>
                  {fees.receipts.map((r, idx) => (
                    <InfoRow
                      key={r.id}
                      icon="receipt"
                      tone={r.isVoided ? "coral" : "success"}
                      title={r.receiptNumber}
                      subtitle={`${formatInrString(r.amount)} · ${formatDisplayDateTime(r.issuedAt)}${r.isVoided ? " · VOIDED" : ""}`}
                      trailingLabel={r.isVoided ? "Voided" : "View"}
                      showDivider={idx < fees.receipts.length - 1}
                      onPress={() => router.push(`/student/receipt/${encodeURIComponent(r.id)}` as never)}
                    />
                  ))}
                </AppCard>
              )
            ) : fees.ledger.length === 0 ? (
              <EmptyState
                icon="menu-book"
                tone="neutral"
                title="No ledger entries yet"
                description="All charges, payments, fines, waivers, and refunds are recorded in the central append-only ledger."
              />
            ) : (
              <View style={{ gap: 10 }}>
                {fees.ledger.map((l) => {
                  const meta = getLedgerEntryMeta(l.entryType);
                  return (
                    <AppCard key={l.id} tone="pure" style={{ padding: 14, gap: 5 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <StatusPill label={meta.label} tone={meta.tone} compact />
                        <Text
                          style={{
                            color: meta.isCredit ? theme.semantic.success.onContainer : theme.colors.onSurface,
                            fontSize: 15,
                            ...font("displayBold"),
                          }}
                        >
                          {meta.isCredit ? "−" : "+"}
                          {formatInrString(l.amount)}
                        </Text>
                      </View>
                      <Text style={{ color: theme.colors.onSurface, fontSize: 13.5, ...font("bodyMedium") }}>
                        {l.description}
                      </Text>
                      <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                        {formatDisplayDateTime(l.occurredAt)}
                      </Text>
                    </AppCard>
                  );
                })}
              </View>
            )}
          </>
        )}
      </FadeInView>
    </ScreenContainer>
  );
}
