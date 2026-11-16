import { QueryClientProvider } from "@tanstack/react-query";
import { createContext, useEffect, useState, type ReactNode } from "react";
import { SafeAreaProvider, initialWindowMetrics } from "react-native-safe-area-context";
import { connectOnlineManager, createQueryClient } from "@/api/query-client";

export type SessionStatus = "unknown" | "anonymous" | "authenticated";

export const SessionContext = createContext<SessionStatus>("unknown");

export function SessionProvider({ children }: { children: ReactNode }) {
  return <SessionContext.Provider value="unknown">{children}</SessionContext.Provider>;
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient);

  useEffect(() => {
    connectOnlineManager();
  }, []);

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <QueryClientProvider client={queryClient}>
        <SessionProvider>{children}</SessionProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
