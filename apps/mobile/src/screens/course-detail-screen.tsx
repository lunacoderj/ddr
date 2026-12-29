import type { CollegeSlug, PublicCourse, PublicDynamicCourseDetail, PublicDynamicSubjectNode } from "@ddr/contracts";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { EmptyState } from "@/components/empty-state";
import { FadeInView } from "@/components/fade-in-view";
import { SafeImage } from "@/components/safe-image";
import { ScreenContainer } from "@/components/screen-container";
import {
  CurvedHero,
  SoftIconWell,
  SoftThemeToggle,
  type SoftTone,
} from "@/components/soft-surface";
import { ErrorState, LoadingSkeleton } from "@/components/status-states";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useResponsive } from "@/hooks/use-responsive";
import { isSafeExternalUrl, publicApi } from "@/lib/public-api";

function SubjectCard({ sub }: { sub: PublicDynamicSubjectNode }) {
  const { theme, soft, font } = useAppTheme();
  const syllabusUrl = publicApi.resolveMediaUrl(sub.syllabusUrl);
  const hours = [
    sub.theoryHours !== null ? `Theory ${sub.theoryHours}h` : null,
    sub.practicalHours !== null ? `Practical ${sub.practicalHours}h` : null,
    sub.clinicalHours !== null ? `Clinical ${sub.clinicalHours}h` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View
      style={{
        backgroundColor: soft.surfaceInset,
        borderRadius: 14,
        padding: 12,
        gap: 5,
      }}
    >
      <Text style={{ color: theme.colors.onSurface, fontSize: 13.5, ...font("bodyBold") }}>
        {sub.code} — {sub.title}
      </Text>
      <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodySemiBold") }}>
        {sub.subjectType}
        {sub.credits ? ` · ${sub.credits} credits` : ""}
        {hours ? ` · ${hours}` : ""}
      </Text>
      {sub.description ? (
        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, lineHeight: 18, ...font("bodyRegular") }}>
          {sub.description}
        </Text>
      ) : null}
      {syllabusUrl && isSafeExternalUrl(syllabusUrl) ? (
        <Pressable
          onPress={() => void Linking.openURL(syllabusUrl)}
          accessibilityRole="button"
          style={{ minHeight: 36, justifyContent: "center", alignSelf: "flex-start" }}
        >
          <Text style={{ color: soft.brandBlue, fontSize: 12.5, ...font("bodyBold") }}>
            Open Subject Syllabus (PDF) →
          </Text>
        </Pressable>
      ) : null}
      {sub.resources.length > 0 ? (
        <View style={{ gap: 4, paddingTop: 2 }}>
          {sub.resources.map((res) => {
            const href = publicApi.resolveMediaUrl(res.resourceUrl);
            return href && isSafeExternalUrl(href) ? (
              <Pressable
                key={res.id}
                onPress={() => void Linking.openURL(href)}
                accessibilityRole="button"
                style={{ minHeight: 32, justifyContent: "center", alignSelf: "flex-start" }}
              >
                <Text style={{ color: theme.colors.primary, fontSize: 12, ...font("bodyBold") }}>
                  • {res.resourceTitle} ({res.resourceType})
                </Text>
              </Pressable>
            ) : (
              <Text key={res.id} style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                • {res.resourceTitle} ({res.resourceType})
              </Text>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

export function CourseDetailScreen({ slug }: { slug: string }) {
  const { theme, font } = useAppTheme();
  const { isTablet } = useResponsive();
  const [course, setCourse] = useState<PublicCourse | null>(null);
  const [dynDetail, setDynDetail] = useState<PublicDynamicCourseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(public)/courses");
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const dyn = await publicApi.fetchDynamicCourseDetail(slug);
      if (dyn) {
        setDynDetail(dyn);
        setCourse({
          id: dyn.id,
          collegeSlug: (
            dyn.collegeSlug === "paramedical" ||
            dyn.collegeSlug === "nursing" ||
            dyn.collegeSlug === "physiotherapy"
              ? dyn.collegeSlug
              : "paramedical"
          ) as CollegeSlug,
          slug: dyn.slug,
          title: dyn.title,
          level: dyn.level,
          durationText:
            dyn.durationText ??
            (dyn.durationValue && dyn.durationUnit
              ? `${dyn.durationValue} ${dyn.durationUnit}`
              : null),
          intakeText: dyn.intakeText,
          eligibilityText: dyn.eligibilityText,
          summary: dyn.summary,
          syllabusHighlights: dyn.syllabusHighlights,
          isPublished: true,
        });
      } else {
        setDynDetail(null);
        const found = await publicApi.fetchCourseBySlug(slug);
        setCourse(found);
      }
    } catch {
      setError("Unable to load course details right now.");
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void load();
  }, [load]);

  const hero = (
    <CurvedHero
      title={course?.title ?? "Course Details"}
      subtitle={
        course?.summary ??
        "Verified course duration, intake, eligibility, curriculum, and syllabus."
      }
      showBack
      onBack={handleBack}
      eyebrow={course ? <CollegeBadge slug={course.collegeSlug} onHero /> : undefined}
      trailing={<SoftThemeToggle onHero />}
    />
  );

  if (loading) {
    return (
      <ScreenContainer fixedHeader={hero}>
        <LoadingSkeleton count={3} />
      </ScreenContainer>
    );
  }

  if (error) {
    return (
      <ScreenContainer fixedHeader={hero}>
        <ErrorState description={error} onRetry={() => void load()} />
      </ScreenContainer>
    );
  }

  if (!course) {
    return (
      <ScreenContainer fixedHeader={hero}>
        <FadeInView>
          <EmptyState
            icon="menu-book"
            tone="violet"
            title="Course not found"
            description="Information will be updated soon. This course page is either unavailable or not yet published."
            actionLabel="Browse Courses"
            onAction={() => router.replace("/(public)/courses")}
          />
        </FadeInView>
      </ScreenContainer>
    );
  }

  const cover = publicApi.resolveMediaUrl(dynDetail?.courseCoverImageUrl);
  const syllabusPdf = publicApi.resolveMediaUrl(dynDetail?.syllabusDocumentUrl);

  const metaItems: Array<{
    label: string;
    value: string;
    icon: "schedule" | "groups" | "verified";
    tone: SoftTone;
  }> = [
    { label: "Duration", value: course.durationText ?? "Information will be updated soon.", icon: "schedule", tone: "violet" },
    { label: "Intake", value: course.intakeText ?? "Information will be updated soon.", icon: "groups", tone: "teal" },
    { label: "Eligibility", value: course.eligibilityText ?? "Information will be updated soon.", icon: "verified", tone: "blue" },
  ];

  return (
    <ScreenContainer hero={hero}>
      <FadeInView style={{ gap: 18 }}>
        {cover ? <SafeImage uri={cover} alt={course.title} height={190} /> : null}

        {syllabusPdf && isSafeExternalUrl(syllabusPdf) ? (
          <AppButton
            label="Download Course Syllabus (PDF)"
            icon="picture-as-pdf"
            variant="secondary"
            onPress={() => void Linking.openURL(syllabusPdf)}
          />
        ) : null}

        <View style={{ flexDirection: isTablet ? "row" : "column", gap: 12 }}>
          {metaItems.map((item) => (
            <AppCard
              key={item.label}
              tone="pure"
              style={{ flex: isTablet ? 1 : undefined, flexDirection: "row", alignItems: "center", gap: 12 }}
            >
              <SoftIconWell icon={item.icon} tone={item.tone} size={42} radius={14} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodySemiBold") }}>
                  {item.label}
                </Text>
                <Text style={{ color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
                  {item.value}
                </Text>
              </View>
            </AppCard>
          ))}
        </View>

        {dynDetail?.overview ? (
          <AppCard tone="pure" style={{ gap: 6 }}>
            <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
              Course Overview
            </Text>
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13.5, lineHeight: 20, ...font("bodyRegular") }}>
              {dynDetail.overview}
            </Text>
          </AppCard>
        ) : null}

        {dynDetail?.admissionInformation ? (
          <AppCard tone="pure" style={{ gap: 6 }}>
            <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
              Admission Information
            </Text>
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13.5, lineHeight: 20, ...font("bodyRegular") }}>
              {dynDetail.admissionInformation}
            </Text>
          </AppCard>
        ) : null}

        {dynDetail?.careerOpportunities ? (
          <AppCard tone="pure" style={{ gap: 6 }}>
            <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
              Career Opportunities
            </Text>
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13.5, lineHeight: 20, ...font("bodyRegular") }}>
              {dynDetail.careerOpportunities}
            </Text>
          </AppCard>
        ) : null}

        {dynDetail && (dynDetail.curriculumYears.length > 0 || dynDetail.unassignedSubjects.length > 0) ? (
          <View style={{ gap: 12 }}>
            <Text style={{ color: theme.colors.onSurface, fontSize: 18, ...font("displayBold") }}>
              Curriculum &amp; Subjects
            </Text>
            {dynDetail.curriculumYears.map((yr) => (
              <AppCard key={yr.id} tone="pure" style={{ gap: 10 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 15.5, ...font("displayBold") }}>
                  Year {yr.yearNumber}: {yr.yearTitle}
                </Text>
                {yr.duration ? (
                  <Text style={{ color: theme.colors.primary, fontSize: 12, ...font("bodySemiBold") }}>
                    Duration: {yr.duration}
                  </Text>
                ) : null}
                {yr.description ? (
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
                    {yr.description}
                  </Text>
                ) : null}
                {yr.semesters.map((sm) => (
                  <View key={sm.id} style={{ gap: 8 }}>
                    <Text style={{ color: theme.colors.primary, fontSize: 13.5, ...font("bodyBold") }}>
                      Semester {sm.semesterNumber}: {sm.semesterName}
                    </Text>
                    {sm.subjects.map((sub) => (
                      <SubjectCard key={sub.id} sub={sub} />
                    ))}
                  </View>
                ))}
                {yr.subjects.map((sub) => (
                  <SubjectCard key={sub.id} sub={sub} />
                ))}
              </AppCard>
            ))}
            {dynDetail.unassignedSubjects.length > 0 ? (
              <AppCard tone="pure" style={{ gap: 8 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                  Additional Subjects
                </Text>
                {dynDetail.unassignedSubjects.map((sub) => (
                  <SubjectCard key={sub.id} sub={sub} />
                ))}
              </AppCard>
            ) : null}
          </View>
        ) : course.syllabusHighlights.length > 0 ? (
          <AppCard tone="pure" style={{ gap: 8 }}>
            <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
              Syllabus Highlights
            </Text>
            {course.syllabusHighlights.map((point, idx) => (
              <Text key={idx} style={{ color: theme.colors.onSurface, fontSize: 14, lineHeight: 20, ...font("bodyRegular") }}>
                • {point}
              </Text>
            ))}
          </AppCard>
        ) : (
          <EmptyState
            icon="description"
            tone="gold"
            title="Curriculum details pending"
            description="Information will be updated soon. Official academic years, subjects, and syllabus PDFs will appear here once published."
          />
        )}

        {dynDetail &&
        (dynDetail.trainingOverview ||
          dynDetail.internshipDuration ||
          dynDetail.internshipDescription ||
          dynDetail.training.length > 0) ? (
          <View style={{ gap: 10 }}>
            <Text style={{ color: theme.colors.onSurface, fontSize: 18, ...font("displayBold") }}>
              Training &amp; Internship
            </Text>
            {dynDetail.trainingOverview ? (
              <AppCard tone="pure">
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13.5, lineHeight: 20, ...font("bodyRegular") }}>
                  {dynDetail.trainingOverview}
                </Text>
              </AppCard>
            ) : null}
            {dynDetail.internshipDuration || dynDetail.internshipDescription ? (
              <AppCard tone="pure" style={{ gap: 4 }}>
                <Text style={{ color: theme.colors.primary, fontSize: 12, ...font("bodyBold") }}>
                  INTERNSHIP {dynDetail.internshipDuration ? `· ${dynDetail.internshipDuration}` : ""}
                </Text>
                {dynDetail.internshipDescription ? (
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13, lineHeight: 19, ...font("bodyRegular") }}>
                    {dynDetail.internshipDescription}
                  </Text>
                ) : null}
              </AppCard>
            ) : null}
            {dynDetail.training.map((t) => (
              <AppCard key={t.id} tone="pure" style={{ gap: 4 }}>
                <Text style={{ color: theme.colors.primary, fontSize: 11.5, ...font("bodyBold") }}>
                  {t.trainingType}
                </Text>
                <Text style={{ color: theme.colors.onSurface, fontSize: 14.5, ...font("displayBold") }}>
                  {t.trainingTitle}
                </Text>
                {t.trainingDescription ? (
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, lineHeight: 18, ...font("bodyRegular") }}>
                    {t.trainingDescription}
                  </Text>
                ) : null}
                {t.learningObjectives ? (
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                    Objectives: {t.learningObjectives}
                  </Text>
                ) : null}
                {t.duration || t.trainingLocation ? (
                  <Text style={{ color: theme.colors.onSurface, fontSize: 12, ...font("bodySemiBold") }}>
                    {[t.duration, t.trainingLocation].filter(Boolean).join(" · ")}
                  </Text>
                ) : null}
                {t.assessmentMethod ? (
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                    Assessment: {t.assessmentMethod}
                  </Text>
                ) : null}
              </AppCard>
            ))}
          </View>
        ) : null}

        {dynDetail && dynDetail.images.length > 0 ? (
          <View style={{ gap: 10 }}>
            <Text style={{ color: theme.colors.onSurface, fontSize: 18, ...font("displayBold") }}>
              Training &amp; Lab Photographs
            </Text>
            {dynDetail.images.map((img) => {
              const src = publicApi.resolveMediaUrl(img.imageUrl);
              return (
                <AppCard key={img.id} tone="pure" style={{ gap: 6 }}>
                  {src ? <SafeImage uri={src} alt={img.altText ?? img.imageTitle} height={180} /> : null}
                  <Text style={{ color: theme.colors.primary, fontSize: 11.5, textTransform: "capitalize", ...font("bodyBold") }}>
                    {img.imageCategory.replace(/_/g, " ")}
                  </Text>
                  <Text style={{ color: theme.colors.onSurface, fontSize: 14.5, ...font("displayBold") }}>
                    {img.imageTitle}
                  </Text>
                  {img.imageDescription ? (
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
                      {img.imageDescription}
                    </Text>
                  ) : null}
                </AppCard>
              );
            })}
          </View>
        ) : null}

        <AppButton
          label="Enquire About This Course"
          icon="how-to-reg"
          onPress={() =>
            router.push({
              pathname: "/admissions",
              params: { college: course.collegeSlug, course: course.title },
            })
          }
        />
      </FadeInView>
    </ScreenContainer>
  );
}
