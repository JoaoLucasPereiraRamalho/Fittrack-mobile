import type { LocalPrescribedItem, LocalSet } from "@/db";

/** Os mesmos limites que a API valida (docs/API.md, seção 6); aqui só para dar retorno rápido. */
export const SET_LIMITS = {
  minLoadKg: 0,
  maxLoadKg: 1000,
  minReps: 1,
  maxReps: 100,
} as const;
export const LOAD_STEP_KG = 2.5;

export interface SetDraft {
  loadKg: number;
  reps: number;
}

/**
 * Valores que já aparecem na série: a anterior desta sessão; senão a mesma série da última vez
 * que o aluno fez o exercício; senão a prescrição (carga zero, o topo da faixa de repetições).
 */
export function prefillFor(
  item: LocalPrescribedItem,
  setNumber: number,
  doneHere: LocalSet[],
  lastTime: LocalSet[],
): SetDraft {
  const previous = doneHere.at(-1);
  if (previous) return { loadKg: previous.loadKg, reps: previous.reps };
  const same = lastTime.find((s) => s.setNumber === setNumber) ?? lastTime.at(-1);
  if (same) return { loadKg: same.loadKg, reps: same.reps };
  return { loadKg: 0, reps: item.repsMax };
}

export const roundLoad = (value: number) => Math.round(value * 100) / 100;

export function stepLoad(value: number, direction: 1 | -1): number {
  return Math.min(
    SET_LIMITS.maxLoadKg,
    Math.max(SET_LIMITS.minLoadKg, roundLoad(value + direction * LOAD_STEP_KG)),
  );
}

export function stepReps(value: number, direction: 1 | -1): number {
  return Math.min(SET_LIMITS.maxReps, Math.max(SET_LIMITS.minReps, value + direction));
}

/** Texto do campo → número (aceita vírgula); inválido vira NaN. */
export function parseDecimal(text: string): number {
  const normalized = text.trim().replace(",", ".");
  return normalized === "" ? Number.NaN : Number(normalized);
}

export function validateSet(draft: SetDraft): Partial<Record<keyof SetDraft, string>> {
  const errors: Partial<Record<keyof SetDraft, string>> = {};
  const { minLoadKg, maxLoadKg, minReps, maxReps } = SET_LIMITS;
  if (
    !Number.isFinite(draft.loadKg) ||
    draft.loadKg < minLoadKg ||
    draft.loadKg > maxLoadKg
  ) {
    errors.loadKg = `Carga de ${minLoadKg} a ${maxLoadKg} kg.`;
  } else if (roundLoad(draft.loadKg) !== draft.loadKg) {
    errors.loadKg = "Use no máximo duas casas decimais.";
  }
  if (!Number.isInteger(draft.reps) || draft.reps < minReps || draft.reps > maxReps) {
    errors.reps = `Repetições de ${minReps} a ${maxReps}.`;
  }
  return errors;
}

export const formatKg = (value: number) =>
  `${value.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kg`;
