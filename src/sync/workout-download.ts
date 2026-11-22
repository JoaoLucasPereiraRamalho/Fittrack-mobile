import { ApiError } from "@/api/errors";
import {
  exercisesDetail,
  studentWorkoutsActive,
  type ExercisesDetail200,
  type StudentWorkoutsActive200,
} from "@/api/generated/fittrack";
import {
  clearActiveMesocycle,
  saveActiveMesocycle,
  type LocalDatabase,
  type LocalExercise,
  type LocalMesocycle,
} from "@/db";
import { cacheWorkoutMedia } from "./media-cache";

type ActiveMesocycle = NonNullable<StudentWorkoutsActive200["data"]>;
type ExerciseDetail = ExercisesDetail200["data"];

export interface DownloadDeps {
  fetchActive: () => Promise<StudentWorkoutsActive200>;
  fetchExercise: (id: string) => Promise<ExercisesDetail200>;
  now: () => Date;
  /** Depois de gravar a ficha: miniaturas para uso offline (falha não desfaz o download). */
  cacheMedia: (database?: LocalDatabase) => Promise<unknown>;
  database?: LocalDatabase;
}

const defaults: DownloadDeps = {
  fetchActive: () => studentWorkoutsActive(),
  fetchExercise: (id) => exercisesDetail(id),
  now: () => new Date(),
  cacheMedia: (database) => cacheWorkoutMedia({ database }),
};

export type DownloadResult =
  | { status: "updated"; mesocycleId: string; downloadedAt: string }
  | { status: "none"; downloadedAt: string };

/**
 * Baixa a ficha ativa (GET /me/mesocycle/active) e os exercícios dela e grava no SQLite, trocando
 * a versão anterior sem apagar execuções. Sem rede, lança o erro e o aparelho fica com o que já
 * tinha. Um exercício que não abre (404) fica só com o resumo que veio na ficha.
 */
let inFlight: Promise<DownloadResult> | null = null;

export function downloadActiveMesocycle(
  overrides: Partial<DownloadDeps> = {},
): Promise<DownloadResult> {
  // Abrir o app e tocar em "Atualizar" ao mesmo tempo baixa uma vez só.
  if (Object.keys(overrides).length > 0) return download({ ...defaults, ...overrides });
  inFlight ??= download(defaults).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function download(deps: DownloadDeps): Promise<DownloadResult> {
  const { data: active } = await deps.fetchActive();
  const downloadedAt = deps.now().toISOString();
  if (!active) {
    await clearActiveMesocycle(downloadedAt, deps.database);
    return { status: "none", downloadedAt };
  }
  const exercises = await exercisesOf(active, deps.fetchExercise);
  await saveActiveMesocycle(toLocal(active), exercises, downloadedAt, deps.database);
  await deps.cacheMedia(deps.database).catch(() => undefined);
  return { status: "updated", mesocycleId: active.id, downloadedAt };
}

function toLocal(active: ActiveMesocycle): LocalMesocycle {
  return {
    id: active.id,
    name: active.name,
    focus: active.focus,
    version: active.version,
    startsOn: active.startsOn,
    endsOn: active.endsOn,
    sessions: active.sessions.map((session) => ({
      id: session.prescribedSessionId,
      name: session.name,
      subtitle: session.subtitle,
      position: session.order,
      estimatedMinutes: session.estimatedMinutes,
      items: session.items.map((item) => ({
        id: item.prescribedItemId,
        exerciseId: item.exerciseId,
        position: item.order,
        sets: item.sets,
        repsMin: item.repsMin,
        repsMax: item.repsMax,
        restSeconds: item.restSeconds,
        cadence: item.cadence,
        note: item.note,
        group: item.group,
      })),
    })),
  };
}

async function exercisesOf(
  active: ActiveMesocycle,
  fetchExercise: DownloadDeps["fetchExercise"],
): Promise<LocalExercise[]> {
  const summaries = new Map(
    active.sessions
      .flatMap((session) => session.items)
      .flatMap((item) =>
        item.exercise ? [[item.exercise.id, item.exercise] as const] : [],
      ),
  );
  const exercises: LocalExercise[] = [];
  for (const [id, summary] of summaries) {
    const detail = await detailOrNull(id, fetchExercise);
    exercises.push({
      id,
      name: detail?.name ?? summary.name,
      muscleGroup: (detail?.muscleGroup ?? summary.muscleGroup).label,
      equipment: (detail?.equipment ?? summary.equipment).label,
      thumbnailUrl: detail?.thumbnailUrl ?? summary.thumbnailUrl,
      videoUrl: detail?.videoUrl ?? null,
      instructions: detail?.instructions ?? [],
      alternatives: (detail?.alternatives ?? []).map((alt) => ({
        id: alt.id,
        name: alt.name,
      })),
    });
  }
  return exercises;
}

async function detailOrNull(
  id: string,
  fetchExercise: DownloadDeps["fetchExercise"],
): Promise<ExerciseDetail | null> {
  try {
    return (await fetchExercise(id)).data;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}
