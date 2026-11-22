import {
  loadCachedMediaUrls,
  migrate,
  saveActiveMesocycle,
  saveCachedMediaUrls,
} from "@/db";
import { migrations } from "@/db/migrations";
import { NodeSqliteDatabase } from "@/test/node-sqlite-database";
import { cacheWorkoutMedia, MEDIA_LIMITS } from "./media-cache";

async function withWorkout(thumbnails: (string | null)[]) {
  const database = new NodeSqliteDatabase();
  await migrate(database, migrations);
  const exercises = thumbnails.map((url, i) => ({
    id: `e${i}`,
    name: `Exercício ${i}`,
    muscleGroup: "Peito",
    equipment: "Barra",
    thumbnailUrl: url,
    videoUrl: null,
    instructions: [],
    alternatives: [],
  }));
  await saveActiveMesocycle(
    {
      id: "m1",
      name: "Ficha",
      focus: null,
      version: 1,
      startsOn: null,
      endsOn: null,
      sessions: [
        {
          id: "s1",
          name: "A",
          subtitle: null,
          position: 1,
          estimatedMinutes: 10,
          items: exercises.map((e, i) => ({
            id: `i${i}`,
            exerciseId: e.id,
            position: i + 1,
            sets: 3,
            repsMin: 10,
            repsMax: 10,
            restSeconds: 60,
            cadence: null,
            note: null,
            group: null,
          })),
        },
      ],
    },
    exercises,
    "t",
    database,
  );
  return database;
}

const deps = (database: NodeSqliteDatabase, ok = true) => ({
  database,
  prefetch: jest.fn(async () => ok),
  clearDiskCache: jest.fn(async () => true),
  now: () => new Date("2026-11-22T12:00:00Z"),
});

describe("cache de mídia do treino", () => {
  it("baixa só as miniaturas que faltam e lembra o que está no disco", async () => {
    const database = await withWorkout([
      "https://cdn/a.jpg",
      null,
      "https://cdn/b.jpg",
    ]);
    await saveCachedMediaUrls(["https://cdn/a.jpg"], "t", database);
    const d = deps(database);

    expect(await cacheWorkoutMedia(d)).toEqual({ fetched: 1, cleared: false });
    expect(d.prefetch).toHaveBeenCalledWith(["https://cdn/b.jpg"]);
    expect(await loadCachedMediaUrls(database)).toEqual([
      "https://cdn/a.jpg",
      "https://cdn/b.jpg",
    ]);
    expect(await cacheWorkoutMedia(d)).toEqual({ fetched: 0, cleared: false });
  });

  it("com sobras demais de fichas antigas, limpa o disco e baixa só o treino atual", async () => {
    const database = await withWorkout(["https://cdn/atual.jpg"]);
    const old = Array.from(
      { length: MEDIA_LIMITS.maxStale + 1 },
      (_, i) => `https://cdn/velha-${i}.jpg`,
    );
    await saveCachedMediaUrls(old, "t", database);
    const d = deps(database);

    expect(await cacheWorkoutMedia(d)).toEqual({ fetched: 1, cleared: true });
    expect(d.clearDiskCache).toHaveBeenCalled();
    expect(await loadCachedMediaUrls(database)).toEqual(["https://cdn/atual.jpg"]);
  });

  it("falha no download não marca como guardado (tenta de novo na próxima)", async () => {
    const database = await withWorkout(["https://cdn/a.jpg"]);
    expect(await cacheWorkoutMedia(deps(database, false))).toEqual({
      fetched: 0,
      cleared: false,
    });
    expect(await loadCachedMediaUrls(database)).toEqual([]);
  });
});
