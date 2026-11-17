import { FakeSyncServer, type InjectedFailure } from "@/test/fake-sync-server";
import { SPIKE_FIXTURE } from "../spike/fixture";
import {
  DeferredUpload,
  toMutations,
  UnsupportedWrite,
  uploadNextTransaction,
  type CrudLike,
  type CrudTransactionLike,
  type UploadSource,
} from "./upload";

const at = (n: number) => new Date(Date.UTC(2026, 10, 16, 20, 0, n)).toISOString();
let counter = 0;
const uuid = () =>
  `0193f100-0000-7000-8000-${(++counter).toString().padStart(12, "0")}`;

/** Fila de transações com a semântica do SDK: só sai a mais antiga, e só depois de complete(). */
class FakeCrudQueue implements UploadSource {
  readonly transactions: CrudLike[][] = [];

  add(...crud: CrudLike[]) {
    this.transactions.push(crud);
  }

  async getNextCrudTransaction(): Promise<CrudTransactionLike | null> {
    const crud = this.transactions[0];
    if (!crud) return null;
    return { crud, complete: async () => void this.transactions.shift() };
  }
}

/** As escritas que as funções de workout.ts geram: início, 20 séries (uma transação cada) e fim. */
function recordWorkout(queue: FakeCrudQueue) {
  const sessionId = uuid();
  queue.add({
    op: "PUT" as CrudLike["op"],
    table: "executed_sessions",
    id: sessionId,
    metadata: uuid(),
    opData: {
      student_id: SPIKE_FIXTURE.studentId,
      prescribed_session_id: SPIKE_FIXTURE.prescribedSessionId,
      status: "IN_PROGRESS",
      started_at: at(0),
    },
  });
  for (let i = 0; i < 20; i++) {
    const item = SPIKE_FIXTURE.items[Math.floor(i / 4)];
    queue.add({
      op: "PUT" as CrudLike["op"],
      table: "executed_sets",
      id: uuid(),
      metadata: uuid(),
      opData: {
        session_id: sessionId,
        prescribed_item_id: item?.prescribedItemId,
        exercise_id: item?.exerciseId,
        set_number: (i % 4) + 1,
        load_kg: 50,
        reps: 10,
        completed_at: at(i + 1),
      },
    });
  }
  queue.add({
    op: "PATCH" as CrudLike["op"],
    table: "executed_sessions",
    id: sessionId,
    metadata: uuid(),
    opData: { status: "FINISHED", finished_at: at(30), rpe: 8 },
  });
  return sessionId;
}

/** O laço que o SDK faz: chama uploadData até a fila acabar ou dar erro. */
async function drain(queue: FakeCrudQueue, server: FakeSyncServer) {
  const push = (request: { mutations: ReturnType<typeof toMutations> }) =>
    server.transport({ deviceId: "device-1", ...request });
  for (;;) {
    try {
      if (!(await uploadNextTransaction(queue, push))) return "empty";
    } catch {
      return "error";
    }
  }
}

describe("upload do PowerSync para o /sync/push", () => {
  it("traduz início, série e fim nas mutações do contrato, com o clientMutationId do _metadata", () => {
    const queue = new FakeCrudQueue();
    const sessionId = recordWorkout(queue);
    const mutations = queue.transactions.flatMap((crud) => toMutations(crud));

    expect(mutations.map((m) => m.type)).toEqual([
      "SESSION_START",
      ...Array<string>(20).fill("SET_UPSERT"),
      "SESSION_FINISH",
    ]);
    expect(mutations[0]).toMatchObject({
      payload: { sessionId, prescribedSessionId: SPIKE_FIXTURE.prescribedSessionId },
    });
    expect(mutations[1]?.payload).toMatchObject({
      sessionId,
      setNumber: 1,
      loadKg: 50,
      reps: 10,
    });
    expect(mutations.at(-1)).toMatchObject({ payload: { sessionId, rpe: 8 } });
    expect(new Set(mutations.map((m) => m.clientMutationId)).size).toBe(22);
  });

  it("recusa escrita sem _metadata ou de um tipo que o spike não cobre", () => {
    expect(() =>
      toMutations([
        { op: "PUT" as CrudLike["op"], table: "executed_sets", id: "x", opData: {} },
      ]),
    ).toThrow(UnsupportedWrite);
    expect(() =>
      toMutations([
        {
          op: "DELETE" as CrudLike["op"],
          table: "executed_sets",
          id: "x",
          metadata: "m",
        },
      ]),
    ).toThrow(UnsupportedWrite);
  });

  it("esvazia a fila do PowerSync com 22 mutações aplicadas uma vez", async () => {
    const queue = new FakeCrudQueue();
    const server = new FakeSyncServer();
    recordWorkout(queue);

    expect(await drain(queue, server)).toBe("empty");
    expect(server.keys.size).toBe(22);
    expect(server.setWrites).toEqual(Array<number>(20).fill(1));
  });

  it.each<[string, InjectedFailure]>([
    ["sem rede", "network"],
    ["o servidor grava e a resposta não volta", "timeout-after-write"],
    ["a resposta chega cortada", "cut-response"],
    ["o servidor responde 500", "server-error"],
  ])("quando %s, a transação fica e o reenvio não duplica", async (_case, failure) => {
    const queue = new FakeCrudQueue();
    const server = new FakeSyncServer();
    recordWorkout(queue);
    server.failNext(failure);

    expect(await drain(queue, server)).toBe("error");
    expect(queue.transactions).toHaveLength(22);
    expect(await drain(queue, server)).toBe("empty");
    expect(server.setWrites).toEqual(Array<number>(20).fill(1));
  });

  it("DEFERRED mantém a transação para o SDK tentar de novo", async () => {
    const queue = new FakeCrudQueue();
    const server = new FakeSyncServer();
    recordWorkout(queue);
    queue.transactions.shift();

    await expect(
      uploadNextTransaction(queue, (request) =>
        server.transport({ deviceId: "device-1", ...request }),
      ),
    ).rejects.toThrow(DeferredUpload);
    expect(queue.transactions).toHaveLength(21);
  });
});
