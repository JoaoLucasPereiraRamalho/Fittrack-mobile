import type { ReactNode } from "react";
import { View } from "react-native";
import { Screen, Text } from "@/components/ui";
import { useSession } from "@/core/session";
import { useTheme } from "@/theme";
import { NotificationBell } from "./NotificationBell";

/** Início: saudação, sino e o treino da vez (vem da rota, que compõe com a feature de treinos). */
export function HomeScreen({ nextWorkout }: { nextWorkout: ReactNode }) {
  const theme = useTheme();
  const { user } = useSession();
  const firstName = user?.name?.trim().split(/\s+/)[0];
  return (
    <Screen scroll>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: theme.spacing.md,
        }}
      >
        <View style={{ flex: 1, gap: theme.spacing.xs }}>
          <Text variant="title">Início</Text>
          <Text tone="textSecondary">{firstName ? `Olá, ${firstName}!` : "Olá!"}</Text>
        </View>
        <NotificationBell />
      </View>
      {nextWorkout}
    </Screen>
  );
}
