import { runInTransaction } from "@/db/database";
import type { Migration } from "@/db/migrate";
import type { LocalDatabase, SqlExecutor } from "@/db/types";
import { newId } from "@/lib/ids";
import { enqueue, outboxMigration } from "../outbox";
import { SPIKE_FIXTURE, SPIKE_TOTAL_SETS } from "./fixture";

// Dados locais mínimos do spike. Ficam num banco separado (spike-sync.db) para não ocupar as
// versões das migrações reais do app.
const spikeTablesMigration: Migration = {
  version: 2,
  name: "spike_workout",
  async up(tx) {
    await tx.execAsync(`
      CREATE TABLE spike_meta (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
      CREATE TABLE spike_sessions (
        id TEXT PRIMARY KEY NOT NULL,
        started_at TEXT NOT NULL,
        finished_at TEXT
      );
      CREATE TABLE spike_sets (
        id TEXT PRIMARY KEY NOT NULL,
        session_id TEXT NOT NULL REFERENCES spike_sessions (id),
        prescribed_item_id TEXT NOT NULL,
        exercise_id TEXT NOT NULL,
        set_number INTEGER NOT NULL,
        load_kg REAL NOT NULL,
        reps INTEGER NOT NULL,
        completed_at TEXT NOT NULL
      );
    `);
  },
};

export const SPIKE_MIGRATIONS: readonly Migration[] = [
  outboxMigration,
  spikeTablesMigration,
];

export interface SpikeWorkout {
  sessionId: string | null;
  finished: boolean;
  setsDone: number;
}

/** Id do aparelho enviado em cada lote; criado uma vez e guardado no banco local. */
export async function deviceIdOf(db: LocalDatabase): Promise<string> {
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM spike_meta WHERE key = 'deviceId'",
  );
  if (row) return row.value;
  const deviceId = newId();
  await db.runAsync(
    "INSERT INTO spike_meta (key, value) VALUES ('deviceId', ?)",
    deviceId,
  );
  return deviceId;
}

export async function currentWorkout(db: SqlExecutor): Promise<SpikeWorkout> {
  const session = await db.getFirstAsync<{ id: string; finished_at: string | null }>(
    "SELECT id, finished_at FROM spike_sessions ORDER BY started_at DESC LIMIT 1",
  );
  if (!session) return { sessionId: null, finished: false, setsDone: 0 };
  const sets = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM spike_sets WHERE session_id = ?",
    session.id,
  );
  return {
    sessionId: session.id,
    finished: session.finished_at !== null,
    setsDone: Number(sets?.n ?? 0),
  };
}

/** Cada ação grava o dado local e a mutação da fila na mesma transação. */
export function startWorkout(
  db: LocalDatabase,
  now: Date = new Date(),
): Promise<string> {
  return runInTransaction(db, async (tx) => {
    const sessionId = newId();
    const occurredAt = now.toISOString();
    await tx.runAsync(
      "INSERT INTO spike_sessions (id, started_at) VALUES (?, ?)",
      sessionId,
      occurredAt,
    );
    await enqueue(tx, {
      type: "SESSION_START",
      occurredAt,
      payload: { sessionId, prescribedSessionId: SPIKE_FIXTURE.prescribedSessionId },
    });
    return sessionId;
  });
}

export function recordNextSet(
  db: LocalDatabase,
  sessionId: string,
  now: Date = new Date(),
): Promise<number> {
  return runInTransaction(db, async (tx) => {
    const done = await tx.getFirstAsync<{ n: number }>(
      "SELECT COUNT(*) AS n FROM spike_sets WHERE session_id = ?",
      sessionId,
    );
    const index = Number(done?.n ?? 0);
    if (index >= SPIKE_TOTAL_SETS)
      throw new Error("Todas as séries já foram registradas.");
    const itemIndex = Math.floor(index / SPIKE_FIXTURE.setsPerItem);
    const item = SPIKE_FIXTURE.items[itemIndex];
    if (!item) throw new Error("Exercício do cenário não encontrado.");
    const setNumber = (index % SPIKE_FIXTURE.setsPerItem) + 1;
    const setId = newId();
    const loadKg = 50 + itemIndex * 10;
    const reps = 10;
    const completedAt = now.toISOString();

    await tx.runAsync(
      `INSERT INTO spike_sets
         (id, session_id, prescribed_item_id, exercise_id, set_number, load_kg, reps, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      setId,
      sessionId,
      item.prescribedItemId,
      item.exerciseId,
      setNumber,
      loadKg,
      reps,
      completedAt,
    );
    await enqueue(tx, {
      type: "SET_UPSERT",
      occurredAt: completedAt,
      payload: {
        sessionId,
        setId,
        prescribedItemId: item.prescribedItemId,
        exerciseId: item.exerciseId,
        setNumber,
        loadKg,
        reps,
        actualRestSeconds: null,
        isExtra: false,
        completedAt,
      },
    });
    return index + 1;
  });
}

export function finishWorkout(
  db: LocalDatabase,
  sessionId: string,
  now: Date = new Date(),
): Promise<void> {
  return runInTransaction(db, async (tx) => {
    const finishedAt = now.toISOString();
    await tx.runAsync(
      "UPDATE spike_sessions SET finished_at = ? WHERE id = ?",
      finishedAt,
      sessionId,
    );
    await enqueue(tx, {
      type: "SESSION_FINISH",
      occurredAt: finishedAt,
      payload: { sessionId, rpe: 8 },
    });
  });
}
