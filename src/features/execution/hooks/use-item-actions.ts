import { useMutation } from "@tanstack/react-query";
import { updateLocalItem } from "@/db";
import { useInvalidateExecution } from "./use-active-session";

/** Pular (com o motivo como observação ao treinador) ou trocar por alternativa aprovada. */
export function useItemAction() {
  const invalidate = useInvalidateExecution();
  return useMutation({
    networkMode: "always",
    mutationFn: (input: {
      sessionId: string;
      prescribedItemId: string;
      changes: {
        skipped?: boolean;
        substituteExerciseId?: string | null;
        note?: string | null;
      };
    }) =>
      updateLocalItem(
        input.sessionId,
        input.prescribedItemId,
        input.changes,
        new Date(),
      ),
    onSettled: invalidate,
  });
}
