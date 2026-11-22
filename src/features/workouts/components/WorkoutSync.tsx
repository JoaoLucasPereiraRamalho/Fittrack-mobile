import { useWorkoutAutoDownload } from "@/features/workouts/hooks/use-workout-download";

/** Montado nas abas: mantém o treino do aparelho atualizado sem bloquear a tela. */
export function WorkoutSync() {
  useWorkoutAutoDownload();
  return null;
}
