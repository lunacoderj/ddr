import { InstrumentSans_600SemiBold } from "@expo-google-fonts/instrument-sans/600SemiBold";
import { InstrumentSans_700Bold } from "@expo-google-fonts/instrument-sans/700Bold";
import { PlusJakartaSans_400Regular } from "@expo-google-fonts/plus-jakarta-sans/400Regular";
import { PlusJakartaSans_500Medium } from "@expo-google-fonts/plus-jakarta-sans/500Medium";
import { PlusJakartaSans_600SemiBold } from "@expo-google-fonts/plus-jakarta-sans/600SemiBold";
import { PlusJakartaSans_700Bold } from "@expo-google-fonts/plus-jakarta-sans/700Bold";
import { useFonts } from "expo-font";
import { Stack, type ErrorBoundaryProps } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { ErrorState } from "@/components/status-states";
import { AppThemeProvider, useAppTheme } from "@/hooks/use-app-theme";
import { AuthProvider } from "@/hooks/use-auth";
import { FONT_FACES } from "@/theme";

/**
 * Global Expo Router Error Boundary (never exposes stack traces or secrets).
 */
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return (
    <SafeAreaProvider>
      <AppThemeProvider>
        <SafeAreaView style={{ flex: 1, justifyContent: "center", padding: 16 }}>
          <View style={{ maxWidth: 480, width: "100%", alignSelf: "center" }}>
            <ErrorState
              title="Something went wrong"
              description="An unexpected error occurred while displaying this screen. Please try again."
              onRetry={() => void retry()}
            />
          </View>
        </SafeAreaView>
      </AppThemeProvider>
    </SafeAreaProvider>
  );
}

function RootNavigator() {
  const { soft } = useAppTheme();

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "fade_from_bottom",
          contentStyle: { backgroundColor: soft.canvas },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="(public)" />
        <Stack.Screen name="admissions" options={{ title: "Admission Enquiry" }} />
        <Stack.Screen name="login-info" options={{ title: "Account Login" }} />
        <Stack.Screen name="student" options={{ title: "Student Portal" }} />
        <Stack.Screen name="attendant" options={{ title: "Attendant Portal" }} />
        <Stack.Screen name="principal" options={{ title: "Principal Portal" }} />
        <Stack.Screen name="accountant" options={{ title: "Accountant Portal" }} />
        <Stack.Screen name="super-admin" options={{ title: "Super Admin Portal" }} />
        <Stack.Screen name="portal/[role]" options={{ title: "Portal" }} />
        <Stack.Screen name="college/[slug]" options={{ title: "College" }} />
        <Stack.Screen name="course/[slug]" options={{ title: "Course Details" }} />
        <Stack.Screen name="info/[topic]" options={{ title: "Information" }} />
        <Stack.Screen name="+not-found" options={{ title: "Page Not Found" }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    [FONT_FACES.displaySemiBold]: InstrumentSans_600SemiBold,
    [FONT_FACES.displayBold]: InstrumentSans_700Bold,
    [FONT_FACES.bodyRegular]: PlusJakartaSans_400Regular,
    [FONT_FACES.bodyMedium]: PlusJakartaSans_500Medium,
    [FONT_FACES.bodySemiBold]: PlusJakartaSans_600SemiBold,
    [FONT_FACES.bodyBold]: PlusJakartaSans_700Bold,
  });

  return (
    <SafeAreaProvider>
      <AppThemeProvider fontsLoaded={fontsLoaded}>
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
      </AppThemeProvider>
    </SafeAreaProvider>
  );
}
