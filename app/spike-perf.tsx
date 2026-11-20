import { openPerfDatabase } from "@/db/spike-perf";
import { WorkoutPerfScreen } from "@/features/execution/spike-perf/WorkoutPerfScreen";

export default function SpikePerfRoute() {
  return <WorkoutPerfScreen open={openPerfDatabase} />;
}
