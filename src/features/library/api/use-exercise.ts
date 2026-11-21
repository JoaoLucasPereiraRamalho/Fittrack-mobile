import { useQuery } from "@tanstack/react-query";
import { exercisesDetail, type ExercisesDetail200 } from "@/api/generated/fittrack";

export type ExerciseDetail = ExercisesDetail200["data"];

export const libraryKeys = {
  all: ["library"] as const,
  detail: (id: string) => [...libraryKeys.all, "detail", id] as const,
};

/** Detalhe com instruções, mídia e alternativas (GET /exercises/{id}). */
export function useExercise(id: string) {
  return useQuery({
    queryKey: libraryKeys.detail(id),
    queryFn: async () => (await exercisesDetail(id)).data,
  });
}
