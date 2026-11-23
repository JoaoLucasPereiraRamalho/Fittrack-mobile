import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { View } from "react-native";
import { EmptyState, LoadingState } from "@/components/states";
import { Button, Notice, Screen, Text } from "@/components/ui";
import { loadExercises, loadLocalSession, loadPrescribedSession } from "@/db";
import { formatDuration } from "@/lib/time";
import { useTheme } from "@/theme";
import { executionKeys } from "@/features/execution/hooks/use-active-session";
import { useSyncState } from "@/features/execution/hooks/use-sync-state";
import { formatKg } from "@/features/execution/set-input";
import { summarize } from "@/features/execution/summary";
import { SyncStatusBadge } from "./SyncStatusBadge";

/** Resumo do treino finalizado, do aparelho: volume, séries e duração (sem gamificação). */
export function SessionSummaryScreen({
  sessionId,
  footer,
}: {
  sessionId: string;
  /** Composto pela rota (ex.: convite para ativar notificações, da feature de perfil). */
  footer?: ReactNode;
}) {
  const theme = useTheme();
  const sync = useSyncState();
  const data = useQuery({
    queryKey: [...executionKeys.all, "summary", sessionId],
    networkMode: "always",
    queryFn: async () => {
      const session = await loadLocalSession(sessionId);
      if (!session) return null;
      const plan = await loadPrescribedSession(session.prescribedSessionId);
      const exercises = await loadExercises(session.sets.map((s) => s.exerciseId));
      return { session, items: plan?.items ?? [], exercises };
    },
  });

  if (data.isPending) return <LoadingState message="Montando o resumo" />;
  if (!data.data) {
    return (
      <Screen>
        <EmptyState title="Treino não encontrado no aparelho" />
      </Screen>
    );
  }
  const { session, items, exercises } = data.data;
  const summary = summarize(session, items);
  const byExercise = [...new Set(session.sets.map((s) => s.exerciseId))].map(
    (exerciseId) => {
      const sets = session.sets.filter((s) => s.exerciseId === exerciseId);
      return {
        exerciseId,
        name: exercises.get(exerciseId)?.name ?? "Exercício",
        sets: sets.length,
        volume: sets.reduce((sum, s) => sum + s.loadKg * s.reps, 0),
      };
    },
  );
  const confirmed = sync.pending === 0 && sync.rejected === 0;

  return (
    <Screen scroll>
      <View style={{ gap: theme.spacing.xs }}>
        <Text tone="textMuted" variant="caption">
          Treino finalizado
        </Text>
        <Text variant="title">{session.workoutName}</Text>
      </View>
      <View accessibilityLabel="Resumo" style={{ gap: theme.spacing.sm }}>
        <Text variant="subtitle">{`Volume total: ${formatKg(summary.volumeKg)}`}</Text>
        <Text>{`Séries: ${summary.completedSets} de ${summary.prescribedSets}${summary.extraSets > 0 ? ` (+${summary.extraSets} extra)` : ""}`}</Text>
        <Text>{`Duração: ${formatDuration(summary.durationSeconds)}`}</Text>
        {session.rpe ? <Text>{`Esforço: ${session.rpe} de 10`}</Text> : null}
      </View>
      {byExercise.length > 0 ? (
        <View accessibilityLabel="Por exercício" style={{ gap: theme.spacing.xs }}>
          {byExercise.map((row) => (
            <Text key={row.exerciseId} tone="textSecondary">
              {`${row.name}: ${row.sets} ${row.sets === 1 ? "série" : "séries"} · ${formatKg(Math.round(row.volume * 100) / 100)}`}
            </Text>
          ))}
        </View>
      ) : null}
      <SyncStatusBadge />
      <Notice
        message={
          confirmed
            ? "Treino enviado. Sequência e conquistas aparecem depois que o servidor processar."
            : "Sincronize para ver suas conquistas. O treino está salvo no aparelho."
        }
      />
      {footer}
      {/* As abas já estão na pilha (e com a comemoração do envio); replace criaria outras por cima. */}
      <Button label="Voltar ao início" onPress={() => router.dismissTo("/inicio")} />
    </Screen>
  );
}
