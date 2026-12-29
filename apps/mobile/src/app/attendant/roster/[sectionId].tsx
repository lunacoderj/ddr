import {
  ATTENDANCE_MODE_LABELS,
  ATTENDANCE_SESSION_SLOT_LABELS,
  ApplyCorrectionEditSchema,
  SaveAttendanceSessionSchema,
  type AttendanceSessionSlot,
  type AttendanceStatus,
  type CollegeAttendanceRule,
} from "@ddr/contracts";
import { router, useLocalSearchParams, usePreventRemove } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  BackHandler,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { EmptyState } from "@/components/empty-state";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";
import { extractAttendantError, useAttendantApi } from "@/hooks/use-attendant-api";
import {
  ATTENDANCE_STATUS_OPTIONS,
  buildInitialMarks,
  computeRosterMarksCounts,
  filterRosterStudents,
  getCurrentIstDate,
  getEffectiveSlotDeadlineTime,
  getSessionActionPermissions,
  getSessionStatusMeta,
  hasUnsavedMarkChanges,
  isValidIsoDate,
  markUnmarkedAsPresent,
  type AttendantRosterData,
  type AttendantRosterStudent,
} from "@/lib/attendant-portal";
import { formatDisplayDate, formatDisplayDateTime } from "@/lib/student-portal";

function confirmDialog(
  title: string,
  message: string,
  confirmLabel: string,
  onConfirm: () => void,
) {
  if (Platform.OS === "web") {
    // React Native Web Alert buttons are no-ops; use browser confirm safely without DOM lib typing.
    const maybeConfirm = (globalThis as { confirm?: (msg?: string) => boolean }).confirm;
    const ok = typeof maybeConfirm === "function" ? maybeConfirm(`${title}\n\n${message}`) : true;
    if (ok) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: confirmLabel, onPress: onConfirm },
  ]);
}

