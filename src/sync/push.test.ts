import {
  finishLocalSession,
  listOutbox,
  migrate,
  outboxSummary,
  saveLocalSet,
  startLocalSession,
} from "@/db";
import { migrations } from "@/db/migrations";
import { FakeSyncServer } from "@/test/fake-sync-server";
import { NodeSqliteDatabase } from "@/test/node-sqlite-database";
import { pushPending } from "./push";

/** Treino feito sem rede: início, 4 séries e fim (6 mutações na fila). */
async function offlineWorkout() {
  const database = new NodeSqliteDatabase();
  await migrate(database, migrations);
  const session = await startLocalSession(
    {
      prescribedSessionId: "ps1",
      workoutName: "Treino A",
      startedAt: new Date("2026-11-22T20:00:00Z"),
      timezone: "America/Sao_Paulo",
    },
    database,
  );
  const sets = [];
  for (const setNumber of [1, 2, 3, 4]) {
    sets.push(
      await saveLocalSet(
        {
          sessionId: session.id,
          prescribedItemId: "pi1",
          exerciseId: "e1",
          setNumber,
          loadKg: 80,
          reps: 10,
          actualRestSeconds: 90,
          isExtra: false,
          completedAt: new Date(`2026-11-22T20:0${setNumber}:00Z`),
        },
        database,
      ),
    );
  }
  await finishLocalSession(
    session.id,
    { finishedAt: new Date("2026-11-22T20:40:00Z"), rpe: 8 },
    database,
  );
  return { database, session, sets };
}

function setup() {
  const server = new FakeSyncServer();
  let clock = 1_000_000;
  return {
    server,
    advance: (ms: number) => (clock += ms),
    deps: (database: NodeSqliteDatabase) => ({
      database,
      transport: server.transport,
      now: () => clock,
      random: () => 0.5,
      deviceId: () => Promise.resolve("0193aa00-0000-7000-8000-000000000001"),
    }),
  };
}

describe("envio da fila", () => {
  it("modo avião: tudo fica na fila; ao reconectar, a fila esvazia sem duplicar", async () => {
    const { database } = await offlineWorkout();
    const { server, deps, advance } = setup();
    server.failNext("network");

    const offline = await pushPending(deps(database));
    expect(offline).toMatchObject({
      failed: true,
      errorCode: "NETWORK_ERROR",
      removed: 0,
    });
    expect((await outboxSummary(database)).pending).toBe(6);

    advance(60_000);
    const online = await pushPending(deps(database));
    expect(online).toMatchObject({ failed: false, removed: 6 });
    expect(online.summaries).toEqual([expect.objectContaining({ volumeKg: 1600 })]);
    expect(await listOutbox(database)).toEqual([]);
    expect(server.setWrites).toEqual([1, 1, 1, 1]);
  });

  it("queda no meio do lote (o servidor gravou, a resposta não voltou): retoma sem duplicar", async () => {
    const { database } = await offlineWorkout();
    const { server, deps, advance } = setup();
    server.failNext("timeout-after-write", "cut-response");

    await pushPending(deps(database));
    advance(60_000);
    await pushPending(deps(database));
    advance(60_000);
    const last = await pushPending(deps(database));

    expect(last.removed).toBe(6);
    expect(await listOutbox(database)).toEqual([]);
    expect(server.setWrites).toEqual([1, 1, 1, 1]);
    expect(server.requests).toHaveLength(3);
  });

  it("espera crescente: antes da hora da nova tentativa, nada sai; 429 respeita o Retry-After", async () => {
    const { database } = await offlineWorkout();
    const { server, deps, advance } = setup();
    server.failNext("server-error", "rate-limited");

    await pushPending(deps(database));
    expect((await pushPending(deps(database))).sent).toBe(0);
    advance(1_000);
    expect(await pushPending(deps(database))).toMatchObject({
      failed: true,
      errorCode: "RATE_LIMITED",
    });
    advance(20_000);
    expect((await pushPending(deps(database))).sent).toBe(0);
    advance(15_000);
    expect((await pushPending(deps(database))).removed).toBe(6);
  });

  it("sessão expirada (401) não perde séries; lote malformado (422) é recusado de vez", async () => {
    const { database } = await offlineWorkout();
    const { server, deps, advance } = setup();
    server.failNext("unauthenticated");
    expect(await pushPending(deps(database))).toMatchObject({ failed: true });
    expect((await outboxSummary(database)).pending).toBe(6);

    advance(60_000);
    server.failNext("malformed");
    expect(await pushPending(deps(database))).toMatchObject({ rejected: 6 });
    expect(await outboxSummary(database)).toMatchObject({ pending: 0, rejected: 6 });
  });

  it("REJECTED sai do envio com o motivo; as outras seguem", async () => {
    const { database, sets } = await offlineWorkout();
    const { server, deps } = setup();
    server.rejectSets.add(sets[1]!.id);

    const report = await pushPending(deps(database));

    expect(report).toMatchObject({ removed: 5, rejected: 1 });
    expect(await listOutbox(database)).toEqual([
      expect.objectContaining({
        type: "SET_UPSERT",
        state: "REJECTED",
        lastError: "SESSION_EDIT_WINDOW_EXPIRED",
      }),
    ]);
  });

  it("DEFERRED fica na fila e volta depois, sem passar na frente", async () => {
    const { database, session } = await offlineWorkout();
    const { server, deps, advance } = setup();
    const queue = await listOutbox(database);
    // O início chega numa rodada; as séries ficam esperando até a próxima.
    await pushPending({
      ...deps(database),
      transport: (body) =>
        server.transport({ ...body, mutations: body.mutations.slice(1) }),
    });
    expect(server.sessions.has(session.id)).toBe(false);
    expect((await outboxSummary(database)).pending).toBe(6);

    advance(60_000);
    expect((await pushPending(deps(database))).removed).toBe(6);
    expect(server.requests.at(-1)?.[0]).toBe(queue[0]?.clientMutationId);
    expect(server.setWrites).toEqual([1, 1, 1, 1]);
  });
});
