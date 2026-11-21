import { useState } from "react";
import { StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import { minTouchTarget, useTheme } from "@/theme";
import { Text } from "./Text";

export interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string;
}

export function TextField({
  label,
  error,
  style,
  onFocus,
  onBlur,
  ...props
}: TextFieldProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error
    ? theme.colors.error
    : focused
      ? theme.colors.focus
      : theme.colors.border;

  return (
    <View style={{ gap: theme.spacing.xs }}>
      <Text importantForAccessibility="no" variant="label">
        {label}
      </Text>
      <TextInput
        accessibilityHint={error}
        accessibilityLabel={label}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        placeholderTextColor={theme.colors.textMuted}
        style={[
          styles.input,
          theme.typography.body,
          {
            color: theme.colors.text,
            backgroundColor: theme.colors.surface,
            borderColor,
            borderRadius: theme.radii.md,
            paddingHorizontal: theme.spacing.lg,
          },
          style,
        ]}
        {...props}
      />
      {error ? (
        <Text
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
          tone="error"
          variant="caption"
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: Math.max(minTouchTarget, 52),
    borderWidth: 1,
  },
});
