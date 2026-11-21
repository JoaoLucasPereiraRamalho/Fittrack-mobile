import { ApiError } from "@/api/errors";

export interface InvalidInvite {
  title: string;
  description: string;
}

/** Convite que não serve mais, pelo código do erro (nunca pela message da API). */
export function invalidInvite(error: unknown): InvalidInvite | null {
  if (!(error instanceof ApiError)) return null;
  const ask = "Peça um novo link ao seu treinador.";
  switch (error.code) {
    case "INVITE_EXPIRED":
      return {
        title: "Convite expirado",
        description: `Este convite não vale mais. ${ask}`,
      };
    case "INVITE_REVOKED":
      return {
        title: "Convite cancelado",
        description: `O treinador cancelou este convite. ${ask}`,
      };
    case "INVITE_USED":
      return {
        title: "Convite já usado",
        description: `Este convite já foi aceito. ${ask}`,
      };
    default:
      return error.status === 404 || error.status === 422
        ? {
            title: "Convite não encontrado",
            description: `Confira o link ou o código. ${ask}`,
          }
        : null;
  }
}

export function acceptErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "ALREADY_LINKED") {
      return "Você já treina com um treinador. Para trocar, encerre o vínculo atual no perfil.";
    }
    if (error.code === "NETWORK_ERROR") {
      return "Sem conexão. Verifique sua internet e tente de novo.";
    }
    const invalid = invalidInvite(error);
    if (invalid) return invalid.description;
  }
  return "Não foi possível aceitar o convite. Tente de novo.";
}
