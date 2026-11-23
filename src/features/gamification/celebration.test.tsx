import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { endSession, startSession } from "@/api/session";
import { appEnv } from "@/core/env";
import { clearServerSnapshots, prepareDatabase } from "@/db";
import { syncEngine, type SessionSummary } from "@/sync";
import { celebrationsFor } from "@/features/gamification/celebrations";
import { fakeAccessToken, jsonResponse } from "@/test/tokens";

const originalBypass = appEnv.devBypassAuth;
const week = (completed: boolean) => ({
  weekStart: "2026-11-16",
  weekEnd: "2026-11-22",
  trainedDays: completed ? 5 : 3,
  remainingDays: completed ? 0 : 2,
  completed,
  trainedLocalDates: [],
});
const badge = {
  key: "FIRST_WORKOUT",
  name: "Primeiro Treino",
  icon: "primeiro-treino",
  unlockedAt: "2026-11-20T21:00:00Z",
};

describe("o que comemorar", () => {
  it("só o que o servidor confirmou e ainda não foi mostrado", () => {
    expect(
      celebrationsFor(
        { unlockedBadges: [badge] },
        { currentWeek: week(true), currentStreak: 4 },
        new Set(),
      ),
    ).toEqual([
      {
        key: "badge:FIRST_WORKOUT",
        title: "Nova conquista: Primeiro Treino",
        description: "Você desbloqueou um badge.",
      },
      {
        key: "week:2026-11-16",
        title: "Semana concluída!",
        description: "Sequência de 4 semanas.",
      },
    ]);
    expect(
      celebrationsFor(
        { unlockedBadges: [] },
        { currentWeek: week(false), currentStreak: 0 },
        new Set(),
      ),
    ).toEqual([]);
    expect(
      celebrationsFor(
        { unlockedBadges: [badge] },
        { currentWeek: week(true), currentStreak: 1 },
        new Set(["badge:FIRST_WORKOUT", "week:2026-11-16"]),
      ),
    ).toEqual([]);
    // Sem conseguir ler o estado (offline), só o que veio no resumo.
    expect(
      celebrationsFor({ unlockedBadges: [badge] }, null, new Set()).map((c) => c.key),
    ).toEqual(["badge:FIRST_WORKOUT"]);
  });
});

describe("celebração depois da confirmação do servidor", () => {
  let emit: ((summary: SessionSummary) => void) | null = null;

  beforeEach(async () => {
    appEnv.devBypassAuth = false;
    await prepareDatabase();
    await clearServerSnapshots();
    jest.spyOn(syncEngine, "onSessionSummary").mockImplementation((listener) => {
      emit = listener;
      return () => {
        emit = null;
      };
    });
    jest.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/me/gamification")) {
        return Promise.resolve(
          jsonResponse(200, {
            data: {
              weeklyGoalDays: 5,
              currentStreak: 2,
              bestStreak: 2,
              completedWeeks: 2,
              currentWeek: week(true),
              nextGoal: null,
              track: [],
              recentBadges: [],
              streakAtRisk: false,
            },
          }),
        );
      }
      return Promise.resolve(
        jsonResponse(200, {
          data: [],
          page: { limit: 20, nextCursor: null, hasMore: false },
        }),
      );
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
  });

  const summary = { unlockedBadges: [badge] } as unknown as SessionSummary;

  it("mostra o badge novo e a semana concluída, e não repete no próximo envio", async () => {
    await renderRouter("./app", { initialUrl: "/inicio" });
    await act(async () => {
      emit?.(summary);
      await Promise.resolve();
    });

    expect(
      await screen.findByText("Nova conquista: Primeiro Treino"),
    ).toBeOnTheScreen();
    expect(screen.getByText("Semana concluída!")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Fechar" }));
    expect(screen.queryByText("Parabéns!")).not.toBeOnTheScreen();

    const reads = () =>
      jest
        .mocked(globalThis.fetch)
        .mock.calls.filter(([input]) => String(input).endsWith("/me/gamification"))
        .length;
    const before = reads();
    act(() => emit?.(summary));
    await waitFor(() => expect(reads()).toBe(before + 1));
    expect(screen.queryByText("Parabéns!")).not.toBeOnTheScreen();
  });
});
