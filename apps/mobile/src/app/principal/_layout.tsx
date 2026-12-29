import { Stack } from "expo-router";
import { PrincipalPortalGuard } from "@/components/principal/principal-portal-guard";
import { useAppTheme } from "@/hooks/use-app-theme";

export default function PrincipalLayout() {
  const { soft } = useAppTheme();

  return (
    <PrincipalPortalGuard>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "fade_from_bottom",
          contentStyle: { backgroundColor: soft.canvas },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="college/[slug]" />
        <Stack.Screen name="attendance/[sessionId]" />
        <Stack.Screen name="attendance-rules" />
        <Stack.Screen name="corrections/index" />
        <Stack.Screen name="corrections/[requestId]" />
        <Stack.Screen name="finance/[slug]" />
        <Stack.Screen name="fee-rules" />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="profile" />
      </Stack>
    </PrincipalPortalGuard>
  );
}
