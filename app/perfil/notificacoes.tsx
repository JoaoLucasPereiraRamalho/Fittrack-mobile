import { Redirect } from "expo-router";
import { LoadingState } from "@/components/states";
import { appEnv } from "@/core/env";
import { useAccessGate } from "@/core/session";
import { NotificationSettingsScreen } from "@/features/profile";

const pushConfig = { projectId: appEnv.easProjectId, appVersion: appEnv.appVersion };

export default function NotificationSettingsRoute() {
  const gate = useAccessGate();
  if (gate === "loading") return <LoadingState message="Abrindo sua sessão" />;
  if (gate === "denied") return <Redirect href="/login" />;
  return <NotificationSettingsScreen config={pushConfig} />;
}
