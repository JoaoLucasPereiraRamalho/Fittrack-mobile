import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { DatabaseGate } from "@/core/DatabaseGate";
import { startErrorTracking, wrapRoot } from "@/core/error-tracking";
import { AppProviders } from "@/core/providers";
import { SyncRunner } from "@/features/execution";

// Antes da primeira renderização, para capturar também falhas na abertura.
startErrorTracking();

function RootLayout() {
  return (
    <AppProviders>
      <StatusBar style="auto" />
      <DatabaseGate>
        <SyncRunner />
        <Stack screenOptions={{ headerShown: false }} />
      </DatabaseGate>
    </AppProviders>
  );
}

export default wrapRoot(RootLayout);
