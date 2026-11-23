import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { ApiError } from "@/api/errors";
import { Button, Notice, Screen, Text, TextField } from "@/components/ui";
import { minTouchTarget, useTheme } from "@/theme";
import {
  useSendFeedback,
  type FeedbackCategory,
} from "@/features/profile/api/use-feedback";

const CATEGORIES: { value: FeedbackCategory; label: string }[] = [
  { value: "BUG", label: "Algo não funcionou" },
  { value: "SUGGESTION", label: "Sugestão" },
  { value: "QUESTION", label: "Dúvida" },
  { value: "OTHER", label: "Outro assunto" },
];

/** Feedback do beta: categoria e texto; a versão do app vai pelos cabeçalhos da API. */
export function FeedbackScreen({ screen }: { screen?: string }) {
  const theme = useTheme();
  const send = useSendFeedback();
  const [category, setCategory] = useState<FeedbackCategory>("BUG");
  const [message, setMessage] = useState("");
  const tooShort = send.error instanceof ApiError && send.error.status === 422;

  if (send.isSuccess) {
    return (
      <Screen>
        <Text variant="title">Obrigado!</Text>
        <Notice
          message="Recebemos seu feedback e vamos olhar com cuidado."
          tone="success"
        />
        <Button label="Voltar" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <Text variant="title">Enviar feedback</Text>
      <View accessibilityRole="radiogroup" style={{ gap: theme.spacing.xs }}>
        <Text variant="subtitle">Sobre o quê?</Text>
        {CATEGORIES.map((option) => {
          const selected = category === option.value;
          return (
            <Pressable
              accessibilityLabel={option.label}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              key={option.value}
              onPress={() => setCategory(option.value)}
              style={{
                minHeight: minTouchTarget,
                justifyContent: "center",
                paddingHorizontal: theme.spacing.md,
                borderRadius: theme.radii.md,
                borderWidth: 1,
                borderColor: selected ? theme.colors.primary : theme.colors.border,
                backgroundColor: selected
                  ? theme.colors.primarySoft
                  : theme.colors.surface,
              }}
            >
              <Text variant="label">{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <TextField
        error={tooShort ? "Conte um pouco mais (5 caracteres ou mais)." : undefined}
        label="O que aconteceu?"
        maxLength={2000}
        multiline
        onChangeText={setMessage}
        value={message}
      />
      {send.isError && !tooShort ? (
        <Notice
          message="Não foi possível enviar agora. Tente de novo com internet."
          tone="error"
        />
      ) : null}
      <Button
        disabled={message.trim().length === 0}
        label="Enviar"
        loading={send.isPending}
        onPress={() => send.mutate({ category, message, ...(screen && { screen }) })}
      />
    </Screen>
  );
}
