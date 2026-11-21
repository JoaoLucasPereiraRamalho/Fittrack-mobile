import { Pressable, View } from "react-native";
import { minTouchTarget, useTheme } from "@/theme";
import { Text } from "./Text";

interface CheckboxProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
}

export function Checkbox({ label, checked, onChange, error }: CheckboxProps) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.xs }}>
      <Pressable
        accessibilityHint={error}
        accessibilityLabel={label}
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        onPress={() => onChange(!checked)}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.md,
          minHeight: minTouchTarget,
        }}
      >
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: theme.radii.sm,
            borderWidth: 2,
            borderColor: error ? theme.colors.error : theme.colors.primary,
            backgroundColor: checked ? theme.colors.primary : theme.colors.surface,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {checked ? (
            <Text tone="primaryContrast" variant="label">
              ✓
            </Text>
          ) : null}
        </View>
        <Text style={{ flex: 1 }} tone="textSecondary">
          {label}
        </Text>
      </Pressable>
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
