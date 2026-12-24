import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Image, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppButton } from "@/components/app-button";
import { CollegeBadge } from "@/components/college-badge";
import { FadeInView } from "@/components/fade-in-view";
import { DdrLogoMark, SoftSurface, SoftThemeToggle } from "@/components/soft-surface";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useResponsive } from "@/hooks/use-responsive";

const HERO_LIGHT = require("../../assets/images/welcome-hero-light.jpg");
const HERO_DARK = require("../../assets/images/welcome-hero-dark.jpg");

export function WelcomeScreen() {
  const { theme, soft, scheme, font } = useAppTheme();
  const { isTablet, isCompact, horizontalPadding } = useResponsive();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: soft.canvas }}>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: horizontalPadding,
          paddingTop: 12,
          paddingBottom: 28,
          justifyContent: "center",
        }}
      >
        <View
          style={{
            width: "100%",
            maxWidth: isTablet ? 560 : undefined,
            alignSelf: "center",
            flexGrow: 1,
            justifyContent: "space-between",
            gap: 20,
          }}
        >
          {/* Top Brand Bar */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 11, flex: 1 }}>
              <DdrLogoMark size={44} />
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={1}
                  style={{
                    color: theme.colors.onSurface,
                    fontSize: 15,
                    ...font("displayBold"),
                  }}
                >
                  DDR Group
                </Text>
                <Text
                  numberOfLines={1}
                  style={{
                    color: theme.colors.onSurfaceVariant,
                    fontSize: 11.5,
                    ...font("bodyMedium"),
                  }}
                >
                  of Institutions
                </Text>
              </View>
            </View>
            <SoftThemeToggle />
          </View>

          {/* Layered Soft UI Abstract 3D Illustration + Identity */}
          <FadeInView style={{ gap: 16 }}>
            <View
              style={{
                borderRadius: 28,
                borderCurve: "continuous",
                overflow: "hidden",
                backgroundColor: soft.canvas,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Image
                source={scheme === "dark" ? HERO_DARK : HERO_LIGHT}
                accessibilityLabel="Abstract 3D illustration representing healthcare and allied sciences education"
                resizeMode="contain"
                style={{
                  width: "100%",
                  height: isTablet ? 260 : isCompact ? 190 : 225,
                }}
              />
            </View>

            <View style={{ alignItems: "center", gap: 8, paddingHorizontal: 4 }}>
              <Text
                style={{
                  textAlign: "center",
                  color: theme.colors.onSurface,
                  fontSize: isTablet ? 34 : isCompact ? 26 : 30,
                  lineHeight: isTablet ? 40 : isCompact ? 32 : 36,
                  letterSpacing: -0.4,
                  ...font("displayBold"),
                }}
              >
                DDR Group of Institutions
              </Text>
              <Text
                style={{
                  textAlign: "center",
                  color: theme.colors.onSurfaceVariant,
                  fontSize: 14.5,
                  lineHeight: 22,
                  maxWidth: 420,
                  ...font("bodyRegular"),
                }}
              >
                Unified public campus platform for Paramedical, Nursing, and Physiotherapy
                education.
              </Text>
            </View>

            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                justifyContent: "center",
                gap: 8,
              }}
            >
              <CollegeBadge slug="paramedical" />
              <CollegeBadge slug="nursing" />
              <CollegeBadge slug="physiotherapy" />
            </View>
          </FadeInView>

          {/* Raised Neumorphic Action Card */}
          <FadeInView delay={90}>
            <SoftSurface
              variant="pure"
              radius={28}
              style={{ padding: 20, gap: 12 }}
            >
              <AppButton
                label="Explore as Public"
                icon="explore"
                variant="primary"
                accessibilityHint="Browse colleges, courses, notices, and admissions without logging in"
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
                  fontSize: 12,
                  marginTop: 2,
                  ...font("bodyMedium"),
                }}
              >
                No login required to browse public campus information.
              </Text>
            </SoftSurface>
          </FadeInView>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
