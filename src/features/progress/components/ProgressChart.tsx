import { useState } from "react";
import { View } from "react-native";
import { ApiError } from "@/api/errors";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Text } from "@/components/ui";
import { useTheme } from "@/theme";
import {
  useProgress,
  type ProgressMetric,
  type ProgressPeriod,
} from "@/features/progress/api/use-history";
import { formatKg } from "@/features/progress/format";
import { Choice } from "./Choice";
import { OneRmCard } from "./OneRmCard";
import { WeeklyBars } from "./WeeklyBars";

const METRICS = [
  { value: "VOLUME", label: "Volume" },
  { value: "LOAD", label: "Carga máxima" },
  { value: "ONE_RM", label: "1RM estimado" },
] as const satisfies readonly { value: ProgressMetric; label: string }[];

const PERIODS = [
  { value: "4W", label: "4 semanas" },
  { value: "3M", label: "3 meses" },
  { value: "6M", label: "6 meses" },
] as const satisfies readonly { value: ProgressPeriod; label: string }[];

/** Evolução semanal: volume ou carga máxima de um exercício (números do servidor). */
export function ProgressChart() {
  const theme = useTheme();
  const [metric, setMetric] = useState<ProgressMetric>("VOLUME");
  const [period, setPeriod] = useState<ProgressPeriod>("4W");
  const [exerciseId, setExerciseId] = useState<string | null>(null);
  const chart = useProgress({ metric, period, exerciseId });
  const catalog = useProgress({ metric: "VOLUME", period, exerciseId: null });
  const exercises = catalog.data?.availableExercises ?? [];

  return (
    <View style={{ gap: theme.spacing.md }}>
      <Choice label="Métrica" onChange={setMetric} options={METRICS} value={metric} />
      <Choice label="Período" onChange={setPeriod} options={PERIODS} value={period} />
      {metric !== "VOLUME" ? (
        <Choice
          label="Exercício"
          onChange={setExerciseId}
          options={exercises.map((e) => ({ value: e.id, label: e.name }))}
          value={exerciseId}
        />
      ) : null}
      {metric !== "VOLUME" && !exerciseId ? (
        <EmptyState
          description={
            exercises.length === 0
              ? "Seus exercícios aparecem aqui depois do primeiro treino sincronizado."
              : "Escolha um exercício para ver a evolução dele."
          }
          title="Qual exercício?"
        />
      ) : chart.isPending ? (
        <LoadingState message="Carregando sua evolução" />
      ) : chart.isError ? (
        <ErrorState
          description={
            chart.error instanceof ApiError && chart.error.status === 0
              ? "A evolução precisa de internet."
              : "Não foi possível carregar sua evolução."
          }
          onRetry={() => void chart.refetch()}
          traceId={chart.error instanceof ApiError ? chart.error.requestId : null}
        />
      ) : (
        <View style={{ gap: theme.spacing.sm }}>
          {chart.data.estimatedOneRepMax ? (
            <OneRmCard estimate={chart.data.estimatedOneRepMax} />
          ) : null}
          <WeeklyBars
            bars={chart.data.points.map((p) => ({ label: p.label, value: p.value }))}
            format={formatKg}
            title={
              metric === "VOLUME"
                ? "Volume por semana"
                : `${metric === "LOAD" ? "Carga máxima" : "1RM estimado"} por semana · ${exercises.find((e) => e.id === exerciseId)?.name ?? ""}`
            }
          />
          <Text tone="textSecondary" variant="caption">
            {chart.data.variationPercent === null
              ? "Sem período anterior para comparar."
              : `${chart.data.variationPercent > 0 ? "+" : ""}${chart.data.variationPercent.toLocaleString("pt-BR")}% em relação ao período anterior.`}
          </Text>
        </View>
      )}
    </View>
  );
}
