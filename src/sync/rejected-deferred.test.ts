import {
  discardMutation,
  dueOutbox,
  listOutbox,
  migrate,
  outboxSummary,
  retryRejected,
  saveLocalSet,
  scheduleOutboxRetry,
  startLocalSession,
  finishLocalSession,
  type LocalDatabase,
} from "@/db";
import { migrations } from "@/db/migrations";
import { FakeSyncServer } from "@/test/fake-sync-server";
import { NodeSqliteDatabase } from "@/test/node-sqlite-database";
import { pushPending } from "./push";

async function db() {
  const database = new NodeSqliteDatabase();
  await migrate(database, migrations);
  return database;
}

/** Um treino inteiro na fila: início, duas séries e fim. */
async function workout(database: LocalDatabase, at: string) {
  const session = await startLocalSession(
    {
      prescribedSessionId: "ps1",
      workoutName: "A",
      startedAt: new Date(at),
      timezone: "UTC",
    },
    database,
  );
  for (const setNumber of [1, 2]) {
    await saveLocalSet(
      {
        sessionId: session.id,
        prescribedItemId: "pi1",
        exerciseId: "e1",
        setNumber,
        loadKg: 50,
        reps: 10,
        actualRestSeconds: null,
        isExtra: false,
        completedAt: new Date(Date.parse(at) + setNumber * 60_000),
      },
      database,
    );
  }
  await finishLocalSession(
    session.id,
    { finishedAt: new Date(Date.parse(at) + 30 * 60_000), rpe: 7 },
    database,
  );
  return session.id;
}

function setup(database: LocalDatabase) {
  const server = new FakeSyncServer();
  let clock = 1_000_000;
  return {
    server,
    advance: (ms: number) => (clock += ms),
    push: () =>
      pushPending({
        database,
        transport: server.transport,
        now: () => clock,
        random: () => 0.5,
        deviceId: () => Promise.resolve("0193aa00-0000-7000-8000-000000000001"),
      }),
  };
}

const sessionOf = async (database: LocalDatabase, sessionId: string) =>
  (await listOutbox(database)).filter((m) => m.payload.sessionId === sessionId);

describe("REJECTED e DEFERRED sem travar a fila", () => {
  it("início recusado bloqueia só o resto da sessão; a outra sessão segue e esvazia", async () => {
    const database = await db();
    const a = await workout(database, "2026-11-20T10:00:00Z");
    const b = await workout(database, "2026-11-21T10:00:00Z");
    const { server, push } = setup(database);
    server.rejectMutations.add((await sessionOf(database, a))[0]!.clientMutationId);
    // O servidor nunca ouviu falar da sessão A: as séries dela voltariam DEFERRED para sempre.
    server.sessions.delete(a);

    await push();

    expect(
      (await sessionOf(database, a)).map((m) => [m.type, m.state, m.lastError]),
    ).toEqual([
      ["SESSION_START", "REJECTED", "ACTIVE_SESSION_EXISTS"],
      ["SET_UPSERT", "BLOCKED", "BLOCKED_BY_REJECTED"],
      ["SET_UPSERT", "BLOCKED", "BLOCKED_BY_REJECTED"],
      ["SESSION_FINISH", "BLOCKED", "BLOCKED_BY_REJECTED"],
    ]);
    expect(await sessionOf(database, b)).toEqual([]);
    expect(await outboxSummary(database)).toMatchObject({
      pending: 0,
      rejected: 1,
      blocked: 3,
    });
    expect(server.setWrites).toEqual([1, 1]);
  });

  it("DEFERRED espera e volta depois; só a sessão dela espera", async () => {
    const database = await db();
    const a = await workout(database, "2026-11-20T10:00:00Z");
    const b = await workout(database, "2026-11-21T10:00:00Z");
    const { server, push, advance } = setup(database);
    server.deferOnce.add((await sessionOf(database, a))[1]!.clientMutationId);

    await push();
    // A primeira série de A voltou DEFERRED e espera; o resto do lote já entrou, e B também.
    expect((await sessionOf(database, a)).map((m) => [m.type, m.lastError])).toEqual([
      ["SET_UPSERT", "DEFERRED"],
    ]);
    expect(await sessionOf(database, b)).toEqual([]);

    advance(60_000);
    await push();
    expect(await listOutbox(database)).toEqual([]);
    expect(server.setWrites).toEqual([1, 1, 1, 1]);
  });

  it("uma sessão esperando a nova tentativa não segura as outras", async () => {
    const database = await db();
    const a = await workout(database, "2026-11-20T10:00:00Z");
    await workout(database, "2026-11-21T10:00:00Z");
    const [startA] = await sessionOf(database, a);
    await scheduleOutboxRetry([startA!], () => 5000, "NETWORK_ERROR", database);

    const due = await dueOutbox(1000, 100, database);
    expect(due.every((m) => m.payload.sessionId !== a)).toBe(true);
    expect(due).toHaveLength(4);
  });
});

describe("área de problemas", () => {
  it("descartar a série recusada libera as bloqueadas da sessão", async () => {
    const database = await db();
    const a = await workout(database, "2026-11-20T10:00:00Z");
    const { server, push, advance } = setup(database);
    const [, firstSet] = await sessionOf(database, a);
    server.rejectSets.add(String(firstSet!.payload.setId));
    // A rede cai depois da série recusada: o resto da sessão ainda não foi.
    const original = server.transport;
    let calls = 0;
    const cut = (body: Parameters<typeof original>[0]) =>
      original({
        ...body,
        mutations: calls++ === 0 ? body.mutations.slice(0, 2) : body.mutations,
      });
    await pushPending({
      database,
      transport: cut,
      now: () => 1_000_000,
      random: () => 0.5,
      deviceId: () => Promise.resolve("0193aa00-0000-7000-8000-000000000001"),
    });
    expect(await outboxSummary(database)).toMatchObject({ rejected: 1, blocked: 2 });

    await discardMutation(firstSet!.seq, database);
    expect(await outboxSummary(database)).toMatchObject({
      pending: 2,
      rejected: 0,
      blocked: 0,
    });
    advance(60_000);
    await push();
    expect(await listOutbox(database)).toEqual([]);
  });

  it("descartar o início recusado leva junto o que dependia dele", async () => {
    const database = await db();
    const a = await workout(database, "2026-11-20T10:00:00Z");
    const { server, push } = setup(database);
    const [start] = await sessionOf(database, a);
    server.rejectMutations.add(start!.clientMutationId);
    await push();

    await discardMutation(start!.seq, database);
    expect(await listOutbox(database)).toEqual([]);
  });

  it("tentar de novo a recusada (causa corrigida) reenvia ela e as bloqueadas", async () => {
    const database = await db();
    const a = await workout(database, "2026-11-20T10:00:00Z");
    const { server, push } = setup(database);
    const [start] = await sessionOf(database, a);
    server.rejectMutations.add(start!.clientMutationId);
    await push();

    // No servidor real a chave recusada responderia DUPLICATE; aqui a causa foi resolvida.
    server.rejectMutations.delete(start!.clientMutationId);
    server.keys.delete(start!.clientMutationId);
    await retryRejected(start!.seq, database);
    await push();
    expect(await listOutbox(database)).toEqual([]);
    expect(server.setWrites).toEqual([1, 1]);
  });
});
