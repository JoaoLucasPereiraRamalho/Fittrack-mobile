import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { View } from "react-native";
import { Button, Notice, Text } from "@/components/ui";
import { dismissPushPrompt, isPushPromptDismissed } from "@/db";
import { useTheme } from "@/theme";
import { pushPermission, registerForPush, type PushConfig } from "./push-registration";

const key = ["push-prompt"] as const;

/**
 * Convite para ativar as notificações, mostrado depois de um treino (o momento em que lembrete e
 * sequência fazem sentido), nunca na primeira abertura. Some se o aluno ativar ou disser que não.
 */
export function PushPrompt({ config }: { config: PushConfig }) {
  const theme = useTheme();
  const client = useQueryClient();
  const state = useQuery({
    queryKey: key,
    networkMode: "always",
    queryFn: async () => ({
      dismissed: await isPushPromptDismissed(),
      permission: await pushPermission(),
    }),
  });
  const enable = useMutation({
    networkMode: "always",
    mutationFn: () => registerForPush(config, { ask: true }),
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  });
  const dismiss = useMutation({
    networkMode: "always",
    mutationFn: () => dismissPushPrompt(new Date().toISOString()),
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  });

  if (!config.projectId || !state.data) return null;
  if (enable.data === "denied") {
    return (
      <Notice message="Notificações bloqueadas. Você pode liberar nas configurações do celular." />
    );
  }
  if (state.data.dismissed || state.data.permission !== "undetermined") return null;
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <Text variant="label">Quer receber lembretes e mensagens do treinador?</Text>
      <Text tone="textSecondary" variant="caption">
        Avisamos quando chegar treino novo, mensagem ou quando sua sequência estiver em
        risco.
      </Text>
      <Button
        label="Ativar notificações"
        loading={enable.isPending}
        onPress={() => enable.mutate()}
      />
      <Button label="Agora não" onPress={() => dismiss.mutate()} variant="link" />
    </View>
  );
}
