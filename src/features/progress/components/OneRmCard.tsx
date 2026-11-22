import { View } from "react-native";
import { Text } from "@/components/ui";
import { useTheme } from "@/theme";
import type { ProgressView } from "@/features/progress/api/use-history";
import { formatKg, formatLocalDate } from "@/features/progress/format";

type Estimate = NonNullable<ProgressView["estimatedOneRepMax"]>;

const missing = (count: number) =>
  count === 1 ? "Falta 1 treino" : `Faltam ${count} treinos`;

/** 1RM do exercício, calculado só no servidor: o valor como estimativa, ou quanto falta. */
export function OneRmCard({ estimate }: { estimate: Estimate }) {
  const theme = useTheme();
  const box = {
    gap: theme.spacing.xs,
    padding: theme.spacing.lg,
    borderRadius: theme.radii.md,
    backgroundColor:
      estimate.valueKg === null ? theme.colors.soft : theme.colors.primarySoft,
  };
  if (estimate.valueKg === null || !estimate.basedOn) {
    return (
      <View accessible style={box}>
        <Text variant="label">1RM estimado: ainda sem base</Text>
        <Text tone="textSecondary" variant="caption">
          {`${missing(estimate.missingExecutions)} com este exercício nas últimas 4 semanas para estimar.`}
        </Text>
      </View>
    );
  }
  return (
    <View accessible style={box}>
      <Text variant="label">{`1RM estimado: ${formatKg(estimate.valueKg)} (estimativa)`}</Text>
      <Text tone="textSecondary" variant="caption">
        {`Calculado a partir de ${formatKg(estimate.basedOn.loadKg)} × ${estimate.basedOn.reps} em ${formatLocalDate(estimate.basedOn.localDate)}.`}
      </Text>
    </View>
  );
}
