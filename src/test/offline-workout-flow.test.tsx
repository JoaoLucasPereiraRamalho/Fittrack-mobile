import NetInfo, { type NetInfoState } from "@react-native-community/netinfo";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router as appRouter } from "expo-router";
import { renderRouter } from "expo-router/testing-library";
import { endSession, startSession } from "@/api/session";
import { appEnv } from "@/core/env";
import { clearServerSnapshots, listOutbox } from "@/db";
import { fakeAccessToken, jsonResponse } from "@/test/tokens";
import { seedWorkout } from "@/test/workout-fixture";

/**
 * Fluxo crítico do app (FT-55): o aluno faz o treino inteiro sem rede, pela interface, e quando a
 * conexão volta a fila chega ao servidor uma vez só, mesmo perdendo uma resposta no caminho.
 * Integração com o SQLite de verdade (node:sqlite) e um servidor simulado no fetch, com as
 * regras de idempotência do POST /sync/push (docs/API.md, seção 6).
 */

interface Mutation {
  clientMutationId: string;
  type: string;
  payload: Record<string, unknown>;
}

const originalBypass = appEnv.devBypassAuth;
let online = false;
/** A próxima ida ao /sync/push grava tudo, mas a resposta não volta (conexão caiu). */
let loseNextResponse = false;
const applied = new Map<string, Mutation>();
const writes = new Map<string, number>();

const badge = {
  key: "FIRST_WORKOUT",
  name: "Primeiro Treino",
  icon: "primeiro-treino",
  unlockedAt: new Date().toISOString(),
};

function summaryFor(sessionId: string) {
  return {
    sessionId,
    durationSeconds: 45 * 60,
    volumeKg: 1600,
    completedSets: 2,
    prescribedSets: 7,
    countedForGamification: true,
    notCountedReason: null,
    lateAccepted: null,
    unlockedBadges: [badge],
    personalRecords: [],
    pendingConfirmations: [],
  };
}

function syncPush(body: { mutations: Mutation[] }) {
  const results = body.mutations.map((mutation) => {
    const known = applied.has(mutation.clientMutationId);
    if (!known) {
      applied.set(mutation.clientMutationId, mutation);
      const key = String(mutation.payload.setId ?? mutation.payload.sessionId);
      writes.set(
        `${mutation.type}:${key}`,
        (writes.get(`${mutation.type}:${key}`) ?? 0) + 1,
      );
    }
    return {
      clientMutationId: mutation.clientMutationId,
      status: known ? "DUPLICATE" : "APPLIED",
      ...(mutation.type === "SESSION_FINISH" && {
        sessionSummary: summaryFor(String(mutation.payload.sessionId)),
      }),
    };
  });
  return { results };
}

function mockServer() {
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    if (!online) throw new TypeError("Network request failed");
    const url = new URL(String(input));
    if (url.pathname.endsWith("/sync/push")) {
      const data = syncPush(
        JSON.parse(String(init?.body)) as { mutations: Mutation[] },
      );
      if (loseNextResponse) {
        loseNextResponse = false;
        throw new TypeError("Network request failed");
      }
      return jsonResponse(200, { data });
    }
    if (url.pathname.endsWith("/me/gamification")) {
      return jsonResponse(200, {
        data: {
          weeklyGoalDays: 5,
          currentStreak: 0,
          bestStreak: 0,
          completedWeeks: 0,
          currentWeek: {
            weekStart: "2026-11-16",
            weekEnd: "2026-11-22",
            trainedDays: 1,
            remainingDays: 4,
            completed: false,
            trainedLocalDates: [],
          },
          nextGoal: null,
          track: [],
          recentBadges: [],
          streakAtRisk: false,
        },
      });
    }
    return jsonResponse(200, {
      data: [],
      page: { limit: 20, nextCursor: null, hasMore: false },
    });
  });
}

