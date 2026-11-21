import { Stack } from "expo-router";
import { RequireSession } from "@/core/RequireSession";
import { MeasurementsScreen } from "@/features/profile";

export default function MeasurementsRoute() {
  return (
    <RequireSession>
      <Stack.Screen options={{ headerShown: true, title: "Medidas" }} />
      <MeasurementsScreen />
    </RequireSession>
  );
}
