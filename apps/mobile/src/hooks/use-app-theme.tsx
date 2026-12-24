import React, { createContext, useMemo, useState, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import {
  getAppTheme,
  getSoftUiTokens,
  textFont,
  type ColorScheme,
  type FONT_FACES,
  type NativeTheme,
  type SoftUiTokens,
} from "@/theme";

interface AppThemeContextValue {
  scheme: ColorScheme;
  theme: NativeTheme;
  soft: SoftUiTokens;
  fontsLoaded: boolean;
  isOverrideActive: boolean;
  toggleScheme: () => void;
  resetToSystem: () => void;
  font: (role: keyof typeof FONT_FACES) => ReturnType<typeof textFont>;
}

const AppThemeContext = createContext<AppThemeContextValue | null>(null);

export function AppThemeProvider({
  children,
  fontsLoaded = false,
}: {
  children: ReactNode;
  fontsLoaded?: boolean;
}) {
  const systemScheme = useColorScheme();
  const [override, setOverride] = useState<ColorScheme | null>(null);

  const scheme: ColorScheme = override ?? (systemScheme === "dark" ? "dark" : "light");

  const value = useMemo<AppThemeContextValue>(() => {
    const theme = getAppTheme(scheme);
    return {
      scheme,
      theme,
      soft: getSoftUiTokens(scheme, theme),
      fontsLoaded,
      isOverrideActive: override !== null,
      toggleScheme: () => setOverride((prev) => ((prev ?? scheme) === "dark" ? "light" : "dark")),
      resetToSystem: () => setOverride(null),
      font: (role) => textFont(role, fontsLoaded),
    };
  }, [scheme, override, fontsLoaded]);

  return <AppThemeContext.Provider value={value}>{children}</AppThemeContext.Provider>;
}

export function useAppTheme(): AppThemeContextValue {
  const ctx = React.use(AppThemeContext);
  if (!ctx) {
    throw new Error("useAppTheme must be used inside AppThemeProvider");
  }
  return ctx;
}
