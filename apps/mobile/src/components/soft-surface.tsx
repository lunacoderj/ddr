import { MaterialIcons } from "@expo/vector-icons";
import type { ComponentProps, ReactNode } from "react";
import { Pressable, Text, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useResponsive } from "@/hooks/use-responsive";

type IconName = ComponentProps<typeof MaterialIcons>["name"];

export type SoftTone =
  | "violet"
  | "purple"
  | "blue"
  | "teal"
  | "gold"
  | "coral"
  | "success"
  | "neutral";

export function useTonePalette(tone: SoftTone) {
  const { theme } = useAppTheme();
  switch (tone) {
    case "purple":
      return theme.college.paramedical;
    case "teal":
      return theme.college.nursing;
    case "blue":
      return theme.college.physiotherapy;
    case "gold":
      return theme.semantic.goldCrest;
    case "coral":
      return theme.semantic.coralRose;
    case "success":
      return theme.semantic.success;
    case "neutral":
      return {
        primary: theme.colors.onSurfaceVariant,
        container: theme.colors.surfaceContainer,
        onContainer: theme.colors.onSurface,
      };
    default:
      return theme.accent;
  }
}

/**
 * Reusable Neumorphic raised/inset/floating container.
 * Uses multi-shadow `boxShadow` plus subtle beveled borders so both
 * New Architecture Android and web previews render realistic Soft UI depth.
 */
export function SoftSurface({
  children,
  variant = "raised",
  radius = 22,
  style,
}: {
  children: ReactNode;
  variant?: "raised" | "raisedSm" | "pure" | "inset" | "floating";
  radius?: number;
  style?: ViewStyle;
}) {
  const { soft } = useAppTheme();

  const backgroundColor =
    variant === "inset"
      ? soft.surfaceInset
      : variant === "pure"
        ? soft.surfacePure
        : variant === "floating"
          ? soft.floatingBarBg
          : soft.surfaceRaised;

  const boxShadow =
    variant === "inset"
      ? soft.shadowInset
      : variant === "raisedSm"
        ? soft.shadowRaisedSm
        : variant === "floating"
          ? soft.shadowRaisedLg
          : soft.shadowRaised;

  return (
    <View
      style={[
        {
          backgroundColor,
          borderRadius: radius,
          borderCurve: "continuous",
          borderWidth: 1,
          borderTopColor: variant === "inset" ? soft.borderSubtle : soft.borderHighlight,
          borderLeftColor: variant === "inset" ? soft.borderSubtle : soft.borderHighlight,
          borderRightColor: variant === "inset" ? soft.borderHighlight : soft.borderSubtle,
          borderBottomColor: variant === "inset" ? soft.borderHighlight : soft.borderSubtle,
          boxShadow,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/**
 * Colorful 3D-layered rounded icon well inspired by modern Soft UI dashboards.
 */
export function SoftIconWell({
  icon,
  tone = "violet",
  size = 44,
  iconSize,
  filled = false,
  radius,
}: {
  icon: IconName;
  tone?: SoftTone;
  size?: number;
  iconSize?: number;
  filled?: boolean;
  radius?: number;
}) {
  const { soft, scheme } = useAppTheme();
  const palette = useTonePalette(tone);
  const resolvedIconSize = iconSize ?? Math.round(size * 0.48);
  const resolvedRadius = radius ?? Math.round(size * 0.34);

  const bg = filled ? palette.primary : palette.container;
  const fg = filled ? (scheme === "dark" ? "#110F1D" : "#FFFFFF") : palette.primary;

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: resolvedRadius,
        borderCurve: "continuous",
        backgroundColor: bg,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderTopColor: filled
          ? "rgba(255,255,255,0.34)"
          : soft.borderHighlight,
        borderLeftColor: filled
          ? "rgba(255,255,255,0.28)"
          : soft.borderHighlight,
        borderRightColor: "rgba(0,0,0,0.06)",
        borderBottomColor: "rgba(0,0,0,0.10)",
        boxShadow: soft.shadowRaisedSm,
        overflow: "hidden",
      }}
    >
      {/* Subtle inner top sheen for soft 3D depth */}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: -size * 0.28,
          left: -size * 0.14,
          width: size * 0.9,
          height: size * 0.56,
          borderRadius: size,
          backgroundColor: filled
            ? "rgba(255,255,255,0.18)"
            : scheme === "dark"
              ? "rgba(255,255,255,0.08)"
              : "rgba(255,255,255,0.52)",
        }}
      />
      <MaterialIcons name={icon} size={resolvedIconSize} color={fg} />
    </View>
  );
}

/**
 * DDR institutional crest emblem (vector mark with soft layered bezel — zero external logo invented).
 */
