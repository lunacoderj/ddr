import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { useAppTheme } from "@/hooks/use-app-theme";

export function LoginInfoScreen() {
  const { theme } = useAppTheme();

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={{
        padding: theme.spacing.gutterLg,
        gap: theme.spacing.gutterLg,
        paddingBottom: 36,
      }}
    >
      <AppCard tone="low" style={{ padding: 20, gap: 12 }}>
        <View
          style={{
            width: 52,
            height: 52,
            borderRadius: theme.radii.md,
            backgroundColor: theme.semantic.info.container,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <MaterialIcons name="lock-outline" size={26} color={theme.semantic.info.onContainer} />
        </View>
        <Text
          style={{
            color: theme.colors.onSurface,
            fontSize: theme.typography.headlineSm.fontSize,
            fontWeight: "700",
          }}
        >
          Account Login Opens in Phase 5
        </Text>
        <Text
          style={{
            color: theme.colors.onSurfaceVariant,
            fontSize: theme.typography.bodyMd.fontSize,
            lineHeight: theme.typography.bodyMd.lineHeight,
          }}
        >
          Secure backend-enforced authentication for Students, Faculty, Principal, Accountant,
          and Super Admin accounts will be enabled in Phase 5 — no fake OTP or mock login is
          simulated on this screen.
        </Text>
      </AppCard>

      <AppCard style={{ gap: 8 }}>
        <Text style={{ color: theme.colors.onSurface, fontSize: 15, fontWeight: "700" }}>
          Planned Role Portals
        </Text>
        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 14, lineHeight: 20 }}>
          • Student — Attendance, notices & verified Razorpay fee ledger (Phase 7–8){"\n"}
          • Faculty — Attendance marking & academic tools (Phase 7){"\n"}
          • Principal / Super Admin / Accountant — Web dashboard (Phase 6 & 8)
        </Text>
      </AppCard>

      <AppButton
        label="Continue as Public"
        icon="explore"
        onPress={() => router.replace("/(public)/home")}
      />
      <AppButton
        label="Back to Welcome"
        variant="secondary"
        onPress={() => router.back()}
      />
    </ScrollView>
  );
}
