import { localDateIn } from "@/lib/time";
import { newId } from "@/lib/ids";
import { runInTransaction } from "./database";
import { bool, localDatabase } from "./local";
import { enqueue } from "./outbox";
import type { LocalDatabase, SqlExecutor } from "./types";

export type LocalSessionStatus = "IN_PROGRESS" | "FINISHED";

export interface LocalSet {
  id: string;
  sessionId: string;
  prescribedItemId: string;
  exerciseId: string;
  setNumber: number;
  /** Sempre em kg (conversão para lbs é só de exibição). */
  loadKg: number;
  reps: number;
  actualRestSeconds: number | null;
  isExtra: boolean;
  /** Instante UTC (ISO com Z). */
  completedAt: string;
}

export interface LocalItemState {
  prescribedItemId: string;
  skipped: boolean;
  substituteExerciseId: string | null;
  note: string | null;
}

export interface LocalExecutedSession {
  id: string;
  prescribedSessionId: string;
  workoutName: string;
  status: LocalSessionStatus;
  startedAt: string;
  finishedAt: string | null;
  lastActivityAt: string;
  /** Fuso IANA do aparelho no início e o dia local nele (só para exibir). */
  timezone: string;
  localDate: string;
  rpe: number | null;
  items: LocalItemState[];
  sets: LocalSet[];
}

/** Já existe uma sessão em andamento no aparelho. */
export class SessionInProgressError extends Error {
  constructor(readonly sessionId: string) {
    super("Já existe uma sessão em andamento.");
    this.name = "SessionInProgressError";
  }
}

export interface StartSessionInput {
  prescribedSessionId: string;
  workoutName: string;
  startedAt: Date;
  timezone: string;
}

export async function startLocalSession(
  input: StartSessionInput,
  database?: LocalDatabase,
): Promise<LocalExecutedSession> {
  const db = await localDatabase(database);
  return runInTransaction(db, async (tx) => {
    const session = await insertSession(tx, input);
    await enqueue(tx, {
      type: "SESSION_START",
      occurredAt: session.startedAt,
      payload: {
        sessionId: session.id,
        prescribedSessionId: session.prescribedSessionId,
      },
    });
    return session;
  });
}

/** Escrita da sessão dentro de uma transação aberta por quem chama. */
export async function insertSession(
  tx: SqlExecutor,
  input: StartSessionInput,
): Promise<LocalExecutedSession> {
  const active = await tx.getFirstAsync<{ id: string }>(
    "SELECT id FROM executed_sessions WHERE status = 'IN_PROGRESS'",
  );
  if (active) throw new SessionInProgressError(active.id);
  const startedAt = input.startedAt.toISOString();
  const session: LocalExecutedSession = {
    id: newId(),
    prescribedSessionId: input.prescribedSessionId,
    workoutName: input.workoutName,
    status: "IN_PROGRESS",
    startedAt,
    finishedAt: null,
    lastActivityAt: startedAt,
    timezone: input.timezone,
    localDate: localDateIn(input.startedAt, input.timezone),
    rpe: null,
    items: [],
    sets: [],
  };
  await tx.runAsync(
    `INSERT INTO executed_sessions (id, prescribed_session_id, workout_name, status, started_at,
       last_activity_at, timezone, local_date)
     VALUES (?, ?, ?, 'IN_PROGRESS', ?, ?, ?, ?)`,
    session.id,
    session.prescribedSessionId,
    session.workoutName,
    startedAt,
    startedAt,
    session.timezone,
    session.localDate,
  );
  return session;
}

export type SetInput = Omit<LocalSet, "id" | "completedAt"> & {
  /** Sem id é série nova; com id, corrige a já registrada. */
  id?: string;
  completedAt: Date;
};

