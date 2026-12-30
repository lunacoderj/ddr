import { Stack } from "expo-router";
import { SuperAdminPortalGuard } from "@/components/super-admin/super-admin-portal-guard";
import { useAppTheme } from "@/hooks/use-app-theme";

export default function SuperAdminLayout() {
  const { soft } = useAppTheme();

  return (
    <SuperAdminPortalGuard>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "fade_from_bottom",
          contentStyle: { backgroundColor: soft.canvas },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="college/[slug]" />
        <Stack.Screen name="audit/[id]" />
        <Stack.Screen name="profile" />
      </Stack>
    </SuperAdminPortalGuard>
  );
}
