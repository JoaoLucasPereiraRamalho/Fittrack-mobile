import { useQuery } from "@tanstack/react-query";
import {
  loadActiveMesocycle,
  loadExercises,
  loadPrescribedSession,
  type LocalExercise,
  type LocalMesocycle,
  type LocalPrescribedSession,
} from "@/db";

export const workoutKeys = {
  all: ["workouts"] as const,
  local: () => [...workoutKeys.all, "local"] as const,
  today: () => [...workoutKeys.all, "today"] as const,
  session: (id: string) => [...workoutKeys.all, "session", id] as const,
};

export interface LocalWorkoutPlan {
  mesocycle: LocalMesocycle;
  downloadedAt: string;
  exercises: Map<string, LocalExercise>;
}

const exerciseIdsOf = (sessions: LocalPrescribedSession[]) =>
  sessions.flatMap((session) => session.items.map((item) => item.exerciseId));

/** A ficha ativa salva no aparelho (null se ainda não foi baixada). Funciona sem rede. */
export function useLocalWorkout() {
  return useQuery({
    queryKey: workoutKeys.local(),
    networkMode: "always",
    queryFn: async (): Promise<LocalWorkoutPlan | null> => {
      const active = await loadActiveMesocycle();
      if (!active) return null;
      const exercises = await loadExercises(exerciseIdsOf(active.mesocycle.sessions));
      return { ...active, exercises };
    },
  });
}

export interface LocalSessionPlan {
  session: LocalPrescribedSession & { mesocycleId: string };
  exercises: Map<string, LocalExercise>;
}

/** Uma sessão prescrita salva no aparelho (null se não está mais nele). */
export function useLocalPrescribedSession(id: string) {
  return useQuery({
    queryKey: workoutKeys.session(id),
    networkMode: "always",
    queryFn: async (): Promise<LocalSessionPlan | null> => {
      const session = await loadPrescribedSession(id);
      if (!session) return null;
      return { session, exercises: await loadExercises(exerciseIdsOf([session])) };
    },
  });
}
