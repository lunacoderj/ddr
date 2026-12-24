import { COLLEGE_LABELS, COLLEGE_SLUGS, type CollegeSlug } from "@ddr/contracts";
import { MaterialIcons } from "@expo/vector-icons";
import { Pressable, Text, TextInput, View } from "react-native";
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
  const { theme, soft, scheme, font } = useAppTheme();
  const hasFilters = selected !== "all" || query.trim().length > 0;
  const options: Array<{ slug: CollegeSlug | "all"; label: string }> = [
    { slug: "all", label: "All Colleges" },
    ...COLLEGE_SLUGS.map((slug) => ({ slug, label: COLLEGE_LABELS[slug] })),
  ];

  return (
    <View style={{ gap: 12 }}>
      {/* Inset Neumorphic Search Well */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          minHeight: 50,
          paddingLeft: 16,
          paddingRight: 6,
          borderRadius: 18,
          borderCurve: "continuous",
          borderWidth: 1,
          borderTopColor: soft.borderSubtle,
          borderLeftColor: soft.borderSubtle,
          borderRightColor: soft.borderHighlight,
          borderBottomColor: soft.borderHighlight,
          backgroundColor: soft.surfaceInset,
          boxShadow: soft.shadowInset,
          gap: 10,
        }}
      >
        <MaterialIcons name="search" size={20} color={theme.colors.primary} />
        <TextInput
          value={query}
          onChangeText={onQuery}
          placeholder={placeholder}
          placeholderTextColor={theme.colors.onSurfaceVariant}
          accessibilityLabel={placeholder}
          style={{
            flex: 1,
            color: theme.colors.onSurface,
            fontSize: 15,
            paddingVertical: 10,
            ...font("bodyRegular"),
          }}
        />
        {query.length > 0 ? (
          <Pressable
            onPress={() => onQuery("")}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 22,
              transform: [{ scale: pressed ? 0.9 : 1 }],
            })}
          >
            <MaterialIcons name="close" size={18} color={theme.colors.onSurfaceVariant} />
          </Pressable>
        ) : null}
      </View>

      {/* Soft UI Raised / Active Filter Chips */}
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: 8,
          alignItems: "center",
        }}
      >
        {options.map((opt) => {
          const active = selected === opt.slug;
          const accent = opt.slug === "all" ? null : theme.college[opt.slug];
          const activeBg = accent
            ? accent.primary
            : scheme === "dark"
              ? soft.brandViolet
              : soft.brandPrimary;

          return (
            <Pressable
              key={opt.slug}
              onPress={() => onSelect(opt.slug)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => ({
                minHeight: 44,
                paddingHorizontal: 15,
                borderRadius: theme.radii.full,
                backgroundColor: active ? activeBg : soft.surfacePure,
                borderWidth: 1,
                borderTopColor: active ? "rgba(255,255,255,0.28)" : soft.borderHighlight,
                borderLeftColor: active ? "rgba(255,255,255,0.22)" : soft.borderHighlight,
                borderRightColor: active ? "rgba(0,0,0,0.12)" : soft.borderSubtle,
                borderBottomColor: active ? "rgba(0,0,0,0.18)" : soft.borderSubtle,
                boxShadow: active ? soft.shadowPrimary : soft.shadowRaisedSm,
                justifyContent: "center",
                transform: [{ scale: pressed ? 0.95 : 1 }],
              })}
            >
              <Text
                style={{
                  color: active ? "#FFFFFF" : theme.colors.onSurface,
                  fontSize: 12.5,
                  ...font("bodyBold"),
                }}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}

        {hasFilters ? (
          <Pressable
            onPress={() => {
              onSelect("all");
              onQuery("");
            }}
            accessibilityRole="button"
            accessibilityLabel="Clear all filters"
            style={({ pressed }) => ({
              minHeight: 44,
              paddingHorizontal: 12,
              justifyContent: "center",
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text
              style={{
                color: soft.brandBlue,
                fontSize: 12.5,
                ...font("bodyBold"),
              }}
            >
              Clear filters
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
