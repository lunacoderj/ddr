/**
 * DDR Unified Campus Platform — Single Source of Truth Design Tokens
 * Source: Google Stitch project `3113432204029017224`
 * Asset:  `assets/canvas_node_node_1040310024649974208`
 * Title:  "DDR Group of Institutions — Design System"
 *
 * DO NOT alter palette values or font families without owner approval.
 * Both Web (CSS vars / Tailwind preset) and React Native / Expo tokens
 * derive directly from this file.
 */

export const DESIGN_SYSTEM_META = {
  name: "DDR Unified Digital Platform",
  stitchProjectId: "3113432204029017224",
  stitchAsset: "assets/canvas_node_node_1040310024649974208",
  sourceVersion: 1,
  rules: {
    noHeavyGradients: true,
    noGradientText: true,
    noNeonGlows: true,
    noBackdropBlur: true,
    noFabricatedInstitutionalData: true,
  },
} as const;

export const accentColors = {
  accent: "#7C3AED",
  accentContainer: "#F3E8FF",
  onAccentContainer: "#4C1D95",
} as const;

export const collegeColors = {
  paramedical: {
    primary: "#6D28D9",
    container: "#EDE9FE",
    onContainer: "#4C1D95",
  },
  nursing: {
    primary: "#0F766E",
    container: "#CCFBF1",
    onContainer: "#134E4A",
  },
  physiotherapy: {
    primary: "#1D4ED8",
    container: "#DBEAFE",
    onContainer: "#1E3A8A",
  },
} as const;

export const semanticColors = {
  goldCrest: {
    primary: "#B45309",
    container: "#FEF3C7",
    onContainer: "#78350F",
  },
  coralRose: {
    primary: "#BE123C",
    container: "#FFE4E6",
    onContainer: "#881337",
  },
  success: {
    primary: "#15803D",
    container: "#DCFCE7",
    onContainer: "#14532D",
  },
  warning: {
    primary: "#B45309",
    container: "#FEF3C7",
    onContainer: "#78350F",
  },
  info: {
    primary: "#2563EB",
    container: "#DBEAFE",
    onContainer: "#1E3A8A",
  },
} as const;

export interface ThemeColorPalette {
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondary: string;
  onSecondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  tertiary: string;
  onTertiary: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;
  error: string;
  onError: string;
  errorContainer: string;
  onErrorContainer: string;
  background: string;
  onBackground: string;
  surface: string;
  surfaceDim: string;
  surfaceBright: string;
  surfaceContainerLowest: string;
  surfaceContainerLow: string;
  surfaceContainer: string;
  surfaceContainerHigh: string;
  surfaceContainerHighest: string;
  onSurface: string;
  surfaceVariant: string;
  onSurfaceVariant: string;
  outline: string;
  outlineVariant: string;
  inverseSurface: string;
  inverseOnSurface: string;
  inversePrimary: string;
}

export const lightPalette: ThemeColorPalette = {
  primary: "#340075",
  onPrimary: "#FFFFFF",
  primaryContainer: "#4C1D95",
  onPrimaryContainer: "#B994FF",
  secondary: "#0051D5",
  onSecondary: "#FFFFFF",
  secondaryContainer: "#316BF3",
  onSecondaryContainer: "#FEFCFF",
  tertiary: "#330075",
  onTertiary: "#FFFFFF",
  tertiaryContainer: "#4D00AC",
  onTertiaryContainer: "#B794FF",
  error: "#BA1A1A",
  onError: "#FFFFFF",
  errorContainer: "#FFDAD6",
  onErrorContainer: "#93000A",
  background: "#FEF7FF",
  onBackground: "#1D1A22",
  surface: "#FEF7FF",
  surfaceDim: "#DFD8E2",
  surfaceBright: "#FEF7FF",
  surfaceContainerLowest: "#FFFFFF",
  surfaceContainerLow: "#F9F1FC",
  surfaceContainer: "#F3EBF6",
  surfaceContainerHigh: "#EDE6F0",
  surfaceContainerHighest: "#E7E0EB",
  onSurface: "#1D1A22",
  surfaceVariant: "#E8DFF1",
  onSurfaceVariant: "#4A4452",
  outline: "#7B7483",
  outlineVariant: "#CCC3D4",
  inverseSurface: "#322F37",
  inverseOnSurface: "#F6EEF9",
  inversePrimary: "#D3BBFF",
};

