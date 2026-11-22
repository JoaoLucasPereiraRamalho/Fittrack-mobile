/** Formatação só para exibir números que já vêm calculados do servidor. */
export const formatKg = (value: number | null) =>
  value === null
    ? "—"
    : `${value.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kg`;

export function formatMinutes(seconds: number | null): string {
  if (seconds === null) return "—";
  const minutes = Math.round(seconds / 60);
  return minutes < 60
    ? `${minutes} min`
    : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`;
}

/** AAAA-MM-DD como DD/MM/AAAA sem passar por Date (não muda o dia no fuso). */
export function formatLocalDate(localDate: string): string {
  const [year, month, day] = localDate.split("-");
  return `${day}/${month}/${year}`;
}
