import { Pressable, View } from "react-native";
import { Text } from "@/components/ui";
import { minTouchTarget, useTheme } from "@/theme";

/** Botões de escolha única (métrica, período, exercício), com estado para o leitor de tela. */
export function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
}) {
  const theme = useTheme();
  return (
    <View
      accessibilityLabel={label}
      accessibilityRole="radiogroup"
      style={{ gap: theme.spacing.xs }}
    >
      <Text tone="textMuted" variant="caption">
        {label}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.sm }}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              accessibilityLabel={option.label}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              key={option.value}
              onPress={() => onChange(option.value)}
              style={{
                minHeight: minTouchTarget,
                justifyContent: "center",
                paddingHorizontal: theme.spacing.lg,
                borderRadius: theme.radii.pill,
                borderWidth: 1,
                borderColor: selected ? theme.colors.primary : theme.colors.border,
                backgroundColor: selected
                  ? theme.colors.primarySoft
                  : theme.colors.surface,
              }}
            >
              <Text variant="label">{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
