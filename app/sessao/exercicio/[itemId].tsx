import { Redirect, useLocalSearchParams } from "expo-router";
import { LoadingState } from "@/components/states";
import { useAccessGate } from "@/core/session";
import { ExerciseLogScreen } from "@/features/execution";

export default function ExerciseLogRoute() {
  const { itemId } = useLocalSearchParams<{ itemId: string }>();
  const gate = useAccessGate();
  if (gate === "loading") return <LoadingState message="Abrindo sua sessão" />;
  if (gate === "denied") return <Redirect href="/login" />;
  return <ExerciseLogScreen prescribedItemId={itemId} />;
}