export function DdrLogoMark({ size = 48 }: { size?: number }) {
  const { soft } = useAppTheme();
  const radius = Math.round(size * 0.32);

  return (
    <View
      accessibilityLabel="DDR Group of Institutions emblem"
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        borderCurve: "continuous",
        backgroundColor: soft.brandPrimary,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1.5,
        borderTopColor: "rgba(255,255,255,0.32)",
        borderLeftColor: "rgba(255,255,255,0.24)",
        borderRightColor: "rgba(0,0,0,0.16)",
        borderBottomColor: "rgba(0,0,0,0.22)",
        boxShadow: soft.shadowPrimary,
        overflow: "hidden",
      }}
    >
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: -size * 0.35,
          right: -size * 0.2,
          width: size * 0.9,
          height: size * 0.9,
          borderRadius: size,
          backgroundColor: "rgba(124, 58, 237, 0.45)",
        }}
      />
      <MaterialIcons name="school" size={Math.round(size * 0.54)} color="#FFFFFF" />
    </View>
  );
}

/**
 * Tactile circular theme toggle button matching the Soft UI surface style.
 */
export function SoftThemeToggle({ onHero = false }: { onHero?: boolean }) {
  const { scheme, toggleScheme, soft, theme } = useAppTheme();

  return (
    <Pressable
      onPress={toggleScheme}
      accessibilityRole="button"
      accessibilityLabel={`Switch to ${scheme === "dark" ? "light" : "dark"} theme`}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: onHero ? "rgba(255,255,255,0.18)" : soft.surfacePure,
        borderWidth: 1,
        borderTopColor: onHero ? "rgba(255,255,255,0.34)" : soft.borderHighlight,
        borderLeftColor: onHero ? "rgba(255,255,255,0.28)" : soft.borderHighlight,
        borderRightColor: onHero ? "rgba(255,255,255,0.10)" : soft.borderSubtle,
        borderBottomColor: onHero ? "rgba(255,255,255,0.10)" : soft.borderSubtle,
        boxShadow: onHero ? undefined : soft.shadowRaisedSm,
        transform: [{ scale: pressed ? 0.92 : 1 }],
      })}
    >
      <MaterialIcons
        name={scheme === "dark" ? "light-mode" : "dark-mode"}
        size={20}
        color={onHero ? "#FFFFFF" : theme.colors.primary}
      />
    </Pressable>
  );
}

/**
 * Curved layered purple hero section used across Public Home, Colleges, Courses,
 * Notices, Admissions, More, and Detail screens for cohesive Soft UI identity.
 */
export function CurvedHero({
  title,
  subtitle,
  eyebrow,
  accentColor,
  trailing,
  showBack = false,
  onBack,
  children,
  includeSafeTop = true,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: ReactNode;
  accentColor?: string;
  trailing?: ReactNode;
  showBack?: boolean;
  onBack?: () => void;
  children?: ReactNode;
  includeSafeTop?: boolean;
}) {
  const { soft, font } = useAppTheme();
  const { horizontalPadding, contentMaxWidth, isTablet } = useResponsive();
  const insets = useSafeAreaInsets();
  const topPad = includeSafeTop ? Math.max(16, insets.top + 8) : 16;

  return (
    <View
      style={{
        backgroundColor: accentColor ?? soft.heroBg,
        borderBottomLeftRadius: isTablet ? 36 : 30,
        borderBottomRightRadius: isTablet ? 36 : 30,
        overflow: "hidden",
        paddingTop: topPad,
        paddingBottom: 38,
        paddingHorizontal: horizontalPadding,
        boxShadow: soft.shadowPrimary,
      }}
    >
      {/* Soft abstract layered decorative shapes — zero heavy gradients or clutter */}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: -70,
          right: -50,
          width: 220,
          height: 220,
          borderRadius: 110,
          backgroundColor: soft.heroOrbA,
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          bottom: -90,
          left: -40,
          width: 200,
          height: 200,
          borderRadius: 100,
          backgroundColor: soft.heroOrbB,
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: 28,
          left: "42%",
          width: 96,
          height: 96,
          borderRadius: 48,
          backgroundColor: "rgba(255,255,255,0.06)",
        }}
      />

      <View
        style={{
          width: "100%",
          maxWidth: contentMaxWidth,
          alignSelf: "center",
          gap: 12,
        }}
      >
        {(showBack || trailing || eyebrow) ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              minHeight: 44,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
              {showBack && onBack ? (
                <Pressable
                  onPress={onBack}
                  accessibilityRole="button"
                  accessibilityLabel="Go back"
                  style={({ pressed }) => ({
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: "rgba(255,255,255,0.18)",
                    borderWidth: 1,
                    borderColor: "rgba(255,255,255,0.24)",
                    transform: [{ scale: pressed ? 0.92 : 1 }],
                  })}
                >
                  <MaterialIcons name="arrow-back" size={22} color="#FFFFFF" />
                </Pressable>
              ) : null}
              {eyebrow ? <View style={{ flexShrink: 1 }}>{eyebrow}</View> : null}
            </View>
            {trailing ? <View>{trailing}</View> : null}
          </View>
        ) : null}

        <View style={{ gap: 6 }}>
          <Text
            style={{
              color: soft.heroText,
              fontSize: isTablet ? 30 : 25,
              lineHeight: isTablet ? 36 : 31,
              letterSpacing: -0.3,
              ...font("displayBold"),
            }}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={{
                color: soft.heroSubtext,
                fontSize: 14,
                lineHeight: 20,
                maxWidth: 620,
                ...font("bodyRegular"),
              }}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        {children}
      </View>
    </View>
  );
}
