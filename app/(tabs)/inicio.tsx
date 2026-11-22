import { ResumeSessionCard, SyncStatusBadge } from "@/features/execution";
import { HomeScreen } from "@/features/home";
import { NextWorkoutCard } from "@/features/workouts";

export default function HomeRoute() {
  return (
    <HomeScreen
      nextWorkout={
        <>
          <SyncStatusBadge />
          <ResumeSessionCard />
          <NextWorkoutCard />
        </>
      }
    />
  );
}
