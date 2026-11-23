import { Redirect, useLocalSearchParams } from "expo-router";
import { LoadingState } from "@/components/states";
import { useAccessGate } from "@/core/session";
import { appEnv } from "@/core/env";
import { SessionSummaryScreen } from "@/features/execution";
import { PushPrompt } from "@/features/profile";

const pushConfig = { projectId: appEnv.easProjectId, appVersion: appEnv.appVersion };

export default function SessionSummaryRoute() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const gate = useAccessGate();
  if (gate === "loading") return <LoadingState message="Abrindo sua sessão" />;
  if (gate === "denied") return <Redirect href="/login" />;
  return (
    <SessionSummaryScreen
      footer={<PushPrompt config={pushConfig} />}
      sessionId={sessionId}
    />
  );
}
