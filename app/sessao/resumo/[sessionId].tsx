import { Redirect, useLocalSearchParams } from "expo-router";
import { LoadingState } from "@/components/states";
import { useAccessGate } from "@/core/session";
import { SessionSummaryScreen } from "@/features/execution";

export default function SessionSummaryRoute() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const gate = useAccessGate();
  if (gate === "loading") return <LoadingState message="Abrindo sua sessão" />;
  if (gate === "denied") return <Redirect href="/login" />;
  return <SessionSummaryScreen sessionId={sessionId} />;
}
