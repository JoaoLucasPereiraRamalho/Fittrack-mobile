import { View } from "react-native";
import { ApiError } from "@/api/errors";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Text } from "@/components/ui";
import { useTheme } from "@/theme";
import { useActiveMesocycle } from "@/features/workouts/api/use-workouts";
import { SessionCard } from "./SessionCard";

/**
 * O treino da vez no Início. Sugestão simples, até a execução existir: a primeira sessão da
 * rotação. TODO(contrato): trocar por GET /me/workouts/today (Sprint 5), que sabe qual vem.
 */
export function NextWorkoutCard() {
  const theme = useTheme();
  const mesocycle = useActiveMesocycle();

  if (mesocycle.isPending) return <LoadingState message="Carregando seu treino" />;
  if (mesocycle.isError) {
    return (
      <ErrorState
        description="Não foi possível carregar seu treino."
        onRetry={() => void mesocycle.refetch()}
        traceId={mesocycle.error instanceof ApiError ? mesocycle.error.requestId : null}
      />
    );
  }
  const next = mesocycle.data?.sessions[0];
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
      <SessionCard highlight={mesocycle.data.name} session={next} />
    </View>
  );
}
