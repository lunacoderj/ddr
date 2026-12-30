import { MaterialIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme } from "@/hooks/use-app-theme";

type IconName = ComponentProps<typeof MaterialIcons>["name"];

interface TabRoute {
  key: string;
  name: string;
  params?: object;
}

interface FloatingTabBarProps {
  state: {
    index: number;
    routes: TabRoute[];
  };
  descriptors: Record<
    string,
    { options: { tabBarLabel?: unknown; title?: string } } | undefined
  >;
  emitter: {
    emit: (options: {
      type: "tabPress" | "tabLongPress";
      target: string;
      canPreventDefault?: boolean;
    }) => unknown;
  };
  navigateToTab: (routeKey: string) => void;
  insets?: { bottom: number };
}

const TAB_ICONS: Record<string, { active: IconName; inactive: IconName }> = {
  home: { active: "home", inactive: "home" },
  colleges: { active: "school", inactive: "school" },
  courses: { active: "menu-book", inactive: "menu-book" },
  notices: { active: "notifications", inactive: "notifications-none" },
  attendance: { active: "fact-check", inactive: "fact-check" },
  history: { active: "history", inactive: "history" },
  fees: { active: "account-balance-wallet", inactive: "account-balance-wallet" },
  finance: { active: "account-balance-wallet", inactive: "account-balance-wallet" },
  notifications: { active: "notifications", inactive: "notifications-none" },
  security: { active: "verified-user", inactive: "verified-user" },
  audit: { active: "history", inactive: "history" },
  system: { active: "dns", inactive: "dns" },
  more: { active: "grid-view", inactive: "grid-view" },
};

/**
 * Floating rounded Soft UI bottom navigation dock.
 * - Matches Expo SDK 58 / React Navigation 8 `tabBar` props (`emitter`, `navigateToTab`, `insets`).
 * - Maintains strict safe-area clearance and 48px+ touch targets.
 */
export function FloatingTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets: propInsets,
}: FloatingTabBarProps) {
  const { soft, font, scheme } = useAppTheme();
  const safeInsets = useSafeAreaInsets();
  const bottomOffset = Math.max(12, (propInsets?.bottom ?? safeInsets.bottom) + 6);

  const compact = state.routes.length >= 6;

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: bottomOffset,
        alignItems: "center",
        paddingHorizontal: compact ? 10 : 14,
      }}
    >
      <View
        accessibilityRole="tablist"
        style={{
          width: "100%",
          maxWidth: compact ? 540 : 500,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          backgroundColor: soft.floatingBarBg,
          borderRadius: 28,
          borderCurve: "continuous",
          paddingHorizontal: compact ? 5 : 8,
          paddingVertical: 7,
          borderWidth: 1,
          borderTopColor: soft.borderHighlight,
          borderLeftColor: soft.borderHighlight,
          borderRightColor: soft.floatingBarBorder,
          borderBottomColor: soft.borderSubtle,
          boxShadow: soft.shadowRaisedLg,
          elevation: Platform.OS === "android" ? soft.elevationFloating : 0,
        }}
      >
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key] ?? { options: {} };
          const label =
            typeof options.tabBarLabel === "string"
              ? options.tabBarLabel
              : typeof options.title === "string"
                ? options.title
                : route.name;

          const isFocused = state.index === index;
          const icons = TAB_ICONS[route.name] ?? { active: "circle", inactive: "circle" };

          const onPress = () => {
            const event = emitter.emit({
              type: "tabPress",
              target: route.key,
              canPreventDefault: true,
            });
            const prevented =
              typeof event === "object" &&
              event !== null &&
              "defaultPrevented" in event &&
              Boolean((event as { defaultPrevented?: boolean }).defaultPrevented);
            if (!isFocused && !prevented) {
              navigateToTab(route.key);
            }
          };

          const onLongPress = () => {
            emitter.emit({
              type: "tabLongPress",
              target: route.key,
            });
          };

          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: isFocused }}
              accessibilityLabel={label}
              onPress={onPress}
              onLongPress={onLongPress}
              style={({ pressed }) => ({
                flex: 1,
                minHeight: 50,
                borderRadius: 22,
                borderCurve: "continuous",
                alignItems: "center",
                justifyContent: "center",
                gap: 2,
                paddingVertical: 6,
                paddingHorizontal: compact ? 2 : 4,
                backgroundColor: isFocused ? soft.floatingBarActiveBg : "transparent",
                borderWidth: isFocused ? 1 : 0,
                borderColor: isFocused
                  ? scheme === "dark"
                    ? "rgba(196, 181, 253, 0.22)"
                    : "rgba(124, 58, 237, 0.14)"
                  : "transparent",
                boxShadow: isFocused ? soft.shadowRaisedSm : undefined,
                transform: [{ scale: pressed ? 0.93 : 1 }],
              })}
            >
              <MaterialIcons
                name={isFocused ? icons.active : icons.inactive}
                size={compact ? 19 : 21}
                color={isFocused ? soft.floatingBarActiveText : soft.floatingBarInactiveText}
              />
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit={compact}
                minimumFontScale={0.82}
                style={{
                  fontSize: compact ? 9.5 : 10.5,
                  color: isFocused ? soft.floatingBarActiveText : soft.floatingBarInactiveText,
                  ...font(isFocused ? "bodyBold" : "bodyMedium"),
                }}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
