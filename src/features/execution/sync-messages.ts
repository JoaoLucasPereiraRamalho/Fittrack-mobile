import type { MutationType } from "@/db";
import type { SyncState } from "@/sync";

export type SyncStatus = "synced" | "pending" | "offline" | "error";

export function statusOf(state: SyncState): SyncStatus {
  if (state.rejected > 0 || state.blocked > 0) return "error";
  if (state.pending === 0) return "synced";
  return state.online ? "pending" : "offline";
}

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

export function statusLabel(state: SyncState): string {
  switch (statusOf(state)) {
    case "synced":
      return "Tudo sincronizado";
    case "offline":
      return `Sem conexão · ${plural(state.pending, "registro pendente", "registros pendentes")}`;
    case "pending":
      return state.syncing
        ? "Sincronizando…"
        : plural(state.pending, "registro pendente", "registros pendentes");
    case "error":
      return plural(
        state.rejected + state.blocked,
        "registro não enviado",
        "registros não enviados",
      );
  }
}

export const MUTATION_LABELS: Record<MutationType, string> = {
  SESSION_START: "Início do treino",
  SET_UPSERT: "Série",
  SET_DELETE: "Série apagada",
  EXERCISE_NOTE: "Observação",
  EXERCISE_SUBSTITUTE: "Troca de exercício",
  EXERCISE_SKIP: "Exercício pulado",
  SESSION_FINISH: "Fim do treino",
  SESSION_DELETE: "Treino excluído",
};

/** Textos nossos para o código do erro (a lógica nunca usa a mensagem da API). */
export function reasonOf(code: string | null): string {
  switch (code) {
    case null:
      return "Aguardando envio.";
    case "NETWORK_ERROR":
      return "Sem conexão; vai assim que a internet voltar.";
    case "DEFERRED":
      return "Esperando o registro anterior chegar ao servidor.";
    case "BLOCKED_BY_REJECTED":
      return "Esperando: um registro anterior deste treino foi recusado. Resolva-o acima.";
    case "UNAUTHENTICATED":
    case "TOKEN_EXPIRED":
      return "Entre de novo no app para enviar.";
    case "UPDATE_REQUIRED":
      return "Atualize o app para enviar.";
    case "RATE_LIMITED":
      return "Servidor ocupado; nova tentativa em instantes.";
    case "SESSION_EDIT_WINDOW_EXPIRED":
      return "O prazo de 24 horas para alterar esse treino acabou.";
    case "SESSION_NOT_IN_PROGRESS":
      return "O treino já tinha sido finalizado.";
    case "ACTIVE_SESSION_EXISTS":
      return "Já havia outro treino em andamento no servidor.";
    case "NOT_FOUND":
      return "O treino ou o exercício não existe mais no servidor.";
    case "VALIDATION_ERROR":
      return "O servidor recusou os dados desse registro.";
    default:
      return "Não foi possível enviar.";
  }
}
