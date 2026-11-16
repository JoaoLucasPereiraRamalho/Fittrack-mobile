import { openDatabaseAsync } from "expo-sqlite";
import type { LocalDatabase, SqlExecutor } from "./types";

const DATABASE_NAME = "fittrack.db";

let databasePromise: Promise<LocalDatabase> | null = null;

export function openDatabase(): Promise<LocalDatabase> {
  databasePromise ??= openDatabaseAsync(DATABASE_NAME)
    .then(async (database) => {
      await database.execAsync("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
      return database;
    })
    .catch((error: unknown) => {
      databasePromise = null;
      throw error;
    });
  return databasePromise;
}

export async function runInTransaction<T>(
  database: LocalDatabase,
  task: (tx: SqlExecutor) => Promise<T>,
): Promise<T> {
  let result: T | undefined;
  await database.withExclusiveTransactionAsync(async (tx) => {
    result = await task(tx);
  });
  return result as T;
}
