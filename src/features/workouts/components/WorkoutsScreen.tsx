import { View } from "react-native";
import { ApiError } from "@/api/errors";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Screen, Text } from "@/components/ui";
import { useTheme } from "@/theme";
import { useActiveMesocycle } from "@/features/workouts/api/use-workouts";
import { SessionCard } from "./SessionCard";

/** Treinos: as sessões da ficha ativa, na ordem da rotação. */
export function WorkoutsScreen() {
  const theme = useTheme();
  const mesocycle = useActiveMesocycle();

  if (mesocycle.isPending) return <LoadingState message="Carregando seus treinos" />;
  if (mesocycle.isError) {
    return (
      <Screen>
        <ErrorState
          description="Não foi possível carregar seus treinos."
          onRetry={() => void mesocycle.refetch()}
          traceId={
            mesocycle.error instanceof ApiError ? mesocycle.error.requestId : null
          }
        />
      </Screen>
    );
  }

  const active = mesocycle.data;
  return (
    <Screen scroll>
      <Text variant="title">Treinos</Text>
      {!active ? (
        <EmptyState
          description="Quando seu treinador ativar uma ficha, as sessões aparecem aqui."
          title="Nenhum treino ativo"
        />
      ) : (
        <View style={{ gap: theme.spacing.md }}>
          <View style={{ gap: theme.spacing.xs }}>
            <Text variant="subtitle">{active.name}</Text>
            {active.focus ? <Text tone="textMuted">{active.focus}</Text> : null}
          </View>
          {active.sessions.length === 0 ? (
            <EmptyState title="Esta ficha ainda não tem sessões" />
          ) : (
            active.sessions.map((session) => (
              <SessionCard key={session.prescribedSessionId} session={session} />
            ))
          )}
        </View>
      )}
    </Screen>
  );
}
