import { useEffect, useRef, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Platform, type ViewStyle } from "react-native";

/**
 * Subtle, zero-dependency entrance animation honoring system reduced-motion preferences.
 */
export function FadeInView({
  children,
  delay = 0,
  style,
}: {
  children: ReactNode;
  delay?: number;
  style?: ViewStyle;
}) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(8)).current;

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (!active) return;
        if (reduced) {
          opacity.setValue(1);
          translateY.setValue(0);
          return;
        }
        Animated.parallel([
          Animated.timing(opacity, {
            toValue: 1,
            duration: 220,
            delay,
            useNativeDriver: Platform.OS !== "web",
          }),
          Animated.timing(translateY, {
            toValue: 0,
            duration: 220,
            delay,
            useNativeDriver: Platform.OS !== "web",
          }),
        ]).start();
      })
      .catch(() => {
        opacity.setValue(1);
        translateY.setValue(0);
      });

    return () => {
      active = false;
    };
  }, [delay, opacity, translateY]);

  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}
