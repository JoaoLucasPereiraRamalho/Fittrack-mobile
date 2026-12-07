import { useQuery } from "@tanstack/react-query";
import { loadActiveMesocycle, loadExercises } from "@/db";

/** Exercícios da ficha salva no aparelho, na ordem em que aparecem (funciona sem rede). */
export function useExerciseOptions() {
  return useQuery({
    queryKey: ["videos", "exercise-options"],
    networkMode: "always",
    queryFn: async () => {
      const active = await loadActiveMesocycle();
      if (!active) return [];
      const ids = active.mesocycle.sessions.flatMap((session) =>
        session.items.map((item) => item.exerciseId),
      );
      const exercises = await loadExercises(ids);
      return [...new Set(ids)].flatMap((id) => {
        const exercise = exercises.get(id);
        return exercise ? [{ id, name: exercise.name }] : [];
      });
    },
  });
}
