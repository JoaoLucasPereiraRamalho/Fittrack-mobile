import type { Migration } from "../migrate";

/**
 * Treino para uso offline (ficha ativa baixada, sessões e itens prescritos, exercícios usados),
 * execução local (sessões, itens marcados e séries), fila de mutações e metadados de sincronização.
 *
 * A execução não tem chave estrangeira para a ficha baixada: trocar a ficha (nova ativação) nunca
 * apaga o que o aluno executou e ainda não sincronizou. O nome do treino fica na própria sessão.
 */
export const workoutAndOutbox: Migration = {
  version: 2,
  name: "workout_and_outbox",
  async up(tx) {
    await tx.execAsync(`
      CREATE TABLE mesocycles (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        focus TEXT,
        version INTEGER NOT NULL,
        starts_on TEXT,
        ends_on TEXT,
        downloaded_at TEXT NOT NULL
      );

      CREATE TABLE prescribed_sessions (
        id TEXT PRIMARY KEY NOT NULL,
        mesocycle_id TEXT NOT NULL REFERENCES mesocycles (id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        subtitle TEXT,
        position INTEGER NOT NULL,
        estimated_minutes INTEGER NOT NULL
      );
      CREATE INDEX prescribed_sessions_by_mesocycle ON prescribed_sessions (mesocycle_id, position);

      CREATE TABLE prescribed_items (
        id TEXT PRIMARY KEY NOT NULL,
        session_id TEXT NOT NULL REFERENCES prescribed_sessions (id) ON DELETE CASCADE,
        exercise_id TEXT NOT NULL,
        position INTEGER NOT NULL,
        sets INTEGER NOT NULL,
        reps_min INTEGER NOT NULL,
        reps_max INTEGER NOT NULL,
        rest_seconds INTEGER NOT NULL,
        cadence TEXT,
        note TEXT,
        group_key TEXT,
        group_type TEXT CHECK (group_type IN ('BISET', 'SUPERSET', 'CIRCUIT'))
      );
      CREATE INDEX prescribed_items_by_session ON prescribed_items (session_id, position);

      CREATE TABLE exercises (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        muscle_group TEXT NOT NULL,
        equipment TEXT NOT NULL,
        thumbnail_url TEXT,
        video_url TEXT,
        instructions TEXT NOT NULL DEFAULT '[]',
        alternatives TEXT NOT NULL DEFAULT '[]',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE executed_sessions (
        id TEXT PRIMARY KEY NOT NULL,
        prescribed_session_id TEXT NOT NULL,
        workout_name TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('IN_PROGRESS', 'FINISHED')),
        started_at TEXT NOT NULL,
        finished_at TEXT,
        last_activity_at TEXT NOT NULL,
        timezone TEXT NOT NULL,
        local_date TEXT NOT NULL,
        rpe INTEGER
      );
      CREATE UNIQUE INDEX executed_sessions_one_in_progress
        ON executed_sessions (status) WHERE status = 'IN_PROGRESS';

      CREATE TABLE executed_items (
        session_id TEXT NOT NULL REFERENCES executed_sessions (id) ON DELETE CASCADE,
        prescribed_item_id TEXT NOT NULL,
        skipped INTEGER NOT NULL DEFAULT 0,
        substitute_exercise_id TEXT,
        note TEXT,
        PRIMARY KEY (session_id, prescribed_item_id)
      );

      CREATE TABLE executed_sets (
        id TEXT PRIMARY KEY NOT NULL,
        session_id TEXT NOT NULL REFERENCES executed_sessions (id) ON DELETE CASCADE,
        prescribed_item_id TEXT NOT NULL,
        exercise_id TEXT NOT NULL,
        set_number INTEGER NOT NULL,
        load_kg REAL NOT NULL,
        reps INTEGER NOT NULL,
        actual_rest_seconds INTEGER,
        rpe INTEGER,
        is_extra INTEGER NOT NULL DEFAULT 0,
        completed_at TEXT NOT NULL
      );
      CREATE INDEX executed_sets_by_item ON executed_sets (session_id, prescribed_item_id, set_number);
      CREATE INDEX executed_sets_by_exercise ON executed_sets (exercise_id, completed_at);

      CREATE TABLE outbox (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        client_mutation_id TEXT NOT NULL UNIQUE,
        type TEXT NOT NULL,
        payload TEXT NOT NULL,
        occurred_at TEXT NOT NULL,
        state TEXT NOT NULL DEFAULT 'PENDING' CHECK (state IN ('PENDING', 'REJECTED')),
        attempts INTEGER NOT NULL DEFAULT 0,
        next_attempt_at INTEGER NOT NULL DEFAULT 0,
        last_error TEXT
      );

      CREATE TABLE sync_meta (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
  },
};
