import type {
  AcademicCollegeRecord,
  DynamicCollegeRecord,
  FacultySummary,
  StudentSummary,
} from "@ddr/contracts";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { FadeInView } from "@/components/fade-in-view";
import { SafeImage } from "@/components/safe-image";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";
import { extractSuperAdminError, useSuperAdminApi } from "@/hooks/use-super-admin-api";
import { mobileConfig } from "@/lib/config";
import {
  SUPER_ADMIN_COLLEGES,
  filterApprovedColleges,
  formatCount,
  resolvePublicDisplayImageUrl,
} from "@/lib/super-admin-portal";

export default function SuperAdminCollegesScreen() {
  const { theme, soft, font } = useAppTheme();
  const { runSuperAdminRequest, reverifyNow } = useSuperAdminApi();

  const seqRef = useRef(0);
  const mountedRef = useRef(false);

  const [dynamicColleges, setDynamicColleges] = useState<DynamicCollegeRecord[]>([]);
  const [academicColleges, setAcademicColleges] = useState<AcademicCollegeRecord[]>([]);
  const [studentSummary, setStudentSummary] = useState<StudentSummary | null>(null);
  const [facultySummary, setFacultySummary] = useState<FacultySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);

  const loadColleges = useCallback(
    async (isPull = false) => {
      const seq = ++seqRef.current;
      if (isPull) setRefreshing(true);
      else setLoading(true);
      const nextWarnings: string[] = [];
      let sawAuthFailure = false;

      try {
        const [dynRes, acadRes, stuRes, facRes] = await Promise.allSettled([
          runSuperAdminRequest((c) => c.listDynamicColleges(false)),
          runSuperAdminRequest((c) => c.adminAcademicColleges()),
          runSuperAdminRequest((c) => c.adminStudentSummary()),
          runSuperAdminRequest((c) => c.adminFacultySummary()),
        ]);
        if (seq !== seqRef.current) return;

        const trackErr = (label: string, reason: unknown) => {
          const info = extractSuperAdminError(reason, `Unable to load ${label}.`);
          if (info.isAuthError || info.isForbidden) sawAuthFailure = true;
          nextWarnings.push(`${label}: ${info.message}`);
        };

        if (dynRes.status === "fulfilled") {
          setDynamicColleges(filterApprovedColleges(dynRes.value.data));
        } else {
          setDynamicColleges([]);
          trackErr("College details", dynRes.reason);
        }

        if (acadRes.status === "fulfilled") {
          setAcademicColleges(filterApprovedColleges(acadRes.value.data));
        } else {
          setAcademicColleges([]);
          trackErr("Academic colleges", acadRes.reason);
        }

        if (stuRes.status === "fulfilled") {
          setStudentSummary(stuRes.value.data);
        } else {
          setStudentSummary(null);
          trackErr("Student counts", stuRes.reason);
        }

        if (facRes.status === "fulfilled") {
          setFacultySummary(facRes.value.data);
        } else {
          setFacultySummary(null);
          trackErr("Faculty counts", facRes.reason);
        }

        setWarnings(nextWarnings);
        if (sawAuthFailure) void reverifyNow();
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [reverifyNow, runSuperAdminRequest],
  );

  useEffect(() => {
    void loadColleges(false);
  }, [loadColleges]);

  useFocusEffect(
    useCallback(() => {
      if (!mountedRef.current) {
        mountedRef.current = true;
        return;
      }
      void loadColleges(true);
    }, [loadColleges]),
  );

  return (
    <ScreenContainer
      hasFloatingTabBar
      refreshing={refreshing}
      onRefresh={() => void loadColleges(true)}
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Three Colleges"
          subtitle="Read-only oversight of DDR constituent colleges."
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 14 }}>
        <StatusBanner
          tone="info"
          icon="info-outline"
          text="DDR Group operates exactly 3 colleges. DDR Hospital belongs to DDR Institute of Physiotherapy and is never a separate college. Editing & media uploads are scheduled for Phase 4."
        />

        {warnings.length > 0 ? (
          <View style={{ gap: 8 }}>
            <StatusBanner
              tone="warning"
              icon="sync-problem"
              text={`Some college fields could not be loaded (${warnings.length}). Unavailable counts show "—".`}
            />
            <AppButton
              label="Retry"
              variant="secondary"
              icon="refresh"
              onPress={() => void loadColleges(true)}
            />
          </View>
        ) : null}

        {loading && dynamicColleges.length === 0 && academicColleges.length === 0 ? (
          <LoadingSkeleton count={3} />
        ) : (
          SUPER_ADMIN_COLLEGES.map((meta) => {
            const dyn = dynamicColleges.find((c) => c.slug === meta.slug) ?? null;
            const acad = academicColleges.find((c) => c.slug === meta.slug) ?? null;
            const stu = studentSummary?.byCollege.find((c) => c.collegeSlug === meta.slug) ?? null;
            const fac = facultySummary?.byCollege.find((c) => c.collegeSlug === meta.slug) ?? null;

            const displayName = dyn?.name ?? acad?.name ?? meta.fullName;
            const coverUri = resolvePublicDisplayImageUrl(
              dyn?.coverImageUrl ?? dyn?.logoUrl,
              mobileConfig.apiBaseUrl,
            );
            const description = dyn?.shortDescription ?? dyn?.overview ?? acad?.overview ?? null;
            const coursesCount = dyn?.coursesCount ?? acad?.coursesCount ?? null;
            const departmentsCount = dyn?.departmentsCount ?? acad?.departmentsCount ?? null;
            const isPublished = dyn?.isPublished ?? acad?.isPublished ?? null;

            return (
              <AppCard
                key={meta.slug}
                tone="pure"
                accentColor={meta.accentHex}
                onPress={() => router.push(`/super-admin/college/${meta.slug}` as never)}
                accessibilityLabel={`View ${displayName}`}
                style={{ padding: 16, gap: 12 }}
              >
                {coverUri ? (
                  <SafeImage uri={coverUri} alt={`${displayName} cover image`} height={132} />
                ) : (
                  <View
                    style={{
                      height: 84,
                      borderRadius: 14,
                      backgroundColor: soft.surfaceInset,
                      alignItems: "center",
                      justifyContent: "center",
                      borderWidth: 1,
                      borderColor: soft.borderSubtle,
                      paddingHorizontal: 12,
                    }}
                  >
                    <Text
                      style={{
                        color: theme.colors.onSurfaceVariant,
                        fontSize: 12,
                        textAlign: "center",
                        ...font("bodyMedium"),
                      }}
                    >
                      No public cover image published
                    </Text>
                  </View>
                )}

                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <CollegeBadge slug={meta.slug} />
                  <StatusPill
                    label={
                      dyn?.status
                        ? dyn.status
                        : isPublished === null
                          ? "Status unavailable"
                          : isPublished
                            ? "Published"
                            : "Unpublished"
                    }
                    tone={isPublished ? "success" : "neutral"}
                    compact
                  />
                </View>

                <View style={{ gap: 4 }}>
                  <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
                    {displayName}
                  </Text>
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyMedium") }}>
                    Slug: {meta.slug}
                    {dyn?.code || acad?.code ? ` · Code: ${dyn?.code ?? acad?.code}` : ""}
                  </Text>
                  {description ? (
                    <Text
                      numberOfLines={3}
                      style={{
                        color: theme.colors.onSurfaceVariant,
                        fontSize: 12.5,
                        lineHeight: 18,
                        marginTop: 2,
                        ...font("bodyRegular"),
                      }}
                    >
                      {description}
                    </Text>
                  ) : null}
                  {meta.note ? (
                    <Text
                      style={{
                        color: meta.accentHex,
                        fontSize: 11.5,
                        marginTop: 2,
                        ...font("bodySemiBold"),
                      }}
                    >
                      {dyn?.associatedHospitalName
                        ? `Clinical attachment: ${dyn.associatedHospitalName} (part of Physiotherapy)`
                        : meta.note}
                    </Text>
                  ) : null}
                </View>

                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: 8,
                    paddingTop: 8,
                    borderTopWidth: 1,
                    borderTopColor: soft.borderSubtle,
                  }}
                >
                  <View style={{ flex: 1, minWidth: 72 }}>
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyRegular") }}>
                      Courses
                    </Text>
                    <Text style={{ color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
                      {formatCount(coursesCount)}
                    </Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 72 }}>
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyRegular") }}>
                      Depts
                    </Text>
                    <Text style={{ color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
                      {formatCount(departmentsCount)}
                    </Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 72 }}>
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyRegular") }}>
                      Students
                    </Text>
                    <Text style={{ color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
                      {stu ? formatCount(stu.total) : "—"}
                    </Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 72 }}>
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyRegular") }}>
                      Faculty
                    </Text>
                    <Text style={{ color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
                      {fac ? formatCount(fac.total) : "—"}
                    </Text>
                  </View>
                </View>
              </AppCard>
            );
          })
        )}
      </FadeInView>
    </ScreenContainer>
  );
}
