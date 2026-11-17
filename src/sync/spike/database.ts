import { openDatabaseAsync } from "expo-sqlite";
import { pushMutations } from "@/api/sync";
import { migrate } from "@/db/migrate";
import type { LocalDatabase } from "@/db/types";
import { SyncEngine } from "../sync-engine";
import { SPIKE_FIXTURE } from "./fixture";
import { deviceIdOf, SPIKE_MIGRATIONS } from "./workout";

export interface SpikeSync {
  db: LocalDatabase;
  engine: SyncEngine;
}

let opening: Promise<SpikeSync> | null = null;

/** Abre o banco do spike, aplica as migrações e liga o motor de envio ao /sync/push. */
export function openSpikeSync(): Promise<SpikeSync> {
  opening ??= (async () => {
    const db = await openDatabaseAsync("spike-sync.db");
    await db.execAsync("PRAGMA journal_mode = WAL;");
    await migrate(db, SPIKE_MIGRATIONS);
    const engine = new SyncEngine(db, {
      deviceId: await deviceIdOf(db),
      transport: (request) =>
        pushMutations(request, { "X-Student-Id": SPIKE_FIXTURE.studentId }),
    });
    engine.start();
    return { db, engine };
  })().catch((error: unknown) => {
    opening = null;
    throw error;
  });
  return opening;
}
