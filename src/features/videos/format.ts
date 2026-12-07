import type { MyVideo } from "./api/use-videos";

export const STATUS_LABEL: Record<MyVideo["status"], string> = {
  UPLOADING: "Envio incompleto",
  PENDING_REVIEW: "Aguardando o treinador",
  REVIEWED: "Revisado",
};

export function formatSentAt(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export const formatDuration = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
