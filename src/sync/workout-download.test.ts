import { ApiError } from "@/api/errors";
import type {
  ExercisesDetail200,
  StudentWorkoutsActive200,
} from "@/api/generated/fittrack";
import { loadActiveMesocycle, loadExercises, migrate } from "@/db";
import { migrations } from "@/db/migrations";
import { NodeSqliteDatabase } from "@/test/node-sqlite-database";
import { downloadActiveMesocycle } from "./workout-download";

type Active = NonNullable<StudentWorkoutsActive200["data"]>;

const summary = (id: string, name: string) => ({
  id,
  name,
  thumbnailUrl: `https://cdn/${id}.jpg`,
  muscleGroup: { key: "CHEST", label: "Peito" },
  equipment: { key: "BARBELL", label: "Barra" },
});

const active: Active = {
  id: "m1",
  status: "ACTIVE",
  version: 3,
  ownerId: "t1",
  studentId: "u1",
  clonedFromId: null,
  name: "Hipertrofia",
  focus: null,
  startsOn: "2026-11-23",
  endsOn: null,
  createdAt: "2026-11-21T12:00:00Z",
  updatedAt: "2026-11-21T12:00:00Z",
  activatedAt: "2026-11-21T12:00:00Z",
  archivedAt: null,
  sessions: [
    {
      prescribedSessionId: "s1",
      name: "Treino A",
      subtitle: null,
      order: 1,
      estimatedMinutes: 20,
      items: ["e1", "e2"].map((id, i) => ({
        prescribedItemId: `i${i + 1}`,
        order: i + 1,
        exerciseId: id,
        exercise: summary(id, id === "e1" ? "Supino" : "Crucifixo"),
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
};

const detail = (id: string): ExercisesDetail200 =>
  ({
    data: {
      ...summary(id, "Supino reto"),
      scope: "BASE",
      videoUrl: "https://youtu.be/x",
      mediaUrl: null,
      mediaType: null,
      instructions: ["Deite no banco."],
      badgeKey: null,
      inUse: true,
      alternatives: [
        {
          id: "e9",
          name: "Supino halteres",
          scope: "BASE",
          muscleGroup: { key: "CHEST", label: "Peito" },
          equipment: { key: "DUMBBELL", label: "Halteres" },
        },
      ],
    },
  }) as ExercisesDetail200;

async function db() {
  const database = new NodeSqliteDatabase();
  await migrate(database, migrations);
  return database;
}

const now = () => new Date("2026-11-22T12:00:00Z");
const cacheMedia = () => Promise.resolve();

describe("download do treino", () => {
  it("grava a ficha e os exercícios; exercício que não abre fica com o resumo", async () => {
    const database = await db();
    const result = await downloadActiveMesocycle({
      database,
      now,
      cacheMedia,
      fetchActive: () => Promise.resolve({ data: active }),
      fetchExercise: (id) =>
        id === "e1"
          ? Promise.resolve(detail(id))
          : Promise.reject(
              ApiError.fromResponse(404, { error: { code: "NOT_FOUND" } }, "r", null),
            ),
    });

    expect(result).toEqual({
      status: "updated",
      mesocycleId: "m1",
      downloadedAt: "2026-11-22T12:00:00.000Z",
    });
    const saved = await loadActiveMesocycle(database);
    expect(saved?.mesocycle).toMatchObject({ version: 3, sessions: [{ id: "s1" }] });
    const exercises = await loadExercises(["e1", "e2"], database);
    expect(exercises.get("e1")).toMatchObject({
      name: "Supino reto",
      instructions: ["Deite no banco."],
      alternatives: [{ id: "e9", name: "Supino halteres" }],
    });
    expect(exercises.get("e2")).toMatchObject({ name: "Crucifixo", instructions: [] });
  });

  it("sem rede lança e o aparelho fica com o treino que já tinha", async () => {
    const database = await db();
    const ok = {
      database,
      now,
      cacheMedia,
      fetchExercise: () => Promise.resolve(detail("e1")),
    };
    await downloadActiveMesocycle({
      ...ok,
      fetchActive: () => Promise.resolve({ data: active }),
    });

    await expect(
      downloadActiveMesocycle({
        ...ok,
        fetchActive: () => Promise.reject(ApiError.network(new TypeError("offline"))),
      }),
    ).rejects.toMatchObject({ status: 0 });
    expect((await loadActiveMesocycle(database))?.mesocycle.id).toBe("m1");
  });

  it("sem ficha ativa no servidor, limpa a do aparelho", async () => {
    const database = await db();
    const base = {
      database,
      now,
      cacheMedia,
      fetchExercise: () => Promise.resolve(detail("e1")),
    };
    await downloadActiveMesocycle({
      ...base,
      fetchActive: () => Promise.resolve({ data: active }),
    });
    const result = await downloadActiveMesocycle({
      ...base,
      fetchActive: () => Promise.resolve({ data: null }),
    });
    expect(result.status).toBe("none");
    expect(await loadActiveMesocycle(database)).toBeNull();
  });
});
