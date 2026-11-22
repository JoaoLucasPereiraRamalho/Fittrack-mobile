import { useEffect } from "react";
import { View } from "react-native";
import { EmptyState, LoadingState } from "@/components/states";
import { Screen, Text } from "@/components/ui";
import { saveCurrentItem } from "@/db";
import { useTheme } from "@/theme";
import {
  useActiveSession,
  useInvalidateExecution,
} from "@/features/execution/hooks/use-active-session";
import { progressLabel, progressOf } from "@/features/execution/progress";

/** Exercício da sessão em andamento: prescrição e séries feitas. */
export function ExerciseLogScreen({ prescribedItemId }: { prescribedItemId: string }) {
  const theme = useTheme();
  const active = useActiveSession();
  const invalidate = useInvalidateExecution();
  const sessionId = active.data?.session.id;
  const saved = active.data?.currentItemId === prescribedItemId;

  useEffect(() => {
    if (sessionId && !saved)
      void saveCurrentItem(sessionId, prescribedItemId).then(invalidate);
  }, [sessionId, prescribedItemId, saved, invalidate]);

  if (active.isPending) return <LoadingState message="Abrindo o exercício" />;
  const item = active.data?.plan?.items.find((i) => i.id === prescribedItemId);
  if (!active.data || !item) {
    return (
      <Screen>
        <EmptyState title="Exercício fora do treino em andamento" />
      </Screen>
    );
  }
  const { session, exercises } = active.data;
  const state = session.items.find((i) => i.prescribedItemId === item.id);
  const exercise = exercises.get(state?.substituteExerciseId ?? item.exerciseId);
  const sets = session.sets.filter((s) => s.prescribedItemId === item.id);
  return (
    <Screen scroll>
      <View style={{ gap: theme.spacing.xs }}>
        <Text variant="title">{exercise?.name ?? "Exercício"}</Text>
        <Text tone="textMuted">{progressLabel(progressOf(session, item))}</Text>
      </View>
      {sets.length === 0 ? (
        <Text tone="textMuted">Nenhuma série registrada ainda.</Text>
      ) : null}
      {sets.map((set) => (
        <Text
          key={set.id}
        >{`Série ${set.setNumber}: ${set.loadKg} kg × ${set.reps}`}</Text>
      ))}
    </Screen>
  );
}
