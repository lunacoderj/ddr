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
  variant?: "primary" | "secondary" | "accent" | "heroLight" | "destructive";
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  accessibilityHint?: string;
}) {
  const { theme, soft, scheme, font } = useAppTheme();
  const isDisabled = disabled || loading;

  const bg =
    variant === "primary"
      ? scheme === "dark"
        ? soft.brandViolet
        : soft.brandPrimary
      : variant === "accent"
        ? soft.brandBlue
        : variant === "destructive"
          ? theme.colors.error
          : variant === "heroLight"
            ? "#FFFFFF"
            : soft.surfacePure;

  const fg =
    variant === "primary" || variant === "accent" || variant === "destructive"
      ? "#FFFFFF"
      : variant === "heroLight"
        ? soft.brandPrimary
        : scheme === "dark"
          ? theme.colors.primary
          : soft.brandPrimary;

  const shadow =
    variant === "primary"
      ? soft.shadowPrimary
      : variant === "accent"
        ? soft.shadowAccent
        : soft.shadowRaisedSm;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => ({
        minHeight: 50,
        width: fullWidth ? "100%" : undefined,
        paddingHorizontal: theme.spacing.gutterLg,
        paddingVertical: 13,
        borderRadius: 16,
        borderCurve: "continuous",
        backgroundColor: bg,
        borderWidth: 1,
        borderTopColor:
          variant === "secondary" ? soft.borderHighlight : "rgba(255,255,255,0.28)",
        borderLeftColor:
          variant === "secondary" ? soft.borderHighlight : "rgba(255,255,255,0.22)",
        borderRightColor:
          variant === "secondary" ? soft.borderSubtle : "rgba(0,0,0,0.12)",
        borderBottomColor:
          variant === "secondary" ? soft.borderSubtle : "rgba(0,0,0,0.18)",
        boxShadow: isDisabled ? undefined : shadow,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: theme.spacing.gutterSm,
        opacity: isDisabled ? 0.55 : pressed ? 0.92 : 1,
        transform: [{ scale: pressed && !isDisabled ? 0.975 : 1 }],
      })}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : icon ? (
        <MaterialIcons name={icon} size={20} color={fg} />
      ) : null}
      <Text
        numberOfLines={1}
        style={{
          color: fg,
          fontSize: theme.typography.labelLg.fontSize,
          letterSpacing: 0.15,
          ...font("bodyBold"),
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
