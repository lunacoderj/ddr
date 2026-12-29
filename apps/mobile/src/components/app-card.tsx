import type { ReactNode } from "react";
import { Pressable, View, type ViewStyle } from "react-native";
import { useAppTheme } from "@/hooks/use-app-theme";

export function AppCard({
  children,
  tone = "lowest",
  accentColor,
  onPress,
  accessibilityLabel,
  style,
}: {
  children: ReactNode;
  tone?: "lowest" | "low" | "pure" | "inset";
  accentColor?: string;
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: ViewStyle;
}) {
  const { soft, theme } = useAppTheme();

  const backgroundColor =
    tone === "inset"
      ? soft.surfaceInset
      : tone === "low"
        ? soft.surfaceTint
        : tone === "pure"
          ? soft.surfacePure
          : soft.surfaceRaised;

  const baseStyle: ViewStyle = {
    backgroundColor,
    borderRadius: 22,
    borderCurve: "continuous",
    borderWidth: 1,
    borderTopColor: tone === "inset" ? soft.borderSubtle : soft.borderHighlight,
    borderLeftColor: tone === "inset" ? soft.borderSubtle : soft.borderHighlight,
    borderRightColor: tone === "inset" ? soft.borderHighlight : soft.borderSubtle,
    borderBottomColor: tone === "inset" ? soft.borderHighlight : soft.borderSubtle,
    padding: theme.spacing.gutterMd,
    gap: theme.spacing.gutterSm,
    boxShadow: tone === "inset" ? soft.shadowInset : soft.shadowRaised,
    overflow: "hidden",
  };

  const inner = (
    <>
      {accentColor ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 4,
            backgroundColor: accentColor,
          }}
        />
      ) : null}
      {children}
    </>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={({ pressed }) => [baseStyle, style, pressed ? { opacity: 0.92 } : null]}
      >
        {inner}
      </Pressable>
    );
  }

  return <View style={[baseStyle, style]}>{inner}</View>;
}
