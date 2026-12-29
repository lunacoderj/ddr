import { Pressable, ScrollView, Text, View } from "react-native";
import { useAppTheme } from "@/hooks/use-app-theme";
import {
  PRINCIPAL_COLLEGES,
  type PrincipalCollegeFilter,
} from "@/lib/principal-portal";

export function CollegeSelector({
  value,
  onChange,
  includeAll = true,
}: {
  value: PrincipalCollegeFilter;
  onChange: (next: PrincipalCollegeFilter) => void;
  includeAll?: boolean;
}) {
  const { theme, soft, font } = useAppTheme();

  const items: Array<{ key: PrincipalCollegeFilter; label: string; accent?: string }> = [
    ...(includeAll ? [{ key: "all" as const, label: "All Colleges" }] : []),
    ...PRINCIPAL_COLLEGES.map((c) => ({
      key: c.slug,
      label: c.shortLabel,
      accent: c.accentHex,
    })),
  ];

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
      accessibilityRole="tablist"
    >
      {items.map((item) => {
        const selected = value === item.key;
        const activeBg =
          item.key === "all"
            ? theme.colors.primary
            : theme.college[item.key].primary;
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={item.label}
            onPress={() => onChange(item.key)}
            style={({ pressed }) => ({
              minHeight: 42,
              paddingHorizontal: 14,
              borderRadius: 14,
              borderCurve: "continuous",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              backgroundColor: selected ? activeBg : soft.surfacePure,
              borderWidth: 1,
              borderColor: selected ? activeBg : soft.borderSubtle,
              boxShadow: selected ? soft.shadowRaisedSm : undefined,
              opacity: pressed ? 0.88 : 1,
            })}
          >
            {item.key !== "all" && !selected ? (
              <View
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 4,
                  backgroundColor: item.accent,
                }}
              />
            ) : null}
            <Text
              numberOfLines={1}
              style={{
                fontSize: 12.5,
                color: selected ? "#FFFFFF" : theme.colors.onSurface,
                ...font(selected ? "bodyBold" : "bodyMedium"),
              }}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
