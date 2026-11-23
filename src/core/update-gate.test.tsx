import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Linking } from "react-native";
import { renderRouter } from "expo-router/testing-library";
import { endSession, startSession } from "@/api/session";
import { emitUpdateRequired } from "@/api/update-required";
import { appEnv } from "@/core/env";
import { clearServerSnapshots, prepareDatabase } from "@/db";
import { fakeAccessToken, jsonResponse } from "@/test/tokens";

const originalBypass = appEnv.devBypassAuth;
const originalVersion = appEnv.appVersion;
let minimum = "1.0.0";
let online = true;

const config = () => ({
  weeklyGoalDays: 5,
  validDayMinCompletedSetsPercent: 50,
  validDayMinDurationMinutes: 15,
  sessionEditWindowHours: 24,
  inviteExpiresInDays: 7,
  minAppVersion: minimum,
  minAppVersionAndroid: minimum,
  minAppVersionIos: minimum,
  appUpdateUrlAndroid: "https://loja.teste/fittrack",
  appUpdateUrlIos: "https://loja.teste/fittrack",
});

beforeEach(async () => {
  appEnv.devBypassAuth = false;
  appEnv.appVersion = "1.2.0";
  minimum = "1.0.0";
  online = true;
  await prepareDatabase();
  await clearServerSnapshots();
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    if (!online) throw new TypeError("Network request failed");
    if (String(input).endsWith("/config")) return jsonResponse(200, { data: config() });
    return jsonResponse(200, {
      data: [],
      page: { limit: 20, nextCursor: null, hasMore: false },
    });
  });
  await startSession(
    { accessToken: fakeAccessToken("u1"), refreshToken: "r1" },
    { id: "u1", name: "Ana", role: "STUDENT" },
  );
});

afterEach(async () => {
  jest.restoreAllMocks();
  await endSession();
});

afterAll(() => {
  appEnv.devBypassAuth = originalBypass;
  appEnv.appVersion = originalVersion;
});

const blocked = () => screen.queryByRole("header", { name: "Atualize o app" });

describe("atualização obrigatória", () => {
  it("versão instalada abaixo da mínima do /config bloqueia e abre a loja", async () => {
    minimum = "1.3.0";
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await renderRouter("./app", { initialUrl: "/perfil" });

    expect(
      await screen.findByRole("header", { name: "Atualize o app" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("Seus treinos salvos no celular não serão perdidos."),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Abrir a loja" }));
    expect(open).toHaveBeenCalledWith("https://loja.teste/fittrack");
  });

  it("igual ou acima da mínima segue normal", async () => {
    minimum = "1.2.0";
    await renderRouter("./app", { initialUrl: "/perfil" });
    expect(await screen.findByRole("header", { name: "Perfil" })).toBeOnTheScreen();
    await waitFor(() =>
      expect(
        jest
          .mocked(globalThis.fetch)
          .mock.calls.some(([i]) => String(i).endsWith("/config")),
      ).toBe(true),
    );
    expect(blocked()).not.toBeOnTheScreen();
  });

  it("426 no meio do uso mostra a tela; sem link, orienta a procurar na loja", async () => {
    await renderRouter("./app", { initialUrl: "/perfil" });
    expect(await screen.findByRole("header", { name: "Perfil" })).toBeOnTheScreen();

    act(() => emitUpdateRequired({ minAppVersion: "2.0.0", updateUrl: null }));

    expect(
      await screen.findByRole("header", { name: "Atualize o app" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("Procure a versão nova na loja do seu celular."),
    ).toBeOnTheScreen();
  });

  it("sem rede na abertura não bloqueia; o treino em andamento continua liberado", async () => {
    online = false;
    await renderRouter("./app", { initialUrl: "/sessao" });
    act(() => emitUpdateRequired({ minAppVersion: "2.0.0", updateUrl: null }));
    await waitFor(() => expect(blocked()).not.toBeOnTheScreen());
  });
});
