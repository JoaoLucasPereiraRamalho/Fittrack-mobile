import { useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { listOutbox } from "@/db";
import { syncEngine, type SyncState } from "@/sync";

/** Estado do envio da fila (pendentes, recusadas, online), atualizado a cada rodada. */
export function useSyncState(): SyncState {
  return useSyncExternalStore(
    (onChange) => syncEngine.subscribe(onChange),
    () => syncEngine.current,
  );
}

/** A fila inteira para a tela de pendências; relê quando o estado muda. */
export function useOutboxEntries(state: SyncState) {
  return useQuery({
    queryKey: ["sync", "outbox", state.pending, state.rejected, state.syncing],
    networkMode: "always",
    queryFn: () => listOutbox(),
  });
}
