import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { SafeAreaProvider, initialWindowMetrics } from "react-native-safe-area-context";
import { connectOnlineManager, createQueryClient } from "@/api/query-client";
import { getSessionState, restoreSession } from "@/api/session";

/** Ao abrir o app, restaura a sessão a partir do refresh guardado no armazenamento seguro. */
export function SessionBootstrap({ children }: { children: ReactNode }) {
  useEffect(() => {
    if (getSessionState().status === "unknown") void restoreSession();
  }, []);

  return children;
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient);

  useEffect(() => {
    connectOnlineManager();
  }, []);

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <QueryClientProvider client={queryClient}>
        <SessionBootstrap>{children}</SessionBootstrap>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
