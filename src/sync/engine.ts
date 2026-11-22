import { SyncEngine } from "./sync-engine";

/** O motor de envio do app (um só). As telas pedem envio com `requestSync()`. */
export const syncEngine = new SyncEngine();

export function requestSync(): void {
  void syncEngine.kick();
}
