import { Redirect, router } from "expo-router";
import { Tabs } from "expo-router/tabs";
import { LoadingState } from "@/components/states";
import { appEnv } from "@/core/env";
import { useAccessGate } from "@/core/session";
import { CelebrationHost } from "@/features/gamification";
import { useUnreadMessages } from "@/features/messaging";
import { useLogout } from "@/features/auth";
import { ConsentGate, PushNotifications, unregisterFromPush } from "@/features/profile";
import { WorkoutSync } from "@/features/workouts";
import { useTheme } from "@/theme";

const pushConfig = { projectId: appEnv.easProjectId, appVersion: appEnv.appVersion };

const tabs = [
  { name: "inicio", title: "Início" },
  { name: "treinos", title: "Treinos" },
  { name: "evolucao", title: "Evolução" },
  { name: "conquistas", title: "Conquistas" },
  { name: "videos", title: "Vídeos" },
  { name: "mensagens", title: "Mensagens" },
  { name: "perfil", title: "Perfil" },
] as const;

export default function TabsLayout() {
  const theme = useTheme();

  const gate = useAccessGate();
  const unread = useUnreadMessages(gate === "allowed");
  const logout = useLogout();
  const leave = () =>
    void unregisterFromPush().finally(() =>
      logout.mutate(undefined, { onSettled: () => router.replace("/login") }),
    );
  if (gate === "loading") return <LoadingState message="Abrindo sua sessão" />;
  if (gate === "denied") return <Redirect href="/login" />;

  return (
    <ConsentGate enabled={gate === "allowed"} onLogout={leave}>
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
            options={{
              title: tab.title,
              tabBarAccessibilityLabel:
                tab.name === "mensagens" && unread > 0
                  ? `${tab.title}, ${unread} não lidas`
                  : tab.title,
              ...(tab.name === "mensagens" && unread > 0
                ? { tabBarBadge: unread }
                : {}),
            }}
          />
        ))}
      </Tabs>
      {/* Depois das abas, para a comemoração ficar por cima delas. */}
      <CelebrationHost />
    </ConsentGate>
  );
}
