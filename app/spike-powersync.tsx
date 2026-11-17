import { PowerSyncSpikeScreen } from "@/features/execution/spike/PowerSyncSpikeScreen";
import { openSpikePowerSync } from "@/sync/spike-powersync/database";

export default function SpikePowerSyncRoute() {
  return <PowerSyncSpikeScreen open={openSpikePowerSync} />;
}
