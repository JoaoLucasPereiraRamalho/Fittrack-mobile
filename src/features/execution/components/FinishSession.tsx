import { useMutation } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Button, Notice, Text } from "@/components/ui";
import {
  finishLocalSession,
  type LocalExecutedSession,
  type LocalPrescribedItem,
} from "@/db";
import { minTouchTarget, useTheme } from "@/theme";
import { useInvalidateExecution } from "@/features/execution/hooks/use-active-session";
import { missingSets } from "@/features/execution/summary";

type Step = "idle" | "confirm" | "effort";
const EFFORT = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

/**
 * Finalizar: avisa se faltam séries, pede o esforço percebido (1 a 10, exigido pela API) e grava
 * o fim e a mutação SESSION_FINISH no aparelho; o envio vai quando houver rede.
 */
export function FinishSession({
  session,
  items,
}: {
  session: LocalExecutedSession;
  items: LocalPrescribedItem[];
}) {
  const theme = useTheme();
  const invalidate = useInvalidateExecution();
  const [step, setStep] = useState<Step>("idle");
  const missing = missingSets(session, items);
  const finish = useMutation({
    networkMode: "always",
    mutationFn: (rpe: number) =>
      finishLocalSession(session.id, { finishedAt: new Date(), rpe }),
    onSuccess: () => router.replace(`/sessao/resumo/${session.id}`),
    onSettled: invalidate,
  });

  if (step === "idle") {
    return (
      <Button
        label="Finalizar treino"
        onPress={() => setStep(missing > 0 ? "confirm" : "effort")}
        variant="secondary"
      />
    );
  }
  if (step === "confirm") {
    return (
      <View style={{ gap: theme.spacing.sm }}>
        <Notice
          message={`Faltam ${missing} ${missing === 1 ? "série" : "séries"} do treino. Finalizar mesmo assim?`}
        />
        <Button label="Finalizar mesmo assim" onPress={() => setStep("effort")} />
        <Button
          label="Continuar treinando"
          onPress={() => setStep("idle")}
          variant="secondary"
        />
      </View>
    );
  }
  return (
    <View accessibilityLabel="Esforço do treino" style={{ gap: theme.spacing.sm }}>
      <Text variant="subtitle">Quanto esforço o treino exigiu?</Text>
      <Text tone="textMuted">1 é muito leve, 10 é o máximo que você aguentaria.</Text>
      {finish.isError ? (
        <Notice
          message="Não foi possível finalizar no aparelho. Tente de novo."
          tone="error"
        />
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.sm }}>
        {EFFORT.map((value) => (
          <Pressable
            accessibilityLabel={`Esforço ${value}`}
            accessibilityRole="button"
            accessibilityState={{ disabled: finish.isPending }}
            disabled={finish.isPending}
            key={value}
            onPress={() => finish.mutate(value)}
            style={({ pressed }) => ({
              width: minTouchTarget + theme.spacing.sm,
              height: minTouchTarget + theme.spacing.sm,
              borderRadius: theme.radii.md,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: pressed
                ? theme.colors.primaryPressed
                : theme.colors.primarySoft,
            })}
          >
            <Text variant="subtitle">{value}</Text>
          </Pressable>
        ))}
      </View>
      <Button label="Voltar" onPress={() => setStep("idle")} variant="link" />
    </View>
  );
}
