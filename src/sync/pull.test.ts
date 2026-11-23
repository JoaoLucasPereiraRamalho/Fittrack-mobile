import type { SyncPullChanges200 } from "@/api/generated/fittrack";
import {
  finishLocalSession,
  loadLocalSession,
  loadPullCursor,
  migrate,
  removeFromOutbox,
  listOutbox,
  startLocalSession,
} from "@/db";
import { migrations } from "@/db/migrations";
import { FakeSyncServer } from "@/test/fake-sync-server";
import { NodeSqliteDatabase } from "@/test/node-sqlite-database";
import { pullChanges } from "./pull";
import { SyncEngine } from "./sync-engine";

type PullData = SyncPullChanges200["data"];

const pullPage = (overrides: Partial<PullData> = {}): SyncPullChanges200 => ({
  data: {
    activeMesocycle: { id: "0193e600-0000-7000-8000-000000000001", version: 1 },
    mesocycleChanged: false,
    link: { status: "ACTIVE", trainerId: "0193b000-0000-7000-8000-000000000001" },
    gamification: { currentStreak: 0, bestStreak: 0, completedWeeks: 0 },
    newMessages: null,
    unreadNotifications: 0,
    sessionChanges: [],
    hasMore: false,
    nextPullCursor: "c1",
    ...overrides,
  },
});

async function db() {
  const database = new NodeSqliteDatabase();
  await migrate(database, migrations);
  return database;
}

const start = (database: NodeSqliteDatabase) =>
  startLocalSession(
    {
      prescribedSessionId: "ps1",
      workoutName: "A",
      startedAt: new Date("2026-11-20T10:00:00Z"),
      timezone: "America/Sao_Paulo",
    },
    database,
  );

/** O que já foi enviado sai da fila (como depois de um push bem-sucedido). */
const sent = async (database: NodeSqliteDatabase) =>
  removeFromOutbox(
    (await listOutbox(database)).map((m) => m.seq),
    database,
  );

const now = () => new Date("2026-11-22T12:00:00Z");

describe("aplicar o pull", () => {
  it("ficha nova ativada na web: o app baixa o treino de novo, sem reinstalar", async () => {
    const database = await db();
    const refreshMesocycle = jest.fn(() => Promise.resolve());
    const report = await pullChanges({
      database,
      now,
      refreshMesocycle,
      fetchPull: () => Promise.resolve(pullPage({ mesocycleChanged: true })),
    });
    expect(refreshMesocycle).toHaveBeenCalledTimes(1);
    expect(report).toMatchObject({ mesocycleRefreshed: true, pages: 1 });
    expect(await loadPullCursor(database)).toBe("c1");
  });

  it("o servidor vence sem pendências: excluída some, fechada por inatividade fecha", async () => {
    const database = await db();
    const closed = await start(database);
    await sent(database);

    await pullChanges({
      database,
      now,
      refreshMesocycle: jest.fn(),
      fetchPull: () =>
        Promise.resolve(
          pullPage({
            sessionChanges: [
              {
                sessionId: closed.id,
                status: "FINISHED",
                closedBy: "SYSTEM",
                finishedAt: "2026-11-20T10:20:00.000Z",
                deleted: false,
                updatedAt: "2026-11-20T14:20:00.000Z",
              },
            ],
          }),
        ),
    });
    expect(await loadLocalSession(closed.id, database)).toMatchObject({
      status: "FINISHED",
      finishedAt: "2026-11-20T10:20:00.000Z",
    });

    await pullChanges({
      database,
      now,
      refreshMesocycle: jest.fn(),
      fetchPull: () =>
        Promise.resolve(
          pullPage({
            sessionChanges: [
              {
                sessionId: closed.id,
                status: "FINISHED",
                closedBy: "STUDENT",
                finishedAt: "2026-11-20T10:20:00.000Z",
                deleted: true,
                updatedAt: "2026-11-21T10:00:00.000Z",
              },
            ],
          }),
        ),
    });
    expect(await loadLocalSession(closed.id, database)).toBeNull();
  });

  it("execução com registros ainda na fila nunca é sobrescrita pelo servidor", async () => {
    const database = await db();
    const session = await start(database);
    await finishLocalSession(
      session.id,
      { finishedAt: new Date("2026-11-20T11:00:00Z"), rpe: 8 },
      database,
    );

    const report = await pullChanges({
      database,
      now,
      refreshMesocycle: jest.fn(),
      fetchPull: () =>
        Promise.resolve(
          pullPage({
            sessionChanges: [
              {
                sessionId: session.id,
                status: "FINISHED",
                closedBy: "STUDENT",
                finishedAt: null,
                deleted: true,
                updatedAt: "2026-11-21T10:00:00.000Z",
              },
            ],
          }),
        ),
    });
    expect(report).toMatchObject({ sessionsApplied: 0, sessionsSkipped: 1 });
    expect(await loadLocalSession(session.id, database)).toMatchObject({
      status: "FINISHED",
      rpe: 8,
    });
  });

  it("segue as páginas pelo cursor; falha no meio não avança o cursor", async () => {
    const database = await db();
    const cursors: (string | null)[] = [];
    const pages = [
      pullPage({ hasMore: true, nextPullCursor: "p1" }),
      pullPage({ nextPullCursor: "p2" }),
    ];
    await pullChanges({
      database,
      now,
      refreshMesocycle: jest.fn(),
      fetchPull: (cursor) => {
        cursors.push(cursor);
        return Promise.resolve(pages.shift() ?? pullPage());
      },
    });
    expect(cursors).toEqual([null, "p1"]);
    expect(await loadPullCursor(database)).toBe("p2");

    await expect(
      pullChanges({
        database,
        now,
        refreshMesocycle: jest.fn(),
        fetchPull: () => Promise.reject(new Error("rede")),
      }),
    ).rejects.toThrow("rede");
    expect(await loadPullCursor(database)).toBe("p2");
  });
});

describe("motor: pull depois do envio", () => {
  it("envia a fila e só então busca as mudanças do servidor", async () => {
    const database = await db();
    await start(database);
    const server = new FakeSyncServer();
    const order: string[] = [];
    const engine = new SyncEngine({
      database,
      deviceId: () => Promise.resolve("0193aa00-0000-7000-8000-000000000001"),
      transport: (body) => {
        order.push("push");
        return server.transport(body);
      },
      pull: () => {
        order.push("pull");
        return Promise.resolve({
          pages: 1,
          sessionsApplied: 0,
          sessionsSkipped: 0,
          mesocycleRefreshed: false,
          unreadNotifications: 0,
        });
      },
    });

    await engine.kick();
    expect(order).toEqual(["push", "pull"]);
  });
});
