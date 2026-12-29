import {
  ATTENDANCE_MODE_LABELS,
  TIMEZONE_DEFAULT,
  UpdateCollegeAttendanceRulesSchema,
  type AttendanceMode,
  type AttendancePolicyRecord,
  type AttendanceRuleHistoryItem,
  type CollegeAttendanceRule,
  type CollegeSlug,
} from "@ddr/contracts";
import { router, usePreventRemove } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, Platform, Pressable, Text, TextInput, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { FadeInView } from "@/components/fade-in-view";
import { confirmPrincipalAction } from "@/components/principal/confirm-dialog";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";
import { extractPrincipalError, usePrincipalApi } from "@/hooks/use-principal-api";
import {
  describeAttendanceRule,
  formatRuleChangeSummary,
  isValidHHMM,
  PRINCIPAL_COLLEGES,
} from "@/lib/principal-portal";
import { formatDisplayDateTime } from "@/lib/student-portal";

const MODES: AttendanceMode[] = ["flexible", "fixed_deadlines", "custom_deadlines"];

export default function PrincipalAttendanceRulesScreen() {
  const { theme, soft, font } = useAppTheme();
  const { runPrincipalRequest } = usePrincipalApi();
  const savingRef = useRef(false);
  const seqRef = useRef(0);

  const [rules, setRules] = useState<CollegeAttendanceRule[]>([]);
  const [history, setHistory] = useState<AttendanceRuleHistoryItem[]>([]);
  const [policies, setPolicies] = useState<AttendancePolicyRecord[]>([]);
  const hydratedRef = useRef(false);

  // Form state
  const [selectedColleges, setSelectedColleges] = useState<CollegeSlug[]>(["nursing"]);
  const [mode, setMode] = useState<AttendanceMode>("fixed_deadlines");
  const [morningTime, setMorningTime] = useState("12:00");
  const [afternoonTime, setAfternoonTime] = useState("16:00");
  const [reason, setReason] = useState("");
  const [isDirty, setIsDirty] = useState(false);
  const [allowLeave, setAllowLeave] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadRules = useCallback(
    async (isPull = false) => {
      const seq = ++seqRef.current;
      if (isPull) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const [rulesRes, histRes, polRes] = await Promise.allSettled([
          runPrincipalRequest((c) => c.getAttendanceRules()),
          runPrincipalRequest((c) => c.getAttendanceRuleHistory({ limit: 15 })),
          runPrincipalRequest((c) => c.adminListAttendancePolicies({ limit: 20 })),
        ]);
        if (seq !== seqRef.current) return;
        if (rulesRes.status === "fulfilled") {
          setRules(rulesRes.value.data);
          if (!hydratedRef.current && rulesRes.value.data.length > 0) {
            const seed =
              rulesRes.value.data.find((r) => r.collegeSlug === "nursing") ??
              rulesRes.value.data[0]!;
            setMode(seed.mode);
            setMorningTime(
              seed.mode === "fixed_deadlines" ? "12:00" : seed.morningDeadlineTime,
            );
            setAfternoonTime(
              seed.mode === "fixed_deadlines" ? "16:00" : seed.afternoonDeadlineTime,
            );
            hydratedRef.current = true;
          }
        } else {
          setError(extractPrincipalError(rulesRes.reason, "Unable to load attendance rules.").message);
        }
        if (histRes.status === "fulfilled") setHistory(histRes.value.data);
        if (polRes.status === "fulfilled") setPolicies(polRes.value.data.items);
      } catch (err) {
        if (seq !== seqRef.current) return;
        setError(extractPrincipalError(err, "Unable to load attendance rules.").message);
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
    void loadRules(false);
  }, [loadRules]);

  const shouldGuardLeave = !allowLeave && (isDirty || saving);
  const disablePrevention = usePreventRemove(shouldGuardLeave, ({ repeat }) => {
    if (savingRef.current || saving) {
      setNotice("Please wait for the rule update to finish.");
      return;
    }
    confirmPrincipalAction(
      "Unsaved Rule Changes",
      "Discard your unsaved attendance rule changes and leave?",
      "Discard",
      () => {
        setAllowLeave(true);
        repeat();
      },
      true,
    );
  });

  const handleBack = useCallback(() => {
    const go = () => {
      disablePrevention();
      if (router.canGoBack()) router.back();
      else router.replace("/principal/more" as never);
    };
    if (savingRef.current || saving) {
      setNotice("Please wait for the rule update to finish.");
      return;
    }
    if (isDirty) {
      confirmPrincipalAction(
        "Unsaved Rule Changes",
        "Discard your unsaved attendance rule changes and leave?",
        "Discard",
        () => {
          setAllowLeave(true);
          go();
        },
        true,
      );
      return;
    }
    setAllowLeave(true);
    go();
  }, [disablePrevention, isDirty, saving]);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!shouldGuardLeave) return false;
      handleBack();
      return true;
    });
    return () => sub.remove();
  }, [shouldGuardLeave, handleBack]);

  const toggleCollege = (slug: CollegeSlug) => {
    setIsDirty(true);
    setNotice(null);
    setSelectedColleges((prev) =>
      prev.includes(slug)
        ? prev.length > 1
          ? prev.filter((s) => s !== slug)
          : prev
        : [...prev, slug],
    );
  };

  const performSave = async () => {
    if (savingRef.current) return;
    const payload = {
      collegeSlugs: selectedColleges,
      mode,
      timezone: TIMEZONE_DEFAULT,
      morningDeadlineTime: mode === "custom_deadlines" ? morningTime.trim() : undefined,
      afternoonDeadlineTime: mode === "custom_deadlines" ? afternoonTime.trim() : undefined,
      reason: reason.trim() || undefined,
    };

    const parsed = UpdateCollegeAttendanceRulesSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the attendance rule configuration.");
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await runPrincipalRequest((c) => c.updateAttendanceRules(parsed.data));
      setIsDirty(false);
      setReason("");
      setNotice(
        `Rules saved for ${res.data.rules.length} college(s). ${res.data.notifiedAttendants} active attendant(s) notified.`,
      );
      await loadRules(true);
    } catch (err) {
      const info = extractPrincipalError(err, "Unable to save attendance rules.");
      setError(
        info.isOffline || info.isConflict
          ? `${info.message} Refresh rules to verify whether the update already applied.`
          : info.message,
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const requestSave = () => {
    setError(null);
    if (mode === "custom_deadlines") {
      if (!isValidHHMM(morningTime) || !isValidHHMM(afternoonTime)) {
        setError("Enter both Morning and Afternoon deadlines in 24-hour HH:mm format (e.g. 10:30).");
        return;
      }
      if (morningTime.trim() >= afternoonTime.trim()) {
        setError("Afternoon deadline must be later than Morning deadline.");
        return;
      }
    }
    const summary = formatRuleChangeSummary({
      collegeSlugs: selectedColleges,
      mode,
      morningDeadlineTime: morningTime.trim(),
      afternoonDeadlineTime: afternoonTime.trim(),
      timezone: TIMEZONE_DEFAULT,
    });
    confirmPrincipalAction("Confirm Rule Update", summary, "Save Rules", () => void performSave());
  };

  return (
    <ScreenContainer
      refreshing={refreshing}
      onRefresh={() => void loadRules(true)}
      keyboardShouldPersistTaps="handled"
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Attendance Rules"
          subtitle="Configure modes per college (backend-enforced)."
          showBack
          onBack={handleBack}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        {error ? <StatusBanner tone="error" text={error} /> : null}
        {notice ? <StatusBanner tone="success" text={notice} /> : null}

        {loading && rules.length === 0 ? (
          <LoadingSkeleton count={3} />
        ) : (
          <>
            {/* Current Active Rules */}
            <View style={{ gap: 10 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
                Active Rules by College
              </Text>
              {rules.map((rule) => (
                <AppCard
                  key={rule.collegeSlug}
                  tone="pure"
                  accentColor={theme.college[rule.collegeSlug].primary}
                  style={{ padding: 14, gap: 6 }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                    <Text style={{ flex: 1, color: theme.colors.onSurface, fontSize: 14.5, ...font("bodyBold") }}>
                      {rule.collegeName}
                    </Text>
                    <CollegeBadge slug={rule.collegeSlug} />
                  </View>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                    <StatusPill label={ATTENDANCE_MODE_LABELS[rule.mode]} tone="info" compact />
                    {!rule.hasActiveRule ? (
                      <StatusPill label="Default (Not Yet Saved)" tone="warning" compact />
                    ) : null}
                  </View>
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, lineHeight: 17, ...font("bodyRegular") }}>
                    {describeAttendanceRule(rule)}
                  </Text>
                </AppCard>
              ))}
            </View>

            {/* Configure Form */}
            <AppCard tone="pure" style={{ padding: 16, gap: 12 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 15.5, ...font("displayBold") }}>
                Update Rule Configuration
              </Text>
              <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyMedium") }}>
                Select 1, 2, or 3 colleges (unselected colleges remain untouched):
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {PRINCIPAL_COLLEGES.map((col) => {
                  const active = selectedColleges.includes(col.slug);
                  return (
                    <Pressable
                      key={col.slug}
                      onPress={() => toggleCollege(col.slug)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: active }}
                      style={{
                        minHeight: 42,
                        paddingHorizontal: 14,
                        borderRadius: 12,
                        justifyContent: "center",
                        backgroundColor: active ? col.accentHex : soft.surfaceInset,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12.5,
                          color: active ? "#FFFFFF" : theme.colors.onSurface,
                          ...font(active ? "bodyBold" : "bodyMedium"),
                        }}
                      >
                        {col.shortLabel}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyMedium") }}>
                Submission Mode:
              </Text>
              <View style={{ gap: 8 }}>
                {MODES.map((m) => {
                  const active = mode === m;
                  return (
                    <Pressable
                      key={m}
                      onPress={() => {
                        setMode(m);
                        setIsDirty(true);
                        setNotice(null);
                      }}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: active }}
                      style={{
                        padding: 12,
                        borderRadius: 12,
                        backgroundColor: active ? theme.accent.container : soft.surfaceInset,
                        borderWidth: active ? 1.5 : 0,
                        borderColor: theme.colors.primary,
                        gap: 2,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 13.5,
                          color: active ? theme.accent.onContainer : theme.colors.onSurface,
                          ...font("bodyBold"),
                        }}
                      >
                        {ATTENDANCE_MODE_LABELS[m]}
                      </Text>
                      <Text style={{ fontSize: 11.5, color: theme.colors.onSurfaceVariant, ...font("bodyRegular") }}>
                        {m === "flexible"
                          ? "Submitting immediately locks the session. Edits require Principal approval."
                          : m === "fixed_deadlines"
                            ? `Fixed backend deadlines: Morning 12:00 · Afternoon 16:00 (${TIMEZONE_DEFAULT}).`
                            : `Set custom Morning & Afternoon HH:mm cutoffs (${TIMEZONE_DEFAULT}).`}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {mode === "custom_deadlines" ? (
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyBold") }}>
                      Morning (HH:mm)
                    </Text>
                    <TextInput
                      value={morningTime}
                      onChangeText={(v) => {
                        setMorningTime(v);
                        setIsDirty(true);
                      }}
                      placeholder="12:00"
                      placeholderTextColor={theme.colors.onSurfaceVariant}
                      keyboardType="numbers-and-punctuation"
                      style={{
                        minHeight: 46,
                        borderRadius: 12,
                        paddingHorizontal: 12,
                        backgroundColor: soft.surfaceInset,
                        color: theme.colors.onSurface,
                        fontSize: 14,
                        fontVariant: ["tabular-nums"],
                        ...font("bodyBold"),
                      }}
                    />
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyBold") }}>
                      Afternoon (HH:mm)
                    </Text>
                    <TextInput
                      value={afternoonTime}
                      onChangeText={(v) => {
                        setAfternoonTime(v);
                        setIsDirty(true);
                      }}
                      placeholder="16:00"
                      placeholderTextColor={theme.colors.onSurfaceVariant}
                      keyboardType="numbers-and-punctuation"
                      style={{
                        minHeight: 46,
                        borderRadius: 12,
                        paddingHorizontal: 12,
                        backgroundColor: soft.surfaceInset,
                        color: theme.colors.onSurface,
                        fontSize: 14,
                        fontVariant: ["tabular-nums"],
                        ...font("bodyBold"),
                      }}
                    />
                  </View>
                </View>
              ) : null}

              <View style={{ gap: 4 }}>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyBold") }}>
                  Reason / Note (Optional)
                </Text>
                <TextInput
                  value={reason}
                  onChangeText={(v) => {
                    setReason(v);
                    setIsDirty(true);
                  }}
                  placeholder="Optional audit note sent to selected college attendants…"
                  placeholderTextColor={theme.colors.onSurfaceVariant}
                  multiline
                  style={{
                    minHeight: 68,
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
              </View>

              <AppButton
                label={saving ? "Saving Rules…" : "Save Attendance Rules"}
                icon="save"
                loading={saving}
                disabled={saving || rules.length === 0}
                onPress={requestSave}
              />
            </AppCard>

            {/* Read-only Threshold Policies */}
            {policies.length > 0 ? (
              <View style={{ gap: 10 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 15.5, ...font("displayBold") }}>
                  Academic Attendance Policies (Read-Only)
                </Text>
                {policies.map((pol) => (
                  <AppCard key={pol.id} tone="pure" style={{ padding: 14, gap: 4 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <Text style={{ flex: 1, color: theme.colors.onSurface, fontSize: 13.5, ...font("bodyBold") }}>
                        {pol.collegeName} · {pol.academicYearLabel}
                      </Text>
                      <StatusPill label={pol.isActive ? "Active" : "Inactive"} tone={pol.isActive ? "success" : "neutral"} compact />
                    </View>
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                      Min: {pol.minimumAttendancePct}% · Late weight: {pol.lateAttendanceWeight} · Excused counts present: {pol.excusedCountsAsPresent ? "Yes" : "No"}
                    </Text>
                  </AppCard>
                ))}
              </View>
            ) : null}

            {/* Recent Rule Change History */}
            {history.length > 0 ? (
              <View style={{ gap: 10 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 15.5, ...font("displayBold") }}>
                  Recent Rule History
                </Text>
                <AppCard tone="pure" style={{ padding: 14, gap: 10 }}>
                  {history.slice(0, 10).map((item, idx) => (
                    <View
                      key={item.id}
                      style={{
                        gap: 2,
                        paddingBottom: idx < Math.min(history.length, 10) - 1 ? 10 : 0,
                        borderBottomWidth: idx < Math.min(history.length, 10) - 1 ? 1 : 0,
                        borderBottomColor: soft.borderSubtle,
                      }}
                    >
                      <Text style={{ color: theme.colors.onSurface, fontSize: 13, ...font("bodyBold") }}>
                        {item.collegeName}: {ATTENDANCE_MODE_LABELS[item.newMode]}
                      </Text>
                      <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                        Morning {item.newMorningTime} · Afternoon {item.newAfternoonTime} ({item.timezone}) · {formatDisplayDateTime(item.createdAtIso)}
                      </Text>
                      {item.reason ? (
                        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyMedium") }}>
                          Note: {item.reason}
                        </Text>
                      ) : null}
                    </View>
                  ))}
                </AppCard>
              </View>
            ) : null}
          </>
        )}
      </FadeInView>
    </ScreenContainer>
  );
}
