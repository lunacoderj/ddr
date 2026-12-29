import { MaterialIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { Text, View } from "react-native";
import { AppCard } from "@/components/app-card";
import { useAppTheme } from "@/hooks/use-app-theme";

type IconName = ComponentProps<typeof MaterialIcons>["name"];

export function PrincipalStatCard({
  label,
  value,
  sublabel,
  icon,
  accentColor,
  valueColor,
  onPress,
}: {
  label: string;
  value: string;
  sublabel?: string;
  icon: IconName;
  accentColor?: string;
  valueColor?: string;
  onPress?: () => void;
}) {
  const { theme, font } = useAppTheme();
  const resolvedIconColor = accentColor ?? theme.colors.primary;

  return (
    <AppCard
      tone="pure"
      accentColor={accentColor}
      onPress={onPress}
      style={{ flex: 1, minWidth: "46%", padding: 14, gap: 6 }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
        <Text
          numberOfLines={1}
          style={{
            flex: 1,
            color: theme.colors.onSurfaceVariant,
            fontSize: 11.5,
            ...font("bodyMedium"),
          }}
        >
          {label}
        </Text>
        <MaterialIcons name={icon} size={17} color={resolvedIconColor} />
      </View>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{
          color: valueColor ?? theme.colors.onSurface,
          fontSize: 20,
          fontVariant: ["tabular-nums"],
          ...font("displayBold"),
        }}
      >
        {value}
      </Text>
      {sublabel ? (
        <Text
          numberOfLines={2}
          style={{
            color: theme.colors.onSurfaceVariant,
            fontSize: 11,
            lineHeight: 15,
            ...font("bodyRegular"),
          }}
        >
          {sublabel}
        </Text>
      ) : null}
    </AppCard>
  );
}
