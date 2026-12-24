import type { CollegeSlug } from "@ddr/contracts";
import { Text, View } from "react-native";
import { useAppTheme } from "@/hooks/use-app-theme";

const LABELS: Record<CollegeSlug | "group", string> = {
  paramedical: "Paramedical",
  nursing: "Nursing",
  physiotherapy: "Physiotherapy",
  group: "DDR Group",
};

export function CollegeBadge({
  slug,
  onHero = false,
}: {
  slug: CollegeSlug | "group";
  onHero?: boolean;
}) {
  const { theme, soft, font } = useAppTheme();
  const palette = slug === "group" ? theme.accent : theme.college[slug];

  return (
    <View
      style={{
        alignSelf: "flex-start",
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        backgroundColor: onHero ? soft.heroBadgeBg : palette.container,
        borderRadius: theme.radii.full,
        paddingHorizontal: 11,
        paddingVertical: 5,
        borderWidth: 1,
        borderColor: onHero ? "rgba(255,255,255,0.22)" : soft.borderHighlight,
        boxShadow: onHero ? undefined : soft.shadowRaisedSm,
      }}
    >
      <View
        style={{
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: onHero ? "#FCD34D" : palette.primary,
        }}
      />
      <Text
        style={{
          color: onHero ? soft.heroBadgeText : palette.onContainer,
          fontSize: 11.5,
          letterSpacing: 0.25,
          ...font("bodyBold"),
        }}
      >
        {LABELS[slug]}
      </Text>
    </View>
  );
}
