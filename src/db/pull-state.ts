import { runInTransaction } from "./database";
import { localDatabase } from "./local";
import type { LocalDatabase } from "./types";
import { getMeta, setMeta } from "./workout-plan";

const PULL_CURSOR = "pullCursor";

export async function loadPullCursor(database?: LocalDatabase): Promise<string | null> {
  return getMeta(await localDatabase(database), PULL_CURSOR);
}

/** Mudança de uma sessão do aluno vinda do servidor (GET /sync/pull). */
export interface ServerSessionChange {
  sessionId: string;
  status: "IN_PROGRESS" | "FINISHED";
  finishedAt: string | null;
  deleted: boolean;
}

export interface PullApplyResult {
  applied: number;
  /** Sessões com registros ainda na fila: o que o aparelho tem vale até o envio terminar. */
  skippedPending: number;
}

/**
 * Aplica as mudanças de sessão e grava o cursor, numa transação. Sessão com mutações ainda na
 * fila (pendente, bloqueada ou recusada) nunca é sobrescrita: o servidor ainda não sabe de tudo.
 * Sem pendências, o servidor vence: sessão excluída some, sessão fechada por inatividade fecha.
 */
export async function applyPull(
  changes: ServerSessionChange[],
  cursor: string,
  at: string,
  database?: LocalDatabase,
): Promise<PullApplyResult> {
  const db = await localDatabase(database);
  return runInTransaction(db, async (tx) => {
    let applied = 0;
    let skippedPending = 0;
    for (const change of changes) {
      const local = await tx.getFirstAsync<{ status: string }>(
        "SELECT status FROM executed_sessions WHERE id = ?",
        change.sessionId,
      );
      if (!local) continue;
      const pending = await tx.getFirstAsync<{ seq: number }>(
        "SELECT seq FROM outbox WHERE session_id = ? LIMIT 1",
        change.sessionId,
      );
      if (pending) {
        skippedPending += 1;
        continue;
      }
      if (change.deleted) {
        await tx.runAsync(
          "DELETE FROM executed_sessions WHERE id = ?",
          change.sessionId,
        );
      } else if (change.status === "FINISHED" && local.status === "IN_PROGRESS") {
        await tx.runAsync(
          "UPDATE executed_sessions SET status = 'FINISHED', finished_at = ? WHERE id = ?",
          change.finishedAt,
          change.sessionId,
        );
      } else {
        continue;
      }
      applied += 1;
    }
    await setMeta(tx, PULL_CURSOR, cursor, at);
    return { applied, skippedPending };
  });
}
