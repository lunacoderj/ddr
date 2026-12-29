import { MaterialIcons } from "@expo/vector-icons";
import { useEffect, useRef, type ComponentProps } from "react";
import {
  AccessibilityInfo,
  Animated,
  Platform,
  Pressable,
  Text,
  View,
} from "react-native";
import { useAppTheme } from "@/hooks/use-app-theme";
import { AppButton } from "./app-button";
import { SoftIconWell } from "./soft-surface";

type IconName = ComponentProps<typeof MaterialIcons>["name"];

export function OfflineBanner({
  visible,
  onRetry,
  checking = false,
}: {
  visible: boolean;
  onRetry?: () => void;
  checking?: boolean;
}) {
  const { theme, soft, font } = useAppTheme();
  if (!visible) return null;

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        backgroundColor: theme.semantic.warning.container,
        borderRadius: 16,
        borderCurve: "continuous",
        borderWidth: 1,
        borderColor: soft.borderHighlight,
        boxShadow: soft.shadowRaisedSm,
        paddingHorizontal: 14,
        paddingVertical: 10,
      }}
    >
      <MaterialIcons name="wifi-off" size={18} color={theme.semantic.warning.onContainer} />
      <Text
        style={{
          flex: 1,
          color: theme.semantic.warning.onContainer,
          fontSize: 12.5,
          lineHeight: 18,
          ...font("bodySemiBold"),
        }}
      >
        Cannot reach the campus API right now. Check Wi-Fi or firewall access — public baseline views remain available.
      </Text>
      {onRetry ? (
        <Pressable
          onPress={onRetry}
          disabled={checking}
          accessibilityRole="button"
          accessibilityLabel="Retry connection"
          style={{
            minHeight: 44,
            minWidth: 56,
            paddingHorizontal: 10,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 12,
          }}
        >
          <Text
            style={{
              color: theme.semantic.warning.onContainer,
              fontSize: 12.5,
              ...font("bodyBold"),
            }}
          >
            {checking ? "…" : "Retry"}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function ErrorState({
  title = "Something went wrong",
  description = "We couldn't load this information right now. Please try again.",
  referenceId,
  onRetry,
  actionLabel = "Try Again",
}: {
  title?: string;
  description?: string;
  referenceId?: string;
  onRetry?: () => void;
  actionLabel?: string;
}) {
  const { theme, soft, font } = useAppTheme();

  return (
    <View
      accessibilityRole="alert"
      style={{
        backgroundColor: soft.surfaceRaised,
        borderRadius: 22,
        borderCurve: "continuous",
        borderWidth: 1,
        borderTopColor: soft.borderHighlight,
        borderLeftColor: soft.borderHighlight,
        borderRightColor: soft.borderSubtle,
        borderBottomColor: soft.borderSubtle,
        boxShadow: soft.shadowRaised,
        padding: 18,
        gap: 14,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 13 }}>
        <SoftIconWell icon="error-outline" tone="coral" size={46} radius={16} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text
            style={{
              color: theme.colors.onSurface,
              fontSize: theme.typography.titleMd.fontSize,
              ...font("displayBold"),
            }}
          >
            {title}
          </Text>
          <Text
            selectable
            style={{
              color: theme.colors.onSurfaceVariant,
              fontSize: 13.5,
              lineHeight: 20,
              ...font("bodyRegular"),
            }}
          >
            {description}
          </Text>
          {referenceId ? (
            <Text
              selectable
              style={{
                color: theme.colors.onSurfaceVariant,
                fontSize: 12,
                marginTop: 2,
                ...font("bodySemiBold"),
              }}
            >
              Ref: {referenceId}
            </Text>
          ) : null}
        </View>
      </View>
      {onRetry ? <AppButton label={actionLabel} icon="refresh" onPress={onRetry} /> : null}
    </View>
  );
}

export function StatusBanner({
  tone = "info",
  icon,
  text,
}: {
  tone?: "info" | "warning" | "success" | "error";
  icon?: IconName;
  text: string;
}) {
  const { theme, soft, font } = useAppTheme();
  const palette =
    tone === "error"
      ? {
          bg: theme.colors.errorContainer,
          fg: theme.colors.onErrorContainer,
          defaultIcon: "error-outline" as IconName,
        }
      : tone === "warning"
        ? {
            bg: theme.semantic.warning.container,
            fg: theme.semantic.warning.onContainer,
            defaultIcon: "warning-amber" as IconName,
          }
        : tone === "success"
          ? {
              bg: theme.semantic.success.container,
              fg: theme.semantic.success.onContainer,
              defaultIcon: "check-circle" as IconName,
            }
          : {
              bg: theme.semantic.info.container,
              fg: theme.semantic.info.onContainer,
              defaultIcon: "info-outline" as IconName,
            };

  return (
    <View
      accessibilityRole={tone === "error" ? "alert" : "text"}
      style={{
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 10,
        backgroundColor: palette.bg,
        borderRadius: 16,
        borderCurve: "continuous",
        borderWidth: 1,
        borderColor: soft.borderHighlight,
        boxShadow: soft.shadowRaisedSm,
        padding: 14,
      }}
    >
      <MaterialIcons name={icon ?? palette.defaultIcon} size={19} color={palette.fg} />
      <Text
        selectable
        style={{
          flex: 1,
          color: palette.fg,
          fontSize: 12.5,
          lineHeight: 19,
          ...font("bodySemiBold"),
        }}
      >
        {text}
      </Text>
    </View>
  );
}

export function LoadingSkeleton({ count = 3 }: { count?: number }) {
  const { soft } = useAppTheme();
  const pulse = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    let active = true;
    let loop: Animated.CompositeAnimation | null = null;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (!active || reduced) {
          pulse.setValue(0.85);
          return;
        }
        loop = Animated.loop(
          Animated.sequence([
            Animated.timing(pulse, {
              toValue: 1,
              duration: 700,
              useNativeDriver: Platform.OS !== "web",
            }),
            Animated.timing(pulse, {
              toValue: 0.55,
              duration: 700,
              useNativeDriver: Platform.OS !== "web",
            }),
          ]),
        );
        loop.start();
      })
      .catch(() => {
        pulse.setValue(0.85);
      });

    return () => {
      active = false;
      loop?.stop();
    };
  }, [pulse]);

  return (
    <View accessibilityLabel="Loading content" accessibilityState={{ busy: true }} style={{ gap: 14 }}>
      {Array.from({ length: count }).map((_, idx) => (
        <Animated.View
          key={idx}
          style={{
            opacity: pulse,
            backgroundColor: soft.surfaceRaised,
            borderRadius: 22,
            borderWidth: 1,
            borderTopColor: soft.borderHighlight,
            borderLeftColor: soft.borderHighlight,
            borderRightColor: soft.borderSubtle,
            borderBottomColor: soft.borderSubtle,
            boxShadow: soft.shadowRaisedSm,
            padding: 16,
            gap: 11,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: 14,
                backgroundColor: soft.surfaceInset,
              }}
            />
            <View style={{ flex: 1, gap: 8 }}>
              <View
                style={{
                  width: 90,
                  height: 16,
                  borderRadius: 8,
                  backgroundColor: soft.surfaceInset,
                }}
              />
              <View
                style={{
                  width: "75%",
                  height: 14,
                  borderRadius: 7,
                  backgroundColor: soft.surfaceInset,
                }}
              />
            </View>
          </View>
          <View
            style={{
              width: "100%",
              height: 12,
              borderRadius: 6,
              backgroundColor: soft.surfaceInset,
            }}
          />
        </Animated.View>
      ))}
    </View>
  );
}
