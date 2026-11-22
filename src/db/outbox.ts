import { newId } from "@/lib/ids";
import { runInTransaction } from "./database";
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

export type OutboxState = "PENDING" | "REJECTED" | "BLOCKED";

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
  session_id: string | null;
  state: OutboxState;
  last_error: string | null;
}

/**
 * Coloca a mutação na fila. Só dentro da transação que grava o dado local: o `clientMutationId`
 * nasce aqui, na escrita, e nunca na hora de enviar (spike FT-5: gerar no envio duplica séries).
 */
export async function enqueue(tx: SqlExecutor, mutation: NewMutation): Promise<string> {
  const clientMutationId = newId();
  await tx.runAsync(
    `INSERT INTO outbox (client_mutation_id, type, payload, occurred_at, session_id)
     VALUES (?, ?, ?, ?, ?)`,
    clientMutationId,
    mutation.type,
    JSON.stringify(mutation.payload),
    mutation.occurredAt,
    typeof mutation.payload.sessionId === "string" ? mutation.payload.sessionId : null,
  );
  return clientMutationId;
}

/**
 * Próximo lote, em ordem. A ordem só importa dentro da mesma sessão (série depois do início): se
 * uma mutação da sessão ainda espera a nova tentativa, as seguintes dela esperam junto, mas as de
 * outras sessões seguem.
 */
export async function dueOutbox(
  nowMs: number,
  limit = 100,
  database?: LocalDatabase,
): Promise<OutboxItem[]> {
  const db = await localDatabase(database);
  const rows = await db.getAllAsync<OutboxRow>(
    "SELECT * FROM outbox WHERE state = 'PENDING' ORDER BY seq",
  );
  const waiting = new Set<string>();
  const due: OutboxItem[] = [];
  for (const row of rows) {
    const key = row.session_id ?? `seq:${row.seq}`;
    if (waiting.has(key)) continue;
    if (row.next_attempt_at > nowMs) {
      waiting.add(key);
      continue;
    }
    due.push(toItem(row));
    if (due.length >= limit) break;
  }
  return due;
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
  await runInTransaction(db, async (tx) => {
    await tx.runAsync(
      "UPDATE outbox SET state = 'REJECTED', last_error = ? WHERE seq = ?",
      errorCode,
      seq,
    );
    // As seguintes da mesma sessão dependem desta: ficam bloqueadas, não vão nem travam a fila.
    await tx.runAsync(
      `UPDATE outbox SET state = 'BLOCKED', last_error = 'BLOCKED_BY_REJECTED'
       WHERE state = 'PENDING' AND seq > ?
         AND session_id = (SELECT session_id FROM outbox WHERE seq = ?)`,
      seq,
      seq,
    );
  });
}

/**
 * Descartar a recusada (área de problemas): sai da fila, e as bloqueadas por ela voltam a ser
 * enviadas, a não ser que a recusada fosse o início da sessão (sem ele, nada da sessão vale).
 */
export async function discardMutation(
  seq: number,
  database?: LocalDatabase,
): Promise<void> {
  const db = await localDatabase(database);
  await runInTransaction(db, async (tx) => {
    const row = await tx.getFirstAsync<OutboxRow>(
      "SELECT * FROM outbox WHERE seq = ?",
      seq,
    );
    if (!row || row.state !== "REJECTED") return;
    await tx.runAsync("DELETE FROM outbox WHERE seq = ?", seq);
    if (row.session_id === null) return;
    if (row.type === "SESSION_START") {
      await tx.runAsync(
        "DELETE FROM outbox WHERE state = 'BLOCKED' AND session_id = ?",
        row.session_id,
      );
    } else {
      await unblockSession(tx, row.session_id);
    }
  });
}

/** Tentar de novo a recusada (o aluno corrigiu a causa): ela e as bloqueadas voltam à fila. */
export async function retryRejected(
  seq: number,
  database?: LocalDatabase,
): Promise<void> {
  const db = await localDatabase(database);
  await runInTransaction(db, async (tx) => {
    const row = await tx.getFirstAsync<OutboxRow>(
      "SELECT * FROM outbox WHERE seq = ?",
      seq,
    );
    if (!row || row.state !== "REJECTED") return;
    await tx.runAsync(
      "UPDATE outbox SET state = 'PENDING', attempts = 0, next_attempt_at = 0, last_error = NULL WHERE seq = ?",
      seq,
    );
    if (row.session_id !== null) await unblockSession(tx, row.session_id);
  });
}

async function unblockSession(tx: SqlExecutor, sessionId: string): Promise<void> {
  const stillRejected = await tx.getFirstAsync<{ seq: number }>(
    "SELECT seq FROM outbox WHERE state = 'REJECTED' AND session_id = ? LIMIT 1",
    sessionId,
  );
  if (stillRejected) return;
  await tx.runAsync(
    `UPDATE outbox SET state = 'PENDING', attempts = 0, next_attempt_at = 0, last_error = NULL
     WHERE state = 'BLOCKED' AND session_id = ?`,
    sessionId,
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
      // Só a pendente: uma bloqueada no mesmo lote continua bloqueada, com o motivo dela.
      "UPDATE outbox SET attempts = ?, next_attempt_at = ?, last_error = ? WHERE seq = ? AND state = 'PENDING'",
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
  /** Esperando uma recusada da mesma sessão ser resolvida. */
  blocked: number;
  /** Código do erro da primeira pendente (ex.: NETWORK_ERROR), se a última tentativa falhou. */
  lastError: string | null;
}

export async function outboxSummary(database?: LocalDatabase): Promise<OutboxSummary> {
  const db = await localDatabase(database);
  const row = await db.getFirstAsync<{
    pending: number | null;
    rejected: number | null;
    blocked: number | null;
  }>(
    `SELECT SUM(state = 'PENDING') AS pending, SUM(state = 'REJECTED') AS rejected,
       SUM(state = 'BLOCKED') AS blocked FROM outbox`,
  );
  const head = await db.getFirstAsync<{ last_error: string | null }>(
    "SELECT last_error FROM outbox WHERE state = 'PENDING' ORDER BY seq LIMIT 1",
  );
  return {
    pending: Number(row?.pending ?? 0),
    rejected: Number(row?.rejected ?? 0),
    blocked: Number(row?.blocked ?? 0),
    lastError: head?.last_error ?? null,
  };
}

export interface OutboxEntry extends OutboxItem {
  state: OutboxState;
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
