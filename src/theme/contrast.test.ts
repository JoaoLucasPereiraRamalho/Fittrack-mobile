import { palettes, type ColorScheme, type ThemeColors } from "./tokens";

/** Contraste WCAG 2.1 entre duas cores #rrggbb. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
      return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

type Color = keyof ThemeColors;

/** Texto sobre fundo, como as telas combinam os tokens (AA: 4,5:1 para texto comum). */
const TEXT_PAIRS: [Color, Color][] = [
  ...(
    ["text", "textSecondary", "textMuted", "primary", "error", "success"] as const
  ).flatMap((fg) =>
    (["surface", "surfaceMuted", "soft"] as const).map((bg): [Color, Color] => [
      fg,
      bg,
    ]),
  ),
  ["primaryContrast", "primary"],
  ["text", "primarySoft"],
  ["success", "successBg"],
  ["warning", "warningBg"],
  ["error", "errorBg"],
  ["onInk", "ink"],
  ["inkText", "ink"],
  ["inkText", "ink2"],
];

describe.each(Object.keys(palettes) as ColorScheme[])(
  "contraste do tema %s",
  (scheme) => {
    const colors = palettes[scheme];

    it.each(TEXT_PAIRS)("%s sobre %s chega a 4,5:1", (fg, bg) => {
      expect(contrast(colors[fg], colors[bg])).toBeGreaterThanOrEqual(4.5);
    });
  },
);
