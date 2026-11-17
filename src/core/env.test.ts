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
      powersyncUrl: null,
    });
  });

  it("usa bypass desativado quando a variável não existe", () => {
    expect(
      parseEnv({ EXPO_PUBLIC_API_URL: "http://10.0.2.2:3000/v1" }).devBypassAuth,
    ).toBe(false);
  });

  it("lê o endereço opcional do PowerSync sem a barra final", () => {
    expect(
      parseEnv({
        EXPO_PUBLIC_API_URL: "http://10.0.2.2:3000/v1",
        EXPO_PUBLIC_POWERSYNC_URL: "http://10.0.2.2:8080/",
      }).powersyncUrl,
    ).toBe("http://10.0.2.2:8080");
  });

  it("falha com mensagem clara quando a URL da API falta", () => {
    expect(() => parseEnv({})).toThrow(/EXPO_PUBLIC_API_URL/);
  });
});
