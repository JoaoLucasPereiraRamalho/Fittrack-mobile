import { localDatabase } from "./local";
import type { LocalDatabase } from "./types";
import { getMeta, setMeta } from "./workout-plan";

/**
 * Última resposta boa de uma leitura do servidor que não é do treino (ex.: conquistas), para a
 * tela mostrar offline com "atualizado em…". Não é fonte de verdade: o app nunca recalcula nada
 * a partir disto, só mostra o que o servidor disse da última vez.
 */
export interface ServerSnapshot<T> {
  value: T;
  savedAt: string;
}

const key = (name: string) => `snapshot:${name}`;
const CELEBRATED = "celebrated";

export async function saveServerSnapshot(
  name: string,
  value: unknown,
  savedAt: string,
  database?: LocalDatabase,
): Promise<void> {
  const db = await localDatabase(database);
  await setMeta(db, key(name), JSON.stringify({ value, savedAt }), savedAt);
}

export async function loadServerSnapshot<T>(
  name: string,
  database?: LocalDatabase,
): Promise<ServerSnapshot<T> | null> {
  const raw = await getMeta(await localDatabase(database), key(name));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as ServerSnapshot<T>;
  } catch {
    return null;
  }
}

/** Apaga as cópias e o que já foi celebrado (ao sair da conta: são dados de quem saiu). */
export async function clearServerSnapshots(database?: LocalDatabase): Promise<void> {
  const db = await localDatabase(database);
  await db.runAsync(
    "DELETE FROM sync_meta WHERE key LIKE 'snapshot:%' OR key = ?",
    CELEBRATED,
  );
}

/** O que já foi celebrado neste aparelho (badge ou semana), para não repetir a festa. */
export async function loadCelebrated(database?: LocalDatabase): Promise<Set<string>> {
  const raw = await getMeta(await localDatabase(database), CELEBRATED);
  try {
    const value: unknown = raw ? JSON.parse(raw) : [];
    return new Set(
      Array.isArray(value)
        ? value.filter((v): v is string => typeof v === "string")
        : [],
    );
  } catch {
    return new Set();
  }
}

export async function markCelebrated(
  keys: string[],
  at: string,
  database?: LocalDatabase,
): Promise<void> {
  const db = await localDatabase(database);
  const current = await loadCelebrated(db);
  for (const k of keys) current.add(k);
  await setMeta(db, CELEBRATED, JSON.stringify([...current]), at);
}
