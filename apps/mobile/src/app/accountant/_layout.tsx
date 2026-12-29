import { Stack } from "expo-router";
import { AccountantPortalGuard } from "@/components/accountant/accountant-portal-guard";
import { useAppTheme } from "@/hooks/use-app-theme";

export default function AccountantLayout() {
  const { soft } = useAppTheme();

  return (
    <AccountantPortalGuard>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "fade_from_bottom",
          contentStyle: { backgroundColor: soft.canvas },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="fee-rules" />
        <Stack.Screen name="profile" />
      </Stack>
    </AccountantPortalGuard>
  );
}
