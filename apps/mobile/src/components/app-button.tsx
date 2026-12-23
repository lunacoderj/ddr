import { MaterialIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { ActivityIndicator, Pressable, Text } from "react-native";
import { useAppTheme } from "@/hooks/use-app-theme";

type IconName = ComponentProps<typeof MaterialIcons>["name"];

export function AppButton({
  label,
  onPress,
  variant = "primary",
  icon,
  disabled = false,
  loading = false,
  fullWidth = true,
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "accent";
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  accessibilityHint?: string;
}) {
  const { theme } = useAppTheme();
  const isDisabled = disabled || loading;

  const bg =
    variant === "primary"
      ? theme.colors.primary
      : variant === "accent"
        ? theme.colors.secondary
        : theme.colors.surfaceContainerLowest;

  const fg =
    variant === "primary"
      ? theme.colors.onPrimary
      : variant === "accent"
        ? theme.colors.onSecondary
        : theme.colors.primary;

  const borderColor =
    variant === "secondary" ? theme.colors.outlineVariant : "transparent";

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => ({
        minHeight: theme.layout.recommendedTouchTarget,
        width: fullWidth ? "100%" : undefined,
        paddingHorizontal: theme.spacing.gutterLg,
        paddingVertical: 12,
        borderRadius: theme.radii.md,
        borderCurve: "continuous",
        backgroundColor: bg,
        borderWidth: variant === "secondary" ? 1 : 0,
        borderColor,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: theme.spacing.gutterSm,
        opacity: isDisabled ? 0.5 : pressed ? 0.85 : 1,
      })}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : icon ? (
        <MaterialIcons name={icon} size={20} color={fg} />
      ) : null}
      <Text
        style={{
          color: fg,
          fontSize: theme.typography.labelLg.fontSize,
          fontWeight: "600",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
