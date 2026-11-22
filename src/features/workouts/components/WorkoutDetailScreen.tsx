import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { ApiError } from "@/api/errors";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Screen, Text } from "@/components/ui";
import { minTouchTarget, useTheme } from "@/theme";
import { useWorkout, type WorkoutItem } from "@/features/workouts/api/use-workouts";
import { groupLabel, prescriptionOf, sessionSummary } from "@/features/workouts/format";

/** Prévia da sessão: exercícios e parâmetros; tocar abre o detalhe do exercício. */
export function WorkoutDetailScreen({
  prescribedSessionId,
}: {
  prescribedSessionId: string;
}) {
  const theme = useTheme();
  const workout = useWorkout(prescribedSessionId);

  if (workout.isPending) return <LoadingState message="Carregando a sessão" />;
  if (workout.isError) {
    const notFound = workout.error instanceof ApiError && workout.error.status === 404;
    return (
      <Screen>
        <ErrorState
          description={
            notFound
              ? "Esta sessão não faz parte do seu treino ativo."
              : "Não foi possível abrir a sessão."
          }
          onRetry={notFound ? undefined : () => void workout.refetch()}
          title={notFound ? "Sessão não encontrada" : undefined}
          traceId={workout.error instanceof ApiError ? workout.error.requestId : null}
        />
      </Screen>
    );
  }

  const session = workout.data;
  return (
    <Screen scroll>
      <View style={{ gap: theme.spacing.xs }}>
        <Text tone="textMuted" variant="caption">
          {session.mesocycleName}
        </Text>
        <Text variant="title">{session.name}</Text>
        {session.subtitle ? <Text tone="textSecondary">{session.subtitle}</Text> : null}
        <Text tone="textMuted">
          {sessionSummary(session.exerciseCount, session.estimatedMinutes)}
        </Text>
      </View>
      {session.items.length === 0 ? (
        <EmptyState title="Nenhum exercício nesta sessão" />
      ) : (
        <View accessibilityLabel="Exercícios" style={{ gap: theme.spacing.md }}>
          {session.items.map((item) => (
            <ItemRow item={item} key={item.prescribedItemId} />
          ))}
        </View>
      )}
    </Screen>
  );
}

function ItemRow({ item }: { item: WorkoutItem }) {
  const theme = useTheme();
  const name = item.exercise?.name ?? "Exercício indisponível";
  const group = groupLabel(item);
  const prescription = prescriptionOf(item);
  return (
    <Pressable
      accessibilityHint="Abre o detalhe do exercício"
      accessibilityLabel={[`${item.order}. ${name}`, group, prescription]
        .filter(Boolean)
        .join(", ")}
      accessibilityRole="button"
      disabled={!item.exercise}
      onPress={() => router.push(`/exercicio/${item.exerciseId}`)}
      style={({ pressed }) => ({
        minHeight: minTouchTarget,
        gap: theme.spacing.xs,
        padding: theme.spacing.lg,
        borderRadius: theme.radii.md,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: pressed ? theme.colors.soft : theme.colors.surface,
      })}
    >
      {group ? (
        <Text tone="primary" variant="caption">
          {group}
        </Text>
      ) : null}
      <Text variant="label">
        {item.order}. {name}
      </Text>
      <Text tone="textMuted" variant="caption">
        {prescription}
      </Text>
      {item.note ? <Text variant="caption">{item.note}</Text> : null}
    </Pressable>
  );
}
