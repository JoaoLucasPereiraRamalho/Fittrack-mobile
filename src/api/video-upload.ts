import {
  cacheDirectory,
  createUploadTask,
  deleteAsync,
  EncodingType,
  FileSystemUploadType,
  readAsStringAsync,
  writeAsStringAsync,
} from "expo-file-system/legacy";
import { UploadCancelledError, UploadError } from "@/api/uploads";

export interface VideoUploadTarget {
  partSizeBytes: number;
  parts: { partNumber: number; url: string }[];
  /** Partes que o armazenamento já recebeu (retomada): não são enviadas de novo. */
  receivedParts: number[];
}

export interface VideoPartsUpload {
  done: Promise<void>;
  cancel: () => void;
}

/**
 * Envio em partes (API.md, seção 9): cada parte é copiada do vídeo para um arquivo temporário e
 * enviada pelo upload nativo, com progresso; o vídeo nunca carrega inteiro na memória do JS. Só
 * manda as partes que faltam, então serve também para retomar depois de uma queda de rede.
 */
export function uploadVideoParts(
  fileUri: string,
  sizeBytes: number,
  target: VideoUploadTarget,
  onProgress: (percent: number) => void,
): VideoPartsUpload {
  let cancelled = false;
  let task: ReturnType<typeof createUploadTask> | null = null;
  const lengthOf = (partNumber: number) =>
    Math.max(
      0,
      Math.min(
        target.partSizeBytes,
        sizeBytes - (partNumber - 1) * target.partSizeBytes,
      ),
    );
  const received = new Set(target.receivedParts);
  let sent = target.receivedParts.reduce((sum, n) => sum + lengthOf(n), 0);
  const report = (extra: number) =>
    onProgress(
      Math.min(100, Math.round(((sent + extra) / Math.max(1, sizeBytes)) * 100)),
    );

  const done = (async () => {
    report(0);
    for (const part of target.parts) {
      if (received.has(part.partNumber)) continue;
      if (cancelled) throw new UploadCancelledError();
      const length = lengthOf(part.partNumber);
      const chunk = `${cacheDirectory ?? ""}video-part-${part.partNumber}.bin`;
      try {
        const base64 = await readAsStringAsync(fileUri, {
          encoding: EncodingType.Base64,
          position: (part.partNumber - 1) * target.partSizeBytes,
          length,
        });
        await writeAsStringAsync(chunk, base64, { encoding: EncodingType.Base64 });
        task = createUploadTask(
          part.url,
          chunk,
          { httpMethod: "PUT", uploadType: FileSystemUploadType.BINARY_CONTENT },
          ({ totalBytesSent }) => report(totalBytesSent),
        );
        const result = await task.uploadAsync();
        if (cancelled || !result) throw new UploadCancelledError();
        if (result.status < 200 || result.status >= 300) throw new UploadError();
        sent += length;
        report(0);
      } finally {
        await deleteAsync(chunk, { idempotent: true });
      }
    }
  })();

  return {
    done,
    cancel: () => {
      cancelled = true;
      void task?.cancelAsync();
    },
  };
}
