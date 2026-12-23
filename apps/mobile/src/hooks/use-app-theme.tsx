import React, { createContext, useMemo, useState, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import { getAppTheme, type ColorScheme, type NativeTheme } from "@/theme";

interface AppThemeContextValue {
  scheme: ColorScheme;
  theme: NativeTheme;
  isOverrideActive: boolean;
  toggleScheme: () => void;
  resetToSystem: () => void;
}

const AppThemeContext = createContext<AppThemeContextValue | null>(null);

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [override, setOverride] = useState<ColorScheme | null>(null);

  const scheme: ColorScheme = override ?? (systemScheme === "dark" ? "dark" : "light");

  const value = useMemo<AppThemeContextValue>(
    () => ({
      scheme,
      theme: getAppTheme(scheme),
      isOverrideActive: override !== null,
      toggleScheme: () => setOverride((prev) => ((prev ?? scheme) === "dark" ? "light" : "dark")),
      resetToSystem: () => setOverride(null),
    }),
    [scheme, override],
  );

  return <AppThemeContext.Provider value={value}>{children}</AppThemeContext.Provider>;
}

export function useAppTheme(): AppThemeContextValue {
  const ctx = React.use(AppThemeContext);
  if (!ctx) {
    throw new Error("useAppTheme must be used inside AppThemeProvider");
  }
  return ctx;
}
