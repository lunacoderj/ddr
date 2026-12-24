import { useLocalSearchParams } from "expo-router";
import { AdmissionsScreen } from "@/screens/admissions-screen";

export default function AdmissionsRoute() {
  const { college, course } = useLocalSearchParams<{ college?: string; course?: string }>();
  return (
    <AdmissionsScreen
      defaultCollege={typeof college === "string" ? college : undefined}
      defaultCourse={typeof course === "string" ? course : undefined}
    />
  );
}
