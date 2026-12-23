import { Stack, useLocalSearchParams } from "expo-router";
import { getPublicCollegeBySlug } from "@/lib/public-data";
import { CollegeDetailScreen } from "@/screens/college-detail-screen";

export default function CollegeRoute() {
  const { slug } = useLocalSearchParams<{ slug?: string }>();
  const safeSlug = typeof slug === "string" ? slug : "";
  const college = getPublicCollegeBySlug(safeSlug);

  return (
    <>
      <Stack.Screen options={{ title: college?.shortName ?? "College" }} />
      <CollegeDetailScreen slug={safeSlug} />
    </>
  );
}
