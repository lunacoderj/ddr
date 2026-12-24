import { MaterialIcons } from "@expo/vector-icons";
import { useState } from "react";
import { ActivityIndicator, Image, View, type ImageStyle } from "react-native";
import { useAppTheme } from "@/hooks/use-app-theme";

export function SafeImage({
  uri,
  alt,
  height = 180,
  style,
}: {
  uri: string;
  alt: string;
  height?: number;
  style?: ImageStyle;
}) {
  const { theme } = useAppTheme();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  if (failed || !uri) {
    return (
      <View
        accessibilityLabel={alt}
        style={[
          {
            height,
            borderRadius: theme.radii.md,
            backgroundColor: theme.colors.surfaceContainer,
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 1,
            borderColor: theme.colors.outlineVariant,
          },
          style,
        ]}
      >
        <MaterialIcons name="broken-image" size={28} color={theme.colors.onSurfaceVariant} />
      </View>
    );
  }

  return (
    <View
      style={{
        height,
        borderRadius: theme.radii.md,
        overflow: "hidden",
        backgroundColor: theme.colors.surfaceContainer,
      }}
    >
      <Image
        source={{ uri }}
        accessibilityLabel={alt}
        resizeMode="cover"
        onLoadEnd={() => setLoading(false)}
        onError={() => {
          setLoading(false);
          setFailed(true);
        }}
        style={[{ width: "100%", height: "100%" }, style]}
      />
      {loading ? (
        <View
          style={{
            position: "absolute",
            inset: 0,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: theme.colors.surfaceContainer,
          }}
        >
          <ActivityIndicator size="small" color={theme.colors.primary} />
        </View>
      ) : null}
    </View>
  );
}
