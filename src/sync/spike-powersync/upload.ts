import type { CrudEntry } from "@powersync/react-native";
import type { SyncMutation, SyncPushRequest, SyncPushResponse } from "@/api/sync";

/** O suficiente de uma CrudEntry do PowerSync para montar a mutação. */
export type CrudLike = Pick<CrudEntry, "op" | "table" | "id" | "opData" | "metadata">;

export interface CrudTransactionLike {
  crud: CrudLike[];
  complete(): Promise<void>;
}

export interface UploadSource {
  getNextCrudTransaction(): Promise<CrudTransactionLike | null>;
}

export class UnsupportedWrite extends Error {}

/** A mutação depende de outra que o servidor ainda não tem; o SDK tenta o upload de novo depois. */
export class DeferredUpload extends Error {}

/**
 * Traduz as escritas locais (PUT/PATCH por tabela) nas mutações do /sync/push. O clientMutationId
 * vem do _metadata gravado junto com a escrita, então o reenvio da mesma transação usa as mesmas
 * chaves e o servidor responde DUPLICATE.
 */
export function toMutations(crud: readonly CrudLike[]): SyncMutation[] {
  return crud.map((entry) => {
    const data = entry.opData ?? {};
    const clientMutationId = entry.metadata;
    if (!clientMutationId) {
      throw new UnsupportedWrite(
        `Escrita sem _metadata em ${entry.table}/${entry.id}.`,
      );
    }
    if (entry.table === "executed_sessions" && entry.op === "PUT") {
      return {
        clientMutationId,
        type: "SESSION_START",
        occurredAt: String(data.started_at),
        payload: {
          sessionId: entry.id,
          prescribedSessionId: data.prescribed_session_id,
        },
      };
    }
    if (
      entry.table === "executed_sessions" &&
      entry.op === "PATCH" &&
      data.status === "FINISHED"
    ) {
      return {
        clientMutationId,
        type: "SESSION_FINISH",
        occurredAt: String(data.finished_at),
        payload: { sessionId: entry.id, rpe: data.rpe },
      };
    }
    if (entry.table === "executed_sets" && entry.op === "PUT") {
      return {
        clientMutationId,
        type: "SET_UPSERT",
        occurredAt: String(data.completed_at),
        payload: {
          sessionId: data.session_id,
          setId: entry.id,
          prescribedItemId: data.prescribed_item_id,
          exerciseId: data.exercise_id,
          setNumber: data.set_number,
          loadKg: data.load_kg,
          reps: data.reps,
          actualRestSeconds: null,
          isExtra: false,
          completedAt: data.completed_at,
        },
      };
    }
    throw new UnsupportedWrite(
      `Escrita ${entry.op} em ${entry.table} não suportada no spike.`,
    );
  });
}

export interface UploadOutcome {
  uploaded: number;
  rejected: string[];
}

/**
 * Envia a transação mais antiga da fila do PowerSync. APPLIED, DUPLICATE e REJECTED encerram a
 * transação (a recusada some do aparelho quando o servidor devolver o estado dele); DEFERRED e
 * falhas de rede lançam erro e o SDK tenta de novo com a espera dele.
 */
export async function uploadNextTransaction(
  source: UploadSource,
  push: (request: Omit<SyncPushRequest, "deviceId">) => Promise<SyncPushResponse>,
): Promise<UploadOutcome | null> {
  const transaction = await source.getNextCrudTransaction();
  if (!transaction) return null;

  const mutations = toMutations(transaction.crud);
  const { results } = await push({ mutations });
  if (results.some((result) => result.status === "DEFERRED")) {
    throw new DeferredUpload("O servidor ainda não tem a mutação anterior.");
  }

  await transaction.complete();
  return {
    uploaded: mutations.length,
    rejected: results
      .filter((result) => result.status === "REJECTED")
      .map((result) => result.error?.code ?? "REJECTED"),
  };
}
