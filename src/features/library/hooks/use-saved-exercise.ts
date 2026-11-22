import { useQuery } from "@tanstack/react-query";
import { getVideoOnCellular, loadExercises } from "@/db";

export const savedExerciseKeys = {
  detail: (id: string) => ["library", "saved", id] as const,
  videoOnCellular: () => ["preferences", "videoOnCellular"] as const,
};

/** O exercício guardado com o treino (instruções, miniatura e alternativas), para usar offline. */
export function useSavedExercise(id: string) {
  return useQuery({
    queryKey: savedExerciseKeys.detail(id),
    networkMode: "always",
    queryFn: async () => (await loadExercises([id])).get(id) ?? null,
  });
}

/** Se o aluno liberou vídeo pelos dados móveis (padrão: não). */
export function useVideoOnCellular() {
  return useQuery({
    queryKey: savedExerciseKeys.videoOnCellular(),
    networkMode: "always",
    queryFn: () => getVideoOnCellular(),
  });
}
