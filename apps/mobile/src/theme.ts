import { getCollegeAccent, getNativeTheme, type ColorScheme, type NativeTheme } from "@ddr/design-tokens";

export type { ColorScheme, NativeTheme };
export { getCollegeAccent, getNativeTheme };

export function getAppTheme(scheme: ColorScheme): NativeTheme {
  return getNativeTheme(scheme);
}