export const darkPalette: ThemeColorPalette = {
  primary: "#D3BBFF",
  onPrimary: "#3F0689",
  primaryContainer: "#4C1D95",
  onPrimaryContainer: "#B994FF",
  secondary: "#B4C5FF",
  onSecondary: "#002A78",
  secondaryContainer: "#0053DB",
  onSecondaryContainer: "#CDD7FF",
  tertiary: "#D2BBFF",
  onTertiary: "#3F008E",
  tertiaryContainer: "#4D00AC",
  onTertiaryContainer: "#B794FF",
  error: "#FFB4AB",
  onError: "#690005",
  errorContainer: "#93000A",
  onErrorContainer: "#FFDAD6",
  background: "#151219",
  onBackground: "#E7E0EB",
  surface: "#151219",
  surfaceDim: "#151219",
  surfaceBright: "#3B3840",
  surfaceContainerLowest: "#100D14",
  surfaceContainerLow: "#1D1A22",
  surfaceContainer: "#211E26",
  surfaceContainerHigh: "#2C2930",
  surfaceContainerHighest: "#37333B",
  onSurface: "#E7E0EB",
  surfaceVariant: "#4A4452",
  onSurfaceVariant: "#CCC3D4",
  outline: "#958E9E",
  outlineVariant: "#4A4452",
  inverseSurface: "#E7E0EB",
  inverseOnSurface: "#322F37",
  inversePrimary: "#6F46B9",
};

/**
 * Semantic / college pill tones adjusted for dark surfaces so text maintains
 * accessible contrast when apps switch to dark mode.
 */
export const darkSemanticOverrides = {
  accent: {
    primary: "#C4B5FD",
    container: "#3B1E6E",
    onContainer: "#EDE9FE",
  },
  college: {
    paramedical: { primary: "#C4B5FD", container: "#3B1E6E", onContainer: "#EDE9FE" },
    nursing: { primary: "#5EEAD4", container: "#11423E", onContainer: "#CCFBF1" },
    physiotherapy: { primary: "#93C5FD", container: "#1E3A8A", onContainer: "#DBEAFE" },
  },
  semantic: {
    goldCrest: { primary: "#FCD34D", container: "#4E2A06", onContainer: "#FEF3C7" },
    coralRose: { primary: "#FDA4AF", container: "#5C1025", onContainer: "#FFE4E6" },
    success: { primary: "#86EFAC", container: "#113D22", onContainer: "#DCFCE7" },
    warning: { primary: "#FCD34D", container: "#4E2A06", onContainer: "#FEF3C7" },
    info: { primary: "#93C5FD", container: "#1E3A8A", onContainer: "#DBEAFE" },
  },
} as const;

export const fontFamilies = {
  display: "Instrument Sans",
  body: "Plus Jakarta Sans",
  mono: "Spline Sans Mono",
} as const;

export interface TypeToken {
  fontFamily: string;
  fontSize: number;
  fontWeight: "400" | "500" | "600" | "700";
  lineHeight: number;
  letterSpacing: number;
}

