import NetInfo, { type NetInfoState } from "@react-native-community/netinfo";
import { migrate, outboxSummary, saveLocalSet, startLocalSession } from "@/db";
import { migrations } from "@/db/migrations";
import { FakeSyncServer } from "@/test/fake-sync-server";
import { NodeSqliteDatabase } from "@/test/node-sqlite-database";
import { SyncEngine } from "./sync-engine";

async function queued() {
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
  await saveLocalSet(
    {
      sessionId: session.id,
      prescribedItemId: "pi1",
      exerciseId: "e1",
      setNumber: 1,
      loadKg: 80,
      reps: 10,
      actualRestSeconds: null,
      isExtra: false,
      completedAt: new Date("2026-11-22T20:05:00Z"),
    },
    database,
  );
  return database;
}

const net = (isConnected: boolean) =>
  ({ isConnected, isInternetReachable: isConnected }) as NetInfoState;

describe("motor de envio", () => {
  it("offline mostra pendente; ao reconectar envia e volta a sincronizado", async () => {
    const database = await queued();
    const server = new FakeSyncServer();
    const engine = new SyncEngine({
      database,
      transport: server.transport,
      deviceId: () => Promise.resolve("0193aa00-0000-7000-8000-000000000001"),
    });
    const states: { pending: number; online: boolean }[] = [];
    engine.subscribe((s) => states.push({ pending: s.pending, online: s.online }));
    server.failNext("network");

    engine.start();
    const listener = jest.mocked(NetInfo.addEventListener).mock.calls.at(-1)?.[0];
    listener?.(net(false));
    await engine.kick();
    expect(engine.current).toMatchObject({ online: false, pending: 2 });

    listener?.(net(true));
    await new Promise((resolve) => setTimeout(resolve, 0));
    await engine.kick();

    expect(engine.current).toMatchObject({ online: true, pending: 0, rejected: 0 });
    expect(await outboxSummary(database)).toMatchObject({ pending: 0 });
    expect(server.setWrites).toEqual([1]);
    engine.stop();
  });

  it("pedidos durante um envio viram uma rodada a mais, nunca dois envios ao mesmo tempo", async () => {
    const database = await queued();
    const server = new FakeSyncServer();
    let inFlight = 0;
    let maxInFlight = 0;
    const engine = new SyncEngine({
      database,
      deviceId: () => Promise.resolve("0193aa00-0000-7000-8000-000000000001"),
      transport: async (body) => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((resolve) => setTimeout(resolve, 5));
        inFlight -= 1;
        return server.transport(body);
      },
    });

    await Promise.all([engine.kick(), engine.kick(), engine.kick()]);

    expect(maxInFlight).toBe(1);
    expect(server.setWrites).toEqual([1]);
  });
});
