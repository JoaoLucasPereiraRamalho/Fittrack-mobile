import { View } from "react-native";
import { Text } from "@/components/ui";
import { useTheme } from "@/theme";

export interface Bar {
  label: string;
  value: number | null;
}

/**
 * Versão simplificada do gráfico: uma barra por semana, feita só com Views. Cada barra diz o
 * valor ao leitor de tela, e a lista de valores fica logo abaixo.
 */
export function WeeklyBars({
  title,
  bars,
  format,
}: {
  title: string;
  bars: Bar[];
  format: (value: number) => string;
}) {
  const theme = useTheme();
  const max = Math.max(0, ...bars.flatMap((b) => (b.value === null ? [] : [b.value])));
  const height = theme.spacing.xxl * 4;
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <Text variant="label">{title}</Text>
      <View
        accessibilityLabel={title}
        style={{
          flexDirection: "row",
          alignItems: "flex-end",
          gap: theme.spacing.xs,
          height,
        }}
      >
        {bars.map((bar) => (
          <View
            accessibilityLabel={`${bar.label}: ${bar.value === null ? "sem treino" : format(bar.value)}`}
            accessible
            key={bar.label}
            style={{ flex: 1, height: "100%", justifyContent: "flex-end" }}
          >
            <View
              style={{
                height:
                  max > 0 && bar.value
                    ? `${Math.max(4, (bar.value / max) * 100)}%`
                    : theme.spacing.xs,
                borderRadius: theme.radii.sm,
                backgroundColor: bar.value ? theme.colors.primary : theme.colors.soft,
              }}
            />
          </View>
        ))}
      </View>
      <View style={{ gap: theme.spacing.xs }}>
        {bars.map((bar) => (
          <View
            key={`v-${bar.label}`}
            style={{ flexDirection: "row", justifyContent: "space-between" }}
          >
            <Text tone="textMuted" variant="caption">
              {bar.label}
            </Text>
            <Text variant="caption">
              {bar.value === null ? "Sem treino" : format(bar.value)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
