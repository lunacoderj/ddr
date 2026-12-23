import { router } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { CollegeBadge } from "@/components/college-badge";
import { EmptyState } from "@/components/empty-state";
import { useAppTheme } from "@/hooks/use-app-theme";
import {
  getPublicCollegeBySlug,
  getPublicCourses,
  getPublicFacilities,
  getPublicFaculty,
  getPublicNotices,
} from "@/lib/public-data";

export function CollegeDetailScreen({ slug }: { slug: string }) {
  const { theme } = useAppTheme();
  const college = getPublicCollegeBySlug(slug);

  if (!college) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: theme.colors.background,
          padding: theme.spacing.gutterLg,
          justifyContent: "center",
        }}
      >
        <EmptyState
          icon="error-outline"
          title="College not found"
          description="The requested college page does not exist or is not published."
          actionLabel="Back to Colleges"
          onAction={() => router.back()}
        />
      </View>
    );
  }

  const courses = getPublicCourses(college.slug);
  const faculty = getPublicFaculty(college.slug);
  const facilities = getPublicFacilities(college.slug);
  const notices = getPublicNotices(college.slug);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={{
        padding: theme.spacing.mobilePageMargin,
        gap: theme.spacing.gutterLg,
        paddingBottom: 36,
      }}
    >
      <View style={{ gap: 10 }}>
        <CollegeBadge slug={college.slug} />
        <Text
          style={{
            color: theme.colors.onSurface,
            fontSize: theme.typography.headlineMd.fontSize,
            fontWeight: "700",
          }}
        >
          {college.name}
        </Text>
        <Text
          style={{
            color: theme.colors.onSurfaceVariant,
            fontSize: theme.typography.bodyMd.fontSize,
            lineHeight: theme.typography.bodyMd.lineHeight,
          }}
        >
          {college.overview ??
            "Official institutional overview and affiliation records will appear here once verified and published."}
        </Text>
        <AppButton
          label="Enquire About Admissions"
          icon="how-to-reg"
          onPress={() =>
            router.push({
              pathname: "/(public)/admissions",
              params: { college: college.slug },
            })
          }
        />
      </View>

      <View style={{ gap: 10 }}>
        <Text style={{ color: theme.colors.onSurface, fontSize: 18, fontWeight: "700" }}>
          Courses Offered
        </Text>
        {courses.length === 0 ? (
          <EmptyState
            icon="menu-book"
            title="No published courses yet"
            description={`Official course titles, durations, intake capacities, and eligibility criteria for ${college.name} are awaiting publication.`}
          />
        ) : null}
      </View>

      <View style={{ gap: 10 }}>
        <Text style={{ color: theme.colors.onSurface, fontSize: 18, fontWeight: "700" }}>
          Faculty Profiles
        </Text>
        {faculty.length === 0 ? (
          <EmptyState
            icon="people-outline"
            title="Faculty directory pending"
            description={`Approved faculty profiles for ${college.name} will appear here once verified.`}
          />
        ) : null}
      </View>

      <View style={{ gap: 10 }}>
        <Text style={{ color: theme.colors.onSurface, fontSize: 18, fontWeight: "700" }}>
          Infrastructure & Facilities
        </Text>
        {facilities.length === 0 ? (
          <EmptyState
            icon="domain"
            title="Facilities information pending"
            description="Verified laboratory and facility details will be listed here once provided by the institution."
          />
        ) : null}
      </View>

      <View style={{ gap: 10 }}>
        <Text style={{ color: theme.colors.onSurface, fontSize: 18, fontWeight: "700" }}>
          Notices & Circulars
        </Text>
        {notices.length === 0 ? (
          <EmptyState
            icon="notifications-none"
            title="No notices published yet"
            description={`Official circulars and announcements for ${college.name} will appear here.`}
          />
        ) : null}
      </View>
    </ScrollView>
  );
}
