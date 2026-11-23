import type { SessionSummary } from "@/sync";
import type { GamificationOverview } from "./api/use-gamification";

/** Algo para comemorar, já confirmado pelo servidor. `key` evita mostrar a mesma coisa duas vezes. */
export interface Celebration {
  key: string;
  title: string;
  description: string;
}

/**
 * O que comemorar depois que o servidor processou um treino: badges que ele disse ter liberado e a
 * semana que ele diz estar concluída. Nada é deduzido no aparelho; o que já foi mostrado sai.
 */
export function celebrationsFor(
  summary: Pick<SessionSummary, "unlockedBadges">,
  overview: Pick<GamificationOverview, "currentWeek" | "currentStreak"> | null,
  alreadyShown: ReadonlySet<string>,
): Celebration[] {
  const items: Celebration[] = summary.unlockedBadges.map((badge) => ({
    key: `badge:${badge.key}`,
    title: `Nova conquista: ${badge.name}`,
    description: "Você desbloqueou um badge.",
  }));
  if (overview?.currentWeek.completed) {
    items.push({
      key: `week:${overview.currentWeek.weekStart}`,
      title: "Semana concluída!",
      description:
        overview.currentStreak > 1
          ? `Sequência de ${overview.currentStreak} semanas.`
          : "Você bateu a meta da semana.",
    });
  }
  return items.filter((item) => !alreadyShown.has(item.key));
}
