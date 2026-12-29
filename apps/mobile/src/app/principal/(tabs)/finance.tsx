import type {
  CollegeFeeOverview,
  FeeConfigurationOverview,
  PaymentFeedbackSummary,
} from "@ddr/contracts";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { FadeInView } from "@/components/fade-in-view";
import { InfoRow } from "@/components/info-row";
import { AttendanceProgressBar } from "@/components/principal/attendance-progress-bar";
import { CollegeSelector } from "@/components/principal/college-selector";
import { PrincipalStatCard } from "@/components/principal/stat-card";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { useAppTheme } from "@/hooks/use-app-theme";
import { extractPrincipalError, usePrincipalApi } from "@/hooks/use-principal-api";
import {
  combineFinanceTotals,
  computeCollegeFinanceTotals,
  PRINCIPAL_COLLEGES,
  type PrincipalCollegeFilter,
} from "@/lib/principal-portal";

export default function PrincipalFinanceScreen() {
  const { theme, font } = useAppTheme();
  const { runPrincipalRequest } = usePrincipalApi();
  const seqRef = useRef(0);

  const [collegeFilter, setCollegeFilter] = useState<PrincipalCollegeFilter>("all");
  const [overviews, setOverviews] = useState<CollegeFeeOverview[]>([]);
  const [failedColleges, setFailedColleges] = useState<string[]>([]);
  const [feeConfig, setFeeConfig] = useState<FeeConfigurationOverview | null>(null);
  const [feedback, setFeedback] = useState<PaymentFeedbackSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFinance = useCallback(
    async (isPull = false) => {
      const seq = ++seqRef.current;
      if (isPull) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const [configRes, fbRes, ...collegeRes] = await Promise.allSettled([
          runPrincipalRequest((c) => c.adminGetFeeOverview()),
          runPrincipalRequest((c) => c.adminPaymentFeedbackSummary()),
          ...PRINCIPAL_COLLEGES.map((col) =>
            runPrincipalRequest((c) => c.getCollegeFeeOverview(col.slug)),
          ),
        ]);

        const loaded: CollegeFeeOverview[] = [];
        const failed: string[] = [];
        collegeRes.forEach((r, idx) => {
          if (r.status === "fulfilled") loaded.push(r.value.data);
          else failed.push(PRINCIPAL_COLLEGES[idx]!.shortLabel);
        });

        if (seq !== seqRef.current) return;
        setOverviews(loaded);
        setFailedColleges(failed);
        if (configRes.status === "fulfilled") setFeeConfig(configRes.value.data);
        if (fbRes.status === "fulfilled") setFeedback(fbRes.value.data);

        if (loaded.length === 0 && configRes.status === "rejected") {
          setError(
            extractPrincipalError(configRes.reason, "Unable to load institutional finance overview.")
              .message,
          );
        }
      } catch (err) {
        if (seq !== seqRef.current) return;
        setError(extractPrincipalError(err, "Unable to load finance data.").message);
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [runPrincipalRequest],
  );

  useEffect(() => {
    void loadFinance(false);
  }, [loadFinance]);

  const totals = useMemo(
    () => combineFinanceTotals(overviews, collegeFilter),
    [overviews, collegeFilter],
  );
  const selectedOverviewMissing =
    collegeFilter !== "all" && !overviews.some((o) => o.collegeSlug === collegeFilter);
  const isPartialGroup = collegeFilter === "all" && failedColleges.length > 0 && overviews.length > 0;

  return (
    <ScreenContainer
      hasFloatingTabBar
      refreshing={refreshing}
      onRefresh={() => void loadFinance(true)}
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Finance Overview"
          subtitle="Three-college INR fee collection (exact integer paise)."
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        {error ? (
          <View style={{ gap: 8 }}>
            <StatusBanner tone="warning" icon="sync-problem" text={error} />
            <AppButton label="Retry" variant="secondary" icon="refresh" onPress={() => void loadFinance(true)} />
          </View>
        ) : null}

        {failedColleges.length > 0 && !error ? (
          <StatusBanner
            tone="warning"
            icon="warning"
            text={`Partial sync: unable to load fee totals for ${failedColleges.join(", ")}. Group totals below include loaded colleges only.`}
          />
        ) : null}

        {totals.hasDataAnomaly && !selectedOverviewMissing ? (
          <StatusBanner
            tone="warning"
            icon="report-problem"
            text={
              totals.hasNegativeValue
                ? "Financial discrepancy detected: negative assigned or captured amount returned by backend. Verify ledger reconciliation."
                : `Captured payments exceed assigned net fees by ${totals.overpaidFormatted}. Verify refunds, concessions, or pending ledger adjustments.`
            }
          />
        ) : null}

        <CollegeSelector value={collegeFilter} onChange={setCollegeFilter} />

        {loading && overviews.length === 0 ? (
          <LoadingSkeleton count={4} />
        ) : (
          <>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              <PrincipalStatCard
                label={isPartialGroup ? "Assigned (Partial)" : "Total Assigned"}
                value={selectedOverviewMissing ? "—" : totals.assignedFormatted}
                sublabel={
                  selectedOverviewMissing
                    ? "Unavailable — pull to retry"
                    : `${totals.assignmentCount} fee assignments`
                }
                icon="assignment"
              />
              <PrincipalStatCard
                label={isPartialGroup ? "Collected (Partial)" : "Total Collected"}
                value={selectedOverviewMissing ? "—" : totals.collectedFormatted}
                sublabel={
                  selectedOverviewMissing
                    ? "Unavailable — pull to retry"
                    : `${totals.paymentCount} captured · ${totals.receiptCount} receipts`
                }
                icon="payments"
                accentColor={theme.semantic.success.primary}
              />
              <PrincipalStatCard
                label={isPartialGroup ? "Uncollected (Partial)" : "Uncollected Balance"}
                value={selectedOverviewMissing ? "—" : totals.outstandingFormatted}
                sublabel={
                  selectedOverviewMissing
                    ? "Unavailable"
                    : totals.overpaidPaise > 0n
                      ? `Overpaid by ${totals.overpaidFormatted}`
                      : "Assigned minus captured (paise-exact)"
                }
                icon="account-balance-wallet"
                accentColor={theme.semantic.warning.primary}
              />
              <PrincipalStatCard
                label="Collection Rate"
                value={
                  selectedOverviewMissing || totals.collectionPct === null
                    ? "—"
                    : `${totals.collectionPct.toFixed(1)}%`
                }
                sublabel="Overdue split not yet exposed by API"
                icon="pie-chart"
                accentColor={theme.colors.primary}
              />
            </View>

            <AppCard tone="pure" style={{ padding: 16, gap: 10 }}>
              <AttendanceProgressBar
                label="Fee Collection Progress"
                pct={selectedOverviewMissing ? null : totals.collectionPct}
                meta={
                  selectedOverviewMissing
                    ? "Fee overview unavailable for the selected college."
                    : `${totals.collectedFormatted} collected of ${totals.assignedFormatted} assigned net fees`
                }
                color={theme.semantic.success.primary}
              />
            </AppCard>

            {/* College-wise Cards */}
            <View style={{ gap: 10 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
                College-Wise Finance
              </Text>
              {PRINCIPAL_COLLEGES.filter(
                (col) => collegeFilter === "all" || col.slug === collegeFilter,
              ).map((col) => {
                const ov = overviews.find((o) => o.collegeSlug === col.slug);
                const ct = ov ? computeCollegeFinanceTotals(ov) : null;
                return (
                  <AppCard
                    key={col.slug}
                    tone="pure"
                    accentColor={col.accentHex}
                    onPress={() => router.push(`/principal/finance/${col.slug}` as never)}
                    style={{ padding: 16, gap: 10 }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <Text style={{ flex: 1, color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                        {col.fullName}
                      </Text>
                      <CollegeBadge slug={col.slug} />
                    </View>
                    {ct ? (
                      <>
                        <AttendanceProgressBar
                          label="Collection"
                          pct={ct.collectionPct}
                          meta={`Assigned ${ct.assignedFormatted} · Collected ${ct.collectedFormatted} · Balance ${ct.outstandingFormatted}`}
                          color={col.accentHex}
                        />
                        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                          {ct.assignmentCount} assignments · {ct.paymentCount} captured payments · {ct.receiptCount} receipts
                          {ct.overpaidPaise > 0n ? ` · Overpaid ${ct.overpaidFormatted}` : ""}
                        </Text>
                      </>
                    ) : (
                      <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyMedium") }}>
                        Fee summary unavailable — pull to retry or tap to inspect rules.
                      </Text>
                    )}
                  </AppCard>
                );
              })}
            </View>

            {/* Config & Feedback Quick Links */}
            <AppCard tone="pure" style={{ padding: 0, overflow: "hidden" }}>
              <InfoRow
                icon="receipt-long"
                tone="purple"
                title="Fee Structures & Fine Policies"
                subtitle={
                  feeConfig
                    ? `${feeConfig.activeStructures} active structure(s) · ${feeConfig.activePolicies} active fine polic${feeConfig.activePolicies === 1 ? "y" : "ies"} (read-only)`
                    : "Inspect read-only fee rules and history"
                }
                trailingLabel="View"
                onPress={() => router.push("/principal/fee-rules" as never)}
              />
            </AppCard>

            {feedback ? (
              <AppCard tone="pure" style={{ padding: 15, gap: 4 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
                  First-Payment Feedback Summary
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
                  {feedback.totalSubmitted > 0
                    ? `${feedback.averageRating?.toFixed(1) ?? "—"}/5 average across ${feedback.totalSubmitted} response(s)`
                    : "No feedback submissions recorded yet"}
                </Text>
              </AppCard>
            ) : null}

            <StatusBanner
              tone="info"
              icon="info-outline"
              text="Backend gap: Individual student payment history, student assignment lists, overdue aging, and fee-due reminder publishing are not yet exposed to the Principal role. Only server-aggregated college totals and read-only fee rules are shown."
            />
          </>
        )}
      </FadeInView>
    </ScreenContainer>
  );
}