export async function saveLocalSet(
  input: SetInput,
  database?: LocalDatabase,
): Promise<LocalSet> {
  const db = await localDatabase(database);
  return runInTransaction(db, async (tx) => {
    const set = await writeSet(tx, input);
    await enqueue(tx, {
      type: "SET_UPSERT",
      occurredAt: new Date().toISOString(),
      payload: {
        sessionId: set.sessionId,
        setId: set.id,
        prescribedItemId: set.prescribedItemId,
        exerciseId: set.exerciseId,
        setNumber: set.setNumber,
        loadKg: set.loadKg,
        reps: set.reps,
        actualRestSeconds: set.actualRestSeconds,
        isExtra: set.isExtra,
        completedAt: set.completedAt,
      },
    });
    return set;
  });
}

export async function writeSet(tx: SqlExecutor, input: SetInput): Promise<LocalSet> {
  const set: LocalSet = {
    ...input,
    id: input.id ?? newId(),
    completedAt: input.completedAt.toISOString(),
  };
  await tx.runAsync(
    `INSERT INTO executed_sets (id, session_id, prescribed_item_id, exercise_id, set_number,
       load_kg, reps, actual_rest_seconds, is_extra, completed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET load_kg = excluded.load_kg, reps = excluded.reps,
       actual_rest_seconds = excluded.actual_rest_seconds, exercise_id = excluded.exercise_id,
       set_number = excluded.set_number, is_extra = excluded.is_extra`,
    set.id,
    set.sessionId,
    set.prescribedItemId,
    set.exerciseId,
    set.setNumber,
    set.loadKg,
    set.reps,
    set.actualRestSeconds,
    set.isExtra ? 1 : 0,
    set.completedAt,
  );
  await touch(tx, set.sessionId, set.completedAt);
  return set;
}

export async function deleteLocalSet(
  sessionId: string,
  setId: string,
  database?: LocalDatabase,
): Promise<void> {
  const db = await localDatabase(database);
  await runInTransaction(db, async (tx) => {
    await removeSet(tx, sessionId, setId);
    await enqueue(tx, {
      type: "SET_DELETE",
      occurredAt: new Date().toISOString(),
      payload: { sessionId, setId },
    });
  });
}

export async function removeSet(
  tx: SqlExecutor,
  sessionId: string,
  setId: string,
): Promise<void> {
  await tx.runAsync(
    "DELETE FROM executed_sets WHERE id = ? AND session_id = ?",
    setId,
    sessionId,
  );
}

/** Pular o exercício; o motivo vai como observação ao treinador (EXERCISE_SKIP + EXERCISE_NOTE). */
export async function skipLocalItem(
  sessionId: string,
  prescribedItemId: string,
  reason: string | null,
  at: Date,
  database?: LocalDatabase,
): Promise<LocalItemState> {
  const db = await localDatabase(database);
  return runInTransaction(db, async (tx) => {
    const occurredAt = at.toISOString();
    const state = await writeItem(
      tx,
      sessionId,
      prescribedItemId,
      reason ? { skipped: true, note: reason } : { skipped: true },
      at,
    );
    await enqueue(tx, {
      type: "EXERCISE_SKIP",
      occurredAt,
      payload: { sessionId, prescribedItemId },
    });
    if (reason) {
      await enqueue(tx, {
        type: "EXERCISE_NOTE",
        occurredAt,
        payload: { sessionId, prescribedItemId, text: reason },
      });
    }
    return state;
  });
}

/**
 * Trocar por alternativa aprovada; `exerciseId` igual ao prescrito desfaz a troca (o servidor
 * entende do mesmo jeito).
 */
export async function substituteLocalItem(
  sessionId: string,
  prescribedItemId: string,
  exerciseId: string,
  prescribedExerciseId: string,
  at: Date,
  database?: LocalDatabase,
): Promise<LocalItemState> {
  const db = await localDatabase(database);
  return runInTransaction(db, async (tx) => {
    const state = await writeItem(
      tx,
      sessionId,
      prescribedItemId,
      {
        substituteExerciseId: exerciseId === prescribedExerciseId ? null : exerciseId,
        skipped: false,
      },
      at,
    );
    await enqueue(tx, {
      type: "EXERCISE_SUBSTITUTE",
      occurredAt: at.toISOString(),
      payload: { sessionId, prescribedItemId, substituteExerciseId: exerciseId },
    });
    return state;
  });
}

