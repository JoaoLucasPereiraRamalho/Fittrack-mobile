import Constants from "expo-constants";
import { z } from "zod";

const emptyAsUndefined = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === "" ? undefined : value), schema.optional());

const environmentSchema = z.object({
  EXPO_PUBLIC_API_URL: z
    .url(
      "EXPO_PUBLIC_API_URL deve ser uma URL válida, por exemplo http://localhost:3000/v1",
    )
    .transform((value) => value.replace(/\/+$/, "")),
  EXPO_PUBLIC_DEV_BYPASS_AUTH: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
  // O DSN do Sentry é público por desenho (só permite enviar eventos); vazio desliga o envio.
  EXPO_PUBLIC_SENTRY_DSN: emptyAsUndefined(
    z.url("EXPO_PUBLIC_SENTRY_DSN deve ser a URL do DSN do projeto no Sentry"),
  ),
  EXPO_PUBLIC_SENTRY_ENVIRONMENT: emptyAsUndefined(z.string().max(64)),
  // Id do projeto no EAS (público): o token do serviço de push do Expo é emitido para ele.
  EXPO_PUBLIC_EAS_PROJECT_ID: emptyAsUndefined(
    z.uuid("EXPO_PUBLIC_EAS_PROJECT_ID deve ser o id do projeto no EAS"),
  ),
});

export interface AppEnv {
  apiUrl: string;
  devBypassAuth: boolean;
  sentryDsn: string | undefined;
  /** Ambiente mostrado no Sentry; sem valor, development no modo de desenvolvimento e production no build. */
  sentryEnvironment: string | undefined;
  /** Sem valor, o app não pede token de push (as preferências continuam valendo no servidor). */
  easProjectId: string | undefined;
  appVersion: string;
}

export function parseEnv(
  raw: Record<string, string | undefined>,
): Omit<AppEnv, "appVersion"> {
  const parsed = environmentSchema.safeParse(raw);

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Configuração de ambiente inválida: ${issues}`);
  }

  return {
    apiUrl: parsed.data.EXPO_PUBLIC_API_URL,
    devBypassAuth: parsed.data.EXPO_PUBLIC_DEV_BYPASS_AUTH,
    sentryDsn: parsed.data.EXPO_PUBLIC_SENTRY_DSN,
    sentryEnvironment: parsed.data.EXPO_PUBLIC_SENTRY_ENVIRONMENT,
    easProjectId: parsed.data.EXPO_PUBLIC_EAS_PROJECT_ID,
  };
}

// O Expo só injeta variáveis EXPO_PUBLIC_* lidas de forma literal no código.
export const appEnv: AppEnv = {
  ...parseEnv({
    EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
    EXPO_PUBLIC_DEV_BYPASS_AUTH: process.env.EXPO_PUBLIC_DEV_BYPASS_AUTH,
    EXPO_PUBLIC_SENTRY_DSN: process.env.EXPO_PUBLIC_SENTRY_DSN,
    EXPO_PUBLIC_SENTRY_ENVIRONMENT: process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT,
    EXPO_PUBLIC_EAS_PROJECT_ID: process.env.EXPO_PUBLIC_EAS_PROJECT_ID,
  }),
  appVersion: Constants.expoConfig?.version ?? "0.0.0",
};
