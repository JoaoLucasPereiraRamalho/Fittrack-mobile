import type { SyncMutation, SyncResult } from "@/api/sync";
import type { Migration } from "@/db/migrate";
import type { SqlExecutor } from "@/db/types";
import { newId } from "@/lib/ids";
import { retryDelayMs } from "./backoff";

/**
 * Fila de mutações (outbox). Cada ação do usuário grava o dado local e a linha da fila na mesma
 * transação; a fila é enviada em ordem e só sai do aparelho quando o servidor confirma.
 */
export const outboxMigration: Migration = {
  version: 1,
  name: "outbox",
  async up(tx) {
    await tx.execAsync(`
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
      )
    `);
  },
};

export interface NewMutation {
  type: string;
  occurredAt: string;
  payload: Record<string, unknown>;
}

export interface OutboxItem extends SyncMutation {
  seq: number;
  attempts: number;
}

interface OutboxRow {
  seq: number;
  client_mutation_id: string;
  type: string;
  payload: string;
  occurred_at: string;
  attempts: number;
  next_attempt_at: number;
}

export interface OutboxCounts {
  pending: number;
  rejected: number;
  nextAttemptAt: number | null;
  lastError: string | null;
}

/** Grava a mutação na fila. Chamar dentro da mesma transação que grava o dado local. */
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
 * Próximo lote, em ordem. Se a cabeça da fila ainda está esperando a nova tentativa, nada sai:
 * enviar o que vem depois quebraria a ordem (série antes do início da sessão).
 */
export async function dueBatch(
  db: SqlExecutor,
  nowMs: number,
  limit = 100,
): Promise<OutboxItem[]> {
  const rows = await db.getAllAsync<OutboxRow>(
    `SELECT seq, client_mutation_id, type, payload, occurred_at, attempts, next_attempt_at
     FROM outbox WHERE state = 'PENDING' ORDER BY seq LIMIT ?`,
    limit,
  );
  const head = rows[0];
  if (!head || head.next_attempt_at > nowMs) return [];
  return rows.map((row) => ({
    seq: row.seq,
    clientMutationId: row.client_mutation_id,
    type: row.type,
    occurredAt: row.occurred_at,
    payload: JSON.parse(row.payload) as Record<string, unknown>,
    attempts: row.attempts,
  }));
}

export interface ApplyOutcome {
  removed: number;
  rejected: number;
  deferred: number;
}

/**
 * Aplica a resposta do servidor: APPLIED e DUPLICATE saem da fila; REJECTED fica marcada para a
 * tela mostrar o motivo e não volta a ser enviada; DEFERRED espera uma nova tentativa.
 */
export async function applyResults(
  db: SqlExecutor,
  batch: readonly OutboxItem[],
  results: readonly SyncResult[],
  nowMs: number,
  random?: () => number,
): Promise<ApplyOutcome> {
  const outcome: ApplyOutcome = { removed: 0, rejected: 0, deferred: 0 };
  const byId = new Map(results.map((result) => [result.clientMutationId, result]));
  for (const item of batch) {
    const result = byId.get(item.clientMutationId);
    if (!result) continue;
    switch (result.status) {
      case "APPLIED":
      case "DUPLICATE":
        await db.runAsync("DELETE FROM outbox WHERE seq = ?", item.seq);
        outcome.removed++;
        break;
      case "REJECTED":
        await db.runAsync(
          "UPDATE outbox SET state = 'REJECTED', last_error = ? WHERE seq = ?",
          result.error?.code ?? "REJECTED",
          item.seq,
        );
        outcome.rejected++;
        break;
      case "DEFERRED":
        await scheduleRetry(db, [item], nowMs, "DEFERRED", random);
        outcome.deferred++;
        break;
    }
  }
  return outcome;
}

/** Falha do lote inteiro (rede, 5xx, 429): tudo fica na fila e a próxima tentativa espera mais. */
export async function scheduleRetry(
  db: SqlExecutor,
  batch: readonly OutboxItem[],
  nowMs: number,
  error: string,
  random?: () => number,
  minDelayMs = 0,
): Promise<void> {
  for (const item of batch) {
    const attempts = item.attempts + 1;
    const delay = Math.max(minDelayMs, retryDelayMs(attempts, random));
    await db.runAsync(
      "UPDATE outbox SET attempts = ?, next_attempt_at = ?, last_error = ? WHERE seq = ?",
      attempts,
      nowMs + delay,
      error,
      item.seq,
    );
  }
}

export async function rejectBatch(
  db: SqlExecutor,
  batch: readonly OutboxItem[],
  error: string,
): Promise<void> {
  for (const item of batch) {
    await db.runAsync(
      "UPDATE outbox SET state = 'REJECTED', last_error = ? WHERE seq = ?",
      error,
      item.seq,
    );
  }
}

/** Ao reconectar, tenta já em vez de esperar o resto da espera crescente. */
export async function retryNow(db: SqlExecutor): Promise<void> {
  await db.runAsync("UPDATE outbox SET next_attempt_at = 0 WHERE state = 'PENDING'");
}

export async function outboxCounts(db: SqlExecutor): Promise<OutboxCounts> {
  const row = await db.getFirstAsync<{
    pending: number;
    rejected: number;
    next_attempt_at: number | null;
  }>(
    `SELECT
       COALESCE(SUM(state = 'PENDING'), 0) AS pending,
       COALESCE(SUM(state = 'REJECTED'), 0) AS rejected,
       MIN(CASE WHEN state = 'PENDING' THEN next_attempt_at END) AS next_attempt_at
     FROM outbox`,
  );
  const head = await db.getFirstAsync<{ last_error: string | null }>(
    "SELECT last_error FROM outbox WHERE state = 'PENDING' ORDER BY seq LIMIT 1",
  );
  return {
    pending: Number(row?.pending ?? 0),
    rejected: Number(row?.rejected ?? 0),
    nextAttemptAt: row?.next_attempt_at ? Number(row.next_attempt_at) : null,
    lastError: head?.last_error ?? null,
  };
}
