import { openDatabaseAsync } from "expo-sqlite";
import { newId } from "@/lib/ids";
import { migrate, type Migration } from "./migrate";
import type { LocalDatabase } from "./types";

// Banco próprio do spike de desempenho (FT-6), separado do banco do app para não ocupar as
// versões das migrações reais.
export const PERF_MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: "perf_sets",
    async up(tx) {
      await tx.execAsync(`
        CREATE TABLE perf_sets (
          id TEXT PRIMARY KEY NOT NULL,
          exercise_key TEXT NOT NULL,
          set_number INTEGER NOT NULL,
          load_kg REAL NOT NULL,
          reps INTEGER NOT NULL,
          completed_at TEXT NOT NULL
        )
      `);
    },
  },
];

export interface PerfSetInput {
  exerciseKey: string;
  setNumber: number;
  loadKg: number;
  reps: number;
}

let opening: Promise<LocalDatabase> | null = null;

export function openPerfDatabase(): Promise<LocalDatabase> {
  opening ??= (async () => {
    const db = await openDatabaseAsync("spike-perf.db");
    await db.execAsync("PRAGMA journal_mode = WAL;");
    await migrate(db, PERF_MIGRATIONS);
    return db;
  })().catch((error: unknown) => {
    opening = null;
    throw error;
  });
  return opening;
}

export async function recordPerfSet(
  db: LocalDatabase,
  input: PerfSetInput,
  now: Date = new Date(),
): Promise<string> {
  const id = newId();
  await db.runAsync(
    `INSERT INTO perf_sets (id, exercise_key, set_number, load_kg, reps, completed_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    id,
    input.exerciseKey,
    input.setNumber,
    input.loadKg,
    input.reps,
    now.toISOString(),
  );
  return id;
}

export async function removePerfSet(db: LocalDatabase, id: string): Promise<void> {
  await db.runAsync("DELETE FROM perf_sets WHERE id = ?", id);
}

export async function countPerfSets(db: LocalDatabase): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM perf_sets",
  );
  return Number(row?.n ?? 0);
}

export const BULK_EXERCISE_KEY = "bulk";

export interface BulkWriteResult {
  totalMs: number;
  writesMs: number[];
}

// Uma gravação por série, sem transação em lote: é assim que o app grava durante o treino.
// As linhas são apagadas no fim para cada rodada partir da mesma tabela.
export async function writeBulkPerfSets(
  db: LocalDatabase,
  count: number,
  clock: () => number = () => performance.now(),
): Promise<BulkWriteResult> {
  const writesMs: number[] = [];
  const started = clock();
  try {
    for (let i = 0; i < count; i++) {
      const before = clock();
      await recordPerfSet(db, {
        exerciseKey: BULK_EXERCISE_KEY,
        setNumber: (i % 4) + 1,
        loadKg: 20 + (i % 10) * 2.5,
        reps: 8 + (i % 5),
      });
      writesMs.push(clock() - before);
    }
    return { totalMs: clock() - started, writesMs };
  } finally {
    await db.runAsync(
      "DELETE FROM perf_sets WHERE exercise_key = ?",
      BULK_EXERCISE_KEY,
    );
  }
}
