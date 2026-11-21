import type { AnamnesisSaveBody } from "@/api/generated/fittrack";
import type { Anamnesis } from "./api/use-health";

/** Valores do formulário em texto, como o aluno digita (o rascunho local guarda isto). */
export interface AnamnesisFormValues {
  goal: string;
  desiredFrequencyPerWeek: string;
  level: "" | "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
  yearsTraining: string;
  injuries: string;
  conditions: string;
  medications: string;
  surgeries: string;
  familyHistory: string;
  restrictions: string;
  previousTraining: string;
  routine: string;
  sleepHours: string;
  waterLitersPerDay: string;
  supplements: string;
}

export const EMPTY_FORM: AnamnesisFormValues = {
  goal: "",
  desiredFrequencyPerWeek: "",
  level: "",
  yearsTraining: "",
  injuries: "",
  conditions: "",
  medications: "",
  surgeries: "",
  familyHistory: "",
  restrictions: "",
  previousTraining: "",
  routine: "",
  sleepHours: "",
  waterLitersPerDay: "",
  supplements: "",
};

export const STEPS = [
  {
    title: "Objetivo",
    fields: ["goal", "desiredFrequencyPerWeek", "level", "yearsTraining"],
  },
  { title: "Saúde", fields: ["injuries", "conditions", "medications"] },
  {
    title: "Histórico",
    fields: ["surgeries", "familyHistory", "restrictions", "previousTraining"],
  },
  {
    title: "Rotina",
    fields: ["routine", "sleepHours", "waterLitersPerDay", "supplements"],
  },
] as const satisfies readonly {
  title: string;
  fields: readonly (keyof AnamnesisFormValues)[];
}[];

const NOTHING = /^(nenhum|nenhuma|nada|não|nao|-)\.?$/i;

/** "Asma\nRinite" ou "Asma; rinite" vira lista; "Nenhuma." vira lista vazia. */
export function toList(text: string): string[] {
  return text
    .split(/[\n;]/)
    .map((item) => item.trim())
    .filter((item) => item !== "" && !NOTHING.test(item));
}

/** Aceita vírgula decimal ("7,5"); vazio é `null`. `NaN` sinaliza número inválido. */
export function toNumber(text: string): number | null {
  const trimmed = text.trim().replace(",", ".");
  if (trimmed === "") return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : Number.NaN;
}

const fromList = (items: string[] | undefined) => (items ?? []).join("\n");
const fromNumber = (value: number | null | undefined) =>
  value === null || value === undefined ? "" : String(value).replace(".", ",");

export function formFromAnamnesis(anamnesis: Anamnesis | null): AnamnesisFormValues {
  if (!anamnesis) return EMPTY_FORM;
  return {
    goal: anamnesis.objective?.goal ?? "",
    desiredFrequencyPerWeek: fromNumber(anamnesis.objective?.desiredFrequencyPerWeek),
    level: anamnesis.experience?.level ?? "",
    yearsTraining: fromNumber(anamnesis.experience?.yearsTraining),
    injuries: fromList(anamnesis.health?.injuries),
    conditions: fromList(anamnesis.health?.conditions),
    medications: fromList(anamnesis.health?.medications),
    surgeries: fromList(anamnesis.health?.surgeries),
    familyHistory: fromList(anamnesis.health?.familyHistory),
    restrictions: fromList(anamnesis.health?.restrictions),
    previousTraining: anamnesis.previousTraining ?? "",
    routine: anamnesis.lifestyle?.routine ?? "",
    sleepHours: fromNumber(anamnesis.lifestyle?.sleepHours),
    waterLitersPerDay: fromNumber(anamnesis.lifestyle?.waterLitersPerDay),
    supplements: fromList(anamnesis.lifestyle?.supplements),
  };
}

/** O que a API espera; mantém as dores atuais já registradas (o app ainda não as edita). */
export function bodyFromForm(
  values: AnamnesisFormValues,
  current: Anamnesis | null,
  acceptedHealthDataTerms: boolean,
): AnamnesisSaveBody {
  const text = (value: string) => (value.trim() === "" ? null : value.trim());
  return {
    objective: {
      goal: text(values.goal),
      desiredFrequencyPerWeek: toNumber(values.desiredFrequencyPerWeek),
    },
    experience: {
      level: values.level === "" ? null : values.level,
      yearsTraining: toNumber(values.yearsTraining),
    },
    health: {
      injuries: toList(values.injuries),
      conditions: toList(values.conditions),
      medications: toList(values.medications),
      surgeries: toList(values.surgeries),
      familyHistory: toList(values.familyHistory),
      restrictions: toList(values.restrictions),
      currentPains: current?.health?.currentPains ?? [],
    },
    lifestyle: {
      routine: text(values.routine),
      sleepHours: toNumber(values.sleepHours),
      waterLitersPerDay: toNumber(values.waterLitersPerDay),
      supplements: toList(values.supplements),
    },
    previousTraining: text(values.previousTraining),
    ...(acceptedHealthDataTerms && { acceptedHealthDataTerms: true }),
  };
}

/** Campo da API (`objective.desiredFrequencyPerWeek`) para o campo do formulário. */
export function formFieldOf(
  apiField: string,
): keyof AnamnesisFormValues | "acceptedHealthDataTerms" | null {
  const leaf =
    apiField
      .split(".")
      .at(-1)
      ?.replace(/\[\d+\]$/, "") ?? "";
  if (leaf === "acceptedHealthDataTerms") return leaf;
  return leaf in EMPTY_FORM ? (leaf as keyof AnamnesisFormValues) : null;
}

/** Checagem local antes de enviar: só os números (o resto a API confere). */
export function localErrors(
  values: AnamnesisFormValues,
): Partial<Record<keyof AnamnesisFormValues, string>> {
  const errors: Partial<Record<keyof AnamnesisFormValues, string>> = {};
  const range = (
    field: keyof AnamnesisFormValues,
    min: number,
    max: number,
    message: string,
  ) => {
    const value = toNumber(values[field]);
    if (value !== null && (Number.isNaN(value) || value < min || value > max))
      errors[field] = message;
  };
  range("desiredFrequencyPerWeek", 1, 7, "Informe de 1 a 7 dias.");
  range("yearsTraining", 0, 80, "Informe os anos de treino (0 a 80).");
  range("sleepHours", 0, 24, "Informe as horas de sono (0 a 24).");
  range("waterLitersPerDay", 0, 15, "Informe os litros por dia (0 a 15).");
  const frequency = toNumber(values.desiredFrequencyPerWeek);
  if (frequency !== null && !Number.isInteger(frequency)) {
    errors.desiredFrequencyPerWeek = "Informe um número inteiro de dias.";
  }
  return errors;
}
