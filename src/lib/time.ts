/** Instante ISO (UTC) como "22/11, 14:05" no fuso do aparelho; só para exibir. */
export function formatDayTime(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
