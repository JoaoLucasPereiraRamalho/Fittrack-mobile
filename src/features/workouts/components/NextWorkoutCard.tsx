import { View } from "react-native";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Text } from "@/components/ui";
import { useTheme } from "@/theme";
import { useLocalWorkout } from "@/features/workouts/hooks/use-local-workout";
import { useTodaySessionId } from "@/features/workouts/hooks/use-today-session";
import { SessionCard } from "./SessionCard";

/**
 * O treino da vez no Início, lido do aparelho. A rotação vem de GET /me/workouts/today; sem ela
 * (offline ou sessão que ainda não foi baixada), a primeira sessão da ficha.
 */
export function NextWorkoutCard() {
  const theme = useTheme();
  const mesocycle = useLocalWorkout();
  const todayId = useTodaySessionId();

  if (mesocycle.isPending) return <LoadingState message="Carregando seu treino" />;
  if (mesocycle.isError) {
    return (
      <ErrorState
        description="Não foi possível abrir o treino salvo no aparelho."
        onRetry={() => void mesocycle.refetch()}
      />
    );
  }
  const sessions = mesocycle.data?.mesocycle.sessions ?? [];
  const next = sessions.find((session) => session.id === todayId) ?? sessions[0];
  if (!mesocycle.data || !next) {
    return (
      <EmptyState
        description="Quando seu treinador ativar uma ficha, o treino do dia aparece aqui."
        title="Nenhum treino ativo"
      />
    );
  }
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <Text variant="subtitle">Treino da vez</Text>
      <SessionCard
        exercises={mesocycle.data.exercises}
        highlight={mesocycle.data.mesocycle.name}
        session={next}
      />
    </View>
  );
}
