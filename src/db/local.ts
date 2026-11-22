import { openDatabase } from "./database";
import type { LocalDatabase } from "./types";

/** O banco passado (testes) ou o do app. */
export const localDatabase = (database?: LocalDatabase): Promise<LocalDatabase> =>
  database ? Promise.resolve(database) : openDatabase();

export const bool = (value: number | null | undefined) => value === 1;
