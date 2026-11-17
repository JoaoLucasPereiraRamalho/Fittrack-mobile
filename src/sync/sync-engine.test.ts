import NetInfo, { type NetInfoState } from "@react-native-community/netinfo";
import { migrate } from "@/db/migrate";
import { FakeSyncServer } from "@/test/fake-sync-server";
import { NodeSqliteDatabase } from "@/test/node-sqlite-database";
import { outboxCounts } from "./outbox";
import {
  finishWorkout,
  recordNextSet,
  SPIKE_MIGRATIONS,
  startWorkout,
} from "./spike/workout";
import { SyncEngine } from "./sync-engine";

type NetListener = (state: NetInfoState) => void;

function connectivity() {
  let listener: NetListener | null = null;
  jest.spyOn(NetInfo, "addEventListener").mockImplementation((callback) => {
    listener = callback as NetListener;
    return () => {
      listener = null;
    };
  });
  return (isConnected: boolean) =>
    listener?.({ isConnected, isInternetReachable: isConnected } as NetInfoState);
}

/** Espera o envio disparado pelo próprio motor, sem chamar kick() no teste. */
async function waitForEmptyQueue(db: NodeSqliteDatabase) {
  for (let i = 0; i < 100; i++) {
    if ((await outboxCounts(db)).pending === 0) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error("a fila não esvaziou");
}

describe("SyncEngine", () => {
  it("modo avião: 20 séries ficam na fila e ela esvazia sozinha ao reconectar", async () => {
    const setNetwork = connectivity();
    const db = new NodeSqliteDatabase();
    await migrate(db, SPIKE_MIGRATIONS);
    const server = new FakeSyncServer();
    const engine = new SyncEngine(db, {
      deviceId: "device-1",
      transport: server.transport,
    });
    const states: number[] = [];
    engine.subscribe((state) => states.push(state.pending));
    engine.start();
    setNetwork(false);

    const sessionId = await startWorkout(db);
    for (let i = 0; i < 20; i++) {
      await recordNextSet(db, sessionId);
      await engine.kick();
    }
    await finishWorkout(db, sessionId);
    await engine.kick();
    expect(await outboxCounts(db)).toMatchObject({ pending: 22 });
    expect(server.received).toHaveLength(0);

    setNetwork(true);
    await waitForEmptyQueue(db);

    expect(await outboxCounts(db)).toMatchObject({ pending: 0, rejected: 0 });
    expect(server.sessions.size).toBe(1);
    expect(server.setWrites).toEqual(Array<number>(20).fill(1));
    expect(states.at(-1)).toBe(0);
    engine.stop();
  });

  it("agenda a próxima tentativa depois de uma falha e envia quando chega a hora", async () => {
    jest.useFakeTimers({ now: 1_000_000 });
    try {
      connectivity();
      const db = new NodeSqliteDatabase();
      await migrate(db, SPIKE_MIGRATIONS);
      const server = new FakeSyncServer();
      const engine = new SyncEngine(db, {
        deviceId: "device-1",
        transport: server.transport,
      });
      server.failNext("server-error");
      await startWorkout(db, new Date(1_000_000));
      engine.start();
      await engine.kick();
      expect((await outboxCounts(db)).pending).toBe(1);

      await jest.advanceTimersByTimeAsync(1_000);

      expect((await outboxCounts(db)).pending).toBe(0);
      engine.stop();
    } finally {
      jest.useRealTimers();
    }
  });
});
