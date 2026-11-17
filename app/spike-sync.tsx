import { SpikeSyncScreen } from "@/features/execution/spike/SpikeSyncScreen";
import { openSpikeSync } from "@/sync/spike/database";

export default function SpikeSyncRoute() {
  return <SpikeSyncScreen open={openSpikeSync} />;
}
