import { useLocalSearchParams } from "expo-router";
import { AdmissionsScreen } from "@/screens/admissions-screen";

export default function AdmissionsTabRoute() {
  const { college } = useLocalSearchParams<{ college?: string }>();
  return <AdmissionsScreen defaultCollege={typeof college === "string" ? college : undefined} />;
}
