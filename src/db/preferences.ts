import { localDatabase } from "./local";
import type { LocalDatabase } from "./types";
import { getMeta, setMeta } from "./workout-plan";

const VIDEO_ON_CELLULAR = "videoOnCellular";
const MEDIA_CACHE = "mediaCache";

/** Vídeo de exercício pelos dados móveis: desligado por padrão (só no Wi‑Fi ou quando pedir). */
export async function getVideoOnCellular(database?: LocalDatabase): Promise<boolean> {
  return (await getMeta(await localDatabase(database), VIDEO_ON_CELLULAR)) === "true";
}

export async function setVideoOnCellular(
  enabled: boolean,
  at: string,
  database?: LocalDatabase,
): Promise<void> {
  await setMeta(await localDatabase(database), VIDEO_ON_CELLULAR, String(enabled), at);
}

/** Imagens já guardadas no cache em disco, para saber o que baixar e quando limpar. */
export async function loadCachedMediaUrls(database?: LocalDatabase): Promise<string[]> {
  const raw = await getMeta(await localDatabase(database), MEDIA_CACHE);
  try {
    const value: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(value)
      ? value.filter((url): url is string => typeof url === "string")
      : [];
  } catch {
    return [];
  }
}

export async function saveCachedMediaUrls(
  urls: string[],
  at: string,
  database?: LocalDatabase,
): Promise<void> {
  await setMeta(await localDatabase(database), MEDIA_CACHE, JSON.stringify(urls), at);
}
