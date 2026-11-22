import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { endSession, startSession } from "@/api/session";
import { appEnv } from "@/core/env";
import {
  finishLocalSession,
  loadInProgressSession,
  saveLocalSet,
  startLocalSession,
} from "@/db";
import { fakeAccessToken } from "@/test/tokens";
import { seedWorkout } from "@/test/workout-fixture";
import { prefillFor, stepLoad, validateSet } from "./set-input";

const originalBypass = appEnv.devBypassAuth;

async function startToday() {
  return startLocalSession({
    prescribedSessionId: "s1",
    workoutName: "Treino A",
    startedAt: new Date("2026-11-22T20:00:00Z"),
    timezone: "America/Sao_Paulo",
  });
}

/** Uma sessão anterior finalizada com supino 80 kg × 10 e 82,5 kg × 8. */
async function lastWeek() {
  const old = await startLocalSession({
    prescribedSessionId: "s1",
    workoutName: "Treino A",
    startedAt: new Date("2026-11-15T20:00:00Z"),
    timezone: "America/Sao_Paulo",
  });
  for (const [setNumber, loadKg, reps] of [
    [1, 80, 10],
    [2, 82.5, 8],
  ] as const) {
    await saveLocalSet({
      sessionId: old.id,
      prescribedItemId: "i1",
      exerciseId: "e1",
      setNumber,
      loadKg,
      reps,
      actualRestSeconds: null,
      isExtra: false,
      completedAt: new Date(`2026-11-15T20:0${setNumber}:00Z`),
    });
  }
  await finishLocalSession(old.id, {
    finishedAt: new Date("2026-11-15T21:00:00Z"),
    rpe: 8,
  });
}

const benchSets = async () =>
  (await loadInProgressSession())?.sets.filter((s) => s.prescribedItemId === "i1") ??
  [];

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

