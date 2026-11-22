import { HomeScreen } from "@/features/home";
import { NextWorkoutCard } from "@/features/workouts";

export default function HomeRoute() {
  return <HomeScreen nextWorkout={<NextWorkoutCard />} />;
}
