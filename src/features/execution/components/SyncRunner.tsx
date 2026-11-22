import { useEffect } from "react";
import { AppState } from "react-native";
import { useCanAccessApp } from "@/core/session";
import { syncEngine } from "@/sync";

/** Liga o envio da fila com a sessão aberta; ao voltar para o app, envia o que ficou. */
export function SyncRunner() {
  const signedIn = useCanAccessApp();
  useEffect(() => {
    if (!signedIn) return;
    syncEngine.start();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void syncEngine.kick();
    });
    return () => {
      subscription.remove();
      syncEngine.stop();
    };
  }, [signedIn]);
  return null;
}
