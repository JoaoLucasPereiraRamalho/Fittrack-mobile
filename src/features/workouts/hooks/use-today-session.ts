import { useQuery } from "@tanstack/react-query";
import { studentSessionsTodayWorkout } from "@/api/generated/fittrack";
import { workoutKeys } from "./use-local-workout";

/**
 * Qual sessão é a da vez na rotação: quem decide é o servidor. Só o id é usado; os dados da sessão
 * vêm do aparelho. Sem rede (ou com erro) fica null e o Início cai na primeira sessão da ficha.
 */
export function useTodaySessionId(): string | null {
  const today = useQuery({
    queryKey: workoutKeys.today(),
    retry: false,
    // O contrato marca `workout` como objeto, mas a API manda null sem ficha ativa.
    queryFn: async () => (await studentSessionsTodayWorkout()).data.workout ?? null,
  });
  return today.data?.prescribedSessionId ?? null;
}
