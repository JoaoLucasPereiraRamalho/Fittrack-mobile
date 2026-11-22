import { Pressable, View } from "react-native";
import { Text, TextField } from "@/components/ui";
import { minTouchTarget, useTheme } from "@/theme";

/** Campo numérico com − e + grandes, para ajustar com uma mão. */
export function Stepper({
  label,
  unit,
  value,
  error,
  onChangeText,
  onStep,
  keyboardType,
  atMin = false,
  atMax = false,
}: {
  label: string;
  unit: string;
  value: string;
  error?: string;
  onChangeText: (text: string) => void;
  onStep: (direction: 1 | -1) => void;
  keyboardType: "decimal-pad" | "number-pad";
  atMin?: boolean;
  atMax?: boolean;
}) {
  const theme = useTheme();
  const button = (direction: 1 | -1) => {
    const disabled = direction === 1 ? atMax : atMin;
    return (
      <Pressable
        accessibilityLabel={`${direction === 1 ? "Aumentar" : "Diminuir"} ${label.toLowerCase()}`}
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        hitSlop={theme.spacing.sm}
        onPress={() => onStep(direction)}
        style={({ pressed }) => ({
          width: minTouchTarget + theme.spacing.md,
          height: minTouchTarget + theme.spacing.md,
          borderRadius: theme.radii.pill,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: pressed
            ? theme.colors.primaryPressed
            : theme.colors.primarySoft,
        })}
      >
        <Text tone={disabled ? "textMuted" : "text"} variant="title">
          {direction === 1 ? "+" : "−"}
        </Text>
      </Pressable>
    );
  };
  return (
    <View
      style={{ flexDirection: "row", alignItems: "flex-end", gap: theme.spacing.sm }}
    >
      {button(-1)}
      <View style={{ flex: 1 }}>
        <TextField
          error={error}
          keyboardType={keyboardType}
          label={`${label} (${unit})`}
          onChangeText={onChangeText}
          selectTextOnFocus
          style={{ textAlign: "center" }}
          value={value}
        />
      </View>
      {button(1)}
    </View>
  );
}
