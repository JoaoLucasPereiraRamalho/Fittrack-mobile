import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { ApiError } from "@/api/errors";
import { ErrorState, LoadingState } from "@/components/states";
import { Screen, Text } from "@/components/ui";
import { useExercise } from "@/features/library/api/use-exercise";
import { minTouchTarget, useTheme } from "@/theme";
import { ExerciseMedia } from "./ExerciseMedia";

/** Detalhe do exercício (consultado agora pela biblioteca e, depois, durante o treino). */
export function ExerciseDetailScreen({ exerciseId }: { exerciseId: string }) {
  const theme = useTheme();
  const exercise = useExercise(exerciseId);

  if (exercise.isPending) return <LoadingState message="Carregando exercício" />;
  if (exercise.isError) {
    const notFound =
      exercise.error instanceof ApiError && exercise.error.status === 404;
    return (
      <Screen>
        <ErrorState
          description={
            notFound
              ? "Este exercício não existe mais ou não está disponível para você."
              : "Não foi possível abrir o exercício."
          }
          onRetry={notFound ? undefined : () => void exercise.refetch()}
          title={notFound ? "Exercício não encontrado" : undefined}
          traceId={exercise.error instanceof ApiError ? exercise.error.requestId : null}
        />
      </Screen>
    );
  }

  const detail = exercise.data;
  return (
    <Screen scroll>
      <ExerciseMedia exercise={detail} />
      <View style={{ gap: theme.spacing.xs }}>
        <Text variant="title">{detail.name}</Text>
        <Text tone="textMuted">
          {detail.muscleGroup.label} · {detail.equipment.label}
          {detail.scope === "CUSTOM" ? " · Personalizado" : ""}
        </Text>
      </View>
      {detail.instructions.length > 0 ? (
        <View style={{ gap: theme.spacing.sm }}>
          <Text variant="subtitle">Como executar</Text>
          {detail.instructions.map((step, index) => (
            <Text key={step}>
              {index + 1}. {step}
            </Text>
          ))}
        </View>
      ) : null}
      <View style={{ gap: theme.spacing.sm }}>
        <Text variant="subtitle">Alternativas</Text>
        {detail.alternatives.length === 0 ? (
          <Text tone="textMuted">Nenhuma alternativa definida.</Text>
        ) : (
          detail.alternatives.map((alternative) => (
            <Pressable
              accessibilityHint="Abre o detalhe da alternativa"
              accessibilityRole="button"
              key={alternative.id}
              onPress={() => router.push(`/exercicio/${alternative.id}`)}
              style={{
                minHeight: minTouchTarget,
                justifyContent: "center",
                paddingHorizontal: theme.spacing.lg,
                borderRadius: theme.radii.md,
                borderWidth: 1,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.surface,
              }}
            >
              <Text variant="label">{alternative.name}</Text>
              <Text tone="textMuted" variant="caption">
                {alternative.muscleGroup.label} · {alternative.equipment.label}
              </Text>
            </Pressable>
          ))
        )}
      </View>
    </Screen>
  );
}
