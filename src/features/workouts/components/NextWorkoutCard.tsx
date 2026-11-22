import { View } from "react-native";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Text } from "@/components/ui";
import { useTheme } from "@/theme";
import { useLocalWorkout } from "@/features/workouts/hooks/use-local-workout";
import { SessionCard } from "./SessionCard";

/**
 * O treino da vez no Início, lido do aparelho. Sugestão simples: a primeira sessão da rotação.
 * TODO(contrato): a rotação de verdade vem de GET /me/workouts/today (FT-32).
 */
export function NextWorkoutCard() {
  const theme = useTheme();
  const mesocycle = useLocalWorkout();

  if (mesocycle.isPending) return <LoadingState message="Carregando seu treino" />;
  if (mesocycle.isError) {
    return (
      <ErrorState
        description="Não foi possível abrir o treino salvo no aparelho."
        onRetry={() => void mesocycle.refetch()}
      />
    );
  }
  const next = mesocycle.data?.mesocycle.sessions[0];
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
