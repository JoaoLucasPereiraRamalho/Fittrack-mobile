import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { Linking } from "react-native";
import { endSession, startSession } from "@/api/session";
import { appEnv } from "@/core/env";
import { fakeAccessToken, jsonResponse } from "@/test/tokens";

const originalBypass = appEnv.devBypassAuth;

const detail = (id: string, name: string, overrides: Record<string, unknown> = {}) => ({
  id,
  name,
  muscleGroup: { key: "CHEST", label: "Peito" },
  equipment: { key: "BARBELL", label: "Barra" },
  scope: "BASE",
  thumbnailUrl: null,
  videoUrl: null,
  mediaUrl: null,
  mediaType: null,
  instructions: ["Deite no banco.", "Desça a barra até o peito."],
  badgeKey: "BENCH_PRESS",
  inUse: false,
  alternatives: [],
  ...overrides,
});

beforeEach(async () => {
  appEnv.devBypassAuth = false;
  await startSession(
    { accessToken: fakeAccessToken("u1"), refreshToken: "r1" },
    { id: "u1", name: "Ana", role: "STUDENT" },
  );
});

afterEach(async () => {
  jest.spyOn(globalThis, "fetch").mockRestore();
  await endSession();
});

afterAll(() => {
  appEnv.devBypassAuth = originalBypass;
});

describe("detalhe do exercício", () => {
  it("mostra instruções e alternativas; tocar numa alternativa abre o detalhe dela", async () => {
    const fetchSpy = jest.spyOn(globalThis, "fetch").mockImplementation((input) =>
      Promise.resolve(
        String(input).endsWith("/exercises/e1")
          ? jsonResponse(200, {
              data: detail("e1", "Supino reto", {
                alternatives: [
                  {
                    id: "e2",
                    name: "Supino com halteres",
                    muscleGroup: { key: "CHEST", label: "Peito" },
                    equipment: { key: "DUMBBELL", label: "Halteres" },
                    scope: "BASE",
                  },
                ],
              }),
            })
          : jsonResponse(200, { data: detail("e2", "Supino com halteres") }),
      ),
    );
    const router = await renderRouter("./app", { initialUrl: "/exercicio/e1" });

    expect(
      await screen.findByRole("header", { name: "Supino reto" }),
    ).toBeOnTheScreen();
    expect(screen.getByText("2. Desça a barra até o peito.")).toBeOnTheScreen();
    expect(String(fetchSpy.mock.calls[0]?.[0])).toBe(
      "http://localhost:3000/v1/exercises/e1",
    );

    await fireEvent.press(screen.getByRole("button", { name: /Supino com halteres/ }));

    await waitFor(() => expect(router.getPathname()).toBe("/exercicio/e2"));
    expect(
      await screen.findByRole("header", { name: "Supino com halteres" }),
    ).toBeOnTheScreen();
  });

  it("toca o vídeo enviado no próprio app", async () => {
    jest.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse(200, {
        data: detail("e1", "Supino reto", {
          mediaUrl: "https://armazenamento.teste/e1.mp4",
          mediaType: "video/mp4",
        }),
      }),
    );
    await renderRouter("./app", { initialUrl: "/exercicio/e1" });

    expect(await screen.findByLabelText("Vídeo: Supino reto")).toBeOnTheScreen();
  });

  it("vídeo externo abre fora do app", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    jest.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse(200, {
        data: detail("e1", "Supino reto", { videoUrl: "https://youtu.be/x" }),
      }),
    );
    await renderRouter("./app", { initialUrl: "/exercicio/e1" });

    await fireEvent.press(
      await screen.findByRole("button", { name: "Assistir vídeo" }),
    );

    expect(openURL).toHaveBeenCalledWith("https://youtu.be/x");
    openURL.mockRestore();
  });

  it("exercício inexistente ou de outro treinador mostra não encontrado", async () => {
    jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        jsonResponse(404, { error: { code: "NOT_FOUND", message: "x" } }),
      );
    await renderRouter("./app", { initialUrl: "/exercicio/e9" });

    expect(await screen.findByText("Exercício não encontrado")).toBeOnTheScreen();
  });

  it("sem sessão, vai para o login", async () => {
    await endSession();
    const router = await renderRouter("./app", { initialUrl: "/exercicio/e1" });

    await waitFor(() => expect(router.getPathname()).toBe("/login"));
  });
});
