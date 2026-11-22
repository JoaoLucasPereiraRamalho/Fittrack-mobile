import { useState } from "react";
import { View } from "react-native";
import { Button, Notice, Text } from "@/components/ui";
import type { LocalExercise, LocalItemState, LocalPrescribedItem } from "@/db";
import { useTheme } from "@/theme";
import { useItemAction } from "@/features/execution/hooks/use-item-actions";
import { SKIP_REASONS } from "@/features/execution/rest";

type Panel = "none" | "skip" | "swap";

/** Pular o exercício (escolher o motivo confirma) ou trocar pela alternativa do treinador. */
export function ItemActions({
  sessionId,
  item,
  state,
  prescribed,
  alternatives,
}: {
  sessionId: string;
  item: LocalPrescribedItem;
  state: LocalItemState | undefined;
  prescribed: LocalExercise | undefined;
  alternatives: { id: string; name: string }[];
}) {
  const theme = useTheme();
  const action = useItemAction();
  const [panel, setPanel] = useState<Panel>("none");

  if (state?.skipped) {
    return (
      <Notice
        message={state.note ? `Exercício pulado. ${state.note}` : "Exercício pulado."}
      />
    );
  }
  const done = { onSuccess: () => setPanel("none") };
  const skip = (reason: string) =>
    action.mutate({ kind: "skip", sessionId, prescribedItemId: item.id, reason }, done);
  const substitute = (exerciseId: string) =>
    action.mutate(
      {
        kind: "substitute",
        sessionId,
        prescribedItemId: item.id,
        exerciseId,
        prescribedExerciseId: item.exerciseId,
      },
      done,
    );

  return (
    <View style={{ gap: theme.spacing.sm }}>
      {action.isError ? (
        <Notice
          message="Não foi possível salvar no aparelho. Tente de novo."
          tone="error"
        />
      ) : null}
      {panel === "none" ? (
        <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Button
              label="Pular exercício"
              onPress={() => setPanel("skip")}
              variant="secondary"
            />
          </View>
          {alternatives.length > 0 || state?.substituteExerciseId ? (
            <View style={{ flex: 1 }}>
              <Button
                label="Trocar exercício"
                onPress={() => setPanel("swap")}
                variant="secondary"
              />
            </View>
          ) : null}
        </View>
      ) : null}
      {panel === "skip" ? (
        <View accessibilityLabel="Motivo para pular" style={{ gap: theme.spacing.sm }}>
          <Text variant="label">Por que pular?</Text>
          {SKIP_REASONS.map((reason) => (
            <Button
              key={reason}
              label={reason}
              loading={action.isPending}
              onPress={() => skip(`Pulado: ${reason}.`)}
              variant="secondary"
            />
          ))}
          <Button label="Cancelar" onPress={() => setPanel("none")} variant="link" />
        </View>
      ) : null}
      {panel === "swap" ? (
        <View
          accessibilityLabel="Alternativas aprovadas"
          style={{ gap: theme.spacing.sm }}
        >
          <Text variant="label">Trocar por uma alternativa aprovada</Text>
          {alternatives
            .filter((alt) => alt.id !== state?.substituteExerciseId)
            .map((alt) => (
              <Button
                key={alt.id}
                label={alt.name}
                loading={action.isPending}
                onPress={() => substitute(alt.id)}
                variant="secondary"
              />
            ))}
          {state?.substituteExerciseId ? (
            <Button
              label={`Voltar para ${prescribed?.name ?? "o prescrito"}`}
              onPress={() => substitute(item.exerciseId)}
              variant="secondary"
            />
          ) : null}
          <Button label="Cancelar" onPress={() => setPanel("none")} variant="link" />
        </View>
      ) : null}
    </View>
  );
}
