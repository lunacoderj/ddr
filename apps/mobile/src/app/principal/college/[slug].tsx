import type {
  CollegeAttendanceRule,
  CollegeFeeOverview,
  CollegeSlug,
  PrincipalAttendanceSummary,
  PublicCourse,
  PublicFacultyMember,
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
import { getCurrentIstDate } from "@/lib/attendant-portal";
import {
  computeCollegeFinanceTotals,
  computePrincipalAttendanceRollup,
  computeWeightedSummaryAttendancePct,
  describeAttendanceRule,
  getPrincipalCollegeMeta,
  type PrincipalCollegeFilter,
} from "@/lib/principal-portal";
import { publicApi } from "@/lib/public-api";

function parseCollegeSlug(raw: string | undefined): CollegeSlug {
  if (raw === "paramedical" || raw === "physiotherapy" || raw === "nursing") return raw;
  return "nursing";
}

export default function PrincipalCollegeOverviewScreen() {
  const params = useLocalSearchParams<{ slug: string }>();
  const [selectedSlug, setSelectedSlug] = useState<CollegeSlug>(parseCollegeSlug(params.slug));
  const { theme, soft, font } = useAppTheme();
  const { runPrincipalRequest } = usePrincipalApi();
  const seqRef = useRef(0);

  const [rule, setRule] = useState<CollegeAttendanceRule | null>(null);
  const [summary, setSummary] = useState<PrincipalAttendanceSummary | null>(null);
  const [todaySessionCount, setTodaySessionCount] = useState(0);
  const [todayNotGiven, setTodayNotGiven] = useState(0);
  const [todayPct, setTodayPct] = useState<number | null>(null);
  const [pendingCorr, setPendingCorr] = useState(0);
  const [feeOverview, setFeeOverview] = useState<CollegeFeeOverview | null>(null);
  const [courses, setCourses] = useState<PublicCourse[]>([]);
  const [faculty, setFaculty] = useState<PublicFacultyMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (params.slug) setSelectedSlug(parseCollegeSlug(params.slug));
  }, [params.slug]);

  const loadCollege = useCallback(
    async (slug: CollegeSlug, isPull = false) => {
      const seq = ++seqRef.current;
      if (isPull) {
        setRefreshing(true);
      } else {
        setLoading(true);
        setRule(null);
        setSummary(null);
        setFeeOverview(null);
        setCourses([]);
        setFaculty([]);
      }
      setError(null);
      try {
        const today = getCurrentIstDate();
        const [ovRes, sumRes, feeRes, corrRes, coursesRes, facultyRes] = await Promise.allSettled([
          runPrincipalRequest((c) => c.getPrincipalAttendanceOverview({ collegeSlug: slug, date: today })),
          runPrincipalRequest((c) => c.getPrincipalAttendanceSummary({ collegeSlug: slug })),
          runPrincipalRequest((c) => c.getCollegeFeeOverview(slug)),
          runPrincipalRequest((c) => c.listAttendanceCorrectionRequests({ collegeSlug: slug, status: "pending" })),
          publicApi.fetchCourses(slug),
          publicApi.fetchFaculty({ collegeSlug: slug, limit: 20 }),
        ]);

        if (seq !== seqRef.current) return;
        if (ovRes.status === "fulfilled") {
          setRule(ovRes.value.data.rules.find((r) => r.collegeSlug === slug) ?? null);
          const rollup = computePrincipalAttendanceRollup(ovRes.value.data.sessions);
          setTodaySessionCount(ovRes.value.data.sessions.length);
          setTodayNotGiven(rollup.notGivenCount);
          setTodayPct(rollup.overallAttendancePct);
        }
        setSummary(sumRes.status === "fulfilled" ? sumRes.value.data : null);
        setFeeOverview(feeRes.status === "fulfilled" ? feeRes.value.data : null);
        setPendingCorr(corrRes.status === "fulfilled" ? corrRes.value.data.length : 0);
        setCourses(coursesRes.status === "fulfilled" ? coursesRes.value : []);
        setFaculty(facultyRes.status === "fulfilled" ? facultyRes.value : []);

        if (ovRes.status === "rejected" && feeRes.status === "rejected") {
          setError(extractPrincipalError(ovRes.reason, "Unable to load college overview.").message);
        }
      } catch (err) {
        if (seq !== seqRef.current) return;
        setError(extractPrincipalError(err, "Unable to load college overview.").message);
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
    void loadCollege(selectedSlug, false);
  }, [selectedSlug, loadCollege]);

  const colMeta = getPrincipalCollegeMeta(selectedSlug);
  const finance = useMemo(() => computeCollegeFinanceTotals(feeOverview), [feeOverview]);
  const weighted = useMemo(
    () => computeWeightedSummaryAttendancePct(summary, selectedSlug),
    [summary, selectedSlug],
  );

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/principal/home" as never);
  };

  return (
    <ScreenContainer
      refreshing={refreshing}
      onRefresh={() => void loadCollege(selectedSlug, true)}
      gap={16}
      fixedHeader={
        <CurvedHero
          title={colMeta.shortLabel}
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
          value={selectedSlug}
          onChange={(next: PrincipalCollegeFilter) => {
            if (next !== "all") setSelectedSlug(next);
          }}
        />

        {error ? (
          <View style={{ gap: 8 }}>
            <StatusBanner tone="warning" icon="sync-problem" text={error} />
            <AppButton label="Retry" variant="secondary" icon="refresh" onPress={() => void loadCollege(selectedSlug, true)} />
          </View>
        ) : null}

        {loading && !rule && !feeOverview ? (
          <LoadingSkeleton count={4} />
        ) : (
          <>
            <AppCard tone="pure" accentColor={colMeta.accentHex} style={{ padding: 16, gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <Text style={{ flex: 1, color: theme.colors.onSurface, fontSize: 16.5, ...font("displayBold") }}>
                  {colMeta.fullName}
                </Text>
                <CollegeBadge slug={selectedSlug} />
              </View>
              {selectedSlug === "physiotherapy" ? (
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyMedium") }}>
                  Associated clinical facility: DDR Hospital (part of this college, not a fourth college).
                </Text>
              ) : null}
              {rule ? (
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, lineHeight: 18, ...font("bodyRegular") }}>
                  {describeAttendanceRule(rule)}
                </Text>
              ) : null}
            </AppCard>

            {/* Attendance & Finance KPIs */}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              <PrincipalStatCard
                label="Attendance (Today)"
                value={todayPct === null ? "—" : `${todayPct.toFixed(1)}%`}
                sublabel={`${todaySessionCount} session(s) · ${todayNotGiven} Not Given`}
                icon="fact-check"
                accentColor={colMeta.accentHex}
              />
              <PrincipalStatCard
                label="Cumulative Attendance"
                value={weighted.avgAttendancePct === null ? "—" : `${weighted.avgAttendancePct.toFixed(1)}%`}
                sublabel={`${weighted.totalRecords} total marks`}
                icon="analytics"
              />
              <PrincipalStatCard
                label="Collected Fees"
                value={finance.collectedFormatted}
                sublabel={`${finance.paymentCount} captured payments`}
                icon="payments"
                accentColor={theme.semantic.success.primary}
                onPress={() => router.push(`/principal/finance/${selectedSlug}` as never)}
              />
              <PrincipalStatCard
                label="Pending Corrections"
                value={String(pendingCorr)}
                sublabel={`${finance.assignmentCount} fee assignments`}
                icon="rule"
                accentColor={pendingCorr > 0 ? theme.semantic.warning.primary : undefined}
                onPress={() => router.push("/principal/corrections" as never)}
              />
            </View>

            <AppCard tone="pure" style={{ padding: 16, gap: 8 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                Finance Summary
              </Text>
              <AttendanceProgressBar
                label="Collection Rate"
                pct={finance.collectionPct}
                meta={`Assigned ${finance.assignedFormatted} · Collected ${finance.collectedFormatted} · Uncollected ${finance.outstandingFormatted}`}
                color={colMeta.accentHex}
              />
              <AppButton
                label="Open Detailed Finance"
                variant="secondary"
                icon="account-balance-wallet"
                onPress={() => router.push(`/principal/finance/${selectedSlug}` as never)}
              />
            </AppCard>

            {/* Published Courses */}
            <View style={{ gap: 10 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
                Published Courses ({courses.length})
              </Text>
              {courses.length === 0 ? (
                <EmptyState
                  icon="menu-book"
                  tone="blue"
                  title="No published courses"
                  description="Published courses for this college will appear here once approved."
                />
              ) : (
                courses.map((course) => (
                  <AppCard key={course.slug} tone="pure" style={{ padding: 14, gap: 4 }}>
                    <Text style={{ color: theme.colors.onSurface, fontSize: 14.5, ...font("bodyBold") }}>
                      {course.title}
                    </Text>
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                      {course.durationText ?? "Duration not specified"}
                      {course.eligibilityText ? ` · ${course.eligibilityText}` : ""}
                    </Text>
                  </AppCard>
                ))
              )}
            </View>

            {/* Public Faculty Overview */}
            <View style={{ gap: 10 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
                Faculty Profiles ({faculty.length})
              </Text>
              {faculty.length === 0 ? (
                <EmptyState
                  icon="groups"
                  tone="purple"
                  title="No faculty profiles published"
                  description="Published academic faculty profiles will appear here once added."
                />
              ) : (
                <AppCard tone="pure" style={{ padding: 14, gap: 10 }}>
                  {faculty.map((member, idx) => (
                    <View
                      key={member.id}
                      style={{
                        gap: 3,
                        paddingBottom: idx < faculty.length - 1 ? 10 : 0,
                        borderBottomWidth: idx < faculty.length - 1 ? 1 : 0,
                        borderBottomColor: soft.borderSubtle,
                      }}
                    >
                      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <Text style={{ flex: 1, color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
                          {member.fullName}
                        </Text>
                        <StatusPill label={member.designation} tone={colMeta.tone} compact />
                      </View>
                      {member.department ? (
                        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                          {member.department}
                        </Text>
                      ) : null}
                    </View>
                  ))}
                </AppCard>
              )}
            </View>

            <StatusBanner
              tone="info"
              icon="info-outline"
              text="Backend gap: Full department/year/semester/class/section trees and enrolled student distribution are Super Admin-only (/api/v1/admin/academic/* and /admin/students). Only live Principal-accessible summaries and published courses/faculty are displayed."
            />
          </>
        )}
      </FadeInView>
    </ScreenContainer>
  );
}
