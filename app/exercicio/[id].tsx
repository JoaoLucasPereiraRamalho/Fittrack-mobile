import { Redirect, useLocalSearchParams } from "expo-router";
import { LoadingState } from "@/components/states";
import { useAccessGate } from "@/core/session";
import { ExerciseDetailScreen } from "@/features/library";

export default function ExerciseRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const gate = useAccessGate();

  if (gate === "loading") return <LoadingState message="Abrindo sua sessão" />;
  if (gate === "denied") return <Redirect href="/login" />;
  return <ExerciseDetailScreen exerciseId={id} />;
}
