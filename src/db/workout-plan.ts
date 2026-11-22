import { runInTransaction } from "./database";
import { localDatabase } from "./local";
import type { LocalDatabase, SqlExecutor } from "./types";

export type GroupType = "BISET" | "SUPERSET" | "CIRCUIT";

export interface LocalExercise {
  id: string;
  name: string;
  muscleGroup: string;
  equipment: string;
  thumbnailUrl: string | null;
  videoUrl: string | null;
  instructions: string[];
  /** Alternativas aprovadas para a troca durante o treino. */
  alternatives: { id: string; name: string }[];
}

export interface LocalPrescribedItem {
  id: string;
  exerciseId: string;
  position: number;
  sets: number;
  repsMin: number;
  repsMax: number;
  restSeconds: number;
  cadence: string | null;
  note: string | null;
  group: { key: string; type: GroupType } | null;
}

export interface LocalPrescribedSession {
  id: string;
  name: string;
  subtitle: string | null;
  position: number;
  estimatedMinutes: number;
  items: LocalPrescribedItem[];
}

export interface LocalMesocycle {
  id: string;
  name: string;
  focus: string | null;
  version: number;
  startsOn: string | null;
  endsOn: string | null;
  sessions: LocalPrescribedSession[];
}

const ACTIVE_KEY = "activeMesocycleId";
const DOWNLOADED_KEY = "mesocycleDownloadedAt";

/**
 * Grava a ficha ativa baixada, trocando a anterior numa transação. Uma ficha antiga só fica se a
 * sessão em andamento for dela (o treino começado offline continua); execuções nunca são apagadas.
 */
export async function saveActiveMesocycle(
  mesocycle: LocalMesocycle,
  exercises: LocalExercise[],
  downloadedAt: string,
  database?: LocalDatabase,
): Promise<void> {
  const db = await localDatabase(database);
  await runInTransaction(db, async (tx) => {
    await tx.runAsync(
      `DELETE FROM mesocycles WHERE id <> ? AND id NOT IN (
        SELECT ps.mesocycle_id FROM prescribed_sessions ps
        JOIN executed_sessions es ON es.prescribed_session_id = ps.id
        WHERE es.status = 'IN_PROGRESS')`,
      mesocycle.id,
    );
    await tx.runAsync(
      "DELETE FROM prescribed_sessions WHERE mesocycle_id = ?",
      mesocycle.id,
    );
    await tx.runAsync(
      `INSERT OR REPLACE INTO mesocycles (id, name, focus, version, starts_on, ends_on, downloaded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      mesocycle.id,
      mesocycle.name,
      mesocycle.focus,
      mesocycle.version,
      mesocycle.startsOn,
      mesocycle.endsOn,
      downloadedAt,
    );
    for (const session of mesocycle.sessions) {
      await tx.runAsync(
        `INSERT INTO prescribed_sessions (id, mesocycle_id, name, subtitle, position, estimated_minutes)
         VALUES (?, ?, ?, ?, ?, ?)`,
        session.id,
        mesocycle.id,
        session.name,
        session.subtitle,
        session.position,
        session.estimatedMinutes,
      );
      for (const item of session.items) {
        await tx.runAsync(
          `INSERT INTO prescribed_items (id, session_id, exercise_id, position, sets, reps_min,
             reps_max, rest_seconds, cadence, note, group_key, group_type)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          item.id,
          session.id,
          item.exerciseId,
          item.position,
          item.sets,
          item.repsMin,
          item.repsMax,
          item.restSeconds,
          item.cadence,
          item.note,
          item.group?.key ?? null,
          item.group?.type ?? null,
        );
      }
    }
    for (const exercise of exercises) await upsertExercise(tx, exercise, downloadedAt);
    await setMeta(tx, ACTIVE_KEY, mesocycle.id, downloadedAt);
    await setMeta(tx, DOWNLOADED_KEY, downloadedAt, downloadedAt);
  });
}

/** O servidor disse que não há ficha ativa: some do aparelho (a sessão em andamento fica). */
export async function clearActiveMesocycle(
  checkedAt: string,
  database?: LocalDatabase,
): Promise<void> {
  const db = await localDatabase(database);
  await runInTransaction(db, async (tx) => {
    await tx.runAsync(
      `DELETE FROM mesocycles WHERE id NOT IN (
        SELECT ps.mesocycle_id FROM prescribed_sessions ps
        JOIN executed_sessions es ON es.prescribed_session_id = ps.id
        WHERE es.status = 'IN_PROGRESS')`,
    );
    await tx.runAsync("DELETE FROM sync_meta WHERE key = ?", ACTIVE_KEY);
    await setMeta(tx, DOWNLOADED_KEY, checkedAt, checkedAt);
  });
}

export interface ActiveMesocycle {
  mesocycle: LocalMesocycle;
  /** Quando a ficha foi atualizada no aparelho pela última vez. */
  downloadedAt: string;
}

interface MesocycleRow {
  id: string;
  name: string;
  focus: string | null;
  version: number;
  starts_on: string | null;
  ends_on: string | null;
  downloaded_at: string;
}

