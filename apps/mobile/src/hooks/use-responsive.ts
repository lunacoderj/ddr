import { useWindowDimensions } from "react-native";

export interface ResponsiveLayout {
  width: number;
  height: number;
  /** Very small Android devices (< 360dp wide) */
  isCompact: boolean;
  /** Tablet / foldable inner screen (>= 768dp wide) */
  isTablet: boolean;
  /** Recommended horizontal page padding */
  horizontalPadding: number;
  /** Max content width so tablets stay readable instead of over-stretched */
  contentMaxWidth: number;
  /** Suggested card grid column count */
  gridColumns: number;
}

export function useResponsive(): ResponsiveLayout {
  const { width, height } = useWindowDimensions();
  const isCompact = width < 360;
  const isTablet = width >= 768;

  return {
    width,
    height,
    isCompact,
    isTablet,
    horizontalPadding: isTablet ? 24 : isCompact ? 12 : 16,
    contentMaxWidth: isTablet ? 960 : width,
    gridColumns: width >= 900 ? 3 : isTablet ? 2 : 1,
  };
}
