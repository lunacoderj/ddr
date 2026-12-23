import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppButton } from "@/components/app-button";
import { CollegeBadge } from "@/components/college-badge";
import { useAppTheme } from "@/hooks/use-app-theme";

export function WelcomeScreen() {
  const { theme } = useAppTheme();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          padding: theme.spacing.gutterLg,
          justifyContent: "space-between",
          gap: theme.spacing.gutterXl,
        }}
      >
        <View style={{ marginTop: 28, gap: 20 }}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: theme.radii.lg,
              borderCurve: "continuous",
              backgroundColor: theme.colors.primary,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MaterialIcons name="school" size={34} color={theme.colors.onPrimary} />
          </View>

          <View style={{ gap: 10 }}>
            <Text
              style={{
                color: theme.colors.onSurface,
                fontSize: theme.typography.displayLgMobile.fontSize,
                fontWeight: "700",
                lineHeight: theme.typography.displayLgMobile.lineHeight,
                letterSpacing: theme.typography.displayLgMobile.letterSpacing,
              }}
            >
              DDR Group of Institutions
            </Text>
            <Text
              style={{
                color: theme.colors.onSurfaceVariant,
                fontSize: theme.typography.bodyLg.fontSize,
                lineHeight: theme.typography.bodyLg.lineHeight,
              }}
            >
              One simple campus app for prospective students, parents, current students,
              faculty, and staff.
            </Text>
          </View>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <CollegeBadge slug="paramedical" />
            <CollegeBadge slug="nursing" />
            <CollegeBadge slug="physiotherapy" />
          </View>
        </View>

        <View
          style={{
            gap: 12,
            backgroundColor: theme.colors.surfaceContainerLowest,
            borderRadius: theme.radii.xl,
            borderCurve: "continuous",
            borderWidth: 1,
            borderColor: theme.colors.outlineVariant,
            padding: theme.spacing.gutterLg,
          }}
        >
          <AppButton
            label="Explore as Public"
            icon="explore"
            variant="primary"
            accessibilityHint="Browse colleges, notices, and admissions without logging in"
            onPress={() => router.replace("/(public)/home")}
          />
          <AppButton
            label="Login to Your Account"
            icon="login"
            variant="secondary"
            accessibilityHint="View authenticated portal sign-in availability"
            onPress={() => router.push("/login-info")}
          />
          <Text
            style={{
              textAlign: "center",
              color: theme.colors.onSurfaceVariant,
              fontSize: theme.typography.bodySm.fontSize,
              marginTop: 4,
            }}
          >
            No login required to browse public campus information.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
