import { MaterialIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { Pressable, Text, View } from "react-native";
import { useAppTheme } from "@/hooks/use-app-theme";
import { SoftIconWell, type SoftTone } from "./soft-surface";

type IconName = ComponentProps<typeof MaterialIcons>["name"];

export function InfoRow({
  icon,
  title,
  subtitle,
  onPress,
  trailingLabel,
  tone = "violet",
  showDivider = false,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
  onPress: () => void;
  trailingLabel?: string;
  tone?: SoftTone;
  showDivider?: boolean;
}) {
  const { theme, soft, font } = useAppTheme();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      style={({ pressed }) => ({
        minHeight: 62,
        flexDirection: "row",
        alignItems: "center",
        gap: 13,
        paddingHorizontal: 15,
        paddingVertical: 11,
        backgroundColor: pressed ? soft.surfaceInset : soft.surfacePure,
        borderBottomWidth: showDivider ? 1 : 0,
        borderBottomColor: soft.borderSubtle,
      })}
    >
      <SoftIconWell icon={icon} tone={tone} size={42} radius={14} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text
          style={{
            color: theme.colors.onSurface,
            fontSize: 14.5,
            ...font("bodyBold"),
          }}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={{
              color: theme.colors.onSurfaceVariant,
              fontSize: 12,
              lineHeight: 16,
              ...font("bodyRegular"),
            }}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailingLabel ? (
        <View
          style={{
            paddingHorizontal: 12,
            paddingVertical: 6,
            borderRadius: theme.radii.full,
            backgroundColor: theme.accent.container,
          }}
        >
          <Text
            style={{
              color: theme.accent.onContainer,
              fontSize: 12,
              ...font("bodyBold"),
            }}
          >
            {trailingLabel}
          </Text>
        </View>
      ) : (
        <View
          style={{
            width: 30,
            height: 30,
            borderRadius: 15,
            backgroundColor: soft.surfaceTint,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <MaterialIcons
            name="chevron-right"
            size={18}
            color={theme.colors.onSurfaceVariant}
          />
        </View>
      )}
    </Pressable>
  );
}
