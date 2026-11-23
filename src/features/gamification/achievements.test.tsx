import { fireEvent, screen } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { endSession, startSession } from "@/api/session";
import { appEnv } from "@/core/env";
import { clearServerSnapshots, prepareDatabase } from "@/db";
import { fakeAccessToken, jsonResponse } from "@/test/tokens";

const originalBypass = appEnv.devBypassAuth;

const overview = {
  weeklyGoalDays: 5,
  currentStreak: 3,
  bestStreak: 6,
  completedWeeks: 9,
  currentWeek: {
    weekStart: "2026-11-16",
    weekEnd: "2026-11-22",
    trainedDays: 3,
    remainingDays: 2,
    completed: false,
    trainedLocalDates: ["2026-11-16", "2026-11-17", "2026-11-19"],
  },
  nextGoal: {
    badgeKey: "STREAK_4",
    name: "Embalado",
    targetWeeks: 4,
    progressPercent: 75,
  },
  track: [],
  recentBadges: [],
  streakAtRisk: false,
};
const badges = [
  {
    key: "FIRST_WORKOUT",
    name: "Primeiro Treino",
    description: "Primeira sessão de treino finalizada.",
    category: "CONSISTENCY",
    icon: "primeiro-treino",
    state: "UNLOCKED",
    progress: { current: 1, target: 1, unit: "SESSIONS", percent: 100 },
    unlockedAt: "2026-11-02T22:10:00Z",
    origin: null,
  },
  {
    key: "BENCH_100",
    name: "Clube dos 100",
    description: "Série de supino reto com 100 kg ou mais.",
    category: "STRENGTH",
    icon: "clube-dos-100",
    state: "IN_PROGRESS",
    progress: { current: 80, target: 100, unit: "KG", percent: 80 },
    unlockedAt: null,
    origin: null,
  },
];
const weeks = [
  {
    weekStart: "2026-11-16",
    weekEnd: "2026-11-22",
    trainedDays: 3,
    goalDays: 5,
    completed: false,
    completedAt: null,
    closed: false,
  },
  {
    weekStart: "2026-11-09",
    weekEnd: "2026-11-15",
    trainedDays: 5,
    goalDays: 5,
    completed: true,
    completedAt: "2026-11-13T21:00:00Z",
    closed: true,
  },
];

let online = true;
beforeEach(async () => {
  online = true;
  await prepareDatabase();
  await clearServerSnapshots();
  appEnv.devBypassAuth = false;
  jest.spyOn(globalThis, "fetch").mockImplementation((input) => {
    if (!online) return Promise.reject(new TypeError("offline"));
    const url = new URL(String(input));
    if (url.pathname.endsWith("/me/gamification"))
      return Promise.resolve(jsonResponse(200, { data: overview }));
    if (url.pathname.endsWith("/me/badges"))
      return Promise.resolve(jsonResponse(200, { data: badges }));
    if (url.pathname.endsWith("/me/gamification/weeks")) {
      return Promise.resolve(
        jsonResponse(200, {
          data: weeks,
          page: { limit: 12, nextCursor: null, hasMore: false },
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
  jest.spyOn(globalThis, "fetch").mockRestore();
  await endSession();
});

afterAll(() => {
  appEnv.devBypassAuth = originalBypass;
});

describe("conquistas do aluno", () => {
  it("mostra semana, sequência, badges e semanas como vêm da API", async () => {
    await renderRouter("./app", { initialUrl: "/conquistas" });

    const week = await screen.findByRole("progressbar", {
      name: "3 de 5 dias válidos nesta semana",
    });
    expect(week).toBeOnTheScreen();
    expect(screen.getByText("Faltam 2 treinos")).toBeOnTheScreen();
    expect(screen.getByText("3 sem.")).toBeOnTheScreen();
    expect(screen.getByText("6 sem.")).toBeOnTheScreen();
    expect(
      screen.getByText("Próxima meta: Embalado (4 semanas) · 75%"),
    ).toBeOnTheScreen();
    expect(await screen.findByText("Clube dos 100")).toBeOnTheScreen();
    expect(
      screen.getByText("Série de supino reto com 100 kg ou mais."),
    ).toBeOnTheScreen();
    expect(screen.getByText("80 de 100 kg")).toBeOnTheScreen();
    expect(await screen.findByText("5/5 · Concluída")).toBeOnTheScreen();
    expect(screen.getByText("3/5 · Em andamento")).toBeOnTheScreen();
  });

  it("sem rede e sem cópia guardada mostra o erro com tentar de novo", async () => {
    online = false;
    await renderRouter("./app", { initialUrl: "/conquistas" });
    // Falha de rede tenta de novo duas vezes (query-client) antes de mostrar o erro.
    expect(
      await screen.findByText(
        "Não foi possível carregar as suas conquistas.",
        {},
        { timeout: 8000 },
      ),
    ).toBeOnTheScreen();
    online = true;
    await fireEvent.press(screen.getByRole("button", { name: /Tentar/ }));
    expect(await screen.findByText("3 sem.")).toBeOnTheScreen();
  });
});
