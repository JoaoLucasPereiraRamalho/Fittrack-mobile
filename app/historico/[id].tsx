import { Redirect, useLocalSearchParams } from "expo-router";
import { LoadingState } from "@/components/states";
import { useAccessGate } from "@/core/session";
import { SessionDetailScreen } from "@/features/progress";

export default function HistorySessionRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const gate = useAccessGate();
  if (gate === "loading") return <LoadingState message="Abrindo sua sessão" />;
  if (gate === "denied") return <Redirect href="/login" />;
  return <SessionDetailScreen sessionId={id} />;
}
