import type {
  CollegeFeeOverview,
  CollegeSlug,
  FeeStructureListItem,
  FinePenaltyPolicyRecord,
} from "@ddr/contracts";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { EmptyState } from "@/components/empty-state";
import { FadeInView } from "@/components/fade-in-view";
import { AttendanceProgressBar } from "@/components/principal/attendance-progress-bar";
import { CollegeSelector } from "@/components/principal/college-selector";
import { PrincipalStatCard } from "@/components/principal/stat-card";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";
import { extractPrincipalError, usePrincipalApi } from "@/hooks/use-principal-api";
import {
  computeCollegeFinanceTotals,
  formatFinePolicyRule,
  getFeeStructureStatusMeta,
  getPrincipalCollegeMeta,
  type PrincipalCollegeFilter,
} from "@/lib/principal-portal";
import { formatInrString } from "@/lib/student-portal";

function parseCollegeSlug(raw: string | undefined): CollegeSlug {
  if (raw === "paramedical" || raw === "physiotherapy" || raw === "nursing") return raw;
  return "nursing";
}

export default function PrincipalCollegeFinanceScreen() {
  const params = useLocalSearchParams<{ slug: string }>();
  const [slug, setSlug] = useState<CollegeSlug>(parseCollegeSlug(params.slug));
  const { theme, font } = useAppTheme();
  const { runPrincipalRequest } = usePrincipalApi();
  const seqRef = useRef(0);

  const [overview, setOverview] = useState<CollegeFeeOverview | null>(null);
  const [structures, setStructures] = useState<FeeStructureListItem[]>([]);
  const [policies, setPolicies] = useState<FinePenaltyPolicyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (params.slug) setSlug(parseCollegeSlug(params.slug));
  }, [params.slug]);

  const loadData = useCallback(
    async (targetSlug: CollegeSlug, isPull = false) => {
      const seq = ++seqRef.current;
      if (isPull) {
        setRefreshing(true);
      } else {
        setLoading(true);
        setOverview(null);
        setStructures([]);
        setPolicies([]);
      }
      setError(null);
      try {
        const [ovRes, stRes, polRes] = await Promise.allSettled([
          runPrincipalRequest((c) => c.getCollegeFeeOverview(targetSlug)),
          runPrincipalRequest((c) => c.adminListFeeStructures({ collegeSlug: targetSlug, limit: 25 })),
          runPrincipalRequest((c) => c.adminListFinePolicies({ collegeSlug: targetSlug, limit: 25 })),
        ]);
        if (seq !== seqRef.current) return;
        setOverview(ovRes.status === "fulfilled" ? ovRes.value.data : null);
        setStructures(stRes.status === "fulfilled" ? stRes.value.data.items : []);
        setPolicies(polRes.status === "fulfilled" ? polRes.value.data.items : []);
        if (ovRes.status === "rejected") {
          setError(extractPrincipalError(ovRes.reason, "Unable to load college finance summary.").message);
        }
      } catch (err) {
        if (seq !== seqRef.current) return;
        setError(extractPrincipalError(err, "Unable to load college finance.").message);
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
    void loadData(slug, false);
  }, [slug, loadData]);

  const colMeta = getPrincipalCollegeMeta(slug);
  const totals = useMemo(() => computeCollegeFinanceTotals(overview), [overview]);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/principal/finance" as never);
  };

  return (
    <ScreenContainer
      refreshing={refreshing}
      onRefresh={() => void loadData(slug, true)}
      gap={16}
      fixedHeader={
        <CurvedHero
          title={`${colMeta.shortLabel} Finance`}
          subtitle={colMeta.fullName}
          showBack
          onBack={handleBack}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        <CollegeSelector
          includeAll={false}
          value={slug}
          onChange={(next: PrincipalCollegeFilter) => {
            if (next !== "all") setSlug(next);
          }}
        />

        {error ? (
          <View style={{ gap: 8 }}>
            <StatusBanner tone="warning" icon="sync-problem" text={error} />
            <AppButton label="Retry" variant="secondary" icon="refresh" onPress={() => void loadData(slug, true)} />
          </View>
        ) : null}

        {loading && !overview ? (
          <LoadingSkeleton count={4} />
        ) : (
          <>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              <PrincipalStatCard
                label="Assigned Fees"
                value={totals.assignedFormatted}
                sublabel={`${totals.assignmentCount} assignments`}
                icon="assignment"
                accentColor={colMeta.accentHex}
              />
              <PrincipalStatCard
                label="Collected"
                value={totals.collectedFormatted}
                sublabel={`${totals.paymentCount} captured payments`}
                icon="payments"
                accentColor={theme.semantic.success.primary}
              />
              <PrincipalStatCard
                label="Uncollected"
                value={totals.outstandingFormatted}
                sublabel={`${totals.receiptCount} receipts issued`}
                icon="account-balance-wallet"
                accentColor={theme.semantic.warning.primary}
              />
              <PrincipalStatCard
                label="Collection Rate"
                value={totals.collectionPct === null ? "—" : `${totals.collectionPct.toFixed(1)}%`}
                sublabel="Exact integer-paise INR"
                icon="pie-chart"
              />
            </View>

            <AppCard tone="pure" accentColor={colMeta.accentHex} style={{ padding: 16, gap: 10 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                  Collection Progress
                </Text>
                <CollegeBadge slug={slug} />
              </View>
              <AttendanceProgressBar
                label={colMeta.shortLabel}
                pct={totals.collectionPct}
                meta={`${totals.collectedFormatted} of ${totals.assignedFormatted}`}
                color={colMeta.accentHex}
              />
            </AppCard>

            <View style={{ gap: 10 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
                Fee Structures ({structures.length})
              </Text>
              {structures.length === 0 ? (
                <EmptyState
                  icon="receipt-long"
                  tone="purple"
                  title="No fee structures"
                  description="No fee structures are configured for this college yet."
                />
              ) : (
                structures.map((st) => {
                  const meta = getFeeStructureStatusMeta(st.status);
                  return (
                    <AppCard key={st.id} tone="pure" style={{ padding: 14, gap: 6 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <Text style={{ flex: 1, color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
                          {st.name}
                        </Text>
                        <StatusPill label={meta.label} tone={meta.tone} compact />
                      </View>
                      <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                        {st.courseTitle} · {st.academicYearLabel}
                        {st.semesterLabel ? ` · ${st.semesterLabel}` : ""}
                      </Text>
                      <Text style={{ color: theme.colors.onSurface, fontSize: 13.5, fontVariant: ["tabular-nums"], ...font("bodyBold") }}>
                        Total: {formatInrString(st.totalAmount)} · {st.componentCount} component(s)
                      </Text>
                    </AppCard>
                  );
                })
              )}
            </View>

            <View style={{ gap: 10 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
                Fine / Late-Fee Policies ({policies.length})
              </Text>
              {policies.length === 0 ? (
                <EmptyState
                  icon="gavel"
                  tone="gold"
                  title="No fine policies"
                  description="No late-fee penalty policies are configured for this college yet."
                />
              ) : (
                policies.map((pol) => (
                  <AppCard key={pol.id} tone="pure" style={{ padding: 14, gap: 4 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <Text style={{ flex: 1, color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
                        {pol.name}
                      </Text>
                      <StatusPill label={pol.isActive ? "Active" : "Inactive"} tone={pol.isActive ? "success" : "neutral"} compact />
                    </View>
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                      {formatFinePolicyRule(pol)}
                    </Text>
                  </AppCard>
                ))
              )}
            </View>

            <AppButton
              label="Open All Fee Rules & History"
              variant="secondary"
              icon="history"
              onPress={() => router.push("/principal/fee-rules" as never)}
            />

            <StatusBanner
              tone="info"
              icon="lock-outline"
              text="Read-only view: Fee edits are restricted to Super Admin, and student-level payment history / overdue aging APIs are not yet exposed to Principal."
            />
          </>
        )}
      </FadeInView>
    </ScreenContainer>
  );
}
