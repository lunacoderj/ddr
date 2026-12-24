import { Stack, useLocalSearchParams } from "expo-router";
import { getPublicCourseBySlug } from "@/lib/public-data";
import { CourseDetailScreen } from "@/screens/course-detail-screen";

export default function CourseDetailRoute() {
  const { slug } = useLocalSearchParams<{ slug?: string }>();
  const safeSlug = typeof slug === "string" ? slug : "";
  const course = getPublicCourseBySlug(safeSlug);

  return (
    <>
      <Stack.Screen options={{ title: course?.title ?? "Course Details" }} />
      <CourseDetailScreen slug={safeSlug} />
    </>
  );
}