describe("registro de série", () => {
  it("pré-preenchida com a última execução: da lista do treino, 2 toques para registrar", async () => {
    await lastWeek();
    await startToday();
    let taps = 0;
    const tap = async (element: Parameters<typeof fireEvent.press>[0]) => {
      taps += 1;
      await fireEvent.press(element);
    };
    await renderRouter("./app", { initialUrl: "/sessao" });

    await tap(await screen.findByRole("button", { name: /^1\. Supino reto/ }));
    expect(await screen.findByLabelText("Carga (kg)")).toHaveDisplayValue("80");
    expect(screen.getByLabelText("Repetições (reps)")).toHaveDisplayValue("10");
    await tap(screen.getByRole("button", { name: "Concluir série" }));

    expect(
      await screen.findByText("Série 1 registrada: 80 kg × 10."),
    ).toBeOnTheScreen();
    expect(taps).toBeLessThanOrEqual(3);
    expect((await benchSets()).map((s) => [s.setNumber, s.loadKg, s.reps])).toEqual([
      [1, 80, 10],
    ]);
  });

  it("a próxima série repete a anterior; + ajusta 2,5 kg e conclui no terceiro toque", async () => {
    await startToday();
    await renderRouter("./app", { initialUrl: "/sessao/exercicio/i1" });

    // Sem histórico: carga zero e o topo da faixa (12).
    expect(await screen.findByLabelText("Repetições (reps)")).toHaveDisplayValue("12");
    await fireEvent.changeText(screen.getByLabelText("Carga (kg)"), "60");
    await fireEvent.press(screen.getByRole("button", { name: "Concluir série" }));
    await screen.findByText("Série 1 registrada: 60 kg × 12.");

    expect(screen.getByLabelText("Carga (kg)")).toHaveDisplayValue("60");
    await fireEvent.press(screen.getByRole("button", { name: "Aumentar carga" }));
    expect(screen.getByLabelText("Carga (kg)")).toHaveDisplayValue("62,5");
    await fireEvent.press(screen.getByRole("button", { name: "Concluir série" }));

    await screen.findByText("Série 2 registrada: 62,5 kg × 12.");
    expect((await benchSets()).map((s) => s.loadKg)).toEqual([60, 62.5]);
  });

  it("valor fora da faixa mostra o erro no campo e não deixa concluir", async () => {
    await startToday();
    await renderRouter("./app", { initialUrl: "/sessao/exercicio/i1" });

    await fireEvent.changeText(await screen.findByLabelText("Repetições (reps)"), "0");

    expect(screen.getByText("Repetições de 1 a 100.")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Concluir série" })).toBeDisabled();
  });

  it("toca na série feita para corrigir ou apagar", async () => {
    await startToday();
    await renderRouter("./app", { initialUrl: "/sessao/exercicio/i1" });
    await fireEvent.changeText(await screen.findByLabelText("Carga (kg)"), "50");
    await fireEvent.press(screen.getByRole("button", { name: "Concluir série" }));

    await fireEvent.press(
      await screen.findByRole("button", { name: "Série 1: 50 kg, 12 repetições" }),
    );
    await fireEvent.changeText(screen.getByLabelText("Repetições (reps)"), "9");
    await fireEvent.press(screen.getByRole("button", { name: "Salvar correção" }));
    expect(await screen.findByText("Série 1 corrigida.")).toBeOnTheScreen();
    expect((await benchSets()).map((s) => s.reps)).toEqual([9]);

    await fireEvent.press(
      screen.getByRole("button", { name: "Série 1: 50 kg, 9 repetições" }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Apagar série" }));
    expect(await screen.findByText("Série 1 apagada.")).toBeOnTheScreen();
    await waitFor(() =>
      expect(screen.getByText("Nenhuma série registrada ainda.")).toBeOnTheScreen(),
    );
  });

  it("depois das séries prescritas, a próxima é extra", async () => {
    const session = await startToday();
    for (const n of [1, 2, 3, 4]) {
      await saveLocalSet({
        sessionId: session.id,
        prescribedItemId: "i1",
        exerciseId: "e1",
        setNumber: n,
        loadKg: 70,
        reps: 10,
        actualRestSeconds: null,
        isExtra: false,
        completedAt: new Date(`2026-11-22T20:1${n}:00Z`),
      });
    }
    await renderRouter("./app", { initialUrl: "/sessao/exercicio/i1" });

    expect(await screen.findByText("Série extra 5")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Concluir série" }));
    await screen.findByText("Série 5 registrada: 70 kg × 10.");
    expect((await benchSets()).at(-1)).toMatchObject({ setNumber: 5, isExtra: true });
  });
});

describe("regras do formulário", () => {
  const item = {
    id: "i1",
    exerciseId: "e1",
    position: 1,
    sets: 3,
    repsMin: 8,
    repsMax: 12,
    restSeconds: 90,
    cadence: null,
    note: null,
    group: null,
  };
  const set = (setNumber: number, loadKg: number) => ({
    id: `s${setNumber}`,
    sessionId: "x",
    prescribedItemId: "i1",
    exerciseId: "e1",
    setNumber,
    loadKg,
    reps: 10,
    actualRestSeconds: null,
    isExtra: false,
    completedAt: "t",
  });

  it("pré-preenche: desta sessão > mesma série da última vez > prescrição", () => {
    expect(prefillFor(item, 2, [set(1, 70)], [set(2, 90)])).toEqual({
      loadKg: 70,
      reps: 10,
    });
    expect(prefillFor(item, 2, [], [set(1, 85), set(2, 90)])).toEqual({
      loadKg: 90,
      reps: 10,
    });
    expect(prefillFor(item, 3, [], [set(1, 85)])).toEqual({ loadKg: 85, reps: 10 });
    expect(prefillFor(item, 1, [], [])).toEqual({ loadKg: 0, reps: 12 });
  });

  it("passos de 2,5 kg dentro de 0 a 1000; limites iguais aos da API", () => {
    expect(stepLoad(0, -1)).toBe(0);
    expect(stepLoad(998, 1)).toBe(1000);
    expect(validateSet({ loadKg: 80.125, reps: 10 })).toEqual({
      loadKg: "Use no máximo duas casas decimais.",
    });
    expect(validateSet({ loadKg: 80, reps: 101 })).toEqual({
      reps: "Repetições de 1 a 100.",
    });
  });
});
