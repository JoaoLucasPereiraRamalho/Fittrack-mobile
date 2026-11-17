import { apiRequest } from "./http";

// TODO(contrato): trocar pelos tipos gerados do OpenAPI (FT-68). Formato de docs/API.md, seção 6.
export interface SyncMutation {
  clientMutationId: string;
  type: string;
  occurredAt: string;
  payload: Record<string, unknown>;
}

export type SyncResultStatus = "APPLIED" | "DUPLICATE" | "REJECTED" | "DEFERRED";

export interface SyncResult {
  clientMutationId: string;
  status: SyncResultStatus;
  error?: { code: string; message: string };
}

export interface SyncPushResponse {
  results: SyncResult[];
  nextPullCursor: string | null;
}

export interface SyncPushRequest {
  deviceId: string;
  mutations: SyncMutation[];
}

/** Envia um lote ao /sync/push. Até a autenticação existir, o spike identifica o aluno por cabeçalho. */
export async function pushMutations(
  request: SyncPushRequest,
  headers: Record<string, string> = {},
): Promise<SyncPushResponse> {
  const response = await apiRequest<SyncPushResponse>("sync/push", {
    method: "POST",
    body: request,
    headers,
  });
  return response.data;
}
