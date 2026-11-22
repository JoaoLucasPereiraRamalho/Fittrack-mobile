import {
  deleteLocalSet,
  finishLocalSession,
  listOutbox,
  migrate,
  saveLocalSet,
  startLocalSession,
  type LocalDatabase,
} from "@/db";
import { migrations } from "@/db/migrations";
import { FakeSyncServer, type InjectedFailure } from "@/test/fake-sync-server";
import { NodeSqliteDatabase } from "@/test/node-sqlite-database";
import { pushPending } from "./push";

/** Gerador com semente (mulberry32): a mesma semente repete a execução inteira. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FAILURES: InjectedFailure[] = [
  "network",
  "timeout-after-write",
  "server-error",
  "cut-response",
  "rate-limited",
];

/**
 * Um treino registrado no aparelho (pelas mesmas funções que as telas usam), com o envio
 * tentando no meio: entre uma ação e outra a rede cai em pontos aleatórios. Devolve as séries que
 * o servidor precisa ter no fim (as apagadas saem).
 */
async function workoutUnderBadNetwork(
  database: LocalDatabase,
  server: FakeSyncServer,
  random: () => number,
  clock: { now: number },
) {
  const push = () =>
    pushPending({
      database,
      transport: server.transport,
      now: () => clock.now,
      random,
      deviceId: () => Promise.resolve("0193aa00-0000-7000-8000-000000000001"),
    });
  const maybeSync = async () => {
    if (random() < 0.5) return;
    if (random() < 0.6)
      server.failNext(FAILURES[Math.floor(random() * FAILURES.length)]!);
    await push();
    clock.now += 1000 + Math.floor(random() * 90_000);
  };

  const t0 = Date.parse("2026-11-20T10:00:00Z");
  const session = await startLocalSession(
    {
      prescribedSessionId: "ps1",
      workoutName: "A",
      startedAt: new Date(t0),
      timezone: "UTC",
    },
    database,
  );
  await maybeSync();
  const kept = new Set<string>();
  const total = 4 + Math.floor(random() * 12);
  for (let i = 0; i < total; i++) {
    const set = await saveLocalSet(
      {
        sessionId: session.id,
        prescribedItemId: `pi${i % 3}`,
        exerciseId: `e${i % 3}`,
        setNumber: Math.floor(i / 3) + 1,
        loadKg: 40 + i,
        reps: 8 + (i % 4),
        actualRestSeconds: 90,
        isExtra: false,
        completedAt: new Date(t0 + (i + 1) * 120_000),
      },
      database,
    );
    kept.add(set.id);
    if (random() < 0.1) {
      await deleteLocalSet(session.id, set.id, database);
      kept.delete(set.id);
    }
    await maybeSync();
  }
  await finishLocalSession(
    session.id,
    { finishedAt: new Date(t0 + 60 * 60_000), rpe: 8 },
    database,
  );
  return { kept, push };
}

/** A rede volta e fica: o app tenta até a fila esvaziar (com a espera crescente respeitada). */
async function drain(
  push: () => Promise<unknown>,
  database: LocalDatabase,
  clock: { now: number },
) {
  for (let round = 0; round < 50 && (await listOutbox(database)).length > 0; round++) {
    clock.now += 120_000;
    await push();
  }
}

describe("queda de rede em pontos aleatórios (semente fixa)", () => {
  const RUNS = 60;

  it(`${RUNS} treinos: a fila termina vazia, sem série perdida nem duplicada`, async () => {
    const divergences: number[] = [];
    for (let seed = 1; seed <= RUNS; seed++) {
      const random = rng(seed);
      const database = new NodeSqliteDatabase();
      await migrate(database, migrations);
      const server = new FakeSyncServer();
      const clock = { now: 1_000_000 };
      const { kept, push } = await workoutUnderBadNetwork(
        database,
        server,
        random,
        clock,
      );
      await drain(push, database, clock);

      // O servidor simulado conta cada gravação da série; a apagada chegou e depois saiu.
      const empty = (await listOutbox(database)).length === 0;
      const noDuplicates = server.setWrites.every((writes) => writes === 1);
      const noLoss = [...kept].every((id) => server.sets.has(id));
      if (!empty || !noDuplicates || !noLoss) divergences.push(seed);
    }
    // Se uma semente divergir, rodar só ela com rng(seed) reproduz o caso exato.
    expect(divergences).toEqual([]);
  });

  it("o teste acusa um aparelho que gera o id da mutação no envio (sabotagem do spike)", async () => {
    const database = new NodeSqliteDatabase();
    await migrate(database, migrations);
    const server = new FakeSyncServer();
    const clock = { now: 1_000_000 };
    const session = await startLocalSession(
      {
        prescribedSessionId: "ps1",
        workoutName: "A",
        startedAt: new Date("2026-11-20T10:00:00Z"),
        timezone: "UTC",
      },
      database,
    );
    await saveLocalSet(
      {
        sessionId: session.id,
        prescribedItemId: "pi",
        exerciseId: "e",
        setNumber: 1,
        loadKg: 10,
        reps: 10,
        actualRestSeconds: null,
        isExtra: false,
        completedAt: new Date("2026-11-20T10:05:00Z"),
      },
      database,
    );
    // Sabotagem: cada envio inventa um id novo, então a resposta perdida vira duplicata.
    let n = 0;
    const sabotaged = (body: Parameters<FakeSyncServer["transport"]>[0]) =>
      server.transport({
        ...body,
        mutations: body.mutations.map((m) => ({
          ...m,
          clientMutationId: `0193bb00-0000-7000-8000-${String(++n).padStart(12, "0")}`,
          payload:
            m.type === "SET_UPSERT" ? { ...m.payload, setId: `set-${n}` } : m.payload,
        })),
      });
    server.failNext("timeout-after-write");
    const push = () =>
      pushPending({
        database,
        transport: sabotaged,
        now: () => clock.now,
        random: () => 0.5,
        deviceId: () => Promise.resolve("0193aa00-0000-7000-8000-000000000001"),
      });
    await push();
    clock.now += 120_000;
    await push();
    expect(server.sets.size).toBeGreaterThan(1);
  });
});
