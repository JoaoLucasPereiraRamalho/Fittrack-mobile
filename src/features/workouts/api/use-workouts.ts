import { useQuery } from "@tanstack/react-query";
import {
  studentWorkoutsActive,
  studentWorkoutsDetail,
  type StudentWorkoutsActive200,
  type StudentWorkoutsDetail200,
} from "@/api/generated/fittrack";

export type ActiveMesocycle = NonNullable<StudentWorkoutsActive200["data"]>;
export type MesocycleSession = ActiveMesocycle["sessions"][number];
export type Workout = StudentWorkoutsDetail200["data"];
export type WorkoutItem = Workout["items"][number];

export const workoutKeys = {
  all: ["workouts"] as const,
  active: () => [...workoutKeys.all, "active"] as const,
  detail: (id: string) => [...workoutKeys.all, "detail", id] as const,
};

/**
 * Ficha ativa do aluno (null sem ficha). TODO(offline): passa a vir do SQLite quando o treino
 * for baixado para uso offline (FT-30); por ora é leitura direta da API.
 */
export function useActiveMesocycle() {
  return useQuery({
    queryKey: workoutKeys.active(),
    queryFn: async () => (await studentWorkoutsActive()).data,
  });
}

/** Prévia da sessão prescrita, sem iniciar o treino. */
export function useWorkout(prescribedSessionId: string) {
  return useQuery({
    queryKey: workoutKeys.detail(prescribedSessionId),
    queryFn: async () => (await studentWorkoutsDetail(prescribedSessionId)).data,
  });
}
