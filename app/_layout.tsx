import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { DatabaseGate } from "@/core/DatabaseGate";
import { startErrorTracking, wrapRoot } from "@/core/error-tracking";
import { AppProviders } from "@/core/providers";
import { UpdateGate } from "@/core/UpdateGate";
import { SyncRunner } from "@/features/execution";

// Antes da primeira renderização, para capturar também falhas na abertura.
startErrorTracking();

function RootLayout() {
  return (
    <AppProviders>
      <StatusBar style="auto" />
      <DatabaseGate>
        <SyncRunner />
        <UpdateGate>
          <Stack screenOptions={{ headerShown: false }} />
        </UpdateGate>
      </DatabaseGate>
    </AppProviders>
  );
}

export default wrapRoot(RootLayout);
