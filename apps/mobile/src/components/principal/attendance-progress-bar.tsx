import { Text, View } from "react-native";
import { useAppTheme } from "@/hooks/use-app-theme";

/**
 * Accessible horizontal progress visualization — always accompanied by explicit text
 * (never communicates attendance or collection percentage via color alone).
 */
export function AttendanceProgressBar({
  label,
  pct,
  meta,
  color,
}: {
  label: string;
  pct: number | null;
  meta: string;
  color: string;
}) {
  const { theme, soft, font } = useAppTheme();
  const clamped = pct === null ? 0 : Math.max(0, Math.min(100, pct));

  return (
    <View style={{ gap: 5 }} accessibilityLabel={`${label}: ${pct === null ? "No data" : `${pct}%`}. ${meta}`}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <Text style={{ color: theme.colors.onSurface, fontSize: 12.5, ...font("bodyBold") }}>
          {label}
        </Text>
        <Text
          style={{
            color: theme.colors.onSurface,
            fontSize: 12.5,
            fontVariant: ["tabular-nums"],
            ...font("bodyBold"),
          }}
        >
          {pct === null ? "—" : `${pct.toFixed(1)}%`}
        </Text>
      </View>
      <View
        style={{
          height: 8,
          borderRadius: 4,
          backgroundColor: soft.surfaceInset,
          overflow: "hidden",
        }}
      >
        <View
          style={{
            height: "100%",
            width: `${clamped}%`,
            borderRadius: 4,
            backgroundColor: color,
          }}
        />
      </View>
      <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyRegular") }}>
        {meta}
      </Text>
    </View>
  );
}
