// Valores do design system (docs/fittrack-figma/tokens.json); o tema escuro é derivado deles.
export const palettes = {
  light: {
    surface: "#ffffff",
    surfaceMuted: "#f3f5f9",
    soft: "#eef1f6",
    text: "#0e1830",
    textSecondary: "#3a455c",
    textMuted: "#5b6478",
    border: "#e4e8f0",
    primary: "#1f6feb",
    primaryPressed: "#1858bc",
    primarySoft: "#dce9fd",
    primaryLight: "#6fb1ff",
    primaryContrast: "#ffffff",
    ink: "#0e1830",
    ink2: "#19284a",
    inkText: "#b4bfd6",
    onInk: "#ffffff",
    success: "#12804a",
    successBg: "#ddf4e7",
    warning: "#9a6200",
    warningBg: "#fff0d1",
    error: "#b42318",
    errorBg: "#fde8e9",
    focus: "#1f6feb",
    // TODO(design): fundo atrás de diálogos (não está no tokens.json); a tinta com transparência.
    overlay: "#0e1830b3",
  },
  dark: {
    surface: "#19284a",
    surfaceMuted: "#0e1830",
    soft: "#22335a",
    text: "#f3f5f9",
    textSecondary: "#d4dae6",
    textMuted: "#b4bfd6",
    border: "#2c3d63",
    primary: "#6fb1ff",
    primaryPressed: "#9cc9ff",
    primarySoft: "#1d3766",
    primaryLight: "#6fb1ff",
    primaryContrast: "#0e1830",
    ink: "#0a1226",
    ink2: "#19284a",
    inkText: "#b4bfd6",
    onInk: "#ffffff",
    success: "#6fd9a0",
    successBg: "#123d2a",
    warning: "#ffcf70",
    warningBg: "#3d2d0a",
    error: "#ff9a9e",
    errorBg: "#4a1a1d",
    focus: "#6fb1ff",
    // TODO(design): fundo atrás de diálogos (não está no tokens.json).
    overlay: "#0a1226cc",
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
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const typography = {
  display: { fontSize: 30, lineHeight: 36, fontWeight: "700" },
  title: { fontSize: 24, lineHeight: 32, fontWeight: "700" },
  subtitle: { fontSize: 18, lineHeight: 26, fontWeight: "600" },
  body: { fontSize: 15, lineHeight: 22, fontWeight: "400" },
  label: { fontSize: 14, lineHeight: 20, fontWeight: "600" },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: "400" },
} as const;

export type TypographyVariant = keyof typeof typography;

export const minTouchTarget = 44;
