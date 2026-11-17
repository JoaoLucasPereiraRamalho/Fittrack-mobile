import { ApiError } from "@/api/errors";
import { migrate } from "@/db/migrate";
import { FakeSyncServer, type InjectedFailure } from "@/test/fake-sync-server";
import { NodeSqliteDatabase } from "@/test/node-sqlite-database";
import { outboxCounts, retryNow } from "./outbox";
import { pushPending } from "./push";
import {
  currentWorkout,
  finishWorkout,
  recordNextSet,
  SPIKE_MIGRATIONS,
  startWorkout,
} from "./spike/workout";

const DEVICE_ID = "0193f000-0000-7000-8000-0000000000aa";

async function setup() {
  const db = new NodeSqliteDatabase();
  await migrate(db, SPIKE_MIGRATIONS);
  const server = new FakeSyncServer();
  let clock = 1_000_000;
  const options = {
    deviceId: DEVICE_ID,
    transport: server.transport,
    now: () => clock,
    random: () => 1,
  };
  const advance = (ms: number) => {
    clock += ms;
  };
  return { db, server, options, advance };
}

/** O fluxo do cenário: iniciar, 20 séries e finalizar, tudo offline. */
async function recordWorkout(db: NodeSqliteDatabase) {
  const sessionId = await startWorkout(db);
  for (let i = 0; i < 20; i++) await recordNextSet(db, sessionId);
  await finishWorkout(db, sessionId);
  return sessionId;
}

describe("pushPending", () => {
  it("grava as 20 séries e as mutações da fila juntas, em ordem", async () => {
    const { db } = await setup();
    await recordWorkout(db);

    const queue = await db.getAllAsync<{ type: string }>(
      "SELECT type FROM outbox ORDER BY seq",
    );
    expect(queue.map((row) => row.type)).toEqual([
      "SESSION_START",
      ...Array<string>(20).fill("SET_UPSERT"),
      "SESSION_FINISH",
    ]);
    expect(await currentWorkout(db)).toMatchObject({ setsDone: 20, finished: true });
  });

  it("esvazia a fila num envio quando há rede", async () => {
    const { db, server, options } = await setup();
    await recordWorkout(db);

    const report = await pushPending(db, options);

    expect(report).toEqual({ sent: 22, removed: 22, rejected: 0, failed: false });
    expect(await outboxCounts(db)).toMatchObject({ pending: 0, rejected: 0 });
    expect(server.setWrites).toEqual(Array<number>(20).fill(1));
  });

  it("sem rede mantém tudo na fila e espera mais a cada tentativa", async () => {
    const { db, server, options, advance } = await setup();
    await recordWorkout(db);
    server.failNext("network", "network", "network");

    await pushPending(db, options);
    expect(await outboxCounts(db)).toMatchObject({
      pending: 22,
      lastError: "NETWORK_ERROR",
    });
    const first = (await outboxCounts(db)).nextAttemptAt;

    expect(await pushPending(db, options)).toMatchObject({ sent: 0 });
    advance(1_000);
    await pushPending(db, options);
    const second = (await outboxCounts(db)).nextAttemptAt;

    expect(first).toBe(1_000_000 + 1_000);
    expect(second).toBe(1_001_000 + 2_000);
    expect(server.received).toHaveLength(0);
  });

  it.each<[string, InjectedFailure]>([
    ["o servidor grava e a resposta não volta", "timeout-after-write"],
    ["a resposta chega cortada", "cut-response"],
    ["o servidor responde 500", "server-error"],
  ])("quando %s, o reenvio não perde nem duplica séries", async (_case, failure) => {
    const { db, server, options, advance } = await setup();
    await recordWorkout(db);
    server.failNext(failure);

    await pushPending(db, options);
    expect((await outboxCounts(db)).pending).toBe(22);
    advance(60_000);
    await pushPending(db, options);

    expect(await outboxCounts(db)).toMatchObject({ pending: 0, rejected: 0 });
    expect(server.setWrites).toEqual(Array<number>(20).fill(1));
  });

  it("respeita o Retry-After do 429", async () => {
    const { db, server, options, advance } = await setup();
    await recordWorkout(db);
    server.failNext("rate-limited");

    await pushPending(db, options);
    advance(29_000);
    expect(await pushPending(db, options)).toMatchObject({ sent: 0 });
    advance(1_000);
    expect(await pushPending(db, options)).toMatchObject({ removed: 22 });
  });

  it("ao reconectar tenta já, sem esperar o fim da espera crescente", async () => {
    const { db, server, options } = await setup();
    await recordWorkout(db);
    server.failNext("network");
    await pushPending(db, options);

    await retryNow(db);

    expect(await pushPending(db, options)).toMatchObject({ removed: 22 });
  });

  it("cortes repetidos no meio de vários treinos terminam com a fila vazia, sem perda nem duplicata", async () => {
    const { db, server, options, advance } = await setup();
    const failures: InjectedFailure[] = [
      "network",
      "timeout-after-write",
      "cut-response",
      "server-error",
    ];
    for (let round = 0; round < 5; round++) {
      const sessionId = await startWorkout(db);
      for (let i = 0; i < 20; i++) {
        await recordNextSet(db, sessionId);
        if (i === 9) {
          server.failNext(failures[round % failures.length] ?? "network");
          await pushPending(db, options);
        }
      }
      await finishWorkout(db, sessionId);
      advance(60_000);
      await pushPending(db, options);
    }

    expect(await outboxCounts(db)).toMatchObject({ pending: 0, rejected: 0 });
    expect(server.sessions.size).toBe(5);
    expect(server.setWrites).toEqual(Array<number>(100).fill(1));
  });

  it("recusa de vez o lote mal formado (422) e mantém a fila em 401 e 426", async () => {
    const run = async (status: number) => {
      const { db, options } = await setup();
      await recordWorkout(db);
      await pushPending(db, {
        ...options,
        transport: async () => {
          throw ApiError.fromResponse(
            status,
            { error: { code: `HTTP_${status}` } },
            "req",
          );
        },
      });
      return outboxCounts(db);
    };

    expect(await run(422)).toMatchObject({ pending: 0, rejected: 22 });
    expect(await run(401)).toMatchObject({ pending: 22, rejected: 0 });
    expect(await run(426)).toMatchObject({ pending: 22, rejected: 0 });
  });
});
