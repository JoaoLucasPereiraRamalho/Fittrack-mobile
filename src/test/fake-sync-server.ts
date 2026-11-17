import { ApiError } from "@/api/errors";
import type { SyncPushRequest, SyncPushResponse, SyncResult } from "@/api/sync";

export type InjectedFailure =
  | "network" // a requisição não chega ao servidor
  | "timeout-after-write" // o servidor grava, mas a resposta não volta
  | "server-error" // 500 antes de gravar
  | "cut-response" // o servidor grava e a resposta chega cortada
  | "rate-limited"; // 429 com Retry-After

/**
 * Servidor simulado com o comportamento do /sync/push do spike (fittrack-api, branch spike/sync):
 * idempotente por clientMutationId, DEFERRED para série de sessão que ainda não existe.
 */
export class FakeSyncServer {
  readonly keys = new Set<string>();
  readonly sessions = new Set<string>();
  readonly sets = new Map<string, number>();
  readonly received: string[][] = [];
  private failures: InjectedFailure[] = [];

  failNext(...failures: InjectedFailure[]): void {
    this.failures.push(...failures);
  }

  /** Quantas vezes cada série foi gravada: tudo 1 = nenhuma duplicata. */
  get setWrites(): number[] {
    return [...this.sets.values()];
  }

  readonly transport = async (request: SyncPushRequest): Promise<SyncPushResponse> => {
    const failure = this.failures.shift();
    if (failure === "network") throw ApiError.network(new Error("offline"));
    if (failure === "server-error") throw ApiError.fromResponse(500, null, "req-500");
    if (failure === "rate-limited")
      throw ApiError.fromResponse(429, null, "req-429", "30");

    this.received.push(request.mutations.map((m) => m.clientMutationId));
    const results = request.mutations.map((mutation) => this.apply(mutation));

    if (failure === "timeout-after-write") throw ApiError.network(new Error("timeout"));
    if (failure === "cut-response") throw ApiError.invalidResponse(200, "req-cut");
    return { results, nextPullCursor: null };
  };

  private apply(mutation: SyncPushRequest["mutations"][number]): SyncResult {
    const { clientMutationId, type, payload } = mutation;
    if (this.keys.has(clientMutationId))
      return { clientMutationId, status: "DUPLICATE" };
    const sessionId = String(payload.sessionId);
    if (type !== "SESSION_START" && !this.sessions.has(sessionId)) {
      return { clientMutationId, status: "DEFERRED" };
    }
    this.keys.add(clientMutationId);
    if (type === "SESSION_START") this.sessions.add(sessionId);
    if (type === "SET_UPSERT") {
      const setId = String(payload.setId);
      this.sets.set(setId, (this.sets.get(setId) ?? 0) + 1);
    }
    return { clientMutationId, status: "APPLIED" };
  }
}
