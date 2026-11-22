import { router } from "expo-router";
import { View } from "react-native";
import { Button, Notice } from "@/components/ui";
import { SessionInProgressError } from "@/db";
import { useTheme } from "@/theme";
import {
  useActiveSession,
  useStartSession,
} from "@/features/execution/hooks/use-active-session";

/** Na prévia da sessão: começa o treino, ou leva ao que já está em andamento. */
export function StartWorkoutButton({
  prescribedSessionId,
  workoutName,
}: {
  prescribedSessionId: string;
  workoutName: string;
}) {
  const theme = useTheme();
  const active = useActiveSession();
  const start = useStartSession();

  if (active.isPending) return null;
  const running = active.data?.session;
  if (running) {
    const same = running.prescribedSessionId === prescribedSessionId;
    return (
      <View style={{ gap: theme.spacing.sm }}>
        {same ? null : (
          <Notice
            message={`Você já tem um treino em andamento: ${running.workoutName}.`}
          />
        )}
        <Button label="Continuar treino" onPress={() => router.push("/sessao")} />
      </View>
    );
  }
  return (
    <View style={{ gap: theme.spacing.sm }}>
      {start.error && !(start.error instanceof SessionInProgressError) ? (
        <Notice
          message="Não foi possível começar o treino. Tente de novo."
          tone="error"
        />
      ) : null}
      <Button
        label="Iniciar treino"
        loading={start.isPending}
        onPress={() =>
          start.mutate(
            { prescribedSessionId, workoutName },
            { onSuccess: () => router.push("/sessao") },
          )
        }
      />
    </View>
  );
}
