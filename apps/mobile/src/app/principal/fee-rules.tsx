import type {
  ConfigAuditHistoryItem,
  FeeStructureDetail,
  FeeStructureListItem,
  FinePenaltyPolicyRecord,
} from "@ddr/contracts";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { EmptyState } from "@/components/empty-state";
import { FadeInView } from "@/components/fade-in-view";
import { CollegeSelector } from "@/components/principal/college-selector";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";
import { extractPrincipalError, usePrincipalApi } from "@/hooks/use-principal-api";
import {
  formatFinePolicyRule,
  getFeeStructureStatusMeta,
  type PrincipalCollegeFilter,
} from "@/lib/principal-portal";
import { formatDisplayDate, formatDisplayDateTime, formatInrString } from "@/lib/student-portal";

type FeeRulesTab = "structures" | "policies" | "history";

export default function PrincipalFeeRulesScreen() {
  const { theme, soft, font } = useAppTheme();
  const { runPrincipalRequest } = usePrincipalApi();
  const seqRef = useRef(0);

  const [tab, setTab] = useState<FeeRulesTab>("structures");
  const [college, setCollege] = useState<PrincipalCollegeFilter>("all");
  const [structures, setStructures] = useState<FeeStructureListItem[]>([]);
  const [expandedDetail, setExpandedDetail] = useState<FeeStructureDetail | null>(null);
  const [detailLoadingId, setDetailLoadingId] = useState<string | null>(null);
  const [policies, setPolicies] = useState<FinePenaltyPolicyRecord[]>([]);
  const [history, setHistory] = useState<ConfigAuditHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(
    async (isPull = false) => {
      const seq = ++seqRef.current;
      if (isPull) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const slugParam = college === "all" ? undefined : college;
        const [stRes, polRes, histRes] = await Promise.all([
          runPrincipalRequest((c) => c.adminListFeeStructures({ collegeSlug: slugParam, limit: 30 })),
          runPrincipalRequest((c) => c.adminListFinePolicies({ collegeSlug: slugParam, limit: 30 })),
          runPrincipalRequest((c) => c.adminListFeeConfigHistory({ collegeSlug: slugParam, limit: 30 })),
        ]);
        if (seq !== seqRef.current) return;
        setStructures(stRes.data.items);
        setPolicies(polRes.data.items);
        setHistory(histRes.data.items);
      } catch (err) {
        if (seq !== seqRef.current) return;
        setError(extractPrincipalError(err, "Unable to load fee rules.").message);
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [college, runPrincipalRequest],
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const toggleStructureDetail = async (id: string) => {
    if (expandedDetail?.id === id) {
      setExpandedDetail(null);
      return;
    }
    setDetailLoadingId(id);
    try {
      const res = await runPrincipalRequest((c) => c.adminGetFeeStructure(id));
      setExpandedDetail(res.data);
    } catch (err) {
      setError(extractPrincipalError(err, "Unable to load fee structure details.").message);
    } finally {
      setDetailLoadingId(null);
    }
  };

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/principal/more" as never);
  };

  return (
    <ScreenContainer
      refreshing={refreshing}
      onRefresh={() => void loadData(true)}
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Fee Rules"
          subtitle="Structures, installments & fine policies (read-only)."
          showBack
          onBack={handleBack}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        <StatusBanner
          tone="info"
          icon="lock-outline"
          text="Backend RBAC boundary: Fee structures, due dates, fine policies, and fee-due notification broadcasts are read-only for Principal. Modifications require Super Admin access (/api/v1/admin/fees/* writes return 403 for Principal)."
        />

        {error ? (
          <View style={{ gap: 8 }}>
            <StatusBanner tone="warning" icon="sync-problem" text={error} />
            <AppButton label="Retry" variant="secondary" icon="refresh" onPress={() => void loadData(true)} />
          </View>
        ) : null}

        <CollegeSelector value={college} onChange={setCollege} />

        <View
          accessibilityRole="tablist"
          style={{
            flexDirection: "row",
            backgroundColor: soft.surfaceInset,
            borderRadius: 14,
            padding: 4,
            gap: 4,
          }}
        >
          {(
            [
              { key: "structures", label: "Structures" },
              { key: "policies", label: "Fine Policies" },
              { key: "history", label: "History" },
            ] as const
          ).map((t) => {
            const active = tab === t.key;
            return (
              <Pressable
                key={t.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setTab(t.key)}
                style={{
                  flex: 1,
                  minHeight: 40,
                  borderRadius: 10,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: active ? soft.surfacePure : "transparent",
                  boxShadow: active ? soft.shadowRaisedSm : undefined,
                }}
              >
                <Text
                  style={{
                    fontSize: 12.5,
                    color: active ? theme.colors.primary : theme.colors.onSurfaceVariant,
                    ...font(active ? "bodyBold" : "bodyMedium"),
                  }}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {loading && structures.length === 0 && policies.length === 0 ? (
          <LoadingSkeleton count={4} />
        ) : tab === "structures" ? (
          structures.length === 0 ? (
            <EmptyState
              icon="receipt-long"
              tone="purple"
              title="No fee structures found"
              description="No fee structures match the selected college filter."
            />
          ) : (
            <View style={{ gap: 10 }}>
              {structures.map((st) => {
                const meta = getFeeStructureStatusMeta(st.status);
                const isExpanded = expandedDetail?.id === st.id;
                return (
                  <AppCard key={st.id} tone="pure" style={{ padding: 15, gap: 8 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <Text style={{ flex: 1, color: theme.colors.onSurface, fontSize: 14.5, ...font("bodyBold") }}>
                        {st.name}
                      </Text>
                      <CollegeBadge slug={st.collegeSlug} />
                    </View>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                      <StatusPill label={meta.label} tone={meta.tone} compact />
                      <StatusPill label={formatInrString(st.totalAmount)} tone="info" compact />
                    </View>
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                      {st.courseTitle} · {st.academicYearLabel}
                      {st.semesterLabel ? ` · ${st.semesterLabel}` : ""}
                    </Text>

                    <AppButton
                      label={
                        detailLoadingId === st.id
                          ? "Loading Details…"
                          : isExpanded
                            ? "Hide Breakdown"
                            : "View Components & Installments"
                      }
                      variant="secondary"
                      loading={detailLoadingId === st.id}
                      onPress={() => void toggleStructureDetail(st.id)}
                    />

                    {isExpanded && expandedDetail ? (
                      <View
                        style={{
                          padding: 12,
                          borderRadius: 12,
                          backgroundColor: soft.surfaceInset,
                          gap: 8,
                        }}
                      >
                        <Text style={{ color: theme.colors.onSurface, fontSize: 12.5, ...font("bodyBold") }}>
                          Components ({expandedDetail.components.length})
                        </Text>
                        {expandedDetail.components.length === 0 ? (
                          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                            No fee components configured.
                          </Text>
                        ) : (
                          expandedDetail.components.map((comp) => (
                            <View key={comp.id} style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                              <Text style={{ flex: 1, color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                                {comp.label}
                              </Text>
                              <Text style={{ color: theme.colors.onSurface, fontSize: 12, fontVariant: ["tabular-nums"], ...font("bodyBold") }}>
                                {formatInrString(comp.amount)}
                              </Text>
                            </View>
                          ))
                        )}
                        <Text style={{ color: theme.colors.onSurface, fontSize: 12.5, marginTop: 4, ...font("bodyBold") }}>
                          Installment Templates ({expandedDetail.installments.length})
                        </Text>
                        {expandedDetail.installments.length === 0 ? (
                          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                            No installment schedule configured.
                          </Text>
                        ) : (
                          expandedDetail.installments.map((inst) => (
                            <View key={inst.id} style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                              <Text style={{ flex: 1, color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                                #{inst.installmentNumber} {inst.name}
                                {inst.dueDate ? ` · Due ${formatDisplayDate(inst.dueDate)}` : ""}
                              </Text>
                              <Text style={{ color: theme.colors.onSurface, fontSize: 12, fontVariant: ["tabular-nums"], ...font("bodyBold") }}>
                                {formatInrString(inst.amount)}
                              </Text>
                            </View>
                          ))
                        )}
                      </View>
                    ) : null}
                  </AppCard>
                );
              })}
            </View>
          )
        ) : tab === "policies" ? (
          policies.length === 0 ? (
            <EmptyState
              icon="gavel"
              tone="gold"
              title="No fine policies"
              description="No fine/late-fee policies match the selected college."
            />
          ) : (
            <View style={{ gap: 10 }}>
              {policies.map((pol) => (
                <AppCard key={pol.id} tone="pure" style={{ padding: 15, gap: 6 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                    <Text style={{ flex: 1, color: theme.colors.onSurface, fontSize: 14.5, ...font("bodyBold") }}>
                      {pol.name}
                    </Text>
                    <CollegeBadge slug={pol.collegeSlug} />
                  </View>
                  <View style={{ flexDirection: "row", gap: 6 }}>
                    <StatusPill label={pol.isActive ? "Active" : "Inactive"} tone={pol.isActive ? "success" : "neutral"} compact />
                    <StatusPill
                      label={pol.isInstitutionConfirmed ? "Confirmed" : "Unconfirmed"}
                      tone={pol.isInstitutionConfirmed ? "info" : "warning"}
                      compact
                    />
                  </View>
                  <Text style={{ color: theme.colors.onSurface, fontSize: 12.5, ...font("bodyMedium") }}>
                    {formatFinePolicyRule(pol)}
                  </Text>
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                    {pol.academicYearLabel}
                  </Text>
                </AppCard>
              ))}
            </View>
          )
        ) : history.length === 0 ? (
          <EmptyState
            icon="history"
            tone="blue"
            title="No fee configuration history"
            description="Audited fee rule changes will appear here."
          />
        ) : (
          <AppCard tone="pure" style={{ padding: 14, gap: 10 }}>
            {history.map((h, idx) => (
              <View
                key={h.id}
                style={{
                  gap: 2,
                  paddingBottom: idx < history.length - 1 ? 10 : 0,
                  borderBottomWidth: idx < history.length - 1 ? 1 : 0,
                  borderBottomColor: soft.borderSubtle,
                }}
              >
                <Text style={{ color: theme.colors.onSurface, fontSize: 13, ...font("bodyBold") }}>
                  {h.action.replace(/[._]/g, " ")}
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                  {h.actorName ?? h.actorRole ?? "System"} · {formatDisplayDateTime(h.createdAtIso)}
                </Text>
              </View>
            ))}
          </AppCard>
        )}
      </FadeInView>
    </ScreenContainer>
  );
}