/** Observação do aluno ao treinador sobre o exercício; vazia apaga. */
export async function noteLocalItem(
  sessionId: string,
  prescribedItemId: string,
  text: string,
  at: Date,
  database?: LocalDatabase,
): Promise<LocalItemState> {
  const db = await localDatabase(database);
  return runInTransaction(db, async (tx) => {
    const trimmed = text.trim();
    const state = await writeItem(
      tx,
      sessionId,
      prescribedItemId,
      { note: trimmed || null },
      at,
    );
    await enqueue(tx, {
      type: "EXERCISE_NOTE",
      occurredAt: at.toISOString(),
      payload: { sessionId, prescribedItemId, text: trimmed },
    });
    return state;
  });
}

export async function writeItem(
  tx: SqlExecutor,
  sessionId: string,
  prescribedItemId: string,
  changes: Partial<Omit<LocalItemState, "prescribedItemId">>,
  at: Date,
): Promise<LocalItemState> {
  const current = await tx.getFirstAsync<ItemRow>(
    "SELECT * FROM executed_items WHERE session_id = ? AND prescribed_item_id = ?",
    sessionId,
    prescribedItemId,
  );
  const next: LocalItemState = {
    ...(current ? toItem(current) : emptyItem(prescribedItemId)),
    ...changes,
  };
  await tx.runAsync(
    `INSERT OR REPLACE INTO executed_items (session_id, prescribed_item_id, skipped,
       substitute_exercise_id, note)
     VALUES (?, ?, ?, ?, ?)`,
    sessionId,
    prescribedItemId,
    next.skipped ? 1 : 0,
    next.substituteExerciseId,
    next.note,
  );
  await touch(tx, sessionId, at.toISOString());
  return next;
}

export async function finishLocalSession(
  sessionId: string,
  input: { finishedAt: Date; rpe: number },
  database?: LocalDatabase,
): Promise<void> {
  const db = await localDatabase(database);
  await runInTransaction(db, async (tx) => {
    await closeSession(tx, sessionId, input);
    await enqueue(tx, {
      type: "SESSION_FINISH",
      occurredAt: input.finishedAt.toISOString(),
      payload: { sessionId, rpe: input.rpe },
    });
  });
}

export async function closeSession(
  tx: SqlExecutor,
  sessionId: string,
  input: { finishedAt: Date; rpe: number },
): Promise<void> {
  await tx.runAsync(
    `UPDATE executed_sessions SET status = 'FINISHED', finished_at = ?, rpe = ?
     WHERE id = ? AND status = 'IN_PROGRESS'`,
    input.finishedAt.toISOString(),
    input.rpe,
    sessionId,
  );
}

export async function loadInProgressSession(
  database?: LocalDatabase,
): Promise<LocalExecutedSession | null> {
  const db = await localDatabase(database);
  const row = await db.getFirstAsync<{ id: string }>(
    "SELECT id FROM executed_sessions WHERE status = 'IN_PROGRESS'",
  );
  return row ? loadLocalSession(row.id, db) : null;
}

export async function loadLocalSession(
  id: string,
  database?: LocalDatabase,
): Promise<LocalExecutedSession | null> {
  const db = await localDatabase(database);
  const row = await db.getFirstAsync<SessionRow>(
    "SELECT * FROM executed_sessions WHERE id = ?",
    id,
  );
  if (!row) return null;
  const [items, sets] = await Promise.all([
    db.getAllAsync<ItemRow>("SELECT * FROM executed_items WHERE session_id = ?", id),
    db.getAllAsync<SetRow>(
      "SELECT * FROM executed_sets WHERE session_id = ? ORDER BY prescribed_item_id, set_number, completed_at",
      id,
    ),
  ]);
  return {
    id: row.id,
    prescribedSessionId: row.prescribed_session_id,
    workoutName: row.workout_name,
    status: row.status,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    lastActivityAt: row.last_activity_at,
    timezone: row.timezone,
    localDate: row.local_date,
    rpe: row.rpe,
    items: items.map(toItem),
    sets: sets.map(toSet),
  };
}

