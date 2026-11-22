import { getCalendars } from "expo-localization";

/** Fuso IANA do aparelho, gravado junto da sessão (o servidor usa o do perfil do aluno). */
export function deviceTimeZone(): string {
  return getCalendars()[0]?.timeZone ?? "America/Sao_Paulo";
}
