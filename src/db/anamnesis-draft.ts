import { openDatabase } from "./database";
import type { SqlExecutor } from "./types";

export interface AnamnesisDraft {
  step: number;
  /** Valores do formulário em JSON; quem lê valida o formato. */
  content: string;
  updatedAt: string;
}

interface DraftRow {
  step: number;
  content: string;
  updated_at: string;
}

const executor = (database?: SqlExecutor) =>
  database ? Promise.resolve(database) : openDatabase();

export async function loadAnamnesisDraft(
  database?: SqlExecutor,
): Promise<AnamnesisDraft | null> {
  const db = await executor(database);
  const row = await db.getFirstAsync<DraftRow>(
    "SELECT step, content, updated_at FROM anamnesis_draft WHERE id = 1",
  );
  return row
    ? { step: row.step, content: row.content, updatedAt: row.updated_at }
    : null;
}

export async function saveAnamnesisDraft(
  draft: AnamnesisDraft,
  database?: SqlExecutor,
): Promise<void> {
  const db = await executor(database);
  await db.runAsync(
    "INSERT OR REPLACE INTO anamnesis_draft (id, step, content, updated_at) VALUES (1, ?, ?, ?)",
    draft.step,
    draft.content,
    draft.updatedAt,
  );
}

export async function clearAnamnesisDraft(database?: SqlExecutor): Promise<void> {
  const db = await executor(database);
  await db.runAsync("DELETE FROM anamnesis_draft WHERE id = 1");
}
