import {
  getCollegeAccent,
  getNativeTheme,
  type ColorScheme,
  type NativeTheme,
} from "@ddr/design-tokens";
import type { TextStyle } from "react-native";

export type { ColorScheme, NativeTheme };
export { getCollegeAccent, getNativeTheme };

export function getAppTheme(scheme: ColorScheme): NativeTheme {
  return getNativeTheme(scheme);
}

/**
 * DDR Phase 3.1 Colorful Neumorphic / Soft UI surface tokens.
 * Grounded strictly in `@ddr/design-tokens` brand colors:
 *   Primary Purple #4C1D95 · Vibrant Violet #7C3AED · Blue #2563EB
 *   Paramedical #6D28D9 · Nursing #0F766E · Physiotherapy #1D4ED8
 */
export interface SoftUiTokens {
  canvas: string;
  surfaceRaised: string;
  surfacePure: string;
  surfaceInset: string;
  surfaceTint: string;
  heroBg: string;
  heroLayer: string;
  heroOrbA: string;
  heroOrbB: string;
  heroText: string;
  heroSubtext: string;
  heroBadgeBg: string;
  heroBadgeText: string;
  borderHighlight: string;
  borderSubtle: string;
  borderStrong: string;
  shadowRaised: string;
  shadowRaisedSm: string;
  shadowRaisedLg: string;
  shadowInset: string;
  shadowPrimary: string;
  shadowAccent: string;
  floatingBarBg: string;
  floatingBarBorder: string;
  floatingBarActiveBg: string;
  floatingBarActiveText: string;
  floatingBarInactiveText: string;
  elevationCard: number;
  elevationFloating: number;
  brandPrimary: string;
  brandViolet: string;
  brandBlue: string;
}

export function getSoftUiTokens(scheme: ColorScheme, theme: NativeTheme): SoftUiTokens {
  if (scheme === "dark") {
    return {
      canvas: "#110F1D",
      surfaceRaised: "#1B162B",
      surfacePure: "#231D38",
      surfaceInset: "#151123",
      surfaceTint: "#201936",
      heroBg: "#2B1460",
      heroLayer: "#3B1E80",
      heroOrbA: "rgba(124, 58, 237, 0.30)",
      heroOrbB: "rgba(37, 99, 235, 0.24)",
      heroText: "#F5F2FF",
      heroSubtext: "rgba(231, 224, 235, 0.86)",
      heroBadgeBg: "rgba(255, 255, 255, 0.14)",
      heroBadgeText: "#EDE9FE",
      borderHighlight: "rgba(196, 181, 253, 0.16)",
      borderSubtle: "rgba(12, 8, 26, 0.65)",
      borderStrong: "rgba(196, 181, 253, 0.26)",
      shadowRaised:
        "-4px -4px 10px rgba(167, 139, 250, 0.06), 6px 8px 18px rgba(4, 2, 12, 0.62)",
      shadowRaisedSm:
        "-2px -2px 6px rgba(167, 139, 250, 0.05), 3px 5px 12px rgba(4, 2, 12, 0.55)",
      shadowRaisedLg:
        "0px 14px 32px rgba(2, 1, 8, 0.72), -2px -2px 8px rgba(196, 181, 253, 0.08)",
      shadowInset:
        "inset 3px 3px 7px rgba(4, 2, 12, 0.72), inset -2px -2px 6px rgba(167, 139, 250, 0.07)",
      shadowPrimary: "0px 8px 20px rgba(124, 58, 237, 0.32)",
      shadowAccent: "0px 8px 20px rgba(37, 99, 235, 0.30)",
      floatingBarBg: "#1D1730",
      floatingBarBorder: "rgba(196, 181, 253, 0.16)",
      floatingBarActiveBg: "#3B1E6E",
      floatingBarActiveText: "#EDE9FE",
      floatingBarInactiveText: theme.colors.onSurfaceVariant,
      elevationCard: 4,
      elevationFloating: 10,
      brandPrimary: "#4C1D95",
      brandViolet: "#7C3AED",
      brandBlue: "#2563EB",
    };
  }

  return {
    canvas: "#F1F0F7",
    surfaceRaised: "#F8F6FC",
    surfacePure: "#FFFFFF",
    surfaceInset: "#E7E3F3",
    surfaceTint: "#EFEBF8",
    heroBg: "#4C1D95",
    heroLayer: "#5B21B6",
    heroOrbA: "rgba(124, 58, 237, 0.45)",
    heroOrbB: "rgba(37, 99, 235, 0.36)",
    heroText: "#FFFFFF",
    heroSubtext: "rgba(243, 232, 255, 0.90)",
    heroBadgeBg: "rgba(255, 255, 255, 0.18)",
    heroBadgeText: "#FFFFFF",
    borderHighlight: "rgba(255, 255, 255, 0.92)",
    borderSubtle: "rgba(76, 29, 149, 0.09)",
    borderStrong: "rgba(76, 29, 149, 0.16)",
    shadowRaised:
      "-5px -5px 12px rgba(255, 255, 255, 0.92), 6px 8px 18px rgba(76, 29, 149, 0.11)",
    shadowRaisedSm:
      "-3px -3px 8px rgba(255, 255, 255, 0.90), 4px 5px 12px rgba(76, 29, 149, 0.09)",
    shadowRaisedLg:
      "0px 14px 32px rgba(76, 29, 149, 0.16), -4px -4px 10px rgba(255, 255, 255, 0.85)",
    shadowInset:
      "inset 3px 3px 7px rgba(76, 29, 149, 0.11), inset -3px -3px 7px rgba(255, 255, 255, 0.92)",
    shadowPrimary: "0px 8px 20px rgba(76, 29, 149, 0.28)",
    shadowAccent: "0px 8px 20px rgba(37, 99, 235, 0.24)",
    floatingBarBg: "#FFFFFF",
    floatingBarBorder: "rgba(255, 255, 255, 0.90)",
    floatingBarActiveBg: "#EDE9FE",
    floatingBarActiveText: "#4C1D95",
    floatingBarInactiveText: "#5B5468",
    elevationCard: 3,
    elevationFloating: 10,
    brandPrimary: "#4C1D95",
    brandViolet: "#7C3AED",
    brandBlue: "#2563EB",
  };
}

/**
 * Exact loaded Expo Google Font family names.
 * Using explicit face names avoids Android fallback when pairing custom fonts with `fontWeight`.
 */
export const FONT_FACES = {
  displaySemiBold: "InstrumentSans_600SemiBold",
  displayBold: "InstrumentSans_700Bold",
  bodyRegular: "PlusJakartaSans_400Regular",
  bodyMedium: "PlusJakartaSans_500Medium",
  bodySemiBold: "PlusJakartaSans_600SemiBold",
  bodyBold: "PlusJakartaSans_700Bold",
} as const;

export function textFont(
  role: keyof typeof FONT_FACES,
  fontsLoaded: boolean,
): Pick<TextStyle, "fontFamily" | "fontWeight"> {
  if (fontsLoaded) {
    return { fontFamily: FONT_FACES[role] };
  }
  switch (role) {
    case "displayBold":
    case "bodyBold":
      return { fontWeight: "700" };
    case "displaySemiBold":
    case "bodySemiBold":
      return { fontWeight: "600" };
    case "bodyMedium":
      return { fontWeight: "500" };
    default:
      return { fontWeight: "400" };
  }
}
