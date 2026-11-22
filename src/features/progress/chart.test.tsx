import { fireEvent, screen } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { endSession, startSession } from "@/api/session";
import { appEnv } from "@/core/env";
import { fakeAccessToken, jsonResponse } from "@/test/tokens";

const originalBypass = appEnv.devBypassAuth;
const BENCH = "0193f700-0000-7000-8000-000000000001";

const view = (metric: string) => ({
  metric,
  unit: "KG",
  period: "4W",
  points: ["2026-10-26", "2026-11-02", "2026-11-09", "2026-11-16"].map(
    (weekStart, i) => ({
      weekStart,
      label: `Sem ${i + 1}`,
      value: metric === "VOLUME" ? [1350, 1052.5, 0, 510][i] : [75, 82.5, null, 85][i],
    }),
  ),
  variationPercent: metric === "VOLUME" ? 12.5 : null,
  variationComparedTo: "PREVIOUS_PERIOD",
  estimatedOneRepMax: null,
  cards: { oneRm: [], completedSessionsThisMonth: 3 },
  availableExercises: [{ id: BENCH, name: "Supino reto" }],
});

let estimate: Record<string, unknown> | null = null;
const progressCalls: URL[] = [];
beforeEach(async () => {
  progressCalls.length = 0;
  estimate = null;
  appEnv.devBypassAuth = false;
  jest.spyOn(globalThis, "fetch").mockImplementation((input) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/me/progress")) {
      progressCalls.push(url);
      const metric = url.searchParams.get("metric") ?? "VOLUME";
      return Promise.resolve(
        jsonResponse(200, {
          data: {
            ...view(metric),
            estimatedOneRepMax: metric === "VOLUME" ? null : estimate,
          },
        }),
      );
    }
    if (url.pathname.endsWith("/me/sessions")) {
      return Promise.resolve(
        jsonResponse(200, {
          data: [],
          page: { limit: 20, nextCursor: null, hasMore: false },
        }),
      );
    }
    return Promise.reject(new TypeError("offline"));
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

describe("evolução: gráfico semanal", () => {
  it("barras do volume com o valor para o leitor de tela e a variação", async () => {
    await renderRouter("./app", { initialUrl: "/evolucao" });

    expect(await screen.findByLabelText("Sem 1: 1.350 kg")).toBeOnTheScreen();
    expect(screen.getByLabelText("Sem 3: 0 kg")).toBeOnTheScreen();
    expect(
      screen.getByText("+12,5% em relação ao período anterior."),
    ).toBeOnTheScreen();
    expect(screen.getByRole("radio", { name: "Volume" })).toBeChecked();
  });

  it("carga máxima pede o exercício; semana sem treino aparece como tal", async () => {
    await renderRouter("./app", { initialUrl: "/evolucao" });

    await fireEvent.press(await screen.findByRole("radio", { name: "Carga máxima" }));
    expect(
      await screen.findByText("Escolha um exercício para ver a evolução dele."),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("radio", { name: "Supino reto" }));
    await fireEvent.press(screen.getByRole("radio", { name: "3 meses" }));

    expect(await screen.findByLabelText("Sem 3: sem treino")).toBeOnTheScreen();
    expect(screen.getByLabelText("Sem 4: 85 kg")).toBeOnTheScreen();
    const last = progressCalls
      .filter((u) => u.searchParams.get("metric") === "LOAD")
      .at(-1);
    expect(Object.fromEntries(last?.searchParams ?? [])).toEqual({
      metric: "LOAD",
      period: "3M",
      exerciseId: BENCH,
    });
  });

  it("1RM: com base mostra a estimativa e a série-base; sem base, quantos treinos faltam", async () => {
    estimate = {
      valueKg: 102,
      reason: null,
      basedOn: { localDate: "2026-11-17", loadKg: 85, reps: 6 },
      validExecutions: 4,
      requiredExecutions: 3,
      missingExecutions: 0,
    };
    await renderRouter("./app", { initialUrl: "/evolucao" });
    await fireEvent.press(await screen.findByRole("radio", { name: "1RM estimado" }));
    await fireEvent.press(await screen.findByRole("radio", { name: "Supino reto" }));

    expect(
      await screen.findByText("1RM estimado: 102 kg (estimativa)"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("Calculado a partir de 85 kg × 6 em 17/11/2026."),
    ).toBeOnTheScreen();

    estimate = {
      valueKg: null,
      reason: "INSUFFICIENT_DATA",
      basedOn: null,
      validExecutions: 1,
      requiredExecutions: 3,
      missingExecutions: 2,
    };
    await fireEvent.press(screen.getByRole("radio", { name: "6 meses" }));
    expect(
      await screen.findByText(
        "Faltam 2 treinos com este exercício nas últimas 4 semanas para estimar.",
      ),
    ).toBeOnTheScreen();
  });
});
