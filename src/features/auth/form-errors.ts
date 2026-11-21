import type { z } from "zod";
import { ApiError } from "@/api/errors";

export type FormErrors = Record<string, string>;

export function zodFieldErrors(error: z.ZodError): FormErrors {
  const errors: FormErrors = {};
  for (const issue of error.issues) errors[issue.path.join(".")] ??= issue.message;
  return errors;
}

export function apiFieldErrors(error: unknown): FormErrors {
  if (!(error instanceof ApiError)) return {};
  return Object.fromEntries(
    Object.entries(error.getFieldErrors()).map(([field, messages]) => [
      field,
      messages[0] ?? "",
    ]),
  );
}

function minutes(error: ApiError): number | null {
  const detail = error.details[0];
  const seconds =
    typeof detail?.retryAfterSeconds === "number"
      ? detail.retryAfterSeconds
      : error.retryAfterSeconds;
  return seconds && seconds > 0 ? Math.ceil(seconds / 60) : null;
}

/** Mensagem do topo do formulário, pelo código do erro (nunca pela message da API). */
export function formErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return "Não foi possível concluir. Tente de novo.";
  switch (error.code) {
    case "NETWORK_ERROR":
      return "Sem conexão. Verifique sua internet e tente de novo.";
    case "INVALID_CREDENTIALS":
      return "E-mail ou senha incorretos.";
    case "ACCOUNT_LOCKED": {
      const wait = minutes(error);
      return `Conta bloqueada por muitas tentativas. Tente de novo${wait ? ` em ${wait} min` : " mais tarde"}.`;
    }
    case "RATE_LIMITED": {
      const wait = minutes(error);
      return `Muitas tentativas seguidas. Aguarde${wait ? ` ${wait} min` : " um pouco"}.`;
    }
    case "EMAIL_ALREADY_EXISTS":
      return "Já existe uma conta com este e-mail. Entre com ela.";
    case "VALIDATION_ERROR":
      return "Revise os campos destacados.";
    case "INVITE_EXPIRED":
    case "INVITE_REVOKED":
    case "INVITE_USED":
      return "Este convite não vale mais. Peça um novo link ao seu treinador.";
    default:
      return error.status >= 500
        ? `Algo deu errado do nosso lado. Tente de novo.${error.requestId ? ` (código ${error.requestId})` : ""}`
        : "Não foi possível concluir. Tente de novo.";
  }
}
