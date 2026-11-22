import { ApiError } from "@/api/errors";
import {
  syncPushMutations,
  type SyncPushMutations200Data,
  type SyncPushMutations200DataResultsItem,
  type SyncPushMutationsBody,
} from "@/api/generated/fittrack";
import {
  deviceId as localDeviceId,
  dueOutbox,
  markRejected,
  removeFromOutbox,
  scheduleOutboxRetry,
  type LocalDatabase,
} from "@/db";
import { retryDelayMs } from "./backoff";

export type PushTransport = (
  body: SyncPushMutationsBody,
) => Promise<SyncPushMutations200Data>;
export type SessionSummary = NonNullable<
  SyncPushMutations200DataResultsItem["sessionSummary"]
>;

export interface PushDeps {
  transport: PushTransport;
  now: () => number;
  random: () => number;
  deviceId: () => Promise<string>;
  database?: LocalDatabase;
}

export const defaultPushDeps: PushDeps = {
  transport: async (body) => (await syncPushMutations(body)).data,
  now: () => Date.now(),
  random: () => Math.random(),
  deviceId: () => localDeviceId(),
};

export interface PushReport {
  sent: number;
  removed: number;
  rejected: number;
  /** O lote inteiro falhou (rede, 5xx, 429, 401, 426): tudo continua na fila. */
  failed: boolean;
  errorCode: string | null;
  /** Resumo que o servidor devolveu para cada SESSION_FINISH aplicado. */
  summaries: SessionSummary[];
}

/**
 * Só um lote malformado é recusado de vez (spike FT-5). 401 (sessão), 426 (atualizar o app), 408 e
 * 429 mantêm a fila: as séries não se perdem por causa do estado do aparelho.
 */
const PERMANENT_STATUSES = new Set([400, 413, 422]);

/**
 * Esvazia a fila em lotes ordenados até acabar, falhar ou parar de andar (só DEFERRED). Reenviar
 * é seguro: o servidor reconhece o clientMutationId e responde DUPLICATE.
 */
export async function pushPending(
  overrides: Partial<PushDeps> = {},
): Promise<PushReport> {
  const deps = { ...defaultPushDeps, ...overrides };
  const report: PushReport = {
    sent: 0,
    removed: 0,
    rejected: 0,
    failed: false,
    errorCode: null,
    summaries: [],
  };
  const device = await deps.deviceId();
  const delay =
    (minMs = 0) =>
    (attempts: number) =>
      deps.now() + Math.max(minMs, retryDelayMs(attempts, deps.random));

  for (;;) {
    const batch = await dueOutbox(deps.now(), 100, deps.database);
    if (batch.length === 0) return report;

    let response: SyncPushMutations200Data;
    try {
      response = await deps.transport({
        deviceId: device,
        mutations: batch.map(({ clientMutationId, type, occurredAt, payload }) => ({
          clientMutationId,
          type,
          occurredAt,
          payload,
        })),
      });
    } catch (error) {
      const apiError = error instanceof ApiError ? error : ApiError.network(error);
      if (PERMANENT_STATUSES.has(apiError.status)) {
        for (const item of batch)
          await markRejected(item.seq, apiError.code, deps.database);
        report.rejected += batch.length;
        report.errorCode = apiError.code;
        return report;
      }
      await scheduleOutboxRetry(
        batch,
        delay((apiError.retryAfterSeconds ?? 0) * 1000),
        apiError.code,
        deps.database,
      );
      return { ...report, failed: true, errorCode: apiError.code };
    }

    report.sent += batch.length;
    const byId = new Map(
      response.results.map((result) => [result.clientMutationId, result]),
    );
    const done: number[] = [];
    let progressed = 0;
    for (const item of batch) {
      const result = byId.get(item.clientMutationId);
      if (!result) continue;
      if (result.status === "APPLIED" || result.status === "DUPLICATE") {
        done.push(item.seq);
        if (result.sessionSummary) report.summaries.push(result.sessionSummary);
      } else if (result.status === "REJECTED") {
        await markRejected(item.seq, result.error?.code ?? "REJECTED", deps.database);
        report.rejected += 1;
        progressed += 1;
      } else {
        await scheduleOutboxRetry([item], delay(), "DEFERRED", deps.database);
      }
    }
    await removeFromOutbox(done, deps.database);
    report.removed += done.length;
    if (done.length + progressed === 0) return report;
  }
}
