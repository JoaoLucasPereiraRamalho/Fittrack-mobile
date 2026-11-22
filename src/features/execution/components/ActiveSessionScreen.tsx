import { useKeepAwake } from "expo-keep-awake";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button, Screen, Text } from "@/components/ui";
import { minTouchTarget, useTheme } from "@/theme";
import { useActiveSession } from "@/features/execution/hooks/use-active-session";
import {
  progressLabel,
  progressOf,
  sessionTotals,
} from "@/features/execution/progress";
import { FinishSession } from "./FinishSession";
import { SyncStatusBadge } from "./SyncStatusBadge";

/** Sessão em andamento: exercícios do dia com o progresso de cada um. Tudo do aparelho. */
export function ActiveSessionScreen() {
  useKeepAwake("workout");
  const theme = useTheme();
  const active = useActiveSession();

  if (active.isPending) return <LoadingState message="Abrindo o treino" />;
  if (active.isError) {
    return (
      <Screen>
        <ErrorState
          description="Não foi possível abrir o treino salvo no aparelho."
          onRetry={() => void active.refetch()}
        />
      </Screen>
    );
  }
  if (!active.data) {
    return (
      <Screen>
        <EmptyState
          description="Escolha uma sessão em Treinos para começar."
          title="Nenhum treino em andamento"
        />
        <Button
          label="Ver treinos"
          onPress={() => router.replace("/treinos")}
          variant="secondary"
        />
      </Screen>
    );
  }

  const { session, plan, exercises } = active.data;
  const items = plan?.items ?? [];
  const totals = sessionTotals(session, items);
  return (
    <Screen scroll>
      <SyncStatusBadge />
      <View style={{ gap: theme.spacing.xs }}>
        <Text tone="textMuted" variant="caption">
          Treino em andamento
        </Text>
        <Text variant="title">{session.workoutName}</Text>
        <Text
          accessibilityLiveRegion="polite"
          tone="textSecondary"
        >{`${totals.done} de ${totals.total} séries`}</Text>
      </View>
      {items.length === 0 ? (
        <EmptyState
          description="A ficha deste treino não está mais no aparelho."
          title="Exercícios indisponíveis"
        />
      ) : (
        <View
          accessibilityLabel="Exercícios do treino"
          style={{ gap: theme.spacing.md }}
        >
          {items.map((item) => {
            const state = session.items.find((i) => i.prescribedItemId === item.id);
            const exerciseId = state?.substituteExerciseId ?? item.exerciseId;
            const name = exercises.get(exerciseId)?.name ?? "Exercício";
            const progress = progressOf(session, item);
            const label = progressLabel(progress);
            return (
              <Pressable
                accessibilityHint="Abre o registro das séries"
                accessibilityLabel={`${item.position}. ${name}, ${label}`}
                accessibilityRole="button"
                key={item.id}
                onPress={() => router.push(`/sessao/exercicio/${item.id}`)}
                style={({ pressed }) => ({
                  minHeight: minTouchTarget,
                  gap: theme.spacing.xs,
                  padding: theme.spacing.lg,
                  borderRadius: theme.radii.md,
                  borderWidth: 1,
                  borderColor:
                    progress.kind === "done"
                      ? theme.colors.success
                      : theme.colors.border,
                  backgroundColor: pressed ? theme.colors.soft : theme.colors.surface,
                })}
              >
                <Text variant="label">{`${item.position}. ${name}`}</Text>
                {state?.substituteExerciseId ? (
                  <Text tone="textMuted" variant="caption">
                    {`Trocado (prescrito: ${exercises.get(item.exerciseId)?.name ?? "outro"})`}
                  </Text>
                ) : null}
                <Text
                  tone={progress.kind === "done" ? "success" : "textMuted"}
                  variant="caption"
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
      <FinishSession items={items} session={session} />
    </Screen>
  );
}
