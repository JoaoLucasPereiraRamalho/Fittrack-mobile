import { newId } from "@/lib/ids";
import { localDatabase } from "./local";
import type { LocalDatabase, SqlExecutor } from "./types";

/** Tipos de mutação da execução enviados pela fila (docs/API.md, seção 6). */
export type MutationType =
  | "SESSION_START"
  | "SET_UPSERT"
  | "SET_DELETE"
  | "EXERCISE_NOTE"
  | "EXERCISE_SUBSTITUTE"
  | "EXERCISE_SKIP"
  | "SESSION_FINISH"
  | "SESSION_DELETE";

export interface NewMutation {
  type: MutationType;
  /** Instante UTC em que o aluno fez a ação. */
  occurredAt: string;
  payload: Record<string, unknown>;
}

export interface OutboxItem {
  seq: number;
  clientMutationId: string;
  type: MutationType;
  occurredAt: string;
  payload: Record<string, unknown>;
  attempts: number;
}

interface OutboxRow {
  seq: number;
  client_mutation_id: string;
  type: MutationType;
  payload: string;
  occurred_at: string;
  attempts: number;
  next_attempt_at: number;
  state: "PENDING" | "REJECTED";
  last_error: string | null;
}

/**
 * Coloca a mutação na fila. Só dentro da transação que grava o dado local: o `clientMutationId`
 * nasce aqui, na escrita, e nunca na hora de enviar (spike FT-5: gerar no envio duplica séries).
 */
export async function enqueue(tx: SqlExecutor, mutation: NewMutation): Promise<string> {
  const clientMutationId = newId();
  await tx.runAsync(
    "INSERT INTO outbox (client_mutation_id, type, payload, occurred_at) VALUES (?, ?, ?, ?)",
    clientMutationId,
    mutation.type,
    JSON.stringify(mutation.payload),
    mutation.occurredAt,
  );
  return clientMutationId;
}

/**
 * Próximo lote, em ordem. Se a primeira da fila ainda espera a nova tentativa, nada sai: mandar
 * as de trás quebraria a ordem (série antes do início da sessão).
 */
export async function dueOutbox(
  nowMs: number,
  limit = 100,
  database?: LocalDatabase,
): Promise<OutboxItem[]> {
  const db = await localDatabase(database);
  const rows = await db.getAllAsync<OutboxRow>(
    "SELECT * FROM outbox WHERE state = 'PENDING' ORDER BY seq LIMIT ?",
    limit,
  );
  const head = rows[0];
  if (!head || head.next_attempt_at > nowMs) return [];
  return rows.map(toItem);
}

/** APPLIED e DUPLICATE: o servidor tem a mutação; sai da fila. */
export async function removeFromOutbox(
  seqs: number[],
  database?: LocalDatabase,
): Promise<void> {
  if (seqs.length === 0) return;
  const db = await localDatabase(database);
  await db.runAsync(
    `DELETE FROM outbox WHERE seq IN (${seqs.map(() => "?").join(", ")})`,
    ...seqs,
  );
}

/** REJECTED: fica para a tela de pendências mostrar o motivo; não é enviada de novo. */
export async function markRejected(
  seq: number,
  errorCode: string,
  database?: LocalDatabase,
): Promise<void> {
  const db = await localDatabase(database);
  await db.runAsync(
    "UPDATE outbox SET state = 'REJECTED', last_error = ? WHERE seq = ?",
    errorCode,
    seq,
  );
}

/** Falha de rede, 5xx, 429, DEFERRED: continua na fila e a próxima tentativa espera. */
export async function scheduleOutboxRetry(
  items: readonly { seq: number; attempts: number }[],
  nextAttemptAt: (attempts: number) => number,
  errorCode: string,
  database?: LocalDatabase,
): Promise<void> {
  const db = await localDatabase(database);
  for (const item of items) {
    const attempts = item.attempts + 1;
    await db.runAsync(
      "UPDATE outbox SET attempts = ?, next_attempt_at = ?, last_error = ? WHERE seq = ?",
      attempts,
      nextAttemptAt(attempts),
      errorCode,
      item.seq,
    );
  }
}

