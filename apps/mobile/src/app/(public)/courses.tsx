import { useLocalSearchParams } from "expo-router";
import { CoursesScreen } from "@/screens/courses-screen";

export default function CoursesRoute() {
  const { college } = useLocalSearchParams<{ college?: string }>();
  return <CoursesScreen initialCollege={typeof college === "string" ? college : undefined} />;
}
