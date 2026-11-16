import { Redirect } from "expo-router";
import { Tabs } from "expo-router/tabs";
import { useCanAccessApp } from "@/core/session";
import { useTheme } from "@/theme";

const tabs = [
  { name: "inicio", title: "Início" },
  { name: "treinos", title: "Treinos" },
  { name: "evolucao", title: "Evolução" },
  { name: "conquistas", title: "Conquistas" },
  { name: "perfil", title: "Perfil" },
] as const;

export default function TabsLayout() {
  const theme = useTheme();

  if (!useCanAccessApp()) {
    return <Redirect href="/login" />;
  }

  return (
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
  );
}