/** Ao reconectar ou a pedido do aluno: tenta já, sem esperar o resto da espera crescente. */
export async function retryOutboxNow(database?: LocalDatabase): Promise<void> {
  const db = await localDatabase(database);
  await db.runAsync("UPDATE outbox SET next_attempt_at = 0 WHERE state = 'PENDING'");
}

/** Recusadas voltam para a fila (o aluno pediu para tentar de novo depois de corrigir). */
export async function requeueRejected(database?: LocalDatabase): Promise<void> {
  const db = await localDatabase(database);
  await db.runAsync(
    "UPDATE outbox SET state = 'PENDING', attempts = 0, next_attempt_at = 0 WHERE state = 'REJECTED'",
  );
}

/** Quando a primeira pendente pode ser enviada de novo (ms), ou null se a fila está vazia. */
export async function nextOutboxAttemptAt(
  database?: LocalDatabase,
): Promise<number | null> {
  const db = await localDatabase(database);
  const row = await db.getFirstAsync<{ next_attempt_at: number }>(
    "SELECT next_attempt_at FROM outbox WHERE state = 'PENDING' ORDER BY seq LIMIT 1",
  );
  return row ? Number(row.next_attempt_at) : null;
}

export interface OutboxSummary {
  pending: number;
  rejected: number;
  /** Código do erro da primeira pendente (ex.: NETWORK_ERROR), se a última tentativa falhou. */
  lastError: string | null;
}

export async function outboxSummary(database?: LocalDatabase): Promise<OutboxSummary> {
  const db = await localDatabase(database);
  const row = await db.getFirstAsync<{
    pending: number | null;
    rejected: number | null;
  }>(
    `SELECT SUM(state = 'PENDING') AS pending, SUM(state = 'REJECTED') AS rejected FROM outbox`,
  );
  const head = await db.getFirstAsync<{ last_error: string | null }>(
    "SELECT last_error FROM outbox WHERE state = 'PENDING' ORDER BY seq LIMIT 1",
  );
  return {
    pending: Number(row?.pending ?? 0),
    rejected: Number(row?.rejected ?? 0),
    lastError: head?.last_error ?? null,
  };
}

export interface OutboxEntry extends OutboxItem {
  state: "PENDING" | "REJECTED";
  lastError: string | null;
}

/** Fila inteira, para a tela de pendências. */
export async function listOutbox(database?: LocalDatabase): Promise<OutboxEntry[]> {
  const db = await localDatabase(database);
  const rows = await db.getAllAsync<OutboxRow>("SELECT * FROM outbox ORDER BY seq");
  return rows.map((row) => ({
    ...toItem(row),
    state: row.state,
    lastError: row.last_error,
  }));
}

const DEVICE_ID = "deviceId";

/** Id do aparelho enviado no lote (gerado uma vez, UUID v7). */
export async function deviceId(database?: LocalDatabase): Promise<string> {
  const db = await localDatabase(database);
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM sync_meta WHERE key = ?",
    DEVICE_ID,
  );
  if (row) return row.value;
  const id = newId();
  await db.runAsync(
    "INSERT OR IGNORE INTO sync_meta (key, value, updated_at) VALUES (?, ?, ?)",
    DEVICE_ID,
    id,
    new Date().toISOString(),
  );
  return (
    (
      await db.getFirstAsync<{ value: string }>(
        "SELECT value FROM sync_meta WHERE key = ?",
        DEVICE_ID,
      )
    )?.value ?? id
  );
}

function toItem(row: OutboxRow): OutboxItem {
  return {
    seq: row.seq,
    clientMutationId: row.client_mutation_id,
    type: row.type,
    occurredAt: row.occurred_at,
    payload: JSON.parse(row.payload) as Record<string, unknown>,
    attempts: row.attempts,
  };
}