const netListener = () => jest.mocked(NetInfo.addEventListener).mock.calls.at(-1)?.[0];
const setNet = async (isConnected: boolean) =>
  act(async () => {
    netListener()?.({ isConnected, isInternetReachable: isConnected } as NetInfoState);
    await Promise.resolve();
  });

beforeEach(async () => {
  appEnv.devBypassAuth = false;
  online = false;
  loseNextResponse = false;
  applied.clear();
  writes.clear();
  mockServer();
  await seedWorkout();
  await clearServerSnapshots();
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

describe("fluxo crítico: treino offline → sincronização", () => {
  it("treina sem rede, reconecta, perde uma resposta e o servidor recebe tudo uma vez", async () => {
    // Do Início, como no app: as abas (e a comemoração) ficam montadas por baixo do treino.
    const router = await renderRouter("./app", { initialUrl: "/inicio" });
    await setNet(false);
    await act(() => appRouter.push("/treino/s1"));

    // Treino no modo avião: iniciar, duas séries de supino e finalizar.
    await fireEvent.press(
      await screen.findByRole("button", { name: "Iniciar treino" }),
    );
    await waitFor(() => expect(router.getPathname()).toBe("/sessao"));
    await fireEvent.press(
      await screen.findByRole("button", { name: /^1\. Supino reto/ }),
    );
    await fireEvent.changeText(await screen.findByLabelText("Carga (kg)"), "80");
    await fireEvent.changeText(screen.getByLabelText("Repetições (reps)"), "10");
    await fireEvent.press(screen.getByRole("button", { name: "Concluir série" }));
    expect(
      await screen.findByText("Série 1 registrada: 80 kg × 10."),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Concluir série" }));
    expect(
      await screen.findByText("Série 2 registrada: 80 kg × 10."),
    ).toBeOnTheScreen();

    await act(() => appRouter.push("/sessao"));
    await fireEvent.press(
      await screen.findByRole("button", { name: "Finalizar treino" }),
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Finalizar mesmo assim" }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Esforço 8" }));
    await waitFor(() => expect(router.getPathname()).toMatch(/^\/sessao\/resumo\//));
    expect(await screen.findByText("Volume total: 1.600 kg")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Sincronize para ver suas conquistas. O treino está salvo no aparelho.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/Nova conquista/)).not.toBeOnTheScreen();

    const queued = await listOutbox();
    expect(queued.map((m) => m.type)).toEqual([
      "SESSION_START",
      "SET_UPSERT",
      "SET_UPSERT",
      "SESSION_FINISH",
    ]);
    expect(applied.size).toBe(0);

    // A rede volta, o servidor grava, mas a resposta se perde: nada sai da fila.
    online = true;
    loseNextResponse = true;
    await setNet(true);
    await waitFor(() => expect(applied.size).toBe(4));
    expect(await listOutbox()).toHaveLength(4);
    expect(screen.queryByText(/Nova conquista/)).not.toBeOnTheScreen();

    // A conexão oscila de novo; o reenvio do mesmo lote volta como duplicado e esvazia a fila.
    await setNet(false);
    await setNet(true);
    await waitFor(async () => expect(await listOutbox()).toHaveLength(0));

    expect([...writes.values()]).toEqual([1, 1, 1, 1]);
    expect([...applied.values()].map((m) => m.clientMutationId)).toEqual(
      queued.map((m) => m.clientMutationId),
    );
    expect(
      await screen.findByText(
        "Treino enviado. Sequência e conquistas aparecem depois que o servidor processar.",
      ),
    ).toBeOnTheScreen();
    // A comemoração vem só da confirmação do servidor e aparece de volta às abas.
    await fireEvent.press(screen.getByRole("button", { name: "Voltar ao início" }));
    await waitFor(() => expect(router.getPathname()).toBe("/inicio"));
    expect(
      await screen.findByText("Nova conquista: Primeiro Treino"),
    ).toBeOnTheScreen();
  });
});
