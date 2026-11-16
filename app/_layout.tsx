import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { DatabaseGate } from "@/core/DatabaseGate";
import { AppProviders } from "@/core/providers";

export default function RootLayout() {
  return (
    <AppProviders>
      <StatusBar style="auto" />
      <DatabaseGate>
        <Stack screenOptions={{ headerShown: false }} />
      </DatabaseGate>
    </AppProviders>
  );
}
