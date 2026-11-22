import type { MesocycleSession, WorkoutItem } from "./api/use-workouts";

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

/** Grupamentos da sessão, na ordem em que aparecem (só para exibir). */
export function muscleGroupsOf(session: MesocycleSession): string[] {
  const labels = session.items.flatMap((item) =>
    item.exercise ? [item.exercise.muscleGroup.label] : [],
  );
  return [...new Set(labels)];
}

export function sessionSummary(
  exerciseCount: number,
  estimatedMinutes: number,
): string {
  return `${plural(exerciseCount, "exercício", "exercícios")} · cerca de ${estimatedMinutes} min`;
}

export function prescriptionOf(item: WorkoutItem): string {
  const reps =
    item.repsMin === item.repsMax
      ? `${item.repsMin}`
      : `${item.repsMin}–${item.repsMax}`;
  return [
    `${item.sets} × ${reps}`,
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

export function groupLabel(item: WorkoutItem): string | null {
  return item.group ? GROUP_LABELS[item.group.type] : null;
}
