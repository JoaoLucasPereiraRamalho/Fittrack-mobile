import { Redirect } from "expo-router";
import { LoadingState } from "@/components/states";
import { useAccessGate } from "@/core/session";
import { PendingSyncScreen } from "@/features/execution";

export default function SyncRoute() {
  const gate = useAccessGate();
  if (gate === "loading") return <LoadingState message="Abrindo sua sessão" />;
  if (gate === "denied") return <Redirect href="/login" />;
  return <PendingSyncScreen />;
}
