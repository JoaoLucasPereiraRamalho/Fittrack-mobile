import type { LocalExercise, LocalPrescribedItem, LocalPrescribedSession } from "@/db";

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

/** Grupamentos da sessão, na ordem em que aparecem (só para exibir). */
export function muscleGroupsOf(
  session: LocalPrescribedSession,
  exercises: Map<string, LocalExercise>,
): string[] {
  const labels = session.items.flatMap((item) => {
    const exercise = exercises.get(item.exerciseId);
    return exercise ? [exercise.muscleGroup] : [];
  });
  return [...new Set(labels)];
}

export function sessionSummary(
  exerciseCount: number,
  estimatedMinutes: number,
): string {
  return `${plural(exerciseCount, "exercício", "exercícios")} · cerca de ${estimatedMinutes} min`;
}

export function repsOf(item: Pick<LocalPrescribedItem, "repsMin" | "repsMax">): string {
  return item.repsMin === item.repsMax
    ? `${item.repsMin}`
    : `${item.repsMin}–${item.repsMax}`;
}

export function prescriptionOf(item: LocalPrescribedItem): string {
  return [
    `${item.sets} × ${repsOf(item)}`,
    `${item.restSeconds} s de descanso`,
    item.cadence ? `cadência ${item.cadence}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

const GROUP_LABELS = {
  BISET: "Bi-set",
  SUPERSET: "Super-set",
  CIRCUIT: "Circuito",
} as const;

export function groupLabel(item: LocalPrescribedItem): string | null {
  return item.group ? GROUP_LABELS[item.group.type] : null;
}
