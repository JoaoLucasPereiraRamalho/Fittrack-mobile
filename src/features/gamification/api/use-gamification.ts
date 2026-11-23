import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  studentGamificationBadges,
  studentGamificationOverview,
  studentGamificationWeeks,
  type StudentGamificationBadges200,
  type StudentGamificationOverview200,
} from "@/api/generated/fittrack";
import { ApiError } from "@/api/errors";
import { loadServerSnapshot, saveServerSnapshot } from "@/db";

export type GamificationOverview = StudentGamificationOverview200["data"];
export type Badge = StudentGamificationBadges200["data"][number];

/** O valor e de quando é: do servidor agora ou, sem rede, o último guardado no aparelho. */
export interface Snapshot<T> {
  value: T;
  updatedAt: string;
  fromCache: boolean;
}

export const gamificationKeys = {
  all: ["gamification"] as const,
  overview: () => [...gamificationKeys.all, "overview"] as const,
  badges: () => [...gamificationKeys.all, "badges"] as const,
  weeks: () => [...gamificationKeys.all, "weeks"] as const,
};

/** Busca no servidor e guarda; sem rede, devolve a última cópia guardada (ou o erro). */
export async function withSnapshot<T>(
  name: string,
  load: () => Promise<T>,
): Promise<Snapshot<T>> {
  try {
    const value = await load();
    const updatedAt = new Date().toISOString();
    await saveServerSnapshot(name, value, updatedAt);
    return { value, updatedAt, fromCache: false };
  } catch (error) {
    // Recusa do servidor (4xx) aparece como erro; só falta de rede ou 5xx usa a cópia guardada.
    if (error instanceof ApiError && error.status > 0 && error.status < 500)
      throw error;
    const cached = await loadServerSnapshot<T>(name);
    if (cached)
      return { value: cached.value, updatedAt: cached.savedAt, fromCache: true };
    throw error;
  }
}

/** Semana, meta, sequência, trilha e badges recentes: tudo decidido no servidor. */
export function useGamification() {
  return useQuery({
    queryKey: gamificationKeys.overview(),
    networkMode: "always",
    queryFn: () =>
      withSnapshot(
        "gamification",
        async () => (await studentGamificationOverview()).data,
      ),
  });
}

export function useBadges() {
  return useQuery({
    queryKey: gamificationKeys.badges(),
    networkMode: "always",
    queryFn: () =>
      withSnapshot("badges", async () => (await studentGamificationBadges()).data),
  });
}

/** Histórico de semanas (precisa de rede: é a parte mais antiga, consultada de vez em quando). */
export function useWeeks() {
  return useInfiniteQuery({
    queryKey: gamificationKeys.weeks(),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      studentGamificationWeeks({
        limit: 12,
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    getNextPageParam: (last) => (last.page.hasMore ? last.page.nextCursor : null),
  });
}
