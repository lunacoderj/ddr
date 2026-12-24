import { MaterialIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { Text, View } from "react-native";
import { useAppTheme } from "@/hooks/use-app-theme";
import { AppButton } from "./app-button";
import { SoftIconWell, type SoftTone } from "./soft-surface";

type IconName = ComponentProps<typeof MaterialIcons>["name"];

export function EmptyState({
  title,
  description,
  icon = "inbox",
  tone = "gold",
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  icon?: IconName;
  tone?: SoftTone;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { theme, soft, font } = useAppTheme();

  return (
    <View
      accessibilityRole="text"
      style={{
        borderRadius: 22,
        borderCurve: "continuous",
        borderWidth: 1.25,
        borderStyle: "dashed",
        borderColor: soft.borderStrong,
        backgroundColor: soft.surfaceInset,
        padding: 18,
        gap: 12,
        boxShadow: soft.shadowInset,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 13 }}>
        <SoftIconWell icon={icon} tone={tone} size={46} radius={16} />
        <View style={{ flex: 1, gap: 4, paddingTop: 1 }}>
          <Text
            style={{
              color: theme.colors.onSurface,
              fontSize: theme.typography.titleMd.fontSize,
              ...font("displayBold"),
            }}
          >
            {title}
          </Text>
          <Text
            selectable
            style={{
              color: theme.colors.onSurfaceVariant,
              fontSize: 13.5,
              lineHeight: 20,
              ...font("bodyRegular"),
            }}
          >
            {description}
          </Text>
        </View>
      </View>
      {actionLabel && onAction ? (
        <View style={{ marginTop: 2 }}>
          <AppButton label={actionLabel} onPress={onAction} variant="primary" />
        </View>
      ) : null}
    </View>
  );
}
