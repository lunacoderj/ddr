import type { ReactNode } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useNetworkStatus } from "@/hooks/use-network-status";
import { useResponsive } from "@/hooks/use-responsive";
import { OfflineBanner } from "./status-states";

export function ScreenContainer({
  children,
  hero,
  fixedHeader,
  refreshing = false,
  onRefresh,
  keyboardShouldPersistTaps,
  paddingBottom,
  hasFloatingTabBar = false,
  overlapHero = true,
  gap,
}: {
  children: ReactNode;
  hero?: ReactNode;
  /** Optional navigation bar pinned above the ScrollView (does not scroll away). */
  fixedHeader?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  keyboardShouldPersistTaps?: "always" | "never" | "handled";
  paddingBottom?: number;
  hasFloatingTabBar?: boolean;
  overlapHero?: boolean;
  gap?: number;
}) {
  const { soft, theme } = useAppTheme();
  const { horizontalPadding, contentMaxWidth } = useResponsive();
  const { isOffline, checking, recheck } = useNetworkStatus();
  const insets = useSafeAreaInsets();

  const resolvedBottom =
    paddingBottom ?? (hasFloatingTabBar ? Math.max(108, insets.bottom + 98) : Math.max(36, insets.bottom + 24));

  const scrollBody = (
    <ScrollView
      keyboardShouldPersistTaps={keyboardShouldPersistTaps}
      contentInsetAdjustmentBehavior="never"
      showsVerticalScrollIndicator={false}
      style={{ flex: 1, backgroundColor: soft.canvas }}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.colors.primary}
            colors={[theme.colors.primary]}
          />
        ) : undefined
      }
      contentContainerStyle={{
        paddingBottom: resolvedBottom,
        flexGrow: 1,
      }}
    >
      {hero ? hero : null}

      <View
        style={{
          width: "100%",
          maxWidth: contentMaxWidth,
          alignSelf: "center",
          paddingHorizontal: horizontalPadding,
          paddingTop: hero ? (overlapHero ? 0 : 18) : horizontalPadding,
          marginTop: hero && overlapHero ? -22 : 0,
          gap: gap ?? theme.spacing.gutterMd,
        }}
      >
        <OfflineBanner visible={isOffline} checking={checking} onRetry={() => void recheck()} />
        {children}
      </View>
    </ScrollView>
  );

  if (fixedHeader) {
    return (
      <View style={{ flex: 1, backgroundColor: soft.canvas }}>
        <View style={{ zIndex: 20 }}>{fixedHeader}</View>
        {scrollBody}
      </View>
    );
  }

  return scrollBody;
}
