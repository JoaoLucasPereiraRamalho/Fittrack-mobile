/** Descanso que falta, derivado do fim da última série (sobrevive a fechar e abrir o app). */
export function restRemaining(
  lastCompletedAt: string | null,
  restSeconds: number,
  now: number,
): number {
  if (!lastCompletedAt) return 0;
  const elapsed = Math.floor((now - Date.parse(lastCompletedAt)) / 1000);
  return Math.max(0, restSeconds - elapsed);
}

/** Descanso real entre a série anterior do exercício e esta (fato registrado, em segundos). */
export function actualRest(
  previousCompletedAt: string | null,
  completedAt: Date,
): number | null {
  if (!previousCompletedAt) return null;
  const seconds = Math.round(
    (completedAt.getTime() - Date.parse(previousCompletedAt)) / 1000,
  );
  return seconds >= 0 && seconds <= 3600 ? seconds : null;
}

export function formatClock(seconds: number): string {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

export const SKIP_REASONS = [
  "Equipamento ocupado",
  "Dor ou desconforto",
  "Sem tempo",
  "Outro motivo",
] as const;