export default function AttendantRosterScreen() {
  const params = useLocalSearchParams<{
    sectionId: string;
    date?: string;
    slot?: string;
  }>();
  const sectionId = params.sectionId ?? "";
  const sessionDate = isValidIsoDate(params.date) ? params.date : getCurrentIstDate();
  const sessionSlot: AttendanceSessionSlot =
    params.slot === "afternoon" ? "afternoon" : "morning";

  const { theme, soft, font } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { runAttendantRequest } = useAttendantApi();
  const savingRef = useRef(false);
  const loadSeqRef = useRef(0);
  const [allowLeave, setAllowLeave] = useState(false);

  const [rosterData, setRosterData] = useState<AttendantRosterData | null>(null);
  const [rule, setRule] = useState<CollegeAttendanceRule | null>(null);
  const [initialMarks, setInitialMarks] = useState<Record<string, AttendanceStatus | null>>({});
  const [marks, setMarks] = useState<Record<string, AttendanceStatus | null>>({});
  const [search, setSearch] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");
  const [lastSavedIso, setLastSavedIso] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadRoster = useCallback(
    async (isPull = false) => {
      if (!sectionId) return;
      const seq = ++loadSeqRef.current;
      if (isPull) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const [rosterRes, dashRes] = await Promise.all([
          runAttendantRequest((c) =>
            c.getAttendantSectionRoster(sectionId, { date: sessionDate, slot: sessionSlot }),
          ),
          runAttendantRequest((c) => c.getAttendantDashboard(sessionDate)),
        ]);
        if (seq !== loadSeqRef.current) return;
        setRosterData(rosterRes.data);
        setRule(dashRes.data.rule);
        const init = buildInitialMarks(rosterRes.data.students);
        setInitialMarks(init);
        setMarks(init);
      } catch (err) {
        if (seq !== loadSeqRef.current) return;
        setError(extractAttendantError(err, "Unable to load section roster.").message);
      } finally {
        if (seq === loadSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [sectionId, sessionDate, sessionSlot, runAttendantRequest],
  );

  useEffect(() => {
    void loadRoster(false);
  }, [loadRoster]);

  const students = rosterData?.students ?? [];
  const existingSession = rosterData?.existingSession ?? null;
  const perms = getSessionActionPermissions(existingSession, rule?.mode);
  const statusMeta = getSessionStatusMeta(existingSession?.sessionStatus ?? null);

  const counts = useMemo(
    () => computeRosterMarksCounts(students, marks),
    [students, marks],
  );
  const filteredStudents = useMemo(
    () => filterRosterStudents(students, search),
    [students, search],
  );
  const hasUnsaved = useMemo(
    () => hasUnsavedMarkChanges(students, initialMarks, marks),
    [students, initialMarks, marks],
  );

  const shouldGuardLeave = !allowLeave && ((hasUnsaved && perms.canEditRoster) || busy);

  const disablePrevention = usePreventRemove(shouldGuardLeave, ({ repeat }) => {
    if (savingRef.current || busy) {
      setNotice("Please wait for the active server request to finish before leaving.");
      return;
    }
    if (hasUnsaved && perms.canEditRoster) {
      confirmDialog(
        "Unsaved Changes",
        "You have unsaved attendance changes. Discard them and leave?",
        "Discard",
        () => {
          setAllowLeave(true);
          repeat();
        },
      );
      return;
    }
    setAllowLeave(true);
    repeat();
  });

  const handleBack = useCallback(() => {
    const go = () => {
      disablePrevention();
      if (router.canGoBack()) router.back();
      else router.replace("/attendant/attendance" as never);
    };
    if (savingRef.current || busy) {
      setNotice("Please wait for the active server request to finish before leaving.");
      return;
    }
    if (hasUnsaved && perms.canEditRoster) {
      confirmDialog(
        "Unsaved Changes",
        "You have unsaved attendance changes. Discard them and leave?",
        "Discard",
        () => {
          setAllowLeave(true);
          go();
        },
      );
      return;
    }
    setAllowLeave(true);
    go();
  }, [busy, disablePrevention, hasUnsaved, perms.canEditRoster]);

  // Protect Android hardware Back button explicitly (avoids native pop race with unsaved marks).
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!shouldGuardLeave) return false;
      handleBack();
      return true;
    });
    return () => sub.remove();
  }, [shouldGuardLeave, handleBack]);

  const setStudentMark = useCallback((studentId: string, status: AttendanceStatus) => {
    setNotice(null);
    setMarks((prev) => ({ ...prev, [studentId]: status }));
  }, []);

  const handleMarkRemainingPresent = () => {
    if (!perms.canEditRoster || counts.unmarked === 0) return;
    setMarks((prev) => markUnmarkedAsPresent(students, prev));
    setNotice(
      `Marked ${counts.unmarked} previously unmarked student(s) as Present. Review and save/submit to persist.`,
    );
  };

  const performSaveDraft = async () => {
    if (!rosterData || savingRef.current || !perms.canSaveDraft) return;
    const records = students
      .filter((st) => marks[st.studentId] !== null && marks[st.studentId] !== undefined)
      .map((st) => ({
        studentId: st.studentId,
        status: marks[st.studentId]!,
      }));

    if (records.length === 0) {
      setError("Mark at least one student before saving a draft.");
      return;
    }

    const parsed = SaveAttendanceSessionSchema.safeParse({
      sectionId: rosterData.section.sectionId,
      courseId: rosterData.section.courseId,
      classId: rosterData.section.classId,
      sessionDate,
      sessionSlot,
      action: "draft",
      records,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid draft payload.");
      return;
    }

    savingRef.current = true;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await runAttendantRequest((c) => c.saveAttendanceSession(parsed.data));
      setLastSavedIso(new Date().toISOString());
      setRosterData((prev) =>
        prev ? { ...prev, existingSession: res.data.session } : prev,
      );
      const nextInitial = { ...marks };
      setInitialMarks(nextInitial);
      setNotice(
        `Draft saved (${records.length} record${records.length === 1 ? "" : "s"}). No absence notifications sent.`,
      );
    } catch (err) {
      const info = extractAttendantError(err, "Unable to save draft.");
      setError(
        info.isConflict || info.isOffline
          ? `${info.message} Pull down to refresh and verify whether the server already saved this draft before retrying.`
          : info.message,
      );
    } finally {
      savingRef.current = false;
      setBusy(false);
    }
  };

  const performSubmit = async () => {
    if (!rosterData || !rule || savingRef.current || !perms.canSubmit) return;
    const records = students.map((st) => ({
      studentId: st.studentId,
      status: marks[st.studentId]!,
    }));

    const parsed = SaveAttendanceSessionSchema.safeParse({
      sectionId: rosterData.section.sectionId,
      courseId: rosterData.section.courseId,
      classId: rosterData.section.classId,
      sessionDate,
      sessionSlot,
      action: "submit",
      records,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid attendance submission.");
      return;
    }

    savingRef.current = true;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await runAttendantRequest((c) => c.saveAttendanceSession(parsed.data));
      setLastSavedIso(new Date().toISOString());
      setRosterData((prev) =>
        prev ? { ...prev, existingSession: res.data.session } : prev,
      );
      setInitialMarks({ ...marks });
      setNotice(
        `Attendance submitted (${getSessionStatusMeta(res.data.session.sessionStatus).label}). ${res.data.notificationsCreated} absence notification(s) sent.`,
      );
    } catch (err) {
      const info = extractAttendantError(err, "Unable to submit attendance.");
      setError(
        info.isConflict || info.isOffline
          ? `${info.message} Pull down to refresh and check whether the server already recorded this submission before retrying.`
          : info.message,
      );
    } finally {
      savingRef.current = false;
      setBusy(false);
    }
  };

  const requestSubmitConfirmation = () => {
    if (!rosterData || busy) return;
    if (!rule) {
      setError("Attendance policy rule could not be verified. Refresh before submitting.");
      return;
    }
    if (students.length === 0) {
      setError("No enrolled students found in this section.");
      return;
    }
    if (counts.unmarked > 0) {
      setError(
        `${counts.unmarked} student(s) are still unmarked. Mark every student explicitly before submitting (missing records are never auto-marked absent).`,
      );
      return;
    }
    const deadlineTime = getEffectiveSlotDeadlineTime(rule, sessionSlot);
    const lockWarning = perms.submitWillLockImmediately
      ? "\n\nThis will IMMEDIATELY LOCK the session. Future edits will require Principal approval."
      : rule.mode === "fixed_deadlines"
        ? `\n\nThis submits attendance without locking immediately. You may edit it until the fixed deadline (${deadlineTime} ${rule.timezone}).`
        : `\n\nThis submits attendance without locking immediately. You may edit it until the custom deadline (${deadlineTime} ${rule.timezone}).`;

    confirmDialog(
      perms.submitLabel,
      `Present: ${counts.present} · Absent: ${counts.absent} · Late: ${counts.late} · Excused: ${counts.excused}\nAbsent notifications will be dispatched for ${counts.absent} student(s).${lockWarning}`,
      perms.submitLabel,
      () => void performSubmit(),
    );
  };

  const performApplyCorrection = async () => {
    if (!existingSession?.activeCorrectionRequestId || savingRef.current) return;
    if (counts.unmarked > 0) {
      setError(`${counts.unmarked} student(s) are still unmarked.`);
      return;
    }

    const records = students.map((st) => ({
      studentId: st.studentId,
      status: marks[st.studentId]!,
    }));

    const parsed = ApplyCorrectionEditSchema.safeParse({
      records,
      reason: correctionReason.trim(),
      relockAfterSave: true,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Provide a correction reason (min 5 chars).");
      return;
    }

    savingRef.current = true;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await runAttendantRequest((c) =>
        c.applyAttendanceCorrection(existingSession.activeCorrectionRequestId!, parsed.data),
      );
      setRosterData((prev) =>
        prev ? { ...prev, existingSession: res.data.session } : prev,
      );
      setInitialMarks({ ...marks });
      setCorrectionReason("");
      setLastSavedIso(new Date().toISOString());
      setNotice(
        `Correction applied (${res.data.correctionsRecorded} record(s) changed, ${res.data.notificationsCreated} notification(s) sent). Session is now relocked.`,
      );
    } catch (err) {
      const info = extractAttendantError(err, "Unable to apply approved correction.");
      setError(
        info.isConflict || info.isOffline
          ? `${info.message} Pull down to refresh and verify whether this single-use correction already completed and relocked the session.`
          : info.message,
      );
    } finally {
      savingRef.current = false;
      setBusy(false);
    }
  };

  const requestCorrectionApplyConfirmation = () => {
    confirmDialog(
      "Save Correction & Relock",
      "Saving this Principal-approved correction will record an immutable audit trail and IMMEDIATELY RELOCK this session (single-use unlock).",
      "Save & Relock",
      () => void performApplyCorrection(),
    );
  };

  const renderStudentRow = useCallback(
    ({ item }: { item: AttendantRosterStudent }) => {
      const selected = marks[item.studentId] ?? null;
      return (
        <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
          <AppCard tone="pure" style={{ padding: 13, gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text
                  numberOfLines={1}
                  style={{ color: theme.colors.onSurface, fontSize: 14.5, ...font("bodyBold") }}
                >
                  {item.fullName}
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                  {item.admissionNumber}
                  {item.rollNumber ? ` · Roll ${item.rollNumber}` : ""}
                </Text>
              </View>
              {!selected ? (
                <StatusPill label="Unmarked" tone="warning" compact />
              ) : (
                <StatusPill
                  label={ATTENDANCE_STATUS_OPTIONS.find((o) => o.value === selected)?.label ?? selected}
                  tone={ATTENDANCE_STATUS_OPTIONS.find((o) => o.value === selected)?.tone ?? "neutral"}
                  compact
                />
              )}
            </View>

            <View style={{ flexDirection: "row", gap: 6 }}>
              {ATTENDANCE_STATUS_OPTIONS.map((opt) => {
                const isActive = selected === opt.value;
                const activeBg =
                  opt.value === "absent"
                    ? theme.colors.errorContainer
                    : opt.value === "present"
                      ? theme.semantic.success.container
                      : opt.value === "late"
                        ? theme.semantic.goldCrest.container
                        : theme.college.physiotherapy.container;
                const activeFg =
                  opt.value === "absent"
                    ? theme.colors.onErrorContainer
                    : opt.value === "present"
                      ? theme.semantic.success.onContainer
                      : opt.value === "late"
                        ? theme.semantic.goldCrest.onContainer
                        : theme.college.physiotherapy.onContainer;

                return (
                  <Pressable
                    key={opt.value}
                    disabled={!perms.canEditRoster || busy}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: isActive, disabled: !perms.canEditRoster || busy }}
                    accessibilityLabel={`${item.fullName}: ${opt.label}`}
                    onPress={() => setStudentMark(item.studentId, opt.value)}
                    style={{
                      flex: 1,
                      minHeight: 44,
                      borderRadius: 12,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: isActive ? activeBg : soft.surfaceInset,
                      borderWidth: isActive ? 1.5 : 0,
                      borderColor: isActive ? activeFg : "transparent",
                      opacity: !perms.canEditRoster && !isActive ? 0.45 : 1,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12.5,
                        color: isActive ? activeFg : theme.colors.onSurfaceVariant,
                        ...font(isActive ? "bodyBold" : "bodyMedium"),
                      }}
                    >
                      {opt.shortLabel} · {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </AppCard>
        </View>
      );
    },
    [marks, perms.canEditRoster, busy, setStudentMark, theme, soft, font],
  );

  const listHeader = (
    <View style={{ padding: 16, gap: 12 }}>
      {error ? <StatusBanner tone="error" text={error} /> : null}
      {notice ? <StatusBanner tone="success" text={notice} /> : null}

      <AppCard tone="pure" style={{ padding: 15, gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <StatusPill label={statusMeta.label} tone={statusMeta.tone} />
          {hasUnsaved && perms.canEditRoster ? (
            <StatusPill label="Unsaved Changes" tone="warning" compact />
          ) : null}
        </View>
        {rosterData ? (
          <Text style={{ color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
            {rosterData.section.courseTitle} — {rosterData.section.className} (Section{" "}
            {rosterData.section.sectionLabel})
          </Text>
        ) : null}
        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, lineHeight: 17, ...font("bodyRegular") }}>
          {perms.statusNote}
        </Text>
        {rule ? (
          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyMedium") }}>
            Rule: {ATTENDANCE_MODE_LABELS[rule.mode]}
          </Text>
        ) : null}
        {lastSavedIso ? (
          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyRegular") }}>
            Last server save: {formatDisplayDateTime(lastSavedIso)}
          </Text>
        ) : null}
      </AppCard>

      {/* Live Counts */}
      <AppCard tone="inset" style={{ padding: 12, gap: 8 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          <StatusPill label={`Total: ${counts.total}`} tone="neutral" compact />
          <StatusPill label={`Marked: ${counts.marked}`} tone="info" compact />
          <StatusPill label={`Unmarked: ${counts.unmarked}`} tone={counts.unmarked > 0 ? "warning" : "success"} compact />
          <StatusPill label={`P: ${counts.present}`} tone="success" compact />
          <StatusPill label={`A: ${counts.absent}`} tone="error" compact />
          <StatusPill label={`L: ${counts.late}`} tone="gold" compact />
          <StatusPill label={`E: ${counts.excused}`} tone="blue" compact />
        </View>

        {perms.canEditRoster && counts.unmarked > 0 ? (
          <AppButton
            label={`Mark ${counts.unmarked} Unmarked as Present`}
            variant="secondary"
            icon="done-all"
            disabled={busy}
            onPress={handleMarkRemainingPresent}
          />
        ) : null}
      </AppCard>

      {/* Search */}
      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder="Search by name, admission no., or roll no."
        placeholderTextColor={theme.colors.onSurfaceVariant}
        accessibilityLabel="Search roster students"
        autoCorrect={false}
        style={{
          minHeight: 46,
          borderRadius: 14,
          paddingHorizontal: 14,
          backgroundColor: soft.surfaceInset,
          color: theme.colors.onSurface,
          fontSize: 14,
          ...font("bodyRegular"),
        }}
      />

      {perms.mode === "apply_correction" ? (
        <AppCard tone="pure" accentColor={theme.semantic.goldCrest.primary} style={{ padding: 14, gap: 8 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 13.5, ...font("bodyBold") }}>
            Correction Audit Reason (Required)
          </Text>
          <TextInput
            value={correctionReason}
            onChangeText={setCorrectionReason}
            placeholder="Summarize the approved correction (min 5 chars)"
            placeholderTextColor={theme.colors.onSurfaceVariant}
            accessibilityLabel="Correction audit reason"
            multiline
            editable={!busy}
            style={{
              minHeight: 72,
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
        </AppCard>
      ) : null}
    </View>
  );

  const listFooter = (
    <View style={{ padding: 16, gap: 10, paddingBottom: Math.max(36, insets.bottom + 24) }}>
      {perms.canSaveDraft ? (
        <AppButton
          label={busy ? "Saving…" : "Save Draft"}
          variant="secondary"
          icon="save"
          loading={busy}
          disabled={busy || students.length === 0}
          onPress={() => void performSaveDraft()}
        />
      ) : null}
      {perms.canSubmit ? (
        <AppButton
          label={busy ? "Submitting…" : perms.submitLabel}
          icon={perms.submitWillLockImmediately ? "lock" : "send"}
          loading={busy}
          disabled={busy || students.length === 0}
          onPress={requestSubmitConfirmation}
        />
      ) : null}
      {perms.canApplyCorrection ? (
        <AppButton
          label={busy ? "Applying…" : "Save Correction & Relock"}
          icon="lock"
          loading={busy}
          disabled={busy || students.length === 0}
          onPress={requestCorrectionApplyConfirmation}
        />
      ) : null}
      {perms.canRequestCorrection && existingSession ? (
        <AppButton
          label="Request Principal Correction"
          variant="secondary"
          icon="lock-open"
          onPress={() =>
            router.push(
              `/attendant/correction/${encodeURIComponent(existingSession.id)}?date=${encodeURIComponent(sessionDate)}&slot=${sessionSlot}&sectionLabel=${encodeURIComponent(rosterData?.section.sectionLabel ?? "")}&courseTitle=${encodeURIComponent(rosterData?.section.courseTitle ?? "")}&className=${encodeURIComponent(rosterData?.section.className ?? "")}` as never,
            )
          }
        />
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: soft.canvas }}>
      <View style={{ zIndex: 20 }}>
        <CurvedHero
          title={`${ATTENDANCE_SESSION_SLOT_LABELS[sessionSlot]} Roster`}
          subtitle={formatDisplayDate(sessionDate)}
          showBack
          onBack={handleBack}
          trailing={<SoftThemeToggle onHero />}
        />
      </View>

      {loading && !rosterData ? (
        <View style={{ padding: 16 }}>
          <LoadingSkeleton count={4} />
        </View>
      ) : (
        <FlatList
          data={filteredStudents}
          keyExtractor={(item) => item.studentId}
          renderItem={renderStudentRow}
          ListHeaderComponent={listHeader}
          ListFooterComponent={listFooter}
          ListEmptyComponent={
            <View style={{ paddingHorizontal: 16 }}>
              <EmptyState
                icon="group"
                tone="blue"
                title={search ? "No matching students" : "No enrolled students"}
                description={
                  search
                    ? "Try clearing your search query."
                    : "No active enrolled students were found for this section."
                }
              />
            </View>
          }
          initialNumToRender={16}
          maxToRenderPerBatch={16}
          windowSize={7}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                if (hasUnsaved && perms.canEditRoster) {
                  confirmDialog(
                    "Refresh from Server?",
                    "Refreshing will replace your unsaved changes with the latest server roster.",
                    "Refresh",
                    () => void loadRoster(true),
                  );
                  return;
                }
                void loadRoster(true);
              }}
              tintColor={theme.colors.primary}
              colors={[theme.colors.primary]}
            />
          }
        />
      )}
    </View>
  );
}
