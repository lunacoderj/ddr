import type {
  AcademicCollegeRecord,
  CollegeImageRecord,
  CollegeSlug,
  DynamicCollegeRecord,
  DynamicCourseRecord,
  FacultySummary,
  StudentSummary,
} from "@ddr/contracts";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { EmptyState } from "@/components/empty-state";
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
  formatCount,
  getSuperAdminCollegeMeta,
  resolvePublicDisplayImageUrl,
} from "@/lib/super-admin-portal";

function isValidCollegeSlug(raw: string | undefined): raw is CollegeSlug {
  return Boolean(raw && SUPER_ADMIN_COLLEGES.some((c) => c.slug === raw));
}

export default function SuperAdminCollegeDetailScreen() {
  const { slug: rawSlug } = useLocalSearchParams<{ slug?: string }>();
  const { theme, soft, font } = useAppTheme();
  const { runSuperAdminRequest, reverifyNow } = useSuperAdminApi();

  const validSlug = isValidCollegeSlug(rawSlug) ? rawSlug : null;
  const meta = validSlug ? getSuperAdminCollegeMeta(validSlug) : null;

  const seqRef = useRef(0);
  const [dynCollege, setDynCollege] = useState<DynamicCollegeRecord | null>(null);
  const [acadCollege, setAcadCollege] = useState<AcademicCollegeRecord | null>(null);
  const [images, setImages] = useState<CollegeImageRecord[]>([]);
  const [courses, setCourses] = useState<DynamicCourseRecord[]>([]);
  const [stuCount, setStuCount] = useState<{ total: number; active: number } | null>(null);
  const [facCount, setFacCount] = useState<{ total: number; active: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/super-admin/colleges" as never);
  };

  const loadDetail = useCallback(
    async (isPull = false) => {
      if (!validSlug) {
        setLoading(false);
        return;
      }
      const seq = ++seqRef.current;
      if (isPull) setRefreshing(true);
      else setLoading(true);
      const nextWarnings: string[] = [];
      let sawAuthFailure = false;

      const trackErr = (label: string, reason: unknown) => {
        const info = extractSuperAdminError(reason, `Unable to load ${label}.`);
        if (info.isAuthError || info.isForbidden) sawAuthFailure = true;
        nextWarnings.push(`${label}: ${info.message}`);
      };

      try {
        const [dynRes, acadRes, stuRes, facRes] = await Promise.allSettled([
          runSuperAdminRequest((c) => c.listDynamicColleges(false)),
          runSuperAdminRequest((c) => c.adminAcademicColleges()),
          runSuperAdminRequest((c) => c.adminStudentSummary()),
          runSuperAdminRequest((c) => c.adminFacultySummary()),
        ]);
        if (seq !== seqRef.current) return;

        let matchedCollegeId: string | null = null;

        if (dynRes.status === "fulfilled") {
          const match = dynRes.value.data.find((c) => c.slug === validSlug) ?? null;
          setDynCollege(match);
          matchedCollegeId = match?.id ?? null;
        } else {
          setDynCollege(null);
          trackErr("College profile", dynRes.reason);
        }

        if (acadRes.status === "fulfilled") {
          const match = acadRes.value.data.find((c) => c.slug === validSlug) ?? null;
          setAcadCollege(match);
          if (!matchedCollegeId) matchedCollegeId = match?.id ?? null;
        } else {
          setAcadCollege(null);
          trackErr("Academic record", acadRes.reason);
        }

        if (stuRes.status === "fulfilled") {
          const s: StudentSummary = stuRes.value.data;
          const row = s.byCollege.find((c) => c.collegeSlug === validSlug);
          setStuCount(row ? { total: row.total, active: row.active } : null);
        } else {
          setStuCount(null);
          trackErr("Student counts", stuRes.reason);
        }

        if (facRes.status === "fulfilled") {
          const f: FacultySummary = facRes.value.data;
          const row = f.byCollege.find((c) => c.collegeSlug === validSlug);
          setFacCount(row ? { total: row.total, active: row.active } : null);
        } else {
          setFacCount(null);
          trackErr("Faculty counts", facRes.reason);
        }

        if (matchedCollegeId) {
          const [imgRes, courseRes] = await Promise.allSettled([
            runSuperAdminRequest((c) => c.listCollegeImages(matchedCollegeId!)),
            runSuperAdminRequest((c) => c.listDynamicCourses({ collegeId: matchedCollegeId! })),
          ]);
          if (seq !== seqRef.current) return;

          if (imgRes.status === "fulfilled") {
            setImages(imgRes.value.data);
          } else {
            setImages([]);
            trackErr("College gallery metadata", imgRes.reason);
          }

          if (courseRes.status === "fulfilled") {
            setCourses(courseRes.value.data);
          } else {
            setCourses([]);
            trackErr("Courses", courseRes.reason);
          }
        } else {
          setImages([]);
          setCourses([]);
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
    [reverifyNow, runSuperAdminRequest, validSlug],
  );

  useEffect(() => {
    void loadDetail(false);
  }, [loadDetail]);

  const infoRow = (label: string, value: string | null | undefined) => {
    if (!value) return null;
    return (
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          gap: 12,
          paddingVertical: 7,
          borderBottomWidth: 1,
          borderBottomColor: soft.borderSubtle,
        }}
      >
        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
          {label}
        </Text>
        <Text
          selectable
          style={{
            color: theme.colors.onSurface,
            fontSize: 12.5,
            textAlign: "right",
            flexShrink: 1,
            ...font("bodySemiBold"),
          }}
        >
          {value}
        </Text>
      </View>
    );
  };

  if (!validSlug || !meta) {
    return (
      <ScreenContainer
        gap={16}
        fixedHeader={
          <CurvedHero
            title="College Not Found"
            subtitle="Only the 3 approved DDR colleges are valid."
            showBack
            onBack={handleBack}
            trailing={<SoftThemeToggle onHero />}
          />
        }
      >
        <EmptyState
          icon="school"
          tone="purple"
          title="Invalid college slug"
          description="Select DDR School of Nursing, DDR Para Medical College, or DDR Institute of Physiotherapy."
        />
        <AppButton label="Back to Colleges" onPress={handleBack} />
      </ScreenContainer>
    );
  }

  const displayName = dynCollege?.name ?? acadCollege?.name ?? meta.fullName;
  const coverUri = resolvePublicDisplayImageUrl(
    dynCollege?.coverImageUrl ?? dynCollege?.logoUrl,
    mobileConfig.apiBaseUrl,
  );
  const fullAddress = [
    dynCollege?.address,
    dynCollege?.city,
    dynCollege?.district,
    dynCollege?.state,
    dynCollege?.pincode,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <ScreenContainer
      refreshing={refreshing}
      onRefresh={() => void loadDetail(true)}
      gap={16}
      fixedHeader={
        <CurvedHero
          title={meta.shortLabel}
          subtitle={displayName}
          showBack
          onBack={handleBack}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 14 }}>
        <StatusBanner
          tone="info"
          icon="visibility"
          text="Read-only college oversight. Editing profiles, managing courses, and uploading media to R2 belong to Phase 4."
        />

        {warnings.length > 0 ? (
          <StatusBanner
            tone="warning"
            icon="sync-problem"
            text={`Some sections could not be loaded (${warnings.length}): ${warnings[0]}`}
          />
        ) : null}

        {loading && !dynCollege && !acadCollege ? (
          <LoadingSkeleton count={4} />
        ) : (
          <>
            <AppCard tone="pure" accentColor={meta.accentHex} style={{ padding: 16, gap: 12 }}>
              {coverUri ? (
                <SafeImage uri={coverUri} alt={`${displayName} cover`} height={160} />
              ) : null}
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
                    dynCollege?.status ??
                    (acadCollege?.isPublished ? "Published" : "Unpublished")
                  }
                  tone={dynCollege?.isPublished || acadCollege?.isPublished ? "success" : "neutral"}
                  compact
                />
              </View>
              <Text style={{ color: theme.colors.onSurface, fontSize: 17, ...font("displayBold") }}>
                {displayName}
              </Text>
              {dynCollege?.overview ?? acadCollege?.overview ? (
                <Text
                  style={{
                    color: theme.colors.onSurfaceVariant,
                    fontSize: 13,
                    lineHeight: 19,
                    ...font("bodyRegular"),
                  }}
                >
                  {dynCollege?.overview ?? acadCollege?.overview}
                </Text>
              ) : null}
              {meta.slug === "physiotherapy" ? (
                <StatusBanner
                  tone="info"
                  icon="local-hospital"
                  text={
                    dynCollege?.associatedHospitalName
                      ? `${dynCollege.associatedHospitalName} is associated with DDR Institute of Physiotherapy and is not a fourth college.`
                      : "DDR Hospital belongs to DDR Institute of Physiotherapy and is not a fourth college."
                  }
                />
              ) : null}

              <View>
                {infoRow("College Slug", meta.slug)}
                {infoRow("Code", dynCollege?.code ?? acadCollege?.code)}
                {infoRow("Affiliation", dynCollege?.affiliationText ?? acadCollege?.affiliationText)}
                {infoRow(
                  "Established",
                  dynCollege?.establishedYear ?? acadCollege?.establishedYear
                    ? String(dynCollege?.establishedYear ?? acadCollege?.establishedYear)
                    : null,
                )}
                {infoRow("Principal Name", dynCollege?.principalName)}
                {infoRow("Address", fullAddress || null)}
                {infoRow("Contact Number", dynCollege?.contactNumber)}
                {infoRow("Email", dynCollege?.email)}
                {infoRow("Website", dynCollege?.website)}
                {infoRow(
                  "Students (Active / Total)",
                  stuCount ? `${formatCount(stuCount.active)} / ${formatCount(stuCount.total)}` : "—",
                )}
                {infoRow(
                  "Faculty Profiles (Active / Total)",
                  facCount ? `${formatCount(facCount.active)} / ${formatCount(facCount.total)}` : "—",
                )}
                {infoRow(
                  "Departments",
                  formatCount(dynCollege?.departmentsCount ?? acadCollege?.departmentsCount),
                )}
              </View>
            </AppCard>

            <View style={{ gap: 10 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                Courses ({courses.length})
              </Text>
              {courses.length === 0 ? (
                <EmptyState
                  icon="menu-book"
                  tone="purple"
                  title="No courses returned"
                  description="Course records will appear here once configured in the backend."
                />
              ) : (
                courses.map((course) => (
                  <AppCard key={course.id} tone="pure" style={{ padding: 14, gap: 6 }}>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                      }}
                    >
                      <Text
                        style={{
                          flex: 1,
                          color: theme.colors.onSurface,
                          fontSize: 14,
                          ...font("bodyBold"),
                        }}
                      >
                        {course.title}
                      </Text>
                      <StatusPill
                        label={course.verificationStatus}
                        tone={course.verificationStatus === "verified" ? "success" : "warning"}
                        compact
                      />
                    </View>
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyMedium") }}>
                      {course.code}
                      {course.level ? ` · ${course.level}` : ""}
                      {course.durationText ? ` · ${course.durationText}` : ""}
                    </Text>
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                      Status: {course.status} · {course.isPublished ? "Published" : "Unpublished"} ·{" "}
                      {course.subjectsCount} subject(s)
                    </Text>
                  </AppCard>
                ))
              )}
            </View>

            <View style={{ gap: 10 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                College Media Metadata ({images.length})
              </Text>
              {images.length === 0 ? (
                <EmptyState
                  icon="photo-library"
                  tone="blue"
                  title="No college media recorded"
                  description="No gallery records are currently attached to this college."
                />
              ) : (
                images.map((img) => {
                  const safeUri = resolvePublicDisplayImageUrl(
                    img.imageUrl,
                    mobileConfig.apiBaseUrl,
                  );
                  return (
                    <AppCard key={img.id} tone="pure" style={{ padding: 14, gap: 8 }}>
                      {safeUri ? (
                        <SafeImage uri={safeUri} alt={img.altText ?? img.imageTitle} height={150} />
                      ) : (
                        <View
                          style={{
                            height: 68,
                            borderRadius: 12,
                            backgroundColor: soft.surfaceInset,
                            alignItems: "center",
                            justifyContent: "center",
                            paddingHorizontal: 12,
                            borderWidth: 1,
                            borderColor: soft.borderSubtle,
                          }}
                        >
                          <Text
                            style={{
                              color: theme.colors.onSurfaceVariant,
                              fontSize: 11.5,
                              textAlign: "center",
                              ...font("bodyRegular"),
                            }}
                          >
                            Preview omitted — image requires authenticated/private access or uses a non-public path.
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
                        <Text
                          style={{
                            flex: 1,
                            color: theme.colors.onSurface,
                            fontSize: 13.5,
                            ...font("bodyBold"),
                          }}
                        >
                          {img.imageTitle}
                        </Text>
                        <StatusPill label={img.imageCategory} tone="neutral" compact />
                      </View>
                      {img.imageDescription ? (
                        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                          {img.imageDescription}
                        </Text>
                      ) : null}
                    </AppCard>
                  );
                })
              )}
            </View>
          </>
        )}
      </FadeInView>
    </ScreenContainer>
  );
}
