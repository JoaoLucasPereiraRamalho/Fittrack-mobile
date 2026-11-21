import { Stack } from "expo-router";
import { RequireSession } from "@/core/RequireSession";
import { AnamnesisScreen } from "@/features/profile";

export default function AnamnesisRoute() {
  return (
    <RequireSession>
      <Stack.Screen options={{ headerShown: true, title: "Anamnese" }} />
      <AnamnesisScreen />
    </RequireSession>
  );
}
