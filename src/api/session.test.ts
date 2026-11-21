import * as SecureStore from "expo-secure-store";
import {
  endSession,
  getAccessToken,
  getSessionState,
  restoreSession,
  startSession,
} from "@/api/session";
import { fakeAccessToken, jsonResponse } from "@/test/tokens";

const REFRESH_KEY = "auth.refreshToken";

afterEach(() => {
  jest.spyOn(globalThis, "fetch").mockRestore();
});

beforeEach(async () => {
  await endSession();
});

describe("sessão do aluno", () => {
  it("guarda o refresh só no armazenamento seguro e o access token em memória", async () => {
    await startSession(
      { accessToken: "access-1", refreshToken: "refresh-1" },
      { id: "u1", name: "Ana", role: "STUDENT" },
    );

    expect(await SecureStore.getItemAsync(REFRESH_KEY)).toBe("refresh-1");
    expect(getAccessToken()).toBe("access-1");
    expect(getSessionState()).toEqual({
      status: "authenticated",
      user: { id: "u1", name: "Ana", role: "STUDENT" },
    });
  });

  it("restaura a sessão ao reabrir o app com o refresh guardado", async () => {
    await SecureStore.setItemAsync(REFRESH_KEY, "refresh-antigo");
    const token = fakeAccessToken("u1");
    const fetchSpy = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        jsonResponse(200, {
          data: { accessToken: token, refreshToken: "refresh-novo" },
        }),
      );

    await restoreSession();

    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(url).toBe("http://localhost:3000/v1/auth/refresh");
    expect(init?.body).toBe(JSON.stringify({ refreshToken: "refresh-antigo" }));
    expect(getSessionState().status).toBe("authenticated");
    expect(getSessionState().user?.id).toBe("u1");
    expect(getAccessToken()).toBe(token);
    expect(await SecureStore.getItemAsync(REFRESH_KEY)).toBe("refresh-novo");
  });

  it("sem refresh guardado, abre deslogado sem chamar a API", async () => {
    const fetchSpy = jest.spyOn(globalThis, "fetch");

    await restoreSession();

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(getSessionState().status).toBe("anonymous");
  });

  it("refresh recusado apaga o token do aparelho", async () => {
    await SecureStore.setItemAsync(REFRESH_KEY, "refresh-revogado");
    jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        jsonResponse(401, { error: { code: "INVALID_REFRESH_TOKEN", message: "x" } }),
      );

    await restoreSession();

    expect(getSessionState().status).toBe("anonymous");
    expect(await SecureStore.getItemAsync(REFRESH_KEY)).toBeNull();
  });

  it("sem rede, mantém o refresh para tentar de novo depois", async () => {
    await SecureStore.setItemAsync(REFRESH_KEY, "refresh-valido");
    jest
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new TypeError("Network request failed"));

    await restoreSession();

    expect(getSessionState().status).toBe("anonymous");
    expect(await SecureStore.getItemAsync(REFRESH_KEY)).toBe("refresh-valido");
  });
});
