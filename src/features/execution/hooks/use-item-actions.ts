import { useMutation } from "@tanstack/react-query";
import { skipLocalItem, substituteLocalItem } from "@/db";
import { useInvalidateExecution } from "./use-active-session";

/** Pular (com o motivo como observação ao treinador) ou trocar por alternativa aprovada. */
export function useItemAction() {
  const invalidate = useInvalidateExecution();
  return useMutation({
    networkMode: "always",
    mutationFn: (
      input:
        | { kind: "skip"; sessionId: string; prescribedItemId: string; reason: string }
        | {
            kind: "substitute";
            sessionId: string;
            prescribedItemId: string;
            exerciseId: string;
            prescribedExerciseId: string;
          },
    ) =>
      input.kind === "skip"
        ? skipLocalItem(
            input.sessionId,
            input.prescribedItemId,
            input.reason,
            new Date(),
          )
        : substituteLocalItem(
            input.sessionId,
            input.prescribedItemId,
            input.exerciseId,
            input.prescribedExerciseId,
            new Date(),
          ),
    onSettled: invalidate,
  });
}
