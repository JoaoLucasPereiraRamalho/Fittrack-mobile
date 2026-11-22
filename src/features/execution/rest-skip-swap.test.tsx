import { act, fireEvent, screen } from "@testing-library/react-native";
import { router as appRouter } from "expo-router";
import { renderRouter } from "expo-router/testing-library";
import { Vibration } from "react-native";
import { endSession, startSession } from "@/api/session";
import { appEnv } from "@/core/env";
import { loadInProgressSession, saveLocalSet, startLocalSession } from "@/db";
import { fakeAccessToken } from "@/test/tokens";
import { seedWorkout } from "@/test/workout-fixture";
import { actualRest, formatClock, restRemaining } from "./rest";

const originalBypass = appEnv.devBypassAuth;

const startToday = () =>
  startLocalSession({
    prescribedSessionId: "s1",
    workoutName: "Treino A",
    startedAt: new Date(Date.now() - 10 * 60_000),
    timezone: "America/Sao_Paulo",
  });

beforeEach(async () => {
  appEnv.devBypassAuth = false;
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

describe("descanso", () => {
  it("depois de concluir a série, conta o descanso prescrito e dá para pular", async () => {
    await startToday();
    await renderRouter("./app", { initialUrl: "/sessao/exercicio/i1" });

    await fireEvent.press(
      await screen.findByRole("button", { name: "Concluir série" }),
    );

    expect(
      await screen.findByLabelText(/^Descanso: faltam (89|90) segundos$/),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Pular descanso" }));
    expect(screen.queryByText("Descanso")).not.toBeOnTheScreen();
  });

  it("descanso que já passou (app reaberto) avisa e vibra", async () => {
    const vibrate = jest
      .spyOn(Vibration, "vibrate")
      .mockImplementation(() => undefined);
    const session = await startToday();
    await saveLocalSet({
      sessionId: session.id,
      prescribedItemId: "i1",
      exerciseId: "e1",
      setNumber: 1,
      loadKg: 60,
      reps: 10,
      actualRestSeconds: null,
      isExtra: false,
      completedAt: new Date(Date.now() - 2 * 60_000),
    });
    await renderRouter("./app", { initialUrl: "/sessao/exercicio/i1" });

    expect(
      await screen.findByText("Descanso terminado. Hora da próxima série."),
    ).toBeOnTheScreen();
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it("descanso restante, relógio e descanso real entre séries", () => {
    const now = Date.parse("2026-11-22T20:01:00Z");
    expect(restRemaining("2026-11-22T20:00:00Z", 90, now)).toBe(30);
    expect(restRemaining("2026-11-22T19:00:00Z", 90, now)).toBe(0);
    expect(restRemaining(null, 90, now)).toBe(0);
    expect(formatClock(90)).toBe("01:30");
    expect(actualRest("2026-11-22T20:00:00Z", new Date("2026-11-22T20:01:32Z"))).toBe(
      92,
    );
    expect(actualRest(null, new Date())).toBeNull();
  });
});

describe("pular e trocar", () => {
  it("pular pede o motivo, que vai como observação ao treinador", async () => {
    await startToday();
    await renderRouter("./app", { initialUrl: "/sessao/exercicio/i2" });

    await fireEvent.press(
      await screen.findByRole("button", { name: "Pular exercício" }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Sem tempo" }));

    expect(
      await screen.findByText("Exercício pulado. Pulado: Sem tempo."),
    ).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "Concluir série" }),
    ).not.toBeOnTheScreen();
    expect((await loadInProgressSession())?.items).toEqual([
      expect.objectContaining({
        prescribedItemId: "i2",
        skipped: true,
        note: "Pulado: Sem tempo.",
      }),
    ]);
    await act(() => appRouter.replace("/sessao"));
    expect(
      await screen.findByRole("button", { name: "2. Tríceps corda, Pulado" }),
    ).toBeOnTheScreen();
  });

  it("troca pela alternativa aprovada; as séries passam a ser do substituto", async () => {
    await startToday();
    await renderRouter("./app", { initialUrl: "/sessao/exercicio/i1" });

    await fireEvent.press(
      await screen.findByRole("button", { name: "Trocar exercício" }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Supino com halteres" }));
    expect(
      await screen.findByRole("header", { name: "Supino com halteres" }),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Concluir série" }));
    await screen.findByText(/^Série 1 registrada/);
    const session = await loadInProgressSession();
    expect(session?.items[0]).toMatchObject({ substituteExerciseId: "e3" });
    expect(session?.sets[0]).toMatchObject({
      exerciseId: "e3",
      prescribedItemId: "i1",
    });
  });

  it("exercício sem alternativa aprovada não oferece troca", async () => {
    await startToday();
    await renderRouter("./app", { initialUrl: "/sessao/exercicio/i2" });
    expect(
      await screen.findByRole("button", { name: "Pular exercício" }),
    ).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "Trocar exercício" }),
    ).not.toBeOnTheScreen();
  });
});
