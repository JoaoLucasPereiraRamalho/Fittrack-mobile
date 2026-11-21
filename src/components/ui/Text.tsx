import { Text as NativeText, type TextProps as NativeTextProps } from "react-native";
import { useTheme, type ThemeColors, type TypographyVariant } from "@/theme";

export interface TextProps extends NativeTextProps {
  variant?: TypographyVariant;
  tone?: keyof ThemeColors;
}

export function Text({ variant = "body", tone = "text", style, ...props }: TextProps) {
  const theme = useTheme();
  const isHeading =
    variant === "display" || variant === "title" || variant === "subtitle";

  return (
    <NativeText
      accessibilityRole={isHeading ? "header" : undefined}
      style={[theme.typography[variant], { color: theme.colors[tone] }, style]}
      {...props}
    />
  );
}
