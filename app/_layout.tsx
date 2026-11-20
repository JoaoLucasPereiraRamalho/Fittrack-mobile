import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { DatabaseGate } from "@/core/DatabaseGate";
import { startErrorTracking, wrapRoot } from "@/core/error-tracking";
import { AppProviders } from "@/core/providers";

// Antes da primeira renderização, para capturar também falhas na abertura.
startErrorTracking();

function RootLayout() {
  return (
    <AppProviders>
      <StatusBar style="auto" />
      <DatabaseGate>
        <Stack screenOptions={{ headerShown: false }} />
      </DatabaseGate>
    </AppProviders>
  );
}

export default wrapRoot(RootLayout);
