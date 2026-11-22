import { Redirect, useLocalSearchParams } from "expo-router";
import { LoadingState } from "@/components/states";
import { useAccessGate } from "@/core/session";
import { WorkoutDetailScreen } from "@/features/workouts";

export default function WorkoutRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const gate = useAccessGate();

  if (gate === "loading") return <LoadingState message="Abrindo sua sessão" />;
  if (gate === "denied") return <Redirect href="/login" />;
  return <WorkoutDetailScreen prescribedSessionId={id} />;
}
