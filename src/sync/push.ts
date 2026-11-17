import { ApiError } from "@/api/errors";
import type { SyncPushRequest, SyncPushResponse } from "@/api/sync";
import type { SqlExecutor } from "@/db/types";
import { applyResults, dueBatch, rejectBatch, scheduleRetry } from "./outbox";

export type PushTransport = (request: SyncPushRequest) => Promise<SyncPushResponse>;

export interface PushOptions {
  deviceId: string;
  transport: PushTransport;
  now?: () => number;
  random?: () => number;
}

export interface PushReport {
  sent: number;
  removed: number;
  rejected: number;
  failed: boolean;
}

/**
 * Esvazia a fila em lotes, em ordem, até acabar, falhar ou não haver progresso (só DEFERRED).
 * Rede, 5xx e 429 mantêm tudo na fila com espera crescente; o reenvio é seguro porque o servidor
 * reconhece o clientMutationId e responde DUPLICATE.
 */
export async function pushPending(
  db: SqlExecutor,
  { deviceId, transport, now = Date.now, random }: PushOptions,
): Promise<PushReport> {
  const report: PushReport = { sent: 0, removed: 0, rejected: 0, failed: false };

  for (;;) {
    const batch = await dueBatch(db, now());
    if (batch.length === 0) return report;

    let response: SyncPushResponse;
    try {
      response = await transport({
        deviceId,
        mutations: batch.map(({ clientMutationId, type, occurredAt, payload }) => ({
          clientMutationId,
          type,
          occurredAt,
          payload,
        })),
      });
    } catch (error) {
      const apiError = error instanceof ApiError ? error : ApiError.network(error);
      if (isPermanent(apiError)) {
        await rejectBatch(db, batch, apiError.code);
        report.rejected += batch.length;
        return report;
      }
      await scheduleRetry(
        db,
        batch,
        now(),
        apiError.code,
        random,
        (apiError.retryAfterSeconds ?? 0) * 1000,
      );
      report.failed = true;
      return report;
    }

    report.sent += batch.length;
    const outcome = await applyResults(db, batch, response.results, now(), random);
    report.removed += outcome.removed;
    report.rejected += outcome.rejected;
    if (outcome.removed + outcome.rejected === 0) return report;
  }
}

/**
 * Só um lote mal formado é recusado de vez. 401 (sessão), 426 (atualizar o app), 408 e 429 mantêm
 * a fila: as séries não podem se perder por causa do estado do aparelho.
 */
const PERMANENT_STATUSES = new Set([400, 413, 422]);

function isPermanent(error: ApiError): boolean {
  return PERMANENT_STATUSES.has(error.status);
}
