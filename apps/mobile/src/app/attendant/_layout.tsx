import { Stack } from "expo-router";
import { AttendantPortalGuard } from "@/components/attendant/attendant-portal-guard";
import { useAppTheme } from "@/hooks/use-app-theme";

export default function AttendantRootLayout() {
  const { soft } = useAppTheme();

  return (
    <AttendantPortalGuard>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "fade_from_bottom",
          contentStyle: { backgroundColor: soft.canvas },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="roster/[sectionId]" options={{ title: "Attendance Roster" }} />
        <Stack.Screen name="correction/[sessionId]" options={{ title: "Request Correction" }} />
        <Stack.Screen name="notifications" options={{ title: "Notifications" }} />
        <Stack.Screen name="profile" options={{ title: "Attendant Profile" }} />
      </Stack>
    </AttendantPortalGuard>
  );
}
