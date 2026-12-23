import type { CollegeSlug } from "@ddr/contracts";
import { Text, View } from "react-native";
import { useAppTheme } from "@/hooks/use-app-theme";

const LABELS: Record<CollegeSlug | "group", string> = {
  paramedical: "Paramedical",
  nursing: "Nursing",
  physiotherapy: "Physiotherapy",
  group: "All Colleges",
};

export function CollegeBadge({ slug }: { slug: CollegeSlug | "group" }) {
  const { theme } = useAppTheme();
  const palette = slug === "group" ? theme.accent : theme.college[slug];

  return (
    <View
      style={{
        alignSelf: "flex-start",
        backgroundColor: palette.container,
        borderRadius: theme.radii.full,
        paddingHorizontal: 12,
        paddingVertical: 4,
      }}
    >
      <Text
        style={{
          color: palette.onContainer,
          fontSize: theme.typography.labelSm.fontSize,
          fontWeight: "600",
          letterSpacing: theme.typography.labelSm.letterSpacing,
        }}
      >
        {LABELS[slug]}
      </Text>
    </View>
  );
}
