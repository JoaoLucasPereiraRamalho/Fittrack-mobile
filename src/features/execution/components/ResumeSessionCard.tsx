import { router } from "expo-router";
import { View } from "react-native";
import { Button, Text } from "@/components/ui";
import { useTheme } from "@/theme";
import { useActiveSession } from "@/features/execution/hooks/use-active-session";

/** No Início: o treino em andamento, para voltar ao exercício em que o aluno parou. */
export function ResumeSessionCard() {
  const theme = useTheme();
  const active = useActiveSession();
  const running = active.data;
  if (!running) return null;
  const target = running.currentItemId
    ? (`/sessao/exercicio/${running.currentItemId}` as const)
    : ("/sessao" as const);
  return (
    <View
      style={{
        gap: theme.spacing.sm,
        padding: theme.spacing.lg,
        borderRadius: theme.radii.lg,
        backgroundColor: theme.colors.primarySoft,
      }}
    >
      <Text variant="subtitle">Treino em andamento</Text>
      <Text tone="textSecondary">{running.session.workoutName}</Text>
      <Button label="Continuar treino" onPress={() => router.push(target)} />
    </View>
  );
}
