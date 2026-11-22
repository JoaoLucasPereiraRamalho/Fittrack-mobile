import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import {
  loadCurrentItem,
  loadExercises,
  loadInProgressSession,
  loadPrescribedSession,
  startLocalSession,
  type LocalExecutedSession,
  type LocalExercise,
  type LocalPrescribedSession,
} from "@/db";
import { deviceTimeZone } from "@/lib/device-timezone";
import { requestSync } from "@/sync";

export const executionKeys = {
  all: ["execution"] as const,
  active: () => [...executionKeys.all, "active"] as const,
};

export interface ActiveSessionView {
  session: LocalExecutedSession;
  /** null se a ficha da sessão não está mais no aparelho. */
  plan: LocalPrescribedSession | null;
  exercises: Map<string, LocalExercise>;
  /** Último exercício aberto (para retomar). */
  currentItemId: string | null;
}

/** A sessão em andamento lida do SQLite; null se não há. Não depende da rede. */
export function useActiveSession() {
  return useQuery({
    queryKey: executionKeys.active(),
    networkMode: "always",
    queryFn: async (): Promise<ActiveSessionView | null> => {
      const session = await loadInProgressSession();
      if (!session) return null;
      const plan = await loadPrescribedSession(session.prescribedSessionId);
      const prescribedIds = plan?.items.map((item) => item.exerciseId) ?? [];
      const firstExercises = await loadExercises([
        ...prescribedIds,
        ...session.items.flatMap((i) =>
          i.substituteExerciseId ? [i.substituteExerciseId] : [],
        ),
      ]);
      const alternativeIds = [...firstExercises.values()].flatMap((e) =>
        e.alternatives.map((alt) => alt.id),
      );
      const exercises = new Map([
        ...firstExercises,
        ...(await loadExercises(alternativeIds)),
      ]);
      return {
        session,
        plan,
        exercises,
        currentItemId: await loadCurrentItem(session.id),
      };
    },
  });
}

export function useInvalidateExecution() {
  const queryClient = useQueryClient();
  // Toda ação do treino invalida a tela e pede o envio da fila (sem rede, só agenda).
  return useCallback(() => {
    requestSync();
    return queryClient.invalidateQueries({ queryKey: executionKeys.all });
  }, [queryClient]);
}

/** Começa o treino no aparelho (sem rede também). */
export function useStartSession() {
  const invalidate = useInvalidateExecution();
  return useMutation({
    networkMode: "always",
    mutationFn: (input: { prescribedSessionId: string; workoutName: string }) =>
      startLocalSession({
        ...input,
        startedAt: new Date(),
        timezone: deviceTimeZone(),
      }),
    onSettled: invalidate,
  });
}
