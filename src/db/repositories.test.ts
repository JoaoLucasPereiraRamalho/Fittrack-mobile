import { NodeSqliteDatabase } from "@/test/node-sqlite-database";
import {
  deleteLocalSet,
  finishLocalSession,
  lastSetsOfExercise,
  loadInProgressSession,
  loadLocalSession,
  saveLocalSet,
  SessionInProgressError,
  startLocalSession,
  noteLocalItem,
  substituteLocalItem,
} from "./execution";
import { migrate } from "./migrate";
import { migrations } from "./migrations";
import {
  clearActiveMesocycle,
  loadActiveMesocycle,
  loadExercises,
  loadPrescribedSession,
  saveActiveMesocycle,
  type LocalExercise,
  type LocalMesocycle,
} from "./workout-plan";

const bench: LocalExercise = {
  id: "e1",
  name: "Supino reto",
  muscleGroup: "Peito",
  equipment: "Barra",
  thumbnailUrl: "https://cdn/supino.jpg",
  videoUrl: null,
  instructions: ["Deite no banco."],
  alternatives: [{ id: "e2", name: "Supino com halteres" }],
};

const plan = (id: string, version = 1, sessionId = `${id}-s1`): LocalMesocycle => ({
  id,
  name: `Ficha ${id}`,
  focus: "Hipertrofia",
  version,
  startsOn: "2026-11-23",
  endsOn: null,
  sessions: [
    {
      id: sessionId,
      name: "Treino A",
      subtitle: "Peito",
      position: 1,
      estimatedMinutes: 30,
      items: [
        {
          id: `${sessionId}-i1`,
          exerciseId: "e1",
          position: 1,
          sets: 3,
          repsMin: 8,
          repsMax: 12,
          restSeconds: 90,
          cadence: null,
          note: null,
          group: { key: "g1", type: "BISET" },
        },
      ],
    },
  ],
});

async function freshDb() {
  const db = new NodeSqliteDatabase();
  await migrate(db, migrations);
  return db;
}

const start = (db: NodeSqliteDatabase, prescribedSessionId = "m1-s1") =>
  startLocalSession(
    {
      prescribedSessionId,
      workoutName: "Treino A",
      startedAt: new Date("2026-11-23T02:30:00Z"),
      timezone: "America/Sao_Paulo",
    },
    db,
  );

describe("ficha baixada", () => {
  it("grava e lê a ficha ativa com sessões, itens, blocos e exercícios", async () => {
    const db = await freshDb();
    await saveActiveMesocycle(plan("m1"), [bench], "2026-11-22T12:00:00Z", db);

    const active = await loadActiveMesocycle(db);
    expect(active?.downloadedAt).toBe("2026-11-22T12:00:00Z");
    expect(active?.mesocycle.sessions[0]?.items[0]).toMatchObject({
      exerciseId: "e1",
      group: { key: "g1", type: "BISET" },
    });
    expect((await loadExercises(["e1"], db)).get("e1")).toEqual(bench);
  });

  it("trocar de ficha não apaga execuções; a antiga fica só se há sessão em andamento nela", async () => {
    const db = await freshDb();
    await saveActiveMesocycle(plan("m1"), [bench], "t1", db);
    const session = await start(db);

    await saveActiveMesocycle(plan("m2", 1, "m2-s1"), [bench], "t2", db);

    expect((await loadActiveMesocycle(db))?.mesocycle.id).toBe("m2");
    expect(await loadPrescribedSession("m1-s1", db)).toMatchObject({
      mesocycleId: "m1",
    });
    expect(await loadLocalSession(session.id, db)).not.toBeNull();

    await finishLocalSession(
      session.id,
      { finishedAt: new Date("2026-11-23T03:10:00Z"), rpe: 8 },
      db,
    );
    await saveActiveMesocycle(plan("m2", 2, "m2-s1"), [bench], "t3", db);
    expect(await loadPrescribedSession("m1-s1", db)).toBeNull();
    expect(await loadLocalSession(session.id, db)).toMatchObject({
      status: "FINISHED",
    });
  });

  it("sem ficha no servidor, some a ficha e fica a data da conferência", async () => {
    const db = await freshDb();
    await saveActiveMesocycle(plan("m1"), [bench], "t1", db);
    await clearActiveMesocycle("t2", db);
    expect(await loadActiveMesocycle(db)).toBeNull();
  });
});

