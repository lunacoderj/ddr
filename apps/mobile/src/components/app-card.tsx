import type { ReactNode } from "react";
import { View, type ViewStyle } from "react-native";
import { useAppTheme } from "@/hooks/use-app-theme";

export function AppCard({
  children,
  tone = "lowest",
  style,
}: {
  children: ReactNode;
  tone?: "lowest" | "low";
  style?: ViewStyle;
}) {
  const { theme, scheme } = useAppTheme();

  return (
    <View
      style={[
        {
          backgroundColor:
            tone === "low"
              ? theme.colors.surfaceContainerLow
              : theme.colors.surfaceContainerLowest,
          borderRadius: theme.radii.lg,
          borderCurve: "continuous",
          borderWidth: 1,
          borderColor: theme.colors.outlineVariant,
          padding: theme.spacing.gutterMd,
          gap: theme.spacing.gutterSm,
          boxShadow:
            scheme === "dark"
              ? "0 2px 12px rgba(0, 0, 0, 0.32)"
              : "0 2px 10px rgba(29, 26, 34, 0.05)",
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
