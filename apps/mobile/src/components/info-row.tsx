import { MaterialIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { Pressable, Text, View } from "react-native";
import { useAppTheme } from "@/hooks/use-app-theme";

type IconName = ComponentProps<typeof MaterialIcons>["name"];

export function InfoRow({
  icon,
  title,
  subtitle,
  onPress,
  trailingLabel,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
  onPress: () => void;
  trailingLabel?: string;
}) {
  const { theme } = useAppTheme();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => ({
        minHeight: 56,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: theme.spacing.gutterMd,
        paddingVertical: 12,
        backgroundColor: pressed
          ? theme.colors.surfaceContainer
          : theme.colors.surfaceContainerLowest,
      })}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: theme.radii.md,
          borderCurve: "continuous",
          backgroundColor: theme.accent.container,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <MaterialIcons name={icon} size={20} color={theme.accent.onContainer} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text
          style={{
            color: theme.colors.onSurface,
            fontSize: theme.typography.titleSm.fontSize,
            fontWeight: "600",
          }}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={{
              color: theme.colors.onSurfaceVariant,
              fontSize: theme.typography.bodySm.fontSize,
            }}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailingLabel ? (
        <Text
          style={{
            color: theme.colors.primary,
            fontSize: theme.typography.labelMd.fontSize,
            fontWeight: "600",
          }}
        >
          {trailingLabel}
        </Text>
      ) : (
        <MaterialIcons
          name="chevron-right"
          size={22}
          color={theme.colors.onSurfaceVariant}
        />
      )}
    </Pressable>
  );
}
