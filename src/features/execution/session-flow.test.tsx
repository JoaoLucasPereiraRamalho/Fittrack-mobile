import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router as appRouter } from "expo-router";
import { renderRouter } from "expo-router/testing-library";
import { endSession, startSession } from "@/api/session";
import { appEnv } from "@/core/env";
import { loadInProgressSession, saveCurrentItem, startLocalSession } from "@/db";
import { fakeAccessToken } from "@/test/tokens";
import { seedWorkout } from "@/test/workout-fixture";

const originalBypass = appEnv.devBypassAuth;

beforeEach(async () => {
  appEnv.devBypassAuth = false;
  // Modo avião: nada aqui depende da rede.
  jest
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new TypeError("Network request failed"));
  await seedWorkout();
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

describe("fluxo da sessão (offline)", () => {
  it("inicia pela prévia e lista os exercícios com o progresso", async () => {
    const router = await renderRouter("./app", { initialUrl: "/treino/s1" });

    await fireEvent.press(
      await screen.findByRole("button", { name: "Iniciar treino" }),
    );
    await waitFor(() => expect(router.getPathname()).toBe("/sessao"));
    expect(await screen.findByRole("header", { name: "Treino A" })).toBeOnTheScreen();
    expect(screen.getByText("0 de 7 séries")).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "1. Supino reto, 0 de 4 séries" }),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: /^2\. Tríceps corda/ }));
    await waitFor(() => expect(router.getPathname()).toBe("/sessao/exercicio/i2"));
    const running = await loadInProgressSession();
    expect(running?.workoutName).toBe("Treino A");
  });

  it("ao reabrir o app, o Início volta ao exercício em que o aluno parou", async () => {
    // O que ficou no SQLite depois de fechar o app no meio do treino.
    const running = await startLocalSession({
      prescribedSessionId: "s1",
      workoutName: "Treino A",
      startedAt: new Date("2026-11-22T20:00:00Z"),
      timezone: "America/Sao_Paulo",
    });
    await saveCurrentItem(running.id, "i2");

    const router = await renderRouter("./app", { initialUrl: "/inicio" });
    await fireEvent.press(
      await screen.findByRole("button", { name: "Continuar treino" }),
    );

    await waitFor(() => expect(router.getPathname()).toBe("/sessao/exercicio/i2"));
    expect(
      await screen.findByRole("header", { name: "Tríceps corda" }),
    ).toBeOnTheScreen();
  });

  it("com um treino em andamento, a prévia oferece continuar em vez de iniciar outro", async () => {
    const router = await renderRouter("./app", { initialUrl: "/treino/s1" });
    await fireEvent.press(
      await screen.findByRole("button", { name: "Iniciar treino" }),
    );
    await waitFor(() => expect(router.getPathname()).toBe("/sessao"));

    await act(() => appRouter.push("/treino/s1"));
    expect(
      await screen.findByRole("button", { name: "Continuar treino" }),
    ).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "Iniciar treino" }),
    ).not.toBeOnTheScreen();
  });

  it("sem treino em andamento, a sessão mostra o estado vazio", async () => {
    await renderRouter("./app", { initialUrl: "/sessao" });
    expect(await screen.findByText("Nenhum treino em andamento")).toBeOnTheScreen();
  });
});
