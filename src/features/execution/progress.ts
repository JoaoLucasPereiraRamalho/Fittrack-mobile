import type { LocalExecutedSession, LocalPrescribedItem } from "@/db";

export type ItemProgress =
  | { kind: "pending"; done: number; total: number }
  | { kind: "partial"; done: number; total: number }
  | { kind: "done"; done: number; total: number }
  | { kind: "skipped" };

/** Situação do exercício na tela (só exibição; o servidor decide o que conta). */
export function progressOf(
  session: LocalExecutedSession,
  item: LocalPrescribedItem,
): ItemProgress {
  const state = session.items.find((i) => i.prescribedItemId === item.id);
  if (state?.skipped) return { kind: "skipped" };
  const done = session.sets.filter(
    (s) => s.prescribedItemId === item.id && !s.isExtra,
  ).length;
  const total = item.sets;
  if (done === 0) return { kind: "pending", done, total };
  return done >= total
    ? { kind: "done", done, total }
    : { kind: "partial", done, total };
}

export function progressLabel(progress: ItemProgress): string {
  switch (progress.kind) {
    case "skipped":
      return "Pulado";
    case "done":
      return `Concluído · ${progress.done} de ${progress.total} séries`;
    default:
      return `${progress.done} de ${progress.total} séries`;
  }
}

export function sessionTotals(
  session: LocalExecutedSession,
  items: LocalPrescribedItem[],
) {
  const total = items.reduce((sum, item) => sum + item.sets, 0);
  const done = session.sets.filter((s) => !s.isExtra).length;
  return { done, total };
}
