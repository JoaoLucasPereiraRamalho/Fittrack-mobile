import type { LocalExecutedSession, LocalPrescribedItem } from "@/db";

export interface LocalSummary {
  durationSeconds: number;
  volumeKg: number;
  completedSets: number;
  prescribedSets: number;
  extraSets: number;
}

/**
 * Resumo da sessão calculado no aparelho, para funcionar offline (exceção prevista nas regras):
 * volume, séries e duração. Nada de gamificação aqui; isso quem decide é o servidor.
 */
export function summarize(
  session: LocalExecutedSession,
  items: LocalPrescribedItem[],
  finishedAt: string | null = session.finishedAt,
): LocalSummary {
  const end = Date.parse(finishedAt ?? session.lastActivityAt);
  const volume = session.sets.reduce((sum, set) => sum + set.loadKg * set.reps, 0);
  return {
    durationSeconds: Math.max(
      0,
      Math.round((end - Date.parse(session.startedAt)) / 1000),
    ),
    volumeKg: Math.round(volume * 100) / 100,
    completedSets: session.sets.filter((set) => !set.isExtra).length,
    prescribedSets: items.reduce((sum, item) => sum + item.sets, 0),
    extraSets: session.sets.filter((set) => set.isExtra).length,
  };
}

/** Séries prescritas que faltam (exercícios pulados não contam como pendentes). */
export function missingSets(
  session: LocalExecutedSession,
  items: LocalPrescribedItem[],
): number {
  return items.reduce((missing, item) => {
    const skipped = session.items.some(
      (i) => i.prescribedItemId === item.id && i.skipped,
    );
    if (skipped) return missing;
    const done = session.sets.filter(
      (s) => s.prescribedItemId === item.id && !s.isExtra,
    ).length;
    return missing + Math.max(0, item.sets - done);
  }, 0);
}
