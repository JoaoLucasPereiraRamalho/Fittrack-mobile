import { parseEnv } from "@/core/env";

describe("configuração de ambiente", () => {
  it("normaliza a URL da API e o bypass de desenvolvimento", () => {
    expect(
      parseEnv({
        EXPO_PUBLIC_API_URL: "http://localhost:3000/v1/",
        EXPO_PUBLIC_DEV_BYPASS_AUTH: "true",
      }),
    ).toEqual({
      apiUrl: "http://localhost:3000/v1",
      devBypassAuth: true,
      sentryDsn: undefined,
      sentryEnvironment: undefined,
    });
  });

  it("usa bypass desativado quando a variável não existe", () => {
    expect(
      parseEnv({ EXPO_PUBLIC_API_URL: "http://10.0.2.2:3000/v1" }).devBypassAuth,
    ).toBe(false);
  });

  it("lê o DSN do Sentry e trata valor vazio como ausente", () => {
    const base = { EXPO_PUBLIC_API_URL: "http://localhost:3000/v1" };
    expect(
      parseEnv({
        ...base,
        EXPO_PUBLIC_SENTRY_DSN: "https://public@o1.ingest.sentry.io/2",
        EXPO_PUBLIC_SENTRY_ENVIRONMENT: "staging",
      }),
    ).toMatchObject({
      sentryDsn: "https://public@o1.ingest.sentry.io/2",
      sentryEnvironment: "staging",
    });
    expect(
      parseEnv({
        ...base,
        EXPO_PUBLIC_SENTRY_DSN: "",
        EXPO_PUBLIC_SENTRY_ENVIRONMENT: "",
      }),
    ).toMatchObject({ sentryDsn: undefined, sentryEnvironment: undefined });
    expect(() => parseEnv({ ...base, EXPO_PUBLIC_SENTRY_DSN: "não é url" })).toThrow(
      /EXPO_PUBLIC_SENTRY_DSN/,
    );
  });

  it("falha com mensagem clara quando a URL da API falta", () => {
    expect(() => parseEnv({})).toThrow(/EXPO_PUBLIC_API_URL/);
  });
});
