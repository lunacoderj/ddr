import type { PublicCourse, PublicDynamicCourseDetail } from "@ddr/contracts";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { EmptyState } from "@/components/empty-state";
import { FadeInView } from "@/components/fade-in-view";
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
import { publicApi } from "@/lib/public-api";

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
          collegeSlug:
            dyn.collegeSlug === "paramedical" ||
            dyn.collegeSlug === "nursing" ||
            dyn.collegeSlug === "physiotherapy"
              ? dyn.collegeSlug
              : "paramedical",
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
        "Verified course duration, intake, eligibility, and syllabus highlights."
      }
      showBack
      onBack={handleBack}
      eyebrow={course ? <CollegeBadge slug={course.collegeSlug} onHero /> : undefined}
      trailing={<SoftThemeToggle onHero />}
    />
  );

  if (loading) {
    return (
      <ScreenContainer hero={hero}>
        <LoadingSkeleton count={3} />
      </ScreenContainer>
    );
  }

  if (error) {
    return (
      <ScreenContainer hero={hero}>
        <ErrorState description={error} onRetry={() => void load()} />
      </ScreenContainer>
    );
  }

  if (!course) {
    return (
      <ScreenContainer hero={hero}>
        <FadeInView>
          <EmptyState
            icon="menu-book"
            tone="violet"
            title="Course not found"
            description="Information will be updated soon. This course page is either unavailable or not yet published by the institution."
            actionLabel="Browse Courses"
            onAction={() => router.replace("/(public)/courses")}
          />
        </FadeInView>
      </ScreenContainer>
    );
  }

  const metaItems: Array<{ label: string; value: string; icon: "schedule" | "groups" | "verified"; tone: SoftTone }> = [
    { label: "Duration", value: course.durationText ?? "Information will be updated soon.", icon: "schedule", tone: "violet" },
    { label: "Intake", value: course.intakeText ?? "Information will be updated soon.", icon: "groups", tone: "teal" },
    { label: "Eligibility", value: course.eligibilityText ?? "Information will be updated soon.", icon: "verified", tone: "blue" },
  ];

  return (
    <ScreenContainer hero={hero}>
      <FadeInView style={{ gap: 18 }}>
        <View
          style={{
            flexDirection: isTablet ? "row" : "column",
            gap: 12,
          }}
        >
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

        <View style={{ gap: 10 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 18, ...font("displayBold") }}>
            Syllabus Highlights
          </Text>
          {course.syllabusHighlights.length === 0 ? (
            <EmptyState
              icon="description"
              tone="gold"
              title="Syllabus details pending"
              description="Information will be updated soon. Official syllabus documents will be linked here once approved and published."
            />
          ) : (
            <AppCard tone="pure" style={{ gap: 8 }}>
              {course.syllabusHighlights.map((point, idx) => (
                <Text
                  key={idx}
                  style={{
                    color: theme.colors.onSurface,
                    fontSize: 14,
                    lineHeight: 20,
                    ...font("bodyRegular"),
                  }}
                >
                  • {point}
                </Text>
              ))}
            </AppCard>
          )}
        </View>

        {dynDetail && dynDetail.curriculumYears.length > 0 ? (
          <View style={{ gap: 12 }}>
            <Text style={{ color: theme.colors.onSurface, fontSize: 18, ...font("displayBold") }}>
              Curriculum & Subjects
            </Text>
            {dynDetail.curriculumYears.map((yr) => (
              <AppCard key={yr.id} tone="pure" style={{ gap: 8 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                  Year {yr.yearNumber}: {yr.yearTitle}
                </Text>
                {yr.semesters.map((sm) => (
                  <View key={sm.id} style={{ gap: 4, paddingLeft: 6 }}>
                    <Text style={{ color: theme.colors.primary, fontSize: 13, ...font("bodyBold") }}>
                      Semester {sm.semesterNumber}: {sm.semesterName}
                    </Text>
                    {sm.subjects.map((sub) => (
                      <Text key={sub.id} style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
                        • {sub.code} — {sub.title} ({sub.subjectType})
                      </Text>
                    ))}
                  </View>
                ))}
                {yr.subjects.map((sub) => (
                  <Text key={sub.id} style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
                    • {sub.code} — {sub.title} ({sub.subjectType})
                  </Text>
                ))}
              </AppCard>
            ))}
          </View>
        ) : null}

        {dynDetail && dynDetail.training.length > 0 ? (
          <View style={{ gap: 10 }}>
            <Text style={{ color: theme.colors.onSurface, fontSize: 18, ...font("displayBold") }}>
              Training & Internship
            </Text>
            {dynDetail.training.map((t) => (
              <AppCard key={t.id} tone="pure" style={{ gap: 4 }}>
                <Text style={{ color: theme.colors.primary, fontSize: 11.5, ...font("bodyBold") }}>
                  {t.trainingType}
                </Text>
                <Text style={{ color: theme.colors.onSurface, fontSize: 14.5, ...font("displayBold") }}>
                  {t.trainingTitle}
                </Text>
                {t.trainingDescription ? (
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
                    {t.trainingDescription}
                  </Text>
                ) : null}
              </AppCard>
            ))}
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
