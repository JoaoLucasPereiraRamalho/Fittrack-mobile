import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  type PressableProps,
} from "react-native";
import { minTouchTarget, useTheme } from "@/theme";
import { Text } from "./Text";

export interface ButtonProps extends Omit<PressableProps, "children"> {
  label: string;
  variant?: "primary" | "secondary" | "link";
  loading?: boolean;
}

export function Button({
  label,
  variant = "primary",
  loading = false,
  disabled,
  style,
  ...props
}: ButtonProps) {
  const theme = useTheme();
  const isDisabled = disabled === true || loading;
  const isPrimary = variant === "primary";
  const isLink = variant === "link";

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      style={(state) => [
        styles.base,
        {
          borderRadius: isPrimary ? theme.radii.lg : theme.radii.md,
          minHeight: isPrimary ? 52 : minTouchTarget,
          paddingHorizontal: theme.spacing.lg,
          backgroundColor: isPrimary
            ? state.pressed
              ? theme.colors.primaryPressed
              : theme.colors.primary
            : isLink
              ? "transparent"
              : theme.colors.surface,
          borderColor: isPrimary
            ? theme.colors.primary
            : isLink
              ? "transparent"
              : theme.colors.border,
          opacity: isDisabled ? 0.6 : state.pressed && !isPrimary ? 0.7 : 1,
        },
        typeof style === "function" ? style(state) : style,
      ]}
      {...props}
    >
      {loading ? (
        <ActivityIndicator
          color={isPrimary ? theme.colors.primaryContrast : theme.colors.text}
        />
      ) : (
        <Text
          tone={isPrimary ? "primaryContrast" : isLink ? "primary" : "text"}
          variant="label"
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: minTouchTarget,
    minWidth: minTouchTarget,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
});
