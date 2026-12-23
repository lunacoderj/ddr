import { COLLEGE_LABELS, COLLEGE_SLUGS, type CollegeSlug } from "@ddr/contracts";
import { MaterialIcons } from "@expo/vector-icons";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useAppTheme } from "@/hooks/use-app-theme";

export function FilterBar({
  selected,
  onSelect,
  query,
  onQuery,
  placeholder,
}: {
  selected: CollegeSlug | "all";
  onSelect: (next: CollegeSlug | "all") => void;
  query: string;
  onQuery: (next: string) => void;
  placeholder: string;
}) {
  const { theme } = useAppTheme();
  const options: Array<{ slug: CollegeSlug | "all"; label: string }> = [
    { slug: "all", label: "All Colleges" },
    ...COLLEGE_SLUGS.map((slug) => ({ slug, label: COLLEGE_LABELS[slug] })),
  ];

  return (
    <View style={{ gap: 12 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          minHeight: 48,
          paddingHorizontal: 12,
          borderRadius: theme.radii.md,
          borderCurve: "continuous",
          borderWidth: 1,
          borderColor: theme.colors.outlineVariant,
          backgroundColor: theme.colors.surfaceContainerLowest,
          gap: 8,
        }}
      >
        <MaterialIcons name="search" size={20} color={theme.colors.onSurfaceVariant} />
        <TextInput
          value={query}
          onChangeText={onQuery}
          placeholder={placeholder}
          placeholderTextColor={theme.colors.onSurfaceVariant}
          accessibilityLabel={placeholder}
          style={{
            flex: 1,
            color: theme.colors.onSurface,
            fontSize: theme.typography.bodyLg.fontSize,
            paddingVertical: 10,
          }}
        />
        {query.length > 0 ? (
          <Pressable
            onPress={() => onQuery("")}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            style={{
              width: 36,
              height: 36,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: theme.radii.full,
            }}
          >
            <MaterialIcons name="close" size={18} color={theme.colors.onSurfaceVariant} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingRight: 4 }}
      >
        {options.map((opt) => {
          const active = selected === opt.slug;
          return (
            <Pressable
              key={opt.slug}
              onPress={() => onSelect(opt.slug)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={{
                minHeight: 40,
                paddingHorizontal: 16,
                borderRadius: theme.radii.full,
                backgroundColor: active
                  ? theme.colors.primary
                  : theme.colors.surfaceContainerLow,
                borderWidth: active ? 0 : 1,
                borderColor: theme.colors.outlineVariant,
                justifyContent: "center",
              }}
            >
              <Text
                style={{
                  color: active ? theme.colors.onPrimary : theme.colors.onSurface,
                  fontSize: theme.typography.labelMd.fontSize,
                  fontWeight: "600",
                }}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
