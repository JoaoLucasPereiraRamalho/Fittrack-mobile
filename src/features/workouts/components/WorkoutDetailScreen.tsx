import { Image } from "expo-image";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Screen, Text } from "@/components/ui";
import type { LocalExercise, LocalPrescribedItem } from "@/db";
import { minTouchTarget, useTheme } from "@/theme";
import { useLocalPrescribedSession } from "@/features/workouts/hooks/use-local-workout";
import { groupLabel, prescriptionOf, sessionSummary } from "@/features/workouts/format";

/** Prévia da sessão salva no aparelho: exercícios e parâmetros; tocar abre o exercício. */
export function WorkoutDetailScreen({
  prescribedSessionId,
  footer,
}: {
  prescribedSessionId: string;
  /** Ação da rota (ex.: iniciar o treino), composta fora da feature. */
  footer?: ReactNode;
}) {
  const theme = useTheme();
  const plan = useLocalPrescribedSession(prescribedSessionId);

  if (plan.isPending) return <LoadingState message="Carregando a sessão" />;
  if (plan.isError || !plan.data) {
    return (
      <Screen>
        <ErrorState
          description="Esta sessão não está no treino salvo no aparelho."
          title="Sessão não encontrada"
        />
      </Screen>
    );
  }

  const { session, exercises } = plan.data;
  return (
    <Screen scroll>
      <View style={{ gap: theme.spacing.xs }}>
        <Text variant="title">{session.name}</Text>
        {session.subtitle ? <Text tone="textSecondary">{session.subtitle}</Text> : null}
        <Text tone="textMuted">
          {sessionSummary(session.items.length, session.estimatedMinutes)}
        </Text>
      </View>
      {footer}
      {session.items.length === 0 ? (
        <EmptyState title="Nenhum exercício nesta sessão" />
      ) : (
        <View accessibilityLabel="Exercícios" style={{ gap: theme.spacing.md }}>
          {session.items.map((item) => (
            <ItemRow
              exercise={exercises.get(item.exerciseId)}
              item={item}
              key={item.id}
            />
          ))}
        </View>
      )}
    </Screen>
  );
}

function ItemRow({
  item,
  exercise,
}: {
  item: LocalPrescribedItem;
  exercise?: LocalExercise;
}) {
  const theme = useTheme();
  const name = exercise?.name ?? "Exercício indisponível";
  const group = groupLabel(item);
  const prescription = prescriptionOf(item);
  return (
    <Pressable
      accessibilityHint="Abre o detalhe do exercício"
      accessibilityLabel={[`${item.position}. ${name}`, group, prescription]
        .filter(Boolean)
        .join(", ")}
      accessibilityRole="button"
      disabled={!exercise}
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
      <View
        style={{ flexDirection: "row", gap: theme.spacing.md, alignItems: "center" }}
      >
        {exercise?.thumbnailUrl ? (
          <Image
            accessibilityIgnoresInvertColors
            cachePolicy="disk"
            contentFit="cover"
            // A miniatura vem do cache em disco quando não há rede (FT-31).
            source={{ uri: exercise.thumbnailUrl }}
            style={{
              width: minTouchTarget + theme.spacing.md,
              height: minTouchTarget + theme.spacing.md,
              borderRadius: theme.radii.sm,
              backgroundColor: theme.colors.soft,
            }}
          />
        ) : null}
        <View style={{ flex: 1, gap: theme.spacing.xs }}>
          <Text variant="label">
            {item.position}. {name}
          </Text>
          <Text tone="textMuted" variant="caption">
            {prescription}
          </Text>
          {item.note ? <Text variant="caption">{item.note}</Text> : null}
        </View>
      </View>
    </Pressable>
  );
}
