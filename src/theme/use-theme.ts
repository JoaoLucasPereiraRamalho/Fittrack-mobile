import { useColorScheme } from "react-native";
import {
  palettes,
  radii,
  spacing,
  typography,
  type ColorScheme,
  type ThemeColors,
} from "./tokens";

export interface Theme {
  scheme: ColorScheme;
  colors: ThemeColors;
  spacing: typeof spacing;
  radii: typeof radii;
  typography: typeof typography;
}

export function getTheme(scheme: ColorScheme): Theme {
  return { scheme, colors: palettes[scheme], spacing, radii, typography };
}

export function useTheme(): Theme {
  return getTheme(useColorScheme() === "dark" ? "dark" : "light");
}
