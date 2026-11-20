// Ficha fixa do spike de desempenho (FT-6): 8 exercícios x 4 séries, valores sugeridos
// preenchidos para que concluir uma série seja um toque.
export interface PerfExercise {
  key: string;
  name: string;
  sets: { setNumber: number; loadKg: number; reps: number }[];
}

const exercise = (
  key: string,
  name: string,
  loadKg: number,
  reps: number,
): PerfExercise => ({
  key,
  name,
  sets: [1, 2, 3, 4].map((setNumber) => ({ setNumber, loadKg, reps })),
});

export const PERF_WORKOUT: readonly PerfExercise[] = [
  exercise("bench", "Supino reto com barra", 60, 10),
  exercise("incline", "Supino inclinado com halteres", 22, 10),
  exercise("fly", "Crucifixo na polia", 15, 12),
  exercise("press", "Desenvolvimento com halteres", 18, 10),
  exercise("lateral", "Elevação lateral", 8, 15),
  exercise("triceps", "Tríceps na polia", 25, 12),
  exercise("french", "Tríceps francês", 14, 10),
  exercise("dips", "Mergulho no banco", 0, 15),
];

export const PERF_TOTAL_SETS = PERF_WORKOUT.reduce(
  (total, ex) => total + ex.sets.length,
  0,
);
