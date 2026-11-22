import {
  openDatabase,
  prepareDatabase,
  saveActiveMesocycle,
  type LocalExercise,
} from "@/db";

export const EXERCISES: LocalExercise[] = [
  {
    id: "e1",
    name: "Supino reto",
    muscleGroup: "Peito",
    equipment: "Barra",
    thumbnailUrl: null,
    videoUrl: null,
    instructions: [],
    alternatives: [{ id: "e3", name: "Supino com halteres" }],
  },
  {
    id: "e2",
    name: "Tríceps corda",
    muscleGroup: "Tríceps",
    equipment: "Polia",
    thumbnailUrl: null,
    videoUrl: null,
    instructions: [],
    alternatives: [],
  },
  {
    id: "e3",
    name: "Supino com halteres",
    muscleGroup: "Peito",
    equipment: "Halteres",
    thumbnailUrl: null,
    videoUrl: null,
    instructions: [],
    alternatives: [],
  },
];

/** Ficha ativa salva no aparelho: Treino A com supino (4 × 8–12, 90 s) e tríceps (3 × 12, 60 s). */
export async function seedWorkout(): Promise<void> {
  await prepareDatabase();
  // O banco em memória vive o arquivo de teste inteiro: cada teste começa sem execuções.
  const db = await openDatabase();
  await db.execAsync(
    "DELETE FROM executed_sessions; DELETE FROM outbox; DELETE FROM sync_meta WHERE key LIKE 'session.%';",
  );
  await saveActiveMesocycle(
    {
      id: "m1",
      name: "Hipertrofia ABC",
      focus: null,
      version: 1,
      startsOn: null,
      endsOn: null,
      sessions: [
        {
          id: "s1",
          name: "Treino A",
          subtitle: "Peito e tríceps",
          position: 1,
          estimatedMinutes: 30,
          items: [
            {
              id: "i1",
              exerciseId: "e1",
              position: 1,
              sets: 4,
              repsMin: 8,
              repsMax: 12,
              restSeconds: 90,
              cadence: null,
              note: null,
              group: null,
            },
            {
              id: "i2",
              exerciseId: "e2",
              position: 2,
              sets: 3,
              repsMin: 12,
              repsMax: 12,
              restSeconds: 60,
              cadence: null,
              note: null,
              group: null,
            },
          ],
        },
      ],
    },
    EXERCISES,
    "2026-11-22T12:00:00Z",
  );
}
