import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { endSession, startSession } from "@/api/session";
import { appEnv } from "@/core/env";
import {
  listOutbox,
  loadInProgressSession,
  loadLocalSession,
  saveLocalSet,
  skipLocalItem,
  startLocalSession,
} from "@/db";
import { fakeAccessToken } from "@/test/tokens";
import { seedWorkout } from "@/test/workout-fixture";
import { missingSets, summarize } from "./summary";

const originalBypass = appEnv.devBypassAuth;

/** 40 minutos de treino com 3 séries de supino (80 × 10, 80 × 8 e uma extra de 60 × 12). */
async function workoutSoFar() {
  const session = await startLocalSession({
    prescribedSessionId: "s1",
    workoutName: "Treino A",
    startedAt: new Date(Date.now() - 40 * 60_000),
    timezone: "America/Sao_Paulo",
  });
  const sets: [number, number, number, boolean][] = [
    [1, 80, 10, false],
    [2, 80, 8, false],
    [5, 60, 12, true],
  ];
  for (const [setNumber, loadKg, reps, isExtra] of sets) {
    await saveLocalSet({
      sessionId: session.id,
      prescribedItemId: "i1",
      exerciseId: "e1",
      setNumber,
      loadKg,
      reps,
      actualRestSeconds: null,
      isExtra,
      completedAt: new Date(Date.now() - (30 - setNumber) * 60_000),
    });
  }
  return session;
}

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

describe("finalizar treino (offline)", () => {
  it("avisa das séries que faltam, pede o esforço e mostra o resumo calculado no aparelho", async () => {
    const session = await workoutSoFar();
    const router = await renderRouter("./app", { initialUrl: "/sessao" });

    await fireEvent.press(
      await screen.findByRole("button", { name: "Finalizar treino" }),
    );
    expect(
      screen.getByText("Faltam 5 séries do treino. Finalizar mesmo assim?"),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: "Finalizar mesmo assim" }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Esforço 8" }));

    await waitFor(() =>
      expect(router.getPathname()).toBe(`/sessao/resumo/${session.id}`),
    );
    expect(await screen.findByText("Volume total: 2.160 kg")).toBeOnTheScreen();
    expect(screen.getByText("Séries: 2 de 7 (+1 extra)")).toBeOnTheScreen();
    expect(screen.getByText(/^Duração: 40 min$/)).toBeOnTheScreen();
    expect(screen.getByText("Esforço: 8 de 10")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Sincronize para ver suas conquistas. O treino está salvo no aparelho.",
      ),
    ).toBeOnTheScreen();

    expect(await loadInProgressSession()).toBeNull();
    expect(await loadLocalSession(session.id)).toMatchObject({
      status: "FINISHED",
      rpe: 8,
    });
    const finish = (await listOutbox()).find((m) => m.type === "SESSION_FINISH");
    expect(finish).toMatchObject({
      payload: { sessionId: session.id, rpe: 8 },
      state: "PENDING",
    });
  });

  it("sem séries faltando vai direto ao esforço; voltar não finaliza", async () => {
    const session = await startLocalSession({
      prescribedSessionId: "s1",
      workoutName: "Treino A",
      startedAt: new Date(Date.now() - 20 * 60_000),
      timezone: "America/Sao_Paulo",
    });
    await skipLocalItem(session.id, "i1", "Pulado: Sem tempo.", new Date());
    await skipLocalItem(session.id, "i2", "Pulado: Sem tempo.", new Date());
    await renderRouter("./app", { initialUrl: "/sessao" });

    await fireEvent.press(
      await screen.findByRole("button", { name: "Finalizar treino" }),
    );
    expect(screen.getByText("Quanto esforço o treino exigiu?")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Voltar" }));
    expect(await loadInProgressSession()).not.toBeNull();
  });
});

describe("resumo local", () => {
  it("volume de todas as séries, séries sem as extras, duração do início ao fim", () => {
    const base = {
      id: "x",
      prescribedSessionId: "s1",
      workoutName: "A",
      status: "FINISHED" as const,
      startedAt: "2026-11-22T20:00:00.000Z",
      finishedAt: "2026-11-22T20:45:30.000Z",
      lastActivityAt: "2026-11-22T20:40:00.000Z",
      timezone: "America/Sao_Paulo",
      localDate: "2026-11-22",
      rpe: 7,
      items: [
        {
          prescribedItemId: "i2",
          skipped: true,
          substituteExerciseId: null,
          note: null,
        },
      ],
      sets: [
        { loadKg: 87.5, reps: 10, isExtra: false, prescribedItemId: "i1" },
        { loadKg: 0, reps: 15, isExtra: true, prescribedItemId: "i1" },
      ].map((s, i) => ({
        ...s,
        id: `s${i}`,
        sessionId: "x",
        exerciseId: "e1",
        setNumber: i + 1,
        actualRestSeconds: null,
        completedAt: "2026-11-22T20:10:00.000Z",
      })),
    };
    const items = [
      { id: "i1", sets: 4 },
      { id: "i2", sets: 3 },
    ].map((i) => ({
      ...i,
      exerciseId: "e",
      position: 1,
      repsMin: 8,
      repsMax: 12,
      restSeconds: 60,
      cadence: null,
      note: null,
      group: null,
    }));

    expect(summarize(base, items)).toEqual({
      durationSeconds: 2730,
      volumeKg: 875,
      completedSets: 1,
      prescribedSets: 7,
      extraSets: 1,
    });
    // O tríceps foi pulado: faltam só as 3 do supino.
    expect(missingSets(base, items)).toBe(3);
  });
});
