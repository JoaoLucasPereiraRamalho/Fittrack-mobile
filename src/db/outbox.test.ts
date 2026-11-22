import { NodeSqliteDatabase } from "@/test/node-sqlite-database";
import {
  deleteLocalSet,
  finishLocalSession,
  loadLocalSession,
  noteLocalItem,
  saveLocalSet,
  skipLocalItem,
  startLocalSession,
  substituteLocalItem,
} from "./execution";
import { migrate } from "./migrate";
import { migrations } from "./migrations";
import {
  deviceId,
  dueOutbox,
  listOutbox,
  markRejected,
  outboxSummary,
  removeFromOutbox,
  retryRejected,
  retryOutboxNow,
  scheduleOutboxRetry,
} from "./outbox";

async function freshDb() {
  const db = new NodeSqliteDatabase();
  await migrate(db, migrations);
  return db;
}

const start = (db: NodeSqliteDatabase) =>
  startLocalSession(
    {
      prescribedSessionId: "ps1",
      workoutName: "Treino A",
      startedAt: new Date("2026-11-22T20:00:00Z"),
      timezone: "America/Sao_Paulo",
    },
    db,
  );

const setInput = (sessionId: string) => ({
  sessionId,
  prescribedItemId: "pi1",
  exerciseId: "e1",
  setNumber: 1,
  loadKg: 80,
  reps: 10,
  actualRestSeconds: null,
  isExtra: false,
  completedAt: new Date("2026-11-22T20:05:00Z"),
});

describe("dado local e mutação na mesma transação", () => {
  it("cada ação do treino vira a mutação certa, na ordem, com id UUID v7 único", async () => {
    const db = await freshDb();
    const session = await start(db);
    const set = await saveLocalSet(setInput(session.id), db);
    await deleteLocalSet(session.id, set.id, db);
    await substituteLocalItem(
      session.id,
      "pi1",
      "e9",
      "e1",
      new Date("2026-11-22T20:06:00Z"),
      db,
    );
    await noteLocalItem(
      session.id,
      "pi1",
      "Ombro ok",
      new Date("2026-11-22T20:07:00Z"),
      db,
    );
    await skipLocalItem(
      session.id,
      "pi2",
      "Pulado: Sem tempo.",
      new Date("2026-11-22T20:08:00Z"),
      db,
    );
    await finishLocalSession(
      session.id,
      { finishedAt: new Date("2026-11-22T20:40:00Z"), rpe: 8 },
      db,
    );

    const queue = await listOutbox(db);
    expect(queue.map((m) => m.type)).toEqual([
      "SESSION_START",
      "SET_UPSERT",
      "SET_DELETE",
      "EXERCISE_SUBSTITUTE",
      "EXERCISE_NOTE",
      "EXERCISE_SKIP",
      "EXERCISE_NOTE",
      "SESSION_FINISH",
    ]);
    expect(new Set(queue.map((m) => m.clientMutationId)).size).toBe(queue.length);
    expect(queue[0]?.clientMutationId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
    expect(queue[0]).toMatchObject({
      occurredAt: "2026-11-22T20:00:00.000Z",
      payload: { sessionId: session.id, prescribedSessionId: "ps1" },
    });
    expect(queue[1]?.payload).toEqual({
      sessionId: session.id,
      setId: set.id,
      prescribedItemId: "pi1",
      exerciseId: "e1",
      setNumber: 1,
      loadKg: 80,
      reps: 10,
      actualRestSeconds: null,
      isExtra: false,
      completedAt: "2026-11-22T20:05:00.000Z",
    });
    expect(queue[3]?.payload).toEqual({
      sessionId: session.id,
      prescribedItemId: "pi1",
      substituteExerciseId: "e9",
    });
    expect(queue.at(-1)).toMatchObject({
      occurredAt: "2026-11-22T20:40:00.000Z",
      payload: { sessionId: session.id, rpe: 8 },
    });
  });

  it("falha ao gravar a mutação desfaz o dado (não fica série sem mutação)", async () => {
    const db = await freshDb();
    const session = await start(db);
    await db.execAsync(
      "CREATE TRIGGER outbox_fails BEFORE INSERT ON outbox BEGIN SELECT RAISE(ABORT, 'disco cheio'); END;",
    );

    await expect(saveLocalSet(setInput(session.id), db)).rejects.toThrow(/disco cheio/);

    expect((await loadLocalSession(session.id, db))?.sets).toEqual([]);
    expect((await listOutbox(db)).map((m) => m.type)).toEqual(["SESSION_START"]);
  });

  it("falha ao gravar o dado desfaz a mutação (não fica mutação sem dado)", async () => {
    const db = await freshDb();
    await expect(saveLocalSet(setInput("sessao-inexistente"), db)).rejects.toThrow(
      /FOREIGN KEY/,
    );
    expect(await listOutbox(db)).toEqual([]);
  });

  it("voltar ao exercício prescrito manda a troca de volta e limpa o substituto local", async () => {
    const db = await freshDb();
    const session = await start(db);
    await substituteLocalItem(session.id, "pi1", "e9", "e1", new Date(), db);
    const state = await substituteLocalItem(
      session.id,
      "pi1",
      "e1",
      "e1",
      new Date(),
      db,
    );
    expect(state.substituteExerciseId).toBeNull();
    expect((await listOutbox(db)).at(-1)?.payload).toMatchObject({
      substituteExerciseId: "e1",
    });
  });
});

describe("leitura e confirmação da fila", () => {
  it("lote em ordem; a cabeça esperando segura o resto; confirmar, recusar e reagendar", async () => {
    const db = await freshDb();
    const session = await start(db);
    await saveLocalSet(setInput(session.id), db);
    await saveLocalSet({ ...setInput(session.id), setNumber: 2 }, db);
    const [head, second, third] = await dueOutbox(1000, 100, db);
    expect([head?.type, second?.type, third?.type]).toEqual([
      "SESSION_START",
      "SET_UPSERT",
      "SET_UPSERT",
    ]);

    await scheduleOutboxRetry([head!], () => 5000, "NETWORK_ERROR", db);
    expect(await dueOutbox(1000, 100, db)).toEqual([]);
    expect(await outboxSummary(db)).toEqual({
      pending: 3,
      rejected: 0,
      blocked: 0,
      lastError: "NETWORK_ERROR",
    });
    await retryOutboxNow(db);
    expect(await dueOutbox(1000, 100, db)).toHaveLength(3);

    await removeFromOutbox([head!.seq], db);
    await markRejected(second!.seq, "SESSION_EDIT_WINDOW_EXPIRED", db);
    // A terceira é da mesma sessão: fica bloqueada pela recusada, não vai sozinha.
    expect(await outboxSummary(db)).toEqual({
      pending: 0,
      rejected: 1,
      blocked: 1,
      lastError: null,
    });
    expect(await dueOutbox(1000, 100, db)).toEqual([]);

    await retryRejected(second!.seq, db);
    expect(await outboxSummary(db)).toMatchObject({
      pending: 2,
      rejected: 0,
      blocked: 0,
    });
    expect((await dueOutbox(1000, 100, db)).map((m) => m.seq)).toEqual([
      second!.seq,
      third!.seq,
    ]);
  });

  it("o id do aparelho é gerado uma vez e não muda", async () => {
    const db = await freshDb();
    const first = await deviceId(db);
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(await deviceId(db)).toBe(first);
  });
});
