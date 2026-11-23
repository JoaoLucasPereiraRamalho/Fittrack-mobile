import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { endSession, startSession } from "@/api/session";
import { appEnv } from "@/core/env";
import { fakeAccessToken, jsonResponse } from "@/test/tokens";

const originalBypass = appEnv.devBypassAuth;

const session = {
  prescribedSessionId: "s1",
  name: "Treino A",
  subtitle: "Peito e tríceps",
  order: 1,
  estimatedMinutes: 25,
  items: [],
};
const mesocycle = {
  id: "m1",
  status: "ACTIVE",
  version: 1,
  ownerId: "t1",
  studentId: "u1",
  clonedFromId: null,
  name: "Hipertrofia ABC",
  focus: null,
  startsOn: null,
  endsOn: null,
  createdAt: "2026-11-21T12:00:00Z",
  updatedAt: "2026-11-21T12:00:00Z",
  activatedAt: "2026-11-21T12:00:00Z",
  archivedAt: null,
  sessions: [
    session,
    { ...session, prescribedSessionId: "s2", name: "Treino B", order: 2 },
  ],
};
const notice = (id: string, readAt: string | null) => ({
  id,
  type: "NEW_MESOCYCLE",
  title: "Novo treino disponível",
  body: "Hipertrofia ABC já está no app.",
  target: { screen: "WORKOUTS", params: {} },
  readAt,
  createdAt: "2026-11-22T14:05:00Z",
});

let unread = 1;
let list: ReturnType<typeof notice>[] = [];
let active: typeof mesocycle | null = mesocycle;
let failNotifications = false;
let todayId: string | null = null;
let fetchSpy: jest.SpyInstance;

beforeEach(async () => {
  unread = 1;
  list = [notice("n1", null), notice("n2", "2026-11-21T10:00:00Z")];
  active = mesocycle;
  failNotifications = false;
  todayId = null;
  appEnv.devBypassAuth = false;
  fetchSpy = jest.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = new URL(String(input));
    const path = url.pathname.replace(/^\/v1/, "");
    if (path === "/me/mesocycle/active")
      return Promise.resolve(jsonResponse(200, { data: active }));
    if (path === "/me/workouts/today" && todayId)
      return Promise.resolve(
        jsonResponse(200, {
          data: {
            greetingName: "Ana",
            workout: { prescribedSessionId: todayId, name: "Treino B" },
            weekFrequency: [],
          },
        }),
      );
    if (path === "/notifications/unread-count")
      return Promise.resolve(jsonResponse(200, { data: { unread } }));
    if (path === "/notifications/read") {
      const body = JSON.parse(String(init?.body)) as { ids?: string[]; all?: true };
      list = list.map((item) =>
        body.all || body.ids?.includes(item.id)
          ? { ...item, readAt: "2026-11-22T15:00:00Z" }
          : item,
      );
      unread = list.filter((item) => item.readAt === null).length;
      return Promise.resolve(jsonResponse(200, { data: { marked: 1 } }));
    }
    if (path === "/notifications")
      return Promise.resolve(
        failNotifications
          ? jsonResponse(429, { error: { code: "RATE_LIMITED", traceId: "t" } })
          : jsonResponse(200, {
              data: list,
              page: { limit: 20, nextCursor: null, hasMore: false },
            }),
      );
    return Promise.resolve(jsonResponse(404, { error: { code: "NOT_FOUND" } }));
  });
  await startSession(
    { accessToken: fakeAccessToken("u1"), refreshToken: "r1" },
    { id: "u1", name: "Ana Souza", role: "STUDENT" },
  );
});

afterEach(async () => {
  fetchSpy.mockRestore();
  await endSession();
});

afterAll(() => {
  appEnv.devBypassAuth = originalBypass;
});

const readCalls = () =>
  fetchSpy.mock.calls
    .filter(([input]) => String(input).endsWith("/notifications/read"))
    .map(([, init]) => JSON.parse(String((init as RequestInit).body)) as unknown);

describe("início", () => {
  it("saúda o aluno, sugere a primeira sessão e mostra o sino com não lidas", async () => {
    await renderRouter("./app", { initialUrl: "/inicio" });

    expect(await screen.findByText("Olá, Ana!")).toBeOnTheScreen();
    expect(
      await screen.findByRole("button", { name: /^Hipertrofia ABC, Treino A/ }),
    ).toBeOnTheScreen();
    expect(
      await screen.findByRole("button", { name: "Notificações, 1 não lida" }),
    ).toBeOnTheScreen();
  });

  it("sugere a sessão da vez que o servidor indica, lida do aparelho", async () => {
    todayId = "s2";
    await renderRouter("./app", { initialUrl: "/inicio" });

    expect(
      await screen.findByRole("button", { name: /^Hipertrofia ABC, Treino B/ }),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: /Treino A/ })).toBeNull();
  });

  it("sem ficha ativa mostra o estado vazio", async () => {
    active = null;
    await renderRouter("./app", { initialUrl: "/inicio" });
    expect(await screen.findByText("Nenhum treino ativo")).toBeOnTheScreen();
  });

  it("tocar na notificação marca como lida e abre os treinos", async () => {
    const router = await renderRouter("./app", { initialUrl: "/inicio" });

    await fireEvent.press(
      await screen.findByRole("button", { name: "Notificações, 1 não lida" }),
    );
    await waitFor(() => expect(router.getPathname()).toBe("/notificacoes"));
    await fireEvent.press(
      await screen.findByRole("button", { name: /^Não lida, Novo treino disponível/ }),
    );

    await waitFor(() => expect(router.getPathname()).toBe("/treinos"));
    expect(readCalls()).toEqual([{ ids: ["n1"] }]);
  });

  it("marcar todas como lidas", async () => {
    await renderRouter("./app", { initialUrl: "/notificacoes" });

    await fireEvent.press(
      await screen.findByRole("button", { name: "Marcar todas como lidas" }),
    );

    await waitFor(() => expect(readCalls()).toEqual([{ all: true }]));
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Marcar todas como lidas" }),
      ).not.toBeOnTheScreen(),
    );
  });

  it("lista vazia e erro com tentar de novo", async () => {
    list = [];
    failNotifications = true;
    await renderRouter("./app", { initialUrl: "/notificacoes" });

    expect(
      await screen.findByText("Não foi possível carregar suas notificações."),
    ).toBeOnTheScreen();
    failNotifications = false;
    await fireEvent.press(screen.getByRole("button", { name: /Tentar/ }));
    expect(await screen.findByText("Nenhuma notificação")).toBeOnTheScreen();
  });
});
