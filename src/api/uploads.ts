import { createUploadTask, FileSystemUploadType } from "expo-file-system/legacy";
import {
  filesComplete,
  filesRequestUpload,
  type FilesRequestUploadBodyPurpose,
} from "@/api/generated/fittrack";

/** Limite de qualquer arquivo na API (seção 9). */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** Arquivo escolhido no aparelho (galeria, câmera ou documentos). */
export interface LocalFile {
  uri: string;
  name: string;
  type: string;
  size: number;
}

export class UploadError extends Error {
  constructor() {
    super("O envio do arquivo ao armazenamento falhou.");
    this.name = "UploadError";
  }
}

export class UploadCancelledError extends Error {
  constructor() {
    super("Envio cancelado.");
    this.name = "UploadCancelledError";
  }
}

export interface UploadHandle {
  /** Id do arquivo pronto para anexar (depois de confirmado na API). */
  done: Promise<string>;
  cancel: () => void;
}

/**
 * Envio em duas etapas (API.md, seção 9): pede a URL assinada, manda os bytes direto ao
 * armazenamento com progresso e confirma. Os bytes não passam pela API. Precisa de conexão.
 */
export function uploadFile(
  purpose: FilesRequestUploadBodyPurpose,
  file: LocalFile,
  onProgress: (percent: number) => void,
): UploadHandle {
  let cancelled = false;
  let task: ReturnType<typeof createUploadTask> | null = null;
  const done = (async () => {
    const { data: target } = await filesRequestUpload({
      purpose,
      fileName: file.name,
      contentType: file.type,
      sizeBytes: file.size,
    });
    if (cancelled) throw new UploadCancelledError();
    task = createUploadTask(
      target.uploadUrl,
      file.uri,
      {
        httpMethod: "PUT",
        headers: target.headers,
        uploadType: FileSystemUploadType.BINARY_CONTENT,
      },
      ({ totalBytesSent, totalBytesExpectedToSend }) => {
        if (totalBytesExpectedToSend > 0) {
          onProgress(Math.round((totalBytesSent / totalBytesExpectedToSend) * 100));
        }
      },
    );
    const result = await task.uploadAsync();
    if (cancelled || !result) throw new UploadCancelledError();
    if (result.status < 200 || result.status >= 300) throw new UploadError();
    const { data: ready } = await filesComplete(target.fileId);
    return ready.id;
  })();
  return {
    done,
    cancel: () => {
      cancelled = true;
      void task?.cancelAsync();
    },
  };
}
