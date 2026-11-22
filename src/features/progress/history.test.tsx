import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { endSession, startSession } from "@/api/session";
import { appEnv } from "@/core/env";
import { fakeAccessToken, jsonResponse } from "@/test/tokens";

const originalBypass = appEnv.devBypassAuth;
const SESSION = "0193b000-0000-7000-8000-000000000001";

const item = {
  id: SESSION,
  prescribedSessionId: "0193e700-0000-7000-8000-000000000001",
  workoutName: "Treino A",
  status: "FINISHED",
  closedBy: "STUDENT",
  startedAt: "2026-11-12T20:00:03Z",
  finishedAt: "2026-11-12T20:58:10Z",
  localDate: "2026-11-12",
  durationSeconds: 3367,
  rpe: 8,
  volumeKg: 5200,
  completedSets: 18,
  prescribedSets: 20,
  countedForGamification: null,
};

const detail = {
  ...item,
  editableUntil: "2026-11-13T20:58:10Z",
  exercises: [
    {
      prescribedItemId: "0193e800-0000-7000-8000-000000000001",
      exercise: {
        id: "0193f700-0000-7000-8000-000000000001",
        name: "Supino com halteres",
      },
      status: "SUBSTITUTED",
      substitutedFrom: {
        id: "0193f700-0000-7000-8000-000000000002",
        name: "Supino reto",
      },
      note: "Banco ocupado",
      sets: [
        {
          setId: "0193b003-0000-7000-8000-000000000001",
          setNumber: 1,
          loadKg: 30,
          reps: 10,
          actualRestSeconds: 90,
          isExtra: false,
          completedAt: "2026-11-12T20:06:40Z",
        },
        {
          setId: "0193b003-0000-7000-8000-000000000002",
          setNumber: 2,
          loadKg: 32.5,
          reps: 8,
          actualRestSeconds: 90,
          isExtra: false,
          completedAt: "2026-11-12T20:10:40Z",
        },
      ],
    },
  ],
};

let mode: "list" | "empty" | "offline" = "list";
beforeEach(async () => {
  mode = "list";
  appEnv.devBypassAuth = false;
  jest.spyOn(globalThis, "fetch").mockImplementation((input) => {
    const path = new URL(String(input)).pathname.replace(/^\/v1/, "");
    if (mode === "offline")
      return Promise.reject(new TypeError("Network request failed"));
    if (path === "/me/sessions") {
      return Promise.resolve(
        jsonResponse(200, {
          data: mode === "empty" ? [] : [item],
          page: { limit: 20, nextCursor: null, hasMore: false },
        }),
      );
    }
    if (path === `/me/sessions/${SESSION}`)
      return Promise.resolve(jsonResponse(200, { data: detail }));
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

describe("evolução: histórico", () => {
  it("lista a sessão executada e abre o detalhe com as séries", async () => {
    const router = await renderRouter("./app", { initialUrl: "/evolucao" });

    await fireEvent.press(
      await screen.findByRole("button", {
        name: "12/11/2026, Treino A, 56 min · 5.200 kg · esforço 8",
      }),
    );
    await waitFor(() => expect(router.getPathname()).toBe(`/historico/${SESSION}`));
    expect(await screen.findByRole("header", { name: "Treino A" })).toBeOnTheScreen();
    expect(screen.getByText("Trocado (no lugar de Supino reto)")).toBeOnTheScreen();
    expect(screen.getByText("Série 2: 32,5 kg × 8")).toBeOnTheScreen();
    expect(screen.getByText("Observação: Banco ocupado")).toBeOnTheScreen();
  });

  it("sem treinos mostra o estado vazio", async () => {
    mode = "empty";
    await renderRouter("./app", { initialUrl: "/evolucao" });
    expect(await screen.findByText("Nenhum treino no histórico")).toBeOnTheScreen();
  });

  it("sem rede explica que o histórico precisa de internet", async () => {
    mode = "offline";
    await renderRouter("./app", { initialUrl: "/evolucao" });
    expect(
      await screen.findByText("Sem conexão", {}, { timeout: 10_000 }),
    ).toBeOnTheScreen();
  }, 15_000);
});
