import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  progressMine,
  studentSessionsDetail,
  studentSessionsList,
  type ProgressMine200,
  type StudentSessionsDetail200,
  type StudentSessionsList200,
} from "@/api/generated/fittrack";

export type HistoryItem = StudentSessionsList200["data"][number];
export type SessionDetail = StudentSessionsDetail200["data"];

export const progressKeys = {
  all: ["progress"] as const,
  history: () => [...progressKeys.all, "history"] as const,
  session: (id: string) => [...progressKeys.all, "session", id] as const,
};

/** Histórico de sessões finalizadas (precisa de rede; o treino offline é o da aba Treinos). */
export function useHistory() {
  return useInfiniteQuery({
    queryKey: progressKeys.history(),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      studentSessionsList({ limit: 20, ...(pageParam ? { cursor: pageParam } : {}) }),
    getNextPageParam: (last) => (last.page.hasMore ? last.page.nextCursor : null),
  });
}

export function useSessionDetail(id: string) {
  return useQuery({
    queryKey: progressKeys.session(id),
    queryFn: async () => (await studentSessionsDetail(id)).data,
  });
}

export type ProgressMetric = "VOLUME" | "LOAD" | "ONE_RM";
export type ProgressPeriod = "4W" | "3M" | "6M" | "ALL";
export type ProgressView = ProgressMine200["data"];

/** Pontos semanais calculados no servidor (o app só desenha). */
export function useProgress(params: {
  metric: ProgressMetric;
  period: ProgressPeriod;
  exerciseId: string | null;
}) {
  return useQuery({
    queryKey: [...progressKeys.all, "chart", params] as const,
    enabled: params.metric === "VOLUME" || params.exerciseId !== null,
    queryFn: async () =>
      (
        await progressMine({
          metric: params.metric,
          period: params.period,
          ...(params.exerciseId ? { exerciseId: params.exerciseId } : {}),
        })
      ).data,
  });
}
