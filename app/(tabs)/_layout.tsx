import { Redirect } from "expo-router";
import { Tabs } from "expo-router/tabs";
import { LoadingState } from "@/components/states";
import { appEnv } from "@/core/env";
import { useAccessGate } from "@/core/session";
import { CelebrationHost } from "@/features/gamification";
import { PushNotifications } from "@/features/profile";
import { WorkoutSync } from "@/features/workouts";
import { useTheme } from "@/theme";

const pushConfig = { projectId: appEnv.easProjectId, appVersion: appEnv.appVersion };

const tabs = [
  { name: "inicio", title: "Início" },
  { name: "treinos", title: "Treinos" },
  { name: "evolucao", title: "Evolução" },
  { name: "conquistas", title: "Conquistas" },
  { name: "perfil", title: "Perfil" },
] as const;

export default function TabsLayout() {
  const theme = useTheme();

  const gate = useAccessGate();
  if (gate === "loading") return <LoadingState message="Abrindo sua sessão" />;
  if (gate === "denied") return <Redirect href="/login" />;

  return (
    <>
      <WorkoutSync />
      <PushNotifications config={pushConfig} />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: theme.colors.primary,
          tabBarInactiveTintColor: theme.colors.textMuted,
          tabBarStyle: { backgroundColor: theme.colors.surface },
          tabBarLabelStyle: theme.typography.caption,
        }}
      >
        {tabs.map((tab) => (
          <Tabs.Screen
            key={tab.name}
            name={tab.name}
            options={{ title: tab.title, tabBarAccessibilityLabel: tab.title }}
          />
        ))}
      </Tabs>
      {/* Depois das abas, para a comemoração ficar por cima delas. */}
      <CelebrationHost />
    </>
  );
}
