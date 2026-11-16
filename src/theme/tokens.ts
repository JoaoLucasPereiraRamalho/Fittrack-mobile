// TODO(design): substituir pelos valores aprovados do design system.
export const palettes = {
  light: {
    surface: "#ffffff",
    surfaceMuted: "#f5f5f5",
    text: "#171717",
    textMuted: "#525252",
    border: "#d4d4d4",
    primary: "#404040",
    primaryContrast: "#ffffff",
    success: "#166534",
    warning: "#854d0e",
    error: "#b91c1c",
    focus: "#2563eb",
  },
  dark: {
    surface: "#171717",
    surfaceMuted: "#262626",
    text: "#f5f5f5",
    textMuted: "#a3a3a3",
    border: "#404040",
    primary: "#e5e5e5",
    primaryContrast: "#171717",
    success: "#4ade80",
    warning: "#facc15",
    error: "#f87171",
    focus: "#60a5fa",
  },
} as const;

export type ColorScheme = keyof typeof palettes;
export type ThemeColors = { [K in keyof (typeof palettes)["light"]]: string };

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radii = {
  sm: 4,
  md: 8,
  lg: 12,
} as const;

export const typography = {
  title: { fontSize: 24, lineHeight: 32, fontWeight: "700" },
  subtitle: { fontSize: 18, lineHeight: 26, fontWeight: "600" },
  body: { fontSize: 16, lineHeight: 24, fontWeight: "400" },
  label: { fontSize: 14, lineHeight: 20, fontWeight: "600" },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: "400" },
} as const;

export type TypographyVariant = keyof typeof typography;

export const minTouchTarget = 44;
