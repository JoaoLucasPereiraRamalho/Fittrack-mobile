import Constants from "expo-constants";
import { z } from "zod";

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
  // Spike FT-5: endereço do serviço PowerSync (Docker local na porta 8080). Opcional.
  EXPO_PUBLIC_POWERSYNC_URL: z
    .url(
      "EXPO_PUBLIC_POWERSYNC_URL deve ser uma URL válida, por exemplo http://10.0.2.2:8080",
    )
    .transform((value) => value.replace(/\/+$/, ""))
    .optional(),
});

export interface AppEnv {
  apiUrl: string;
  devBypassAuth: boolean;
  powersyncUrl: string | null;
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
    powersyncUrl: parsed.data.EXPO_PUBLIC_POWERSYNC_URL ?? null,
  };
}

// O Expo só injeta variáveis EXPO_PUBLIC_* lidas de forma literal no código.
export const appEnv: AppEnv = {
  ...parseEnv({
    EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
    EXPO_PUBLIC_DEV_BYPASS_AUTH: process.env.EXPO_PUBLIC_DEV_BYPASS_AUTH,
    EXPO_PUBLIC_POWERSYNC_URL: process.env.EXPO_PUBLIC_POWERSYNC_URL,
  }),
  appVersion: Constants.expoConfig?.version ?? "0.0.0",
};
