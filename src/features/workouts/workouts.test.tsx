import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { endSession, startSession } from "@/api/session";
import { appEnv } from "@/core/env";
import { fakeAccessToken, jsonResponse } from "@/test/tokens";

const originalBypass = appEnv.devBypassAuth;

const card = (id: string, name: string, group: string) => ({
  id,
  name,
  thumbnailUrl: null,
  muscleGroup: { key: group, label: group === "CHEST" ? "Peito" : "Tríceps" },
  equipment: { key: "BARBELL", label: "Barra" },
});

const item = (n: number, exercise: ReturnType<typeof card>, extra = {}) => ({
  prescribedItemId: `i${n}`,
  order: n,
  exerciseId: exercise.id,
  exercise,
  sets: 4,
  repsMin: 8,
  repsMax: 12,
  restSeconds: 90,
  cadence: null,
  note: null,
  group: null,
  ...extra,
});

const bench = card("e1", "Supino reto", "CHEST");
const triceps = card("e2", "Tríceps corda", "TRICEPS");

const activeMesocycle = {
  id: "m1",
  status: "ACTIVE",
  version: 1,
  ownerId: "t1",
  studentId: "u1",
  clonedFromId: null,
  name: "Hipertrofia ABC",
  focus: "Hipertrofia",
  startsOn: "2026-11-23",
  endsOn: "2027-01-17",
  createdAt: "2026-11-21T12:00:00Z",
  updatedAt: "2026-11-21T12:00:00Z",
  activatedAt: "2026-11-21T12:00:00Z",
  archivedAt: null,
  sessions: [
    {
      prescribedSessionId: "s1",
      name: "Treino A",
      subtitle: "Peito e tríceps",
      order: 1,
      estimatedMinutes: 25,
      items: [item(1, bench), item(2, triceps, { group: { key: "g", type: "BISET" } })],
    },
    {
      prescribedSessionId: "s2",
      name: "Treino B",
      subtitle: null,
      order: 2,
      estimatedMinutes: 12,
      items: [item(1, bench)],
    },
  ],
};

type Handler = (path: string) => Response | undefined;
function mockApi(handler: Handler) {
  return jest.spyOn(globalThis, "fetch").mockImplementation((input) => {
    const path = new URL(String(input)).pathname.replace(/^\/v1/, "");
    return Promise.resolve(
      handler(path) ?? jsonResponse(404, { error: { code: "NOT_FOUND" } }),
    );
  });
}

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

describe("treinos", () => {
  it("lista as sessões da ficha ativa com grupamentos, exercícios e tempo", async () => {
    mockApi((path) =>
      path === "/me/mesocycle/active"
        ? jsonResponse(200, { data: activeMesocycle })
        : undefined,
    );
    await renderRouter("./app", { initialUrl: "/treinos" });

    expect(
      await screen.findByRole("header", { name: "Hipertrofia ABC" }),
    ).toBeOnTheScreen();
    expect(screen.getByText("Peito · Tríceps")).toBeOnTheScreen();
    expect(screen.getByText("2 exercícios · cerca de 25 min")).toBeOnTheScreen();
    expect(screen.getByText("1 exercício · cerca de 12 min")).toBeOnTheScreen();
  });

  it("sem ficha ativa mostra o estado vazio", async () => {
    mockApi((path) =>
      path === "/me/mesocycle/active" ? jsonResponse(200, { data: null }) : undefined,
    );
    await renderRouter("./app", { initialUrl: "/treinos" });

    expect(await screen.findByText("Nenhum treino ativo")).toBeOnTheScreen();
  });

  it("erro ao carregar permite tentar de novo", async () => {
    let fail = true;
    mockApi((path) =>
      path === "/me/mesocycle/active"
        ? fail
          ? jsonResponse(429, { error: { code: "RATE_LIMITED", traceId: "t-9" } })
          : jsonResponse(200, { data: null })
        : undefined,
    );
    await renderRouter("./app", { initialUrl: "/treinos" });

    expect(
      await screen.findByText("Não foi possível carregar seus treinos."),
    ).toBeOnTheScreen();
    fail = false;
    await fireEvent.press(screen.getByRole("button", { name: /Tentar/ }));
    expect(await screen.findByText("Nenhum treino ativo")).toBeOnTheScreen();
  });

  it("abre a sessão e, dela, o detalhe do exercício", async () => {
    const session = activeMesocycle.sessions[0]!;
    mockApi((path) => {
      if (path === "/me/mesocycle/active")
        return jsonResponse(200, { data: activeMesocycle });
      if (path === "/me/workouts/s1")
        return jsonResponse(200, {
          data: {
            prescribedSessionId: "s1",
            name: session.name,
            subtitle: session.subtitle,
            order: 1,
            estimatedMinutes: 25,
            exerciseCount: 2,
            mesocycleId: "m1",
            mesocycleName: "Hipertrofia ABC",
            items: session.items,
          },
        });
      if (path === "/exercises/e2")
        return jsonResponse(200, {
          data: {
            ...triceps,
            scope: "BASE",
            videoUrl: null,
            mediaUrl: null,
            mediaType: null,
            instructions: [],
            badgeKey: null,
            inUse: false,
            alternatives: [],
          },
        });
      return undefined;
    });
    const router = await renderRouter("./app", { initialUrl: "/treinos" });

    await fireEvent.press(await screen.findByRole("button", { name: /^Treino A/ }));
    await waitFor(() => expect(router.getPathname()).toBe("/treino/s1"));
    expect(await screen.findByText("Bi-set")).toBeOnTheScreen();
    expect(screen.getAllByText("4 × 8–12 · 90 s de descanso")).toHaveLength(2);

    await fireEvent.press(screen.getByRole("button", { name: /^2\. Tríceps corda/ }));
    await waitFor(() => expect(router.getPathname()).toBe("/exercicio/e2"));
    expect(
      await screen.findByRole("header", { name: "Tríceps corda" }),
    ).toBeOnTheScreen();
  });

  it("sessão fora do treino ativo é não encontrada", async () => {
    mockApi(() => undefined);
    await renderRouter("./app", { initialUrl: "/treino/zz" });
    expect(await screen.findByText("Sessão não encontrada")).toBeOnTheScreen();
  });
});
