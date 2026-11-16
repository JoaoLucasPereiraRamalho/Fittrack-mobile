import { parseEnv } from "@/core/env";

describe("configuração de ambiente", () => {
  it("normaliza a URL da API e o bypass de desenvolvimento", () => {
    expect(
      parseEnv({
        EXPO_PUBLIC_API_URL: "http://localhost:3000/v1/",
        EXPO_PUBLIC_DEV_BYPASS_AUTH: "true",
      }),
    ).toEqual({ apiUrl: "http://localhost:3000/v1", devBypassAuth: true });
  });

  it("usa bypass desativado quando a variável não existe", () => {
    expect(
      parseEnv({ EXPO_PUBLIC_API_URL: "http://10.0.2.2:3000/v1" }).devBypassAuth,
    ).toBe(false);
  });

  it("falha com mensagem clara quando a URL da API falta", () => {
    expect(() => parseEnv({})).toThrow(/EXPO_PUBLIC_API_URL/);
  });
});
