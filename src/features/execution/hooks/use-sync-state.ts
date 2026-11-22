import { useMutation, useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { discardMutation, listOutbox, retryRejected } from "@/db";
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
    queryKey: [
      "sync",
      "outbox",
      state.pending,
      state.rejected,
      state.blocked,
      state.syncing,
    ],
    networkMode: "always",
    queryFn: () => listOutbox(),
  });
}

/**
 * Área de problemas: tentar de novo a recusada (com as bloqueadas por ela) ou descartá-la. O
 * dado continua no aparelho; descartar só tira da fila de envio.
 */
export function useOutboxProblem() {
  return useMutation({
    networkMode: "always",
    mutationFn: async (input: { action: "retry" | "discard"; seq: number }) => {
      if (input.action === "retry") await retryRejected(input.seq);
      else await discardMutation(input.seq);
    },
    onSettled: () => syncEngine.kick(),
  });
}
