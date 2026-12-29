import {
  ATTENDANCE_MODE_LABELS,
  ATTENDANCE_SESSION_SLOT_LABELS,
  type AttendanceCorrectionRequestItem,
  type AttendanceSessionDetail,
  type CollegeSlug,
  type PrincipalAttendanceStudentRow,
} from "@ddr/contracts";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { EmptyState } from "@/components/empty-state";
import { FadeInView } from "@/components/fade-in-view";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";
import { extractPrincipalError, usePrincipalApi } from "@/hooks/use-principal-api";
import { getCorrectionStatusMeta, getSessionStatusMeta } from "@/lib/attendant-portal";
import { getPrincipalCollegeMeta } from "@/lib/principal-portal";
import { formatDisplayDate, formatDisplayDateTime } from "@/lib/student-portal";

export default function PrincipalAttendanceDetailScreen() {
  const params = useLocalSearchParams<{
    sessionId: string;
    date?: string;
    collegeSlug?: string;
    sectionId?: string;
    courseId?: string;
  }>();
  const { theme, soft, font } = useAppTheme();
  const { runPrincipalRequest } = usePrincipalApi();
  const seqRef = useRef(0);

  const [session, setSession] = useState<AttendanceSessionDetail | null>(null);
  const [students, setStudents] = useState<PrincipalAttendanceStudentRow[]>([]);
  const [relatedCorrections, setRelatedCorrections] = useState<AttendanceCorrectionRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDetail = useCallback(
    async (isPull = false) => {
      const seq = ++seqRef.current;
      if (isPull) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const slug =
          params.collegeSlug === "nursing" ||
          params.collegeSlug === "paramedical" ||
          params.collegeSlug === "physiotherapy"
            ? (params.collegeSlug as CollegeSlug)
            : undefined;

        const [ovRes, corrRes] = await Promise.all([
          runPrincipalRequest((c) =>
            c.getPrincipalAttendanceOverview({
              collegeSlug: slug,
              date: params.date,
            }),
          ),
          runPrincipalRequest((c) => c.listAttendanceCorrectionRequests({ collegeSlug: slug })),
        ]);

        const matched = ovRes.data.sessions.find((s) => s.id === params.sessionId) ?? null;
        const secId = matched?.sectionId ?? params.sectionId;
        const courseId = matched?.courseId ?? params.courseId;

        let studentRows: PrincipalAttendanceStudentRow[] = [];
        if (secId) {
          const sumRes = await runPrincipalRequest((c) =>
            c.getPrincipalAttendanceSummary({
              collegeSlug: matched?.collegeSlug ?? slug,
              sectionId: secId,
              courseId,
            }),
          );
          studentRows = sumRes.data.students;
        }

        if (seq !== seqRef.current) return;
        setSession(matched);
        setStudents(studentRows);
        setRelatedCorrections(corrRes.data.filter((r) => r.sessionId === params.sessionId));
      } catch (err) {
        if (seq !== seqRef.current) return;
        setError(extractPrincipalError(err, "Unable to load session details.").message);
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [params.sessionId, params.date, params.collegeSlug, params.sectionId, params.courseId, runPrincipalRequest],
  );

  useEffect(() => {
    void loadDetail(false);
  }, [loadDetail]);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/principal/attendance" as never);
  };

  const statusMeta = session ? getSessionStatusMeta(session.sessionStatus) : null;
  const colMeta = session ? getPrincipalCollegeMeta(session.collegeSlug) : null;

  return (
    <ScreenContainer
      refreshing={refreshing}
      onRefresh={() => void loadDetail(true)}
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Session Detail"
          subtitle={
            session
              ? `${session.sessionSlot ? ATTENDANCE_SESSION_SLOT_LABELS[session.sessionSlot] : "Session"} · ${formatDisplayDate(session.sessionDate)}`
              : "Read-only attendance monitoring"
          }
          showBack
          onBack={handleBack}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        {error ? (
          <View style={{ gap: 8 }}>
            <StatusBanner tone="warning" icon="sync-problem" text={error} />
            <AppButton label="Retry" variant="secondary" icon="refresh" onPress={() => void loadDetail(true)} />
          </View>
        ) : null}

        {loading && !session ? (
          <LoadingSkeleton count={4} />
        ) : !session ? (
          <EmptyState
            icon="search-off"
            tone="blue"
            title="Session not found"
            description="This attendance session could not be loaded for the selected date and college."
          />
        ) : (
          <>
            <AppCard tone="pure" accentColor={colMeta?.accentHex} style={{ padding: 16, gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <Text style={{ flex: 1, color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
                  {session.courseTitle} — {session.className} (Sec {session.sectionLabel})
                </Text>
                <CollegeBadge slug={session.collegeSlug} />
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {statusMeta ? <StatusPill label={statusMeta.label} tone={statusMeta.tone} compact /> : null}
                {session.ruleModeSnapshot ? (
                  <StatusPill label={ATTENDANCE_MODE_LABELS[session.ruleModeSnapshot]} tone="info" compact />
                ) : null}
                {session.autoLocked ? <StatusPill label="Auto-Locked" tone="warning" compact /> : null}
              </View>

              <View style={{ paddingTop: 6, gap: 4 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 13, fontVariant: ["tabular-nums"], ...font("bodyBold") }}>
                  Present: {session.presentCount} · Absent: {session.absentCount} · Late: {session.lateCount} · Excused: {session.excusedCount} ({session.totalRecords} total)
                </Text>
                {session.submittedAtIso ? (
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                    Submitted: {formatDisplayDateTime(session.submittedAtIso)}
                  </Text>
                ) : null}
                {session.lockedAtIso ? (
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                    Locked: {formatDisplayDateTime(session.lockedAtIso)}
                  </Text>
                ) : null}
                {session.relockedAtIso ? (
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                    Relocked after correction: {formatDisplayDateTime(session.relockedAtIso)}
                  </Text>
                ) : null}
              </View>
            </AppCard>

            <StatusBanner
              tone="info"
              icon="lock-outline"
              text="Read-only monitoring view: Principals cannot directly bypass the Attendant submission and correction approval workflow. Per-slot individual student marks for a single session date are not yet exposed by the API; below are cumulative section-level student aggregates from GET /api/v1/attendance/principal/summary."
            />

            {relatedCorrections.length > 0 ? (
              <View style={{ gap: 10 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 15.5, ...font("displayBold") }}>
                  Correction History ({relatedCorrections.length})
                </Text>
                {relatedCorrections.map((req) => {
                  const meta = getCorrectionStatusMeta(req.status);
                  return (
                    <AppCard
                      key={req.id}
                      tone="pure"
                      onPress={() => router.push(`/principal/corrections/${encodeURIComponent(req.id)}` as never)}
                      style={{ padding: 14, gap: 6 }}
                    >
                      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <Text style={{ color: theme.colors.onSurface, fontSize: 13.5, ...font("bodyBold") }}>
                          Requested by {req.requestedByName}
                        </Text>
                        <StatusPill label={meta.label} tone={meta.tone} compact />
                      </View>
                      <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
                        {req.reason}
                      </Text>
                      {req.decisionReason ? (
                        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyMedium") }}>
                          Decision remark: {req.decisionReason}
                        </Text>
                      ) : null}
                    </AppCard>
                  );
                })}
              </View>
            ) : null}

            <View style={{ gap: 10 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 15.5, ...font("displayBold") }}>
                Section Student Aggregates ({students.length})
              </Text>
              {students.length === 0 ? (
                <EmptyState
                  icon="group"
                  tone="blue"
                  title="No aggregate student rows"
                  description="No recorded student attendance aggregates were returned for this section."
                />
              ) : (
                <AppCard tone="pure" style={{ padding: 14, gap: 10 }}>
                  {students.map((st, idx) => (
                    <View
                      key={`${st.studentId}-${st.subjectId ?? "all"}`}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 10,
                        paddingBottom: idx < students.length - 1 ? 10 : 0,
                        borderBottomWidth: idx < students.length - 1 ? 1 : 0,
                        borderBottomColor: soft.borderSubtle,
                      }}
                    >
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text numberOfLines={1} style={{ color: theme.colors.onSurface, fontSize: 13.5, ...font("bodyBold") }}>
                          {st.fullName}
                        </Text>
                        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                          {st.admissionNumber} · {st.presentEquivalent}/{st.totalSessions} sessions
                        </Text>
                      </View>
                      <StatusPill
                        label={`${st.attendancePct.toFixed(1)}%`}
                        tone={st.attendancePct >= 75 ? "success" : "warning"}
                        compact
                      />
                    </View>
                  ))}
                </AppCard>
              )}
            </View>
          </>
        )}
      </FadeInView>
    </ScreenContainer>
  );
}