export const typography = {
  displayLg: {
    fontFamily: fontFamilies.display,
    fontSize: 44,
    fontWeight: "700",
    lineHeight: 52,
    letterSpacing: -0.5,
  },
  displayLgMobile: {
    fontFamily: fontFamilies.display,
    fontSize: 32,
    fontWeight: "700",
    lineHeight: 38,
    letterSpacing: -0.25,
  },
  displayMd: {
    fontFamily: fontFamilies.display,
    fontSize: 36,
    fontWeight: "700",
    lineHeight: 42,
    letterSpacing: -0.25,
  },
  displayMdMobile: {
    fontFamily: fontFamilies.display,
    fontSize: 28,
    fontWeight: "700",
    lineHeight: 34,
    letterSpacing: -0.25,
  },
  headlineLg: {
    fontFamily: fontFamilies.display,
    fontSize: 30,
    fontWeight: "700",
    lineHeight: 36,
    letterSpacing: -0.2,
  },
  headlineMd: {
    fontFamily: fontFamilies.display,
    fontSize: 24,
    fontWeight: "600",
    lineHeight: 30,
    letterSpacing: -0.1,
  },
  headlineSm: {
    fontFamily: fontFamilies.display,
    fontSize: 20,
    fontWeight: "600",
    lineHeight: 26,
    letterSpacing: 0,
  },
  titleLg: {
    fontFamily: fontFamilies.body,
    fontSize: 18,
    fontWeight: "600",
    lineHeight: 24,
    letterSpacing: 0,
  },
  titleMd: {
    fontFamily: fontFamilies.body,
    fontSize: 16,
    fontWeight: "600",
    lineHeight: 22,
    letterSpacing: 0,
  },
  titleSm: {
    fontFamily: fontFamilies.body,
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 20,
    letterSpacing: 0.1,
  },
  bodyLg: {
    fontFamily: fontFamilies.body,
    fontSize: 16,
    fontWeight: "400",
    lineHeight: 24,
    letterSpacing: 0,
  },
  bodyMd: {
    fontFamily: fontFamilies.body,
    fontSize: 14,
    fontWeight: "400",
    lineHeight: 20,
    letterSpacing: 0,
  },
  bodySm: {
    fontFamily: fontFamilies.body,
    fontSize: 12,
    fontWeight: "400",
    lineHeight: 18,
    letterSpacing: 0.1,
  },
  labelLg: {
    fontFamily: fontFamilies.body,
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 20,
    letterSpacing: 0.1,
  },
  labelMd: {
    fontFamily: fontFamilies.body,
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 16,
    letterSpacing: 0.2,
  },
  labelSm: {
    fontFamily: fontFamilies.body,
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 14,
    letterSpacing: 0.3,
  },
  monoMd: {
    fontFamily: fontFamilies.mono,
    fontSize: 14,
    fontWeight: "500",
    lineHeight: 20,
    letterSpacing: 0,
  },
  monoSm: {
    fontFamily: fontFamilies.mono,
    fontSize: 12,
    fontWeight: "500",
    lineHeight: 16,
    letterSpacing: 0,
  },
} as const satisfies Record<string, TypeToken>;

export const spacing = {
  gutterXs: 4,
  gutterSm: 8,
  gutterMd: 16,
  gutterLg: 24,
  gutterXl: 32,
  section: 48,
  pageMargin: 24,
  mobilePageMargin: 16,
} as const;

export const layout = {
  desktopMaxWidth: 1280,
  adminSidebarWidth: 260,
  minTouchTarget: 44,
  recommendedTouchTarget: 48,
  desktopGridColumns: 12,
} as const;

export const radii = {
  sm: 6,
  DEFAULT: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
} as const;

export const elevation = {
  cssCardShadow: "0 2px 10px rgba(29, 26, 34, 0.05)",
  cssCardShadowDark: "0 2px 12px rgba(0, 0, 0, 0.32)",
} as const;

export const motion = {
  stateChange: {
    durationMs: 120,
    delayMs: 0,
    easing: "ease-out",
  },
  surfaceEnter: {
    durationMs: 220,
    delayMs: 0,
    easing: "cubic-bezier(0.2, 0, 0, 1)",
  },
  surfaceExit: {
    durationMs: 150,
    delayMs: 0,
    easing: "cubic-bezier(0.3, 0, 1, 1)",
  },
} as const;
