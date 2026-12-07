import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useRef, useState } from "react";
import { ApiError } from "@/api/errors";
import {
  configGet,
  studentVideosComplete,
  studentVideosDetail,
  studentVideosList,
  studentVideosRemove,
  studentVideosResume,
  studentVideosStart,
  type StudentVideosDetail200,
  type StudentVideosList200,
} from "@/api/generated/fittrack";
import { UploadCancelledError } from "@/api/uploads";
import { uploadVideoParts, type VideoPartsUpload } from "@/api/video-upload";

export type MyVideo = StudentVideosList200["data"][number];
export type MyVideoDetail = StudentVideosDetail200["data"];

export const videoKeys = {
  all: ["videos"] as const,
  list: () => [...videoKeys.all, "list"] as const,
  detail: (id: string) => [...videoKeys.all, "detail", id] as const,
  limits: () => [...videoKeys.all, "limits"] as const,
};

/** Histórico de vídeos do aluno, mais recentes primeiro. */
export function useMyVideos() {
  return useInfiniteQuery({
    queryKey: videoKeys.list(),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      studentVideosList({ limit: 20, ...(pageParam ? { cursor: pageParam } : {}) }),
    getNextPageParam: (last) => (last.page.hasMore ? last.page.nextCursor : null),
  });
}

/** Detalhe com a URL para assistir (vale 1 hora; o cache dura menos). */
export function useMyVideo(id: string) {
  return useQuery({
    queryKey: videoKeys.detail(id),
    queryFn: async () => (await studentVideosDetail(id)).data,
    staleTime: 30 * 60_000,
  });
}

export function useDeleteVideo() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => studentVideosRemove(id),
    onSuccess: () => client.invalidateQueries({ queryKey: videoKeys.all }),
  });
}

/** Limites da API (GET /config); sem rede, os valores padrão do contrato. */
export function useVideoLimits() {
  const config = useQuery({
    queryKey: videoKeys.limits(),
    queryFn: async () => (await configGet()).data,
    staleTime: 60 * 60_000,
  });
  return {
    maxDurationSeconds: config.data?.videoMaxDurationSeconds ?? 60,
    maxBytes: config.data?.videoMaxBytes ?? 100 * 1024 * 1024,
  };
}

export interface VideoToSend {
  exerciseId: string;
  note: string;
  uri: string;
  sizeBytes: number;
  durationSeconds: number;
  contentType: "video/mp4" | "video/quicktime";
}

export type SendState =
  | { phase: "idle" }
  | { phase: "sending"; progress: number }
  | { phase: "failed"; error: unknown; canResume: boolean }
  | { phase: "sent"; videoId: string };

/**
 * Envio de um vídeo: abre na API, manda as partes direto ao armazenamento e fecha. Se a rede
 * cair no meio, `retry` pergunta à API o que já chegou e manda só o resto; `discard` cancela.
 */
export function useSendVideo() {
  const client = useQueryClient();
  const [state, setState] = useState<SendState>({ phase: "idle" });
  const current = useRef<{ videoId: string; video: VideoToSend } | null>(null);
  const handle = useRef<VideoPartsUpload | null>(null);

  const finish = async (videoId: string) => {
    await studentVideosComplete(videoId);
    current.current = null;
    setState({ phase: "sent", videoId });
    void client.invalidateQueries({ queryKey: videoKeys.all });
  };

  const run = async (work: () => Promise<void>) => {
    try {
      await work();
    } catch (error) {
      if (error instanceof UploadCancelledError) {
        setState({ phase: "idle" });
        return;
      }
      setState({ phase: "failed", error, canResume: current.current !== null });
    }
  };

  const send = (video: VideoToSend) =>
    run(async () => {
      setState({ phase: "sending", progress: 0 });
      const { data } = await studentVideosStart({
        exerciseId: video.exerciseId,
        contentType: video.contentType,
        sizeBytes: video.sizeBytes,
        durationSeconds: video.durationSeconds,
        ...(video.note.trim() ? { note: video.note.trim() } : {}),
      });
      current.current = { videoId: data.video.id, video };
      handle.current = uploadVideoParts(
        video.uri,
        video.sizeBytes,
        data.upload,
        (progress) => setState({ phase: "sending", progress }),
      );
      await handle.current.done;
      await finish(data.video.id);
    });

  const retry = () =>
    run(async () => {
      const pending = current.current;
      if (!pending) return;
      setState({ phase: "sending", progress: 0 });
      const { data } = await studentVideosResume(pending.videoId);
      handle.current = uploadVideoParts(
        pending.video.uri,
        pending.video.sizeBytes,
        data,
        (p) => setState({ phase: "sending", progress: p }),
      );
      await handle.current.done;
      await finish(pending.videoId);
    });

  const discard = async () => {
    handle.current?.cancel();
    const pending = current.current;
    current.current = null;
    setState({ phase: "idle" });
    if (pending) await studentVideosRemove(pending.videoId).catch(() => undefined);
    void client.invalidateQueries({ queryKey: videoKeys.all });
  };

  return { state, send, retry, discard };
}

/** Texto do erro para o aluno, pelo código da API (nunca pela mensagem). */
export function sendErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "LINK_NOT_ACTIVE":
        return "Você precisa de um treinador vinculado para enviar vídeos.";
      case "VIDEO_DAILY_LIMIT":
        return "Você chegou ao limite de vídeos por dia. Tente de novo mais tarde.";
      case "FILE_TOO_LARGE":
        return "O vídeo ficou grande demais. Grave um trecho mais curto.";
      case "UNSUPPORTED_MEDIA_TYPE":
        return "Formato de vídeo não aceito. Use MP4 ou MOV.";
      case "VALIDATION_ERROR":
        return error.details.some((detail) => detail.field === "durationSeconds")
          ? "O vídeo está mais longo que o permitido."
          : "Confira o exercício e o vídeo escolhidos.";
      default:
        if (error.status >= 500) return "O servidor não respondeu. Tente de novo.";
    }
  }
  return "O envio parou, talvez por falta de conexão. Tente de novo.";
}
