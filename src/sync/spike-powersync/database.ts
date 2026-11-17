import { PowerSyncDatabase } from "@powersync/react-native";
import { newId } from "@/lib/ids";
import { SpikeConnector } from "./connector";
import { SpikePowerSyncSchema } from "./schema";
import type { UploadOutcome } from "./upload";

export interface SpikePowerSync {
  db: PowerSyncDatabase;
  rejected: string[];
}

let opening: Promise<SpikePowerSync> | null = null;

/** Abre o banco do PowerSync (op-sqlite, arquivo próprio) e conecta ao serviço. */
export function openSpikePowerSync(): Promise<SpikePowerSync> {
  opening ??= (async () => {
    const db = new PowerSyncDatabase({
      schema: SpikePowerSyncSchema,
      database: { dbFilename: "spike-powersync.db" },
    });
    await db.init();
    const opened: SpikePowerSync = { db, rejected: [] };
    const onUpload = (outcome: UploadOutcome) =>
      opened.rejected.push(...outcome.rejected);
    // O id do aparelho só identifica o lote no /sync/push; aqui basta um por abertura.
    await db.connect(new SpikeConnector(newId(), onUpload));
    return opened;
  })().catch((error: unknown) => {
    opening = null;
    throw error;
  });
  return opening;
}
