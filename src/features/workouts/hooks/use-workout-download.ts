import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { AppState } from "react-native";
import { ApiError } from "@/api/errors";
import { reportError } from "@/lib/error-tracking";
import { downloadActiveMesocycle } from "@/sync";
import { workoutKeys } from "./use-local-workout";

/** Atualiza o treino salvo no aparelho; a tela continua lendo do SQLite. */
export function useWorkoutDownload() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => downloadActiveMesocycle(),
    networkMode: "always",
    // Falha da API já é reportada pelo cliente HTTP; aqui só o que é do aparelho (SQLite).
    onError: (error) => {
      if (!(error instanceof ApiError)) reportError(error);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: workoutKeys.all }),
  });
}

/** Ao abrir o app e ao voltar para ele, baixa o treino de novo (sem rede, fica o salvo). */
export function useWorkoutAutoDownload(): void {
  const { mutate } = useWorkoutDownload();
  useEffect(() => {
    mutate();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") mutate();
    });
    return () => subscription.remove();
  }, [mutate]);
}
