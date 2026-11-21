import { useMutation } from "@tanstack/react-query";
import { getCalendars } from "expo-localization";
import { apiRequest } from "@/api/http";
import { endSession, startSession } from "@/api/session";

// TODO(contrato): trocar pelos tipos do cliente gerado do OpenAPI (FT-68).
interface LoginData {
  accessToken: string;
  refreshToken: string;
  user: { id: string; name: string; role: "TRAINER" | "STUDENT" };
}

export class TrainerOnAppError extends Error {
  constructor() {
    super("O app é para alunos. Treinadores usam o painel web.");
    this.name = "TrainerOnAppError";
  }
}

/** Fuso do aparelho (IANA), mandado no cadastro e mostrado ao aluno. */
export function detectedTimezone(): string {
  return getCalendars()[0]?.timeZone ?? "America/Sao_Paulo";
}

async function login(email: string, password: string): Promise<LoginData["user"]> {
  const { data } = await apiRequest<LoginData>("/auth/login", {
    body: { email, password },
  });
  if (data.user.role !== "STUDENT") {
    await apiRequest("/auth/logout", {
      method: "POST",
      headers: { Authorization: `Bearer ${data.accessToken}` },
    }).catch(() => undefined);
    throw new TrainerOnAppError();
  }
  await startSession(
    { accessToken: data.accessToken, refreshToken: data.refreshToken },
    { id: data.user.id, name: data.user.name, role: data.user.role },
  );
  return data.user;
}

export function useLogin() {
  return useMutation({
    mutationFn: (input: { email: string; password: string }) =>
      login(input.email, input.password),
  });
}

/** Cadastro do aluno (com convite, já vinculado) e entrada direta no app. */
export function useRegisterStudent() {
  return useMutation({
    mutationFn: async (input: {
      name: string;
      email: string;
      password: string;
      loadUnit: "KG" | "LBS";
      inviteToken?: string;
    }) => {
      await apiRequest("/auth/register/student", {
        body: {
          name: input.name,
          email: input.email,
          password: input.password,
          loadUnit: input.loadUnit,
          timezone: detectedTimezone(),
          acceptedTerms: true,
          ...(input.inviteToken && { inviteToken: input.inviteToken }),
        },
      });
      return login(input.email, input.password);
    },
  });
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: (email: string) =>
      apiRequest("/auth/forgot-password", { body: { email } }),
  });
}

/** Encerra no servidor e apaga o refresh do aparelho; sai mesmo se a chamada falhar. */
export function useLogout() {
  return useMutation({
    mutationFn: async () => {
      try {
        await apiRequest("/auth/logout", { method: "POST", auth: true });
      } finally {
        await endSession();
      }
    },
  });
}
