import { View } from "react-native";
import { ApiError } from "@/api/errors";
import { ErrorState, LoadingState } from "@/components/states";
import { Screen, Text } from "@/components/ui";
import { useTheme } from "@/theme";
import {
  useSessionDetail,
  type SessionDetail,
} from "@/features/progress/api/use-history";
import { formatKg, formatLocalDate, formatMinutes } from "@/features/progress/format";

const STATUS: Record<SessionDetail["exercises"][number]["status"], string> = {
  DONE: "Concluído",
  PARTIAL: "Parcial",
  SKIPPED: "Pulado",
  SUBSTITUTED: "Trocado",
  PENDING: "Sem séries",
};

/** Uma sessão do histórico, série a série. */
export function SessionDetailScreen({ sessionId }: { sessionId: string }) {
  const theme = useTheme();
  const detail = useSessionDetail(sessionId);

  if (detail.isPending) return <LoadingState message="Carregando a sessão" />;
  if (detail.isError) {
    const notFound = detail.error instanceof ApiError && detail.error.status === 404;
    return (
      <Screen>
        <ErrorState
          description={
            notFound
              ? "Esta sessão não está mais no seu histórico."
              : "Não foi possível abrir a sessão."
          }
          onRetry={notFound ? undefined : () => void detail.refetch()}
          title={notFound ? "Sessão não encontrada" : undefined}
          traceId={detail.error instanceof ApiError ? detail.error.requestId : null}
        />
      </Screen>
    );
  }
  const session = detail.data;
  return (
    <Screen scroll>
      <View style={{ gap: theme.spacing.xs }}>
        <Text tone="textMuted" variant="caption">
          {formatLocalDate(session.localDate)}
        </Text>
        <Text variant="title">{session.workoutName}</Text>
        <Text tone="textSecondary">
          {[
            formatMinutes(session.durationSeconds),
            formatKg(session.volumeKg),
            session.rpe !== null ? `esforço ${session.rpe} de 10` : null,
            session.closedBy === "SYSTEM" ? "fechada pelo app por inatividade" : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      </View>
      {session.exercises.map((exercise) => (
        <View
          accessibilityLabel={exercise.exercise?.name ?? "Exercício"}
          key={exercise.prescribedItemId}
          style={{
            gap: theme.spacing.xs,
            padding: theme.spacing.lg,
            borderRadius: theme.radii.md,
            borderWidth: 1,
            borderColor: theme.colors.border,
          }}
        >
          <Text variant="label">{exercise.exercise?.name ?? "Exercício"}</Text>
          <Text tone="textMuted" variant="caption">
            {exercise.substitutedFrom
              ? `${STATUS[exercise.status]} (no lugar de ${exercise.substitutedFrom.name})`
              : STATUS[exercise.status]}
          </Text>
          {exercise.sets.map((set) => (
            <Text key={set.setId}>
              {`Série ${set.setNumber}${set.isExtra ? " (extra)" : ""}: ${formatKg(set.loadKg)} × ${set.reps}`}
            </Text>
          ))}
          {exercise.note ? (
            <Text tone="textSecondary">{`Observação: ${exercise.note}`}</Text>
          ) : null}
        </View>
      ))}
    </Screen>
  );
}
