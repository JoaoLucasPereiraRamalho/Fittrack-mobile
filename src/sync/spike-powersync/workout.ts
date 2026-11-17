import type { AbstractPowerSyncDatabase } from "@powersync/react-native";
import { newId } from "@/lib/ids";
import { SPIKE_FIXTURE, SPIKE_TOTAL_SETS } from "../spike/fixture";

// O mesmo cenário da fila própria (20 séries), escrito direto nas tabelas do PowerSync. Cada
// escrita grava _metadata com o clientMutationId que o upload manda ao /sync/push.

export interface PowerSyncWorkout {
  sessionId: string | null;
  finished: boolean;
  setsDone: number;
}

export async function currentWorkout(
  db: AbstractPowerSyncDatabase,
): Promise<PowerSyncWorkout> {
  const session = await db.getOptional<{ id: string; status: string | null }>(
    "SELECT id, status FROM executed_sessions WHERE student_id = ? ORDER BY started_at DESC LIMIT 1",
    [SPIKE_FIXTURE.studentId],
  );
  if (!session) return { sessionId: null, finished: false, setsDone: 0 };
  const sets = await db.get<{ n: number }>(
    "SELECT COUNT(*) AS n FROM executed_sets WHERE session_id = ?",
    [session.id],
  );
  return {
    sessionId: session.id,
    finished: session.status === "FINISHED",
    setsDone: sets.n,
  };
}

export async function startWorkout(db: AbstractPowerSyncDatabase, now = new Date()) {
  const sessionId = newId();
  await db.execute(
    `INSERT INTO executed_sessions
       (id, student_id, prescribed_session_id, status, started_at, _metadata)
     VALUES (?, ?, ?, 'IN_PROGRESS', ?, ?)`,
    [
      sessionId,
      SPIKE_FIXTURE.studentId,
      SPIKE_FIXTURE.prescribedSessionId,
      now.toISOString(),
      newId(),
    ],
  );
  return sessionId;
}

export async function recordNextSet(
  db: AbstractPowerSyncDatabase,
  sessionId: string,
  now = new Date(),
): Promise<number> {
  return db.writeTransaction(async (tx) => {
    const done = await tx.get<{ n: number }>(
      "SELECT COUNT(*) AS n FROM executed_sets WHERE session_id = ?",
      [sessionId],
    );
    if (done.n >= SPIKE_TOTAL_SETS)
      throw new Error("Todas as séries já foram registradas.");
    const itemIndex = Math.floor(done.n / SPIKE_FIXTURE.setsPerItem);
    const item = SPIKE_FIXTURE.items[itemIndex];
    if (!item) throw new Error("Exercício do cenário não encontrado.");
    await tx.execute(
      `INSERT INTO executed_sets
         (id, session_id, prescribed_item_id, exercise_id, set_number, load_kg, reps, completed_at, _metadata)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newId(),
        sessionId,
        item.prescribedItemId,
        item.exerciseId,
        (done.n % SPIKE_FIXTURE.setsPerItem) + 1,
        50 + itemIndex * 10,
        10,
        now.toISOString(),
        newId(),
      ],
    );
    return done.n + 1;
  });
}

export async function finishWorkout(
  db: AbstractPowerSyncDatabase,
  sessionId: string,
  now = new Date(),
): Promise<void> {
  await db.execute(
    `UPDATE executed_sessions SET status = 'FINISHED', finished_at = ?, rpe = 8, _metadata = ?
     WHERE id = ?`,
    [now.toISOString(), newId(), sessionId],
  );
}
