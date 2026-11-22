import { Image } from "expo-image";
import {
  loadActiveMesocycle,
  loadCachedMediaUrls,
  loadExercises,
  saveCachedMediaUrls,
  type LocalDatabase,
} from "@/db";

/** Teto de imagens do treino guardadas e de sobras antes de limpar o cache em disco. */
export const MEDIA_LIMITS = { maxImages: 60, maxStale: 60 } as const;

export interface MediaCacheDeps {
  prefetch: (urls: string[]) => Promise<boolean>;
  clearDiskCache: () => Promise<boolean>;
  now: () => Date;
  database?: LocalDatabase;
}

const defaults: MediaCacheDeps = {
  prefetch: (urls) => Image.prefetch(urls, "disk"),
  clearDiskCache: () => Image.clearDiskCache(),
  now: () => new Date(),
};

export interface MediaCacheResult {
  fetched: number;
  cleared: boolean;
}

/**
 * Guarda no disco as miniaturas dos exercícios da ficha ativa, para aparecerem sem internet. O
 * cache do expo-image não apaga uma imagem só: quando sobram imagens demais de fichas antigas,
 * limpa tudo e baixa de novo só o treino atual. Vídeos ficam de fora (só sob demanda).
 */
export async function cacheWorkoutMedia(
  overrides: Partial<MediaCacheDeps> = {},
): Promise<MediaCacheResult> {
  const deps = { ...defaults, ...overrides };
  const active = await loadActiveMesocycle(deps.database);
  const ids = (active?.mesocycle.sessions ?? []).flatMap((s) =>
    s.items.map((i) => i.exerciseId),
  );
  const exercises = await loadExercises(ids, deps.database);
  const wanted = [
    ...new Set(
      [...exercises.values()].flatMap((e) => (e.thumbnailUrl ? [e.thumbnailUrl] : [])),
    ),
  ].slice(0, MEDIA_LIMITS.maxImages);

  let cached = await loadCachedMediaUrls(deps.database);
  const stale = cached.filter((url) => !wanted.includes(url));
  const cleared = stale.length > MEDIA_LIMITS.maxStale;
  if (cleared) {
    await deps.clearDiskCache();
    cached = [];
  }

  const missing = wanted.filter((url) => !cached.includes(url));
  const ok = missing.length === 0 || (await deps.prefetch(missing));
  const next = [...cached, ...(ok ? missing : [])];
  await saveCachedMediaUrls(next, deps.now().toISOString(), deps.database);
  return { fetched: ok ? missing.length : 0, cleared };
}
