import { Stack } from "expo-router";
import { StudentPortalGuard } from "@/components/student/student-portal-guard";
import { useAppTheme } from "@/hooks/use-app-theme";

export default function StudentRootLayout() {
  const { soft } = useAppTheme();

  return (
    <StudentPortalGuard>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "fade_from_bottom",
          contentStyle: { backgroundColor: soft.canvas },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="feedback" options={{ title: "Feedback & Support" }} />
        <Stack.Screen name="profile" options={{ title: "Student Profile" }} />
        <Stack.Screen name="receipt/[id]" options={{ title: "Receipt Details" }} />
      </Stack>
    </StudentPortalGuard>
  );
}
