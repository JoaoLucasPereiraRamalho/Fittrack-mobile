import { View } from "react-native";
import { ApiError } from "@/api/errors";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button, Notice, Screen, Text } from "@/components/ui";
import { formatDayTime } from "@/lib/time";
import { useTheme } from "@/theme";
import { useLocalWorkout } from "@/features/workouts/hooks/use-local-workout";
import { useWorkoutDownload } from "@/features/workouts/hooks/use-workout-download";
import { SessionCard } from "./SessionCard";

/** Treinos: as sessões da ficha ativa salva no aparelho, na ordem da rotação. */
export function WorkoutsScreen() {
  const theme = useTheme();
  const workout = useLocalWorkout();
  const download = useWorkoutDownload();

  if (workout.isPending) return <LoadingState message="Carregando seus treinos" />;
  if (workout.isError) {
    return (
      <Screen>
        <ErrorState
          description="Não foi possível abrir o treino salvo no aparelho."
          onRetry={() => void workout.refetch()}
        />
      </Screen>
    );
  }

  const plan = workout.data;
  const offline = download.error instanceof ApiError && download.error.status === 0;
  return (
    <Screen scroll>
      <Text variant="title">Treinos</Text>
      {download.isError ? (
        <Notice
          message={
            offline
              ? "Sem conexão. Mostrando o treino salvo no aparelho."
              : "Não foi possível atualizar o treino agora."
          }
          tone="error"
        />
      ) : null}
      {!plan ? (
        <EmptyState
          description="Quando seu treinador ativar uma ficha, as sessões aparecem aqui. Abra o app com internet para baixá-la."
          title="Nenhum treino ativo"
        />
      ) : (
        <View style={{ gap: theme.spacing.md }}>
          <View style={{ gap: theme.spacing.xs }}>
            <Text variant="subtitle">{plan.mesocycle.name}</Text>
            {plan.mesocycle.focus ? (
              <Text tone="textMuted">{plan.mesocycle.focus}</Text>
            ) : null}
            <Text tone="textMuted" variant="caption">
              {`Treino atualizado em ${formatDayTime(plan.downloadedAt)}`}
            </Text>
          </View>
          {plan.mesocycle.sessions.length === 0 ? (
            <EmptyState title="Esta ficha ainda não tem sessões" />
          ) : (
            plan.mesocycle.sessions.map((session) => (
              <SessionCard
                exercises={plan.exercises}
                key={session.id}
                session={session}
              />
            ))
          )}
        </View>
      )}
      <Button
        disabled={download.isPending}
        label={download.isPending ? "Atualizando…" : "Atualizar treino"}
        onPress={() => download.mutate()}
        variant="secondary"
      />
    </Screen>
  );
}
