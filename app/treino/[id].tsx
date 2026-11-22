import { Redirect, useLocalSearchParams } from "expo-router";
import { LoadingState } from "@/components/states";
import { useAccessGate } from "@/core/session";
import { StartWorkoutButton } from "@/features/execution";
import { useLocalWorkout, WorkoutDetailScreen } from "@/features/workouts";

export default function WorkoutRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const gate = useAccessGate();
  const workout = useLocalWorkout();
  const session = workout.data?.mesocycle.sessions.find((s) => s.id === id);

  if (gate === "loading") return <LoadingState message="Abrindo sua sessão" />;
  if (gate === "denied") return <Redirect href="/login" />;
  return (
    <WorkoutDetailScreen
      footer={
        session ? (
          <StartWorkoutButton prescribedSessionId={id} workoutName={session.name} />
        ) : null
      }
      prescribedSessionId={id}
    />
  );
}
