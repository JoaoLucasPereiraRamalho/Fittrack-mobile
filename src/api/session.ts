import { useSyncExternalStore } from "react";
import { appEnv } from "@/core/env";
import { newId } from "@/lib/ids";
import { secureStorage } from "@/lib/secure-storage";
import { platformHeader } from "./platform";

export type SessionStatus = "unknown" | "anonymous" | "authenticated";

export interface SessionUser {
  id: string;
  name: string | null;
  role: "TRAINER" | "STUDENT";
}

export interface SessionState {
  status: SessionStatus;
  user: SessionUser | null;
}

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
}

const REFRESH_KEY = "auth.refreshToken";

// Regra 6: access token só em memória; o refresh fica no armazenamento seguro do sistema.
let accessToken: string | null = null;
let state: SessionState = { status: "unknown", user: null };
const listeners = new Set<() => void>();

function emit(next: SessionState) {
  state = next;
  for (const listener of listeners) listener();
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function getSessionState(): SessionState {
  return state;
}

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSession(): SessionState {
  return useSyncExternalStore(subscribeSession, getSessionState, getSessionState);
}

/** Depois do login: refresh no armazenamento seguro, access token em memória. */
export async function startSession(
  tokens: IssuedTokens,
  user: SessionUser,
): Promise<void> {
  await secureStorage.set(REFRESH_KEY, tokens.refreshToken);
  accessToken = tokens.accessToken;
  emit({ status: "authenticated", user });
}

export async function endSession(): Promise<void> {
  accessToken = null;
  emit({ status: "anonymous", user: null });
  await secureStorage.remove(REFRESH_KEY).catch(() => undefined);
}

/**
 * Ao abrir o app: se houver refresh guardado, renova e entra direto. É o que faz a sessão
 * sobreviver a fechar o app.
 */
export async function restoreSession(): Promise<void> {
  const stored = await secureStorage.get(REFRESH_KEY).catch(() => null);
  if (!stored) {
    emit({ status: "anonymous", user: null });
    return;
  }
  await refreshAccessToken();
}

let refreshing: Promise<string | null> | null = null;

/** Uma renovação por vez; refresh recusado pela API encerra a sessão. */
export function refreshAccessToken(): Promise<string | null> {
  refreshing ??= requestRefresh().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

type RefreshResult =
  | { kind: "renewed"; tokens: IssuedTokens }
  | { kind: "rejected" }
  | { kind: "offline" };

async function requestRefresh(): Promise<string | null> {
  const stored = await secureStorage.get(REFRESH_KEY).catch(() => null);
  if (!stored) {
    await endSession();
    return null;
  }
  const result = await postRefresh(stored);
  if (result.kind === "renewed") {
    await secureStorage.set(REFRESH_KEY, result.tokens.refreshToken);
    accessToken = result.tokens.accessToken;
    const claims = readClaims(result.tokens.accessToken);
    const keepName =
      state.user && state.user.id === claims?.sub ? state.user.name : null;
    emit({
      status: claims ? "authenticated" : "anonymous",
      user: claims ? { id: claims.sub, role: claims.role, name: keepName } : null,
    });
    return result.tokens.accessToken;
  }
  if (result.kind === "rejected") {
    await endSession();
    return null;
  }
  // Sem rede: a sessão continua válida no servidor; o app tenta de novo depois.
  if (state.status === "unknown") emit({ status: "anonymous", user: null });
  return null;
}

async function postRefresh(refreshToken: string): Promise<RefreshResult> {
  let response: Response;
  try {
    response = await fetch(`${appEnv.apiUrl}/auth/refresh`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Client": "mobile",
        "X-App-Version": appEnv.appVersion,
        "X-Platform": platformHeader(),
        "X-Request-Id": newId(),
      },
      body: JSON.stringify({ refreshToken }),
    });
  } catch {
    return { kind: "offline" };
  }
  if (!response.ok)
    return response.status >= 500 ? { kind: "offline" } : { kind: "rejected" };
  try {
    const tokens = readTokens(await response.json());
    return tokens ? { kind: "renewed", tokens } : { kind: "rejected" };
  } catch {
    return { kind: "rejected" };
  }
}

// Conferido em tempo de execução porque o refresh não passa pelo cliente gerado: ele é chamado
// de dentro da própria instância HTTP quando a API pede renovação.
function readTokens(payload: unknown): IssuedTokens | null {
  if (typeof payload !== "object" || payload === null || !("data" in payload))
    return null;
  const data = payload.data;
  if (typeof data !== "object" || data === null) return null;
  if (!("accessToken" in data) || !("refreshToken" in data)) return null;
  return typeof data.accessToken === "string" && typeof data.refreshToken === "string"
    ? { accessToken: data.accessToken, refreshToken: data.refreshToken }
    : null;
}

/** Payload do JWT só para exibição (quem valida o token é a API). */
function readClaims(
  token: string,
): { sub: string; role: "TRAINER" | "STUDENT" } | null {
  const payload = token.split(".")[1];
  if (!payload) return null;
  try {
    const claims: unknown = JSON.parse(
      globalThis.atob(payload.replace(/-/g, "+").replace(/_/g, "/")),
    );
    if (
      typeof claims === "object" &&
      claims !== null &&
      "sub" in claims &&
      typeof claims.sub === "string" &&
      "role" in claims &&
      (claims.role === "TRAINER" || claims.role === "STUDENT")
    ) {
      return { sub: claims.sub, role: claims.role };
    }
    return null;
  } catch {
    return null;
  }
}
