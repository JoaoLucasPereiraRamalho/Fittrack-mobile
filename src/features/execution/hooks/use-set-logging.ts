import { useMutation, useQuery } from "@tanstack/react-query";
import { deleteLocalSet, lastSetsOfExercise, saveLocalSet, type SetInput } from "@/db";
import { executionKeys, useInvalidateExecution } from "./use-active-session";

/** Séries da última vez com o exercício (para pré-preencher), do aparelho. */
export function usePreviousSets(
  exerciseId: string | undefined,
  sessionId: string | undefined,
) {
  return useQuery({
    queryKey: [...executionKeys.all, "previous", exerciseId ?? "", sessionId ?? ""],
    networkMode: "always",
    enabled: Boolean(exerciseId && sessionId),
    queryFn: () => lastSetsOfExercise(exerciseId ?? "", sessionId ?? null),
  });
}

export function useSaveSet() {
  const invalidate = useInvalidateExecution();
  return useMutation({
    networkMode: "always",
    mutationFn: (input: SetInput) => saveLocalSet(input),
    onSettled: invalidate,
  });
}

export function useDeleteSet() {
  const invalidate = useInvalidateExecution();
  return useMutation({
    networkMode: "always",
    mutationFn: (input: { sessionId: string; setId: string }) =>
      deleteLocalSet(input.sessionId, input.setId),
    onSettled: invalidate,
  });
}
