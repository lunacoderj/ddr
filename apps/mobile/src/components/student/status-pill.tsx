import { Text, View } from "react-native";
import { useAppTheme } from "@/hooks/use-app-theme";
import type { StudentTone } from "@/lib/student-portal";

export function StatusPill({
  label,
  tone = "neutral",
  compact = false,
}: {
  label: string;
  tone?: StudentTone;
  compact?: boolean;
}) {
  const { theme, font } = useAppTheme();

  let bg = theme.colors.surfaceContainer;
  let fg = theme.colors.onSurfaceVariant;

  switch (tone) {
    case "success":
      bg = theme.semantic.success.container;
      fg = theme.semantic.success.onContainer;
      break;
    case "error":
      bg = theme.colors.errorContainer;
      fg = theme.colors.onErrorContainer;
      break;
    case "warning":
      bg = theme.semantic.warning.container;
      fg = theme.semantic.warning.onContainer;
      break;
    case "info":
      bg = theme.semantic.info.container;
      fg = theme.semantic.info.onContainer;
      break;
    case "violet":
    case "purple":
      bg = theme.college.paramedical.container;
      fg = theme.college.paramedical.onContainer;
      break;
    case "teal":
      bg = theme.college.nursing.container;
      fg = theme.college.nursing.onContainer;
      break;
    case "blue":
      bg = theme.college.physiotherapy.container;
      fg = theme.college.physiotherapy.onContainer;
      break;
    case "gold":
      bg = theme.semantic.goldCrest.container;
      fg = theme.semantic.goldCrest.onContainer;
      break;
    case "coral":
      bg = theme.semantic.coralRose.container;
      fg = theme.semantic.coralRose.onContainer;
      break;
    default:
      break;
  }

  return (
    <View
      style={{
        alignSelf: "flex-start",
        paddingHorizontal: compact ? 9 : 11,
        paddingVertical: compact ? 3 : 5,
        borderRadius: theme.radii.full,
        backgroundColor: bg,
      }}
    >
      <Text
        numberOfLines={1}
        style={{
          color: fg,
          fontSize: compact ? 11 : 12,
          letterSpacing: 0.1,
          ...font("bodyBold"),
        }}
      >
        {label}
      </Text>
    </View>
  );
}