/**
 * Séries da última sessão em que o aluno fez o exercício (para pré-preencher carga e repetições),
 * sem as extras e fora da sessão atual.
 */
export async function lastSetsOfExercise(
  exerciseId: string,
  excludeSessionId: string | null,
  database?: LocalDatabase,
): Promise<LocalSet[]> {
  const db = await localDatabase(database);
  const last = await db.getFirstAsync<{ session_id: string }>(
    `SELECT session_id FROM executed_sets
     WHERE exercise_id = ? AND is_extra = 0 AND session_id <> ?
     ORDER BY completed_at DESC LIMIT 1`,
    exerciseId,
    excludeSessionId ?? "",
  );
  if (!last) return [];
  const rows = await db.getAllAsync<SetRow>(
    `SELECT * FROM executed_sets WHERE session_id = ? AND exercise_id = ? AND is_extra = 0
     ORDER BY set_number, completed_at`,
    last.session_id,
    exerciseId,
  );
  return rows.map(toSet);
}

interface SessionRow {
  id: string;
  prescribed_session_id: string;
  workout_name: string;
  status: LocalSessionStatus;
  started_at: string;
  finished_at: string | null;
  last_activity_at: string;
  timezone: string;
  local_date: string;
  rpe: number | null;
}

interface ItemRow {
  prescribed_item_id: string;
  skipped: number;
  substitute_exercise_id: string | null;
  note: string | null;
}

interface SetRow {
  id: string;
  session_id: string;
  prescribed_item_id: string;
  exercise_id: string;
  set_number: number;
  load_kg: number;
  reps: number;
  actual_rest_seconds: number | null;
  is_extra: number;
  completed_at: string;
}

const emptyItem = (prescribedItemId: string): LocalItemState => ({
  prescribedItemId,
  skipped: false,
  substituteExerciseId: null,
  note: null,
});

const toItem = (row: ItemRow): LocalItemState => ({
  prescribedItemId: row.prescribed_item_id,
  skipped: bool(row.skipped),
  substituteExerciseId: row.substitute_exercise_id,
  note: row.note,
});

const toSet = (row: SetRow): LocalSet => ({
  id: row.id,
  sessionId: row.session_id,
  prescribedItemId: row.prescribed_item_id,
  exerciseId: row.exercise_id,
  setNumber: row.set_number,
  loadKg: row.load_kg,
  reps: row.reps,
  actualRestSeconds: row.actual_rest_seconds,
  isExtra: bool(row.is_extra),
  completedAt: row.completed_at,
});

async function touch(tx: SqlExecutor, sessionId: string, at: string): Promise<void> {
  await tx.runAsync(
    "UPDATE executed_sessions SET last_activity_at = MAX(last_activity_at, ?) WHERE id = ?",
    at,
    sessionId,
  );
}

const CURRENT_ITEM = "session.currentItem";

/** Último exercício aberto na sessão em andamento, para reabrir o app no ponto certo. */
export async function saveCurrentItem(
  sessionId: string,
  prescribedItemId: string,
  database?: LocalDatabase,
): Promise<void> {
  const db = await localDatabase(database);
  await db.runAsync(
    "INSERT OR REPLACE INTO sync_meta (key, value, updated_at) VALUES (?, ?, ?)",
    CURRENT_ITEM,
    JSON.stringify({ sessionId, prescribedItemId }),
    new Date().toISOString(),
  );
}

export async function loadCurrentItem(
  sessionId: string,
  database?: LocalDatabase,
): Promise<string | null> {
  const db = await localDatabase(database);
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM sync_meta WHERE key = ?",
    CURRENT_ITEM,
  );
  try {
    const value = row
      ? (JSON.parse(row.value) as { sessionId?: unknown; prescribedItemId?: unknown })
      : null;
    return value?.sessionId === sessionId && typeof value.prescribedItemId === "string"
      ? value.prescribedItemId
      : null;
  } catch {
    return null;
  }
}