describe("execução local", () => {
  it("inicia com id UUID v7, instante UTC e o dia local do fuso", async () => {
    const db = await freshDb();
    const session = await start(db);

    expect(session.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-/);
    expect(session).toMatchObject({
      startedAt: "2026-11-23T02:30:00.000Z",
      // 23h30 de domingo em São Paulo.
      localDate: "2026-11-22",
      status: "IN_PROGRESS",
    });
    await expect(start(db)).rejects.toBeInstanceOf(SessionInProgressError);
  });

  it("registra, corrige pelo id e apaga séries; marca item e finaliza", async () => {
    const db = await freshDb();
    const session = await start(db);
    const base = {
      sessionId: session.id,
      prescribedItemId: "m1-s1-i1",
      exerciseId: "e1",
      reps: 10,
      actualRestSeconds: 90,
      isExtra: false,
    };
    const first = await saveLocalSet(
      {
        ...base,
        setNumber: 1,
        loadKg: 80,
        completedAt: new Date("2026-11-23T02:35:00Z"),
      },
      db,
    );
    await saveLocalSet(
      { ...first, reps: 8, completedAt: new Date(first.completedAt) },
      db,
    );
    const second = await saveLocalSet(
      {
        ...base,
        setNumber: 2,
        loadKg: 82.5,
        completedAt: new Date("2026-11-23T02:38:00Z"),
      },
      db,
    );
    await deleteLocalSet(session.id, second.id, db);
    await substituteLocalItem(
      session.id,
      "m1-s1-i1",
      "e2",
      "e1",
      new Date("2026-11-23T02:39:00Z"),
      db,
    );
    await noteLocalItem(
      session.id,
      "m1-s1-i1",
      " Banco ocupado ",
      new Date("2026-11-23T02:40:00Z"),
      db,
    );

    const loaded = await loadInProgressSession(db);
    expect(loaded?.sets).toEqual([
      expect.objectContaining({ id: first.id, reps: 8, loadKg: 80 }),
    ]);
    expect(loaded?.items).toEqual([
      {
        prescribedItemId: "m1-s1-i1",
        skipped: false,
        substituteExerciseId: "e2",
        note: "Banco ocupado",
      },
    ]);
    expect(loaded?.lastActivityAt).toBe("2026-11-23T02:40:00.000Z");

    await finishLocalSession(
      session.id,
      { finishedAt: new Date("2026-11-23T03:20:00Z"), rpe: 9 },
      db,
    );
    expect(await loadInProgressSession(db)).toBeNull();
    expect(await loadLocalSession(session.id, db)).toMatchObject({
      status: "FINISHED",
      rpe: 9,
    });
  });

  it("última execução do exercício para pré-preencher, sem a sessão atual nem extras", async () => {
    const db = await freshDb();
    const old = await start(db);
    const set = (
      sessionId: string,
      setNumber: number,
      loadKg: number,
      isExtra = false,
    ) =>
      saveLocalSet(
        {
          sessionId,
          prescribedItemId: "m1-s1-i1",
          exerciseId: "e1",
          setNumber,
          loadKg,
          reps: 10,
          actualRestSeconds: null,
          isExtra,
          completedAt: new Date(`2026-11-23T02:3${setNumber}:00Z`),
        },
        db,
      );
    await set(old.id, 1, 80);
    await set(old.id, 2, 82.5);
    await set(old.id, 3, 60, true);
    await finishLocalSession(
      old.id,
      { finishedAt: new Date("2026-11-23T03:00:00Z"), rpe: 7 },
      db,
    );
    const current = await start(db);

    const previous = await lastSetsOfExercise("e1", current.id, db);
    expect(previous.map((s) => [s.setNumber, s.loadKg])).toEqual([
      [1, 80],
      [2, 82.5],
    ]);
    expect(await lastSetsOfExercise("nenhum", current.id, db)).toEqual([]);
  });

  it("falha no meio da transação não deixa metade gravada", async () => {
    const db = await freshDb();
    const session = await start(db);
    await expect(
      saveLocalSet(
        {
          sessionId: "sessao-que-nao-existe",
          prescribedItemId: "x",
          exerciseId: "e1",
          setNumber: 1,
          loadKg: 10,
          reps: 5,
          actualRestSeconds: null,
          isExtra: false,
          completedAt: new Date("2026-11-23T02:35:00Z"),
        },
        db,
      ),
    ).rejects.toThrow(/FOREIGN KEY/);
    expect((await loadLocalSession(session.id, db))?.sets).toEqual([]);
  });
});
