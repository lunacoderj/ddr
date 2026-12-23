import {
  accentColors,
  collegeColors,
  darkPalette,
  darkSemanticOverrides,
  fontFamilies,
  layout,
  lightPalette,
  motion,
  radii,
  semanticColors,
  spacing,
  typography,
  type ThemeColorPalette,
} from "./tokens.ts";

export type ColorScheme = "light" | "dark";

export interface NativeTheme {
  scheme: ColorScheme;
  colors: ThemeColorPalette;
  accent: {
    primary: string;
    container: string;
    onContainer: string;
  };
  college: {
    paramedical: { primary: string; container: string; onContainer: string };
    nursing: { primary: string; container: string; onContainer: string };
    physiotherapy: { primary: string; container: string; onContainer: string };
  };
  semantic: {
    goldCrest: { primary: string; container: string; onContainer: string };
    coralRose: { primary: string; container: string; onContainer: string };
    success: { primary: string; container: string; onContainer: string };
    warning: { primary: string; container: string; onContainer: string };
    info: { primary: string; container: string; onContainer: string };
  };
  fonts: typeof fontFamilies;
  typography: typeof typography;
  spacing: typeof spacing;
  layout: typeof layout;
  radii: typeof radii;
  motion: typeof motion;
  shadow: {
    card: {
      shadowColor: string;
      shadowOffset: { width: number; height: number };
      shadowOpacity: number;
      shadowRadius: number;
      elevation: number;
    };
  };
}

export const lightNativeTheme: NativeTheme = {
  scheme: "light",
  colors: lightPalette,
  accent: {
    primary: accentColors.accent,
    container: accentColors.accentContainer,
    onContainer: accentColors.onAccentContainer,
  },
  college: collegeColors,
  semantic: semanticColors,
  fonts: fontFamilies,
  typography,
  spacing,
  layout,
  radii,
  motion,
  shadow: {
    card: {
      shadowColor: "#1D1A22",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 10,
      elevation: 2,
    },
  },
};

export const darkNativeTheme: NativeTheme = {
  scheme: "dark",
  colors: darkPalette,
  accent: darkSemanticOverrides.accent,
  college: darkSemanticOverrides.college,
  semantic: darkSemanticOverrides.semantic,
  fonts: fontFamilies,
  typography,
  spacing,
  layout,
  radii,
  motion,
  shadow: {
    card: {
      shadowColor: "#000000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.32,
      shadowRadius: 12,
      elevation: 3,
    },
  },
};

export function getNativeTheme(scheme: ColorScheme): NativeTheme {
  return scheme === "dark" ? darkNativeTheme : lightNativeTheme;
}

/**
 * Helper to fetch the exact Stitch college accent tokens safely by slug.
 */
export function getCollegeAccent(
  slug: "paramedical" | "nursing" | "physiotherapy",
  scheme: ColorScheme = "light",
) {
  return getNativeTheme(scheme).college[slug];
}
