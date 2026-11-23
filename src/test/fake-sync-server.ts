import { ApiError } from "@/api/errors";
import type {
  SyncPushMutations200Data,
  SyncPushMutations200DataResultsItem,
  SyncPushMutationsBody,
} from "@/api/generated/fittrack";

export type InjectedFailure =
  | "network" // a requisição não chega ao servidor
  | "timeout-after-write" // o servidor grava, mas a resposta não volta
  | "server-error" // 500 antes de gravar
  | "cut-response" // o servidor grava e a resposta chega cortada
  | "rate-limited" // 429 com Retry-After
  | "unauthenticated" // 401: sessão expirada
  | "malformed"; // 422 do lote inteiro

/**
 * Servidor com o comportamento do POST /sync/push (docs/API.md, seção 6): idempotente por
 * clientMutationId, DEFERRED para mutação de sessão que ainda não existe, REJECTED por regra.
 */
export class FakeSyncServer {
  readonly keys = new Set<string>();
  readonly sessions = new Set<string>();
  readonly sets = new Map<string, number>();
  readonly requests: string[][] = [];
  /** setId que o servidor recusa (ex.: fora da janela de edição). */
  readonly rejectSets = new Set<string>();
  /** clientMutationId que o servidor recusa (ex.: início com outra sessão aberta no servidor). */
  readonly rejectMutations = new Set<string>();
  /** clientMutationId que volta DEFERRED na primeira vez (o servidor ainda não pode aplicar). */
  readonly deferOnce = new Set<string>();
  private failures: InjectedFailure[] = [];

  failNext(...failures: InjectedFailure[]): void {
    this.failures.push(...failures);
  }

  /** Quantas vezes cada série foi gravada: tudo 1 = nenhuma duplicata. */
  get setWrites(): number[] {
    return [...this.sets.values()];
  }

  readonly transport = async (
    body: SyncPushMutationsBody,
  ): Promise<SyncPushMutations200Data> => {
    const failure = this.failures.shift();
    if (failure === "network") throw ApiError.network(new Error("offline"));
    if (failure === "server-error")
      throw ApiError.fromResponse(
        500,
        { error: { code: "INTERNAL_ERROR" } },
        "req-500",
      );
    if (failure === "rate-limited")
      throw ApiError.fromResponse(
        429,
        { error: { code: "RATE_LIMITED" } },
        "req-429",
        "30",
      );
    if (failure === "unauthenticated") {
      throw ApiError.fromResponse(
        401,
        { error: { code: "UNAUTHENTICATED" } },
        "req-401",
      );
    }
    if (failure === "malformed") {
      throw ApiError.fromResponse(
        422,
        { error: { code: "VALIDATION_ERROR" } },
        "req-422",
      );
    }

    this.requests.push(body.mutations.map((m) => m.clientMutationId));
    const results = body.mutations.map((mutation) => this.apply(mutation));

    if (failure === "timeout-after-write") throw ApiError.network(new Error("timeout"));
    if (failure === "cut-response") throw ApiError.invalidResponse(200, "req-cut");
    return { results };
  };

  private apply(
    mutation: SyncPushMutationsBody["mutations"][number],
  ): SyncPushMutations200DataResultsItem {
    const { clientMutationId, type, payload } = mutation;
    if (this.keys.has(clientMutationId))
      return { clientMutationId, status: "DUPLICATE" };
    if (this.deferOnce.delete(clientMutationId))
      return { clientMutationId, status: "DEFERRED" };
    if (this.rejectMutations.has(clientMutationId)) {
      this.keys.add(clientMutationId);
      return {
        clientMutationId,
        status: "REJECTED",
        error: { code: "ACTIVE_SESSION_EXISTS", message: "x", details: [] },
      };
    }
    const sessionId = String(payload.sessionId);
    if (type !== "SESSION_START" && !this.sessions.has(sessionId)) {
      return { clientMutationId, status: "DEFERRED" };
    }
    this.keys.add(clientMutationId);
    if (type === "SET_UPSERT" && this.rejectSets.has(String(payload.setId))) {
      return {
        clientMutationId,
        status: "REJECTED",
        error: { code: "SESSION_EDIT_WINDOW_EXPIRED", message: "x", details: [] },
      };
    }
    if (type === "SESSION_START") this.sessions.add(sessionId);
    if (type === "SET_UPSERT") {
      const setId = String(payload.setId);
      this.sets.set(setId, (this.sets.get(setId) ?? 0) + 1);
    }
    if (type === "SESSION_FINISH") {
      return {
        clientMutationId,
        status: "APPLIED",
        sessionSummary: {
          sessionId,
          durationSeconds: 2400,
          volumeKg: 1600,
          completedSets: this.sets.size,
          prescribedSets: 7,
          personalRecords: [],
          countedForGamification: null,
          notCountedReason: null,
          lateAccepted: null,
          unlockedBadges: [],
          pendingConfirmations: [],
        },
      };
    }
    return { clientMutationId, status: "APPLIED" };
  }
}