interface SessionRow {
  id: string;
  mesocycle_id: string;
  name: string;
  subtitle: string | null;
  position: number;
  estimated_minutes: number;
}

interface ItemRow {
  id: string;
  session_id: string;
  exercise_id: string;
  position: number;
  sets: number;
  reps_min: number;
  reps_max: number;
  rest_seconds: number;
  cadence: string | null;
  note: string | null;
  group_key: string | null;
  group_type: GroupType | null;
}

export async function loadActiveMesocycle(
  database?: LocalDatabase,
): Promise<ActiveMesocycle | null> {
  const db = await localDatabase(database);
  const id = await getMeta(db, ACTIVE_KEY);
  if (!id) return null;
  const row = await db.getFirstAsync<MesocycleRow>(
    "SELECT * FROM mesocycles WHERE id = ?",
    id,
  );
  if (!row) return null;
  const sessions = await db.getAllAsync<SessionRow>(
    "SELECT * FROM prescribed_sessions WHERE mesocycle_id = ? ORDER BY position",
    id,
  );
  return {
    downloadedAt: row.downloaded_at,
    mesocycle: {
      id: row.id,
      name: row.name,
      focus: row.focus,
      version: row.version,
      startsOn: row.starts_on,
      endsOn: row.ends_on,
      sessions: await Promise.all(sessions.map((session) => withItems(db, session))),
    },
  };
}

/** Sessão prescrita (da ficha ativa ou da antiga mantida pela sessão em andamento). */
export async function loadPrescribedSession(
  id: string,
  database?: LocalDatabase,
): Promise<(LocalPrescribedSession & { mesocycleId: string }) | null> {
  const db = await localDatabase(database);
  const row = await db.getFirstAsync<SessionRow>(
    "SELECT * FROM prescribed_sessions WHERE id = ?",
    id,
  );
  return row ? { ...(await withItems(db, row)), mesocycleId: row.mesocycle_id } : null;
}

interface ExerciseRow {
  id: string;
  name: string;
  muscle_group: string;
  equipment: string;
  thumbnail_url: string | null;
  video_url: string | null;
  instructions: string;
  alternatives: string;
}

export async function loadExercises(
  ids: string[],
  database?: LocalDatabase,
): Promise<Map<string, LocalExercise>> {
  const db = await localDatabase(database);
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const rows = await db.getAllAsync<ExerciseRow>(
    `SELECT * FROM exercises WHERE id IN (${unique.map(() => "?").join(", ")})`,
    ...unique,
  );
  return new Map(
    rows.map((row) => [
      row.id,
      {
        id: row.id,
        name: row.name,
        muscleGroup: row.muscle_group,
        equipment: row.equipment,
        thumbnailUrl: row.thumbnail_url,
        videoUrl: row.video_url,
        instructions: parseList<string>(row.instructions),
        alternatives: parseList<{ id: string; name: string }>(row.alternatives),
      },
    ]),
  );
}

/** Metadados de sincronização (ex.: quando o treino foi baixado). */
export async function getMeta(db: SqlExecutor, key: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM sync_meta WHERE key = ?",
    key,
  );
  return row?.value ?? null;
}

export async function setMeta(
  tx: SqlExecutor,
  key: string,
  value: string,
  updatedAt: string,
): Promise<void> {
  await tx.runAsync(
    "INSERT OR REPLACE INTO sync_meta (key, value, updated_at) VALUES (?, ?, ?)",
    key,
    value,
    updatedAt,
  );
}

async function withItems(
  db: SqlExecutor,
  session: SessionRow,
): Promise<LocalPrescribedSession> {
  const items = await db.getAllAsync<ItemRow>(
    "SELECT * FROM prescribed_items WHERE session_id = ? ORDER BY position",
    session.id,
  );
  return {
    id: session.id,
    name: session.name,
    subtitle: session.subtitle,
    position: session.position,
    estimatedMinutes: session.estimated_minutes,
    items: items.map((item) => ({
      id: item.id,
      exerciseId: item.exercise_id,
      position: item.position,
      sets: item.sets,
      repsMin: item.reps_min,
      repsMax: item.reps_max,
      restSeconds: item.rest_seconds,
      cadence: item.cadence,
      note: item.note,
      group:
        item.group_key && item.group_type
          ? { key: item.group_key, type: item.group_type }
          : null,
    })),
  };
}

async function upsertExercise(
  tx: SqlExecutor,
  exercise: LocalExercise,
  updatedAt: string,
): Promise<void> {
  await tx.runAsync(
    `INSERT OR REPLACE INTO exercises (id, name, muscle_group, equipment, thumbnail_url,
       video_url, instructions, alternatives, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    exercise.id,
    exercise.name,
    exercise.muscleGroup,
    exercise.equipment,
    exercise.thumbnailUrl,
    exercise.videoUrl,
    JSON.stringify(exercise.instructions),
    JSON.stringify(exercise.alternatives),
    updatedAt,
  );
}

function parseList<T>(raw: string): T[] {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? (value as T[]) : [];
  } catch {
    return [];
  }
}
