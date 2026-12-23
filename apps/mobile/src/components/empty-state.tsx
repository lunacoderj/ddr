import { MaterialIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { Text, View } from "react-native";
import { useAppTheme } from "@/hooks/use-app-theme";
import { AppButton } from "./app-button";

type IconName = ComponentProps<typeof MaterialIcons>["name"];

export function EmptyState({
  title,
  description,
  icon = "inbox",
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  icon?: IconName;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { theme } = useAppTheme();

  return (
    <View
      accessibilityRole="text"
      style={{
        borderRadius: theme.radii.lg,
        borderCurve: "continuous",
        borderWidth: 1,
        borderStyle: "dashed",
        borderColor: theme.colors.outline,
        backgroundColor: theme.colors.surfaceContainerLow,
        padding: theme.spacing.gutterMd,
        gap: theme.spacing.gutterSm,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: theme.radii.full,
            backgroundColor: theme.semantic.warning.container,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <MaterialIcons
            name={icon}
            size={20}
            color={theme.semantic.warning.onContainer}
          />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text
            style={{
              color: theme.colors.onSurface,
              fontSize: theme.typography.titleMd.fontSize,
              fontWeight: "600",
            }}
          >
            {title}
          </Text>
          <Text
            selectable
            style={{
              color: theme.colors.onSurfaceVariant,
              fontSize: theme.typography.bodyMd.fontSize,
              lineHeight: theme.typography.bodyMd.lineHeight,
            }}
          >
            {description}
          </Text>
        </View>
      </View>
      {actionLabel && onAction ? (
        <View style={{ marginTop: 4 }}>
          <AppButton label={actionLabel} onPress={onAction} variant="primary" />
        </View>
      ) : null}
    </View>
  );
}
