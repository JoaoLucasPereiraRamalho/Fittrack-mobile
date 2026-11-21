import { Redirect } from "expo-router";
import type { ReactNode } from "react";
import { LoadingState } from "@/components/states";
import { useAccessGate } from "./session";

/** Para rotas fora das abas que exigem login: espera restaurar a sessão ou manda ao login. */
export function RequireSession({ children }: { children: ReactNode }) {
  const gate = useAccessGate();
  if (gate === "loading") return <LoadingState message="Abrindo sua sessão" />;
  if (gate === "denied") return <Redirect href="/login" />;
  return children;
}
