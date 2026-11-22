import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  studentSessionsDetail,
  studentSessionsList,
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
