import { useMutation } from "@tanstack/react-query";
import { getCalendars } from "expo-localization";
import {
  authForgotPassword,
  authLogin,
  authLogout,
  studentRegistrationRegister,
  type AuthLogin200,
} from "@/api/generated/fittrack";
import { endSession, startSession } from "@/api/session";
import { clearAnamnesisDraft, clearServerSnapshots } from "@/db";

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

class MissingRefreshTokenError extends Error {
  constructor() {
    super("A API não devolveu o refresh token do mobile.");
    this.name = "MissingRefreshTokenError";
  }
}

async function login(
  email: string,
  password: string,
): Promise<AuthLogin200["data"]["user"]> {
  const { data } = await authLogin({ email, password });
  if (data.user.role !== "STUDENT") {
    await authLogout({
      headers: { Authorization: `Bearer ${data.accessToken}` },
    }).catch(() => undefined);
    throw new TrainerOnAppError();
  }
  // Opcional no contrato porque a web o recebe em cookie; com X-Client: mobile vem no corpo.
  if (!data.refreshToken) throw new MissingRefreshTokenError();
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
      await studentRegistrationRegister({
        name: input.name,
        email: input.email,
        password: input.password,
        loadUnit: input.loadUnit,
        timezone: detectedTimezone(),
        acceptedTerms: true,
        ...(input.inviteToken && { inviteToken: input.inviteToken }),
      });
      return login(input.email, input.password);
    },
  });
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: (email: string) => authForgotPassword({ email }),
  });
}

/** Encerra no servidor e apaga o refresh do aparelho; sai mesmo se a chamada falhar. */
export function useLogout() {
  return useMutation({
    mutationFn: async () => {
      try {
        await authLogout();
      } finally {
        await endSession();
        // Rascunho de dado de saúde não fica no aparelho depois que a pessoa sai.
        await clearAnamnesisDraft().catch(() => undefined);
        // Cópias de conquistas (e o que já foi celebrado) são da conta que saiu.
        await clearServerSnapshots().catch(() => undefined);
      }
    },
  });
}
