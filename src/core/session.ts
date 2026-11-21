import { useSession } from "@/api/session";
import { appEnv } from "./env";

export { useSession };

export type AccessGate = "loading" | "allowed" | "denied";

/** Enquanto a sessão salva é restaurada, as abas esperam em vez de mandar para o login. */
export function useAccessGate(): AccessGate {
  const { status } = useSession();
  if (appEnv.devBypassAuth || status === "authenticated") return "allowed";
  return status === "unknown" ? "loading" : "denied";
}

export function useCanAccessApp(): boolean {
  return useAccessGate() === "allowed";
}
