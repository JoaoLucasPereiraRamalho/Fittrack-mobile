import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { studentGamificationOverview } from "@/api/generated/fittrack";
import { Button, Text } from "@/components/ui";
import { loadCelebrated, markCelebrated } from "@/db";
import { syncEngine } from "@/sync";
import { useTheme } from "@/theme";
import { gamificationKeys } from "@/features/gamification/api/use-gamification";
import {
  celebrationsFor,
  type Celebration,
} from "@/features/gamification/celebrations";

/**
 * Montado nas abas. Quando o servidor confirma um treino (resposta do envio), busca o estado da
 * gamificação e comemora o que for novo, uma vez só. Offline não há o que comemorar: o resumo do
 * treino pede para sincronizar.
 */
export function CelebrationHost() {
  const theme = useTheme();
  const client = useQueryClient();
  const [items, setItems] = useState<Celebration[]>([]);

  useEffect(
    () =>
      syncEngine.onSessionSummary((summary) => {
        void (async () => {
          void client.invalidateQueries({ queryKey: gamificationKeys.all });
          const overview = await studentGamificationOverview()
            .then((response) => response.data)
            .catch(() => null);
          const next = celebrationsFor(summary, overview, await loadCelebrated());
          if (next.length === 0) return;
          await markCelebrated(
            next.map((item) => item.key),
            new Date().toISOString(),
          );
          setItems((current) => [...current, ...next]);
        })();
      }),
    [client],
  );

  if (items.length === 0) return null;
  // Sobreposição em vez de Modal: fica por cima das abas e o leitor de tela fica preso nela.
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        {
          justifyContent: "center",
          padding: theme.spacing.xl,
          backgroundColor: theme.colors.overlay,
        },
      ]}
    >
      <View
        accessibilityLiveRegion="polite"
        accessibilityViewIsModal
        style={{
          gap: theme.spacing.md,
          padding: theme.spacing.xl,
          borderRadius: theme.radii.lg,
          backgroundColor: theme.colors.surface,
        }}
      >
        <Text accessibilityRole="header" variant="title">
          Parabéns!
        </Text>
        {items.map((item) => (
          <View key={item.key} style={{ gap: theme.spacing.xs }}>
            <Text variant="subtitle">{item.title}</Text>
            <Text tone="textSecondary">{item.description}</Text>
          </View>
        ))}
        <Button label="Fechar" onPress={() => setItems([])} />
      </View>
    </View>
  );
}
