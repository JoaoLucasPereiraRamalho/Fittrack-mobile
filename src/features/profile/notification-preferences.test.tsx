import { fireEvent, screen } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { endSession, startSession } from "@/api/session";
import { appEnv } from "@/core/env";
import { prepareDatabase } from "@/db";
import { fakeAccessToken, jsonResponse } from "@/test/tokens";

const originalBypass = appEnv.devBypassAuth;
const DEVICE = "0193d000-0000-7000-8000-000000000001";
const preferences = {
  categories: {
    newWorkout: true,
    messages: true,
    workoutReminder: true,
    streakAtRisk: true,
    achievements: true,
  },
  workoutReminder: { time: null, weekdays: [] },
  quietHours: { start: "22:00", end: "08:00" },
  messagePreview: true,
};

type Call = { url: string; method: string; body: unknown };
let calls: Call[];
let patchStatus: number;

beforeEach(async () => {
  calls = [];
  patchStatus = 200;
  appEnv.devBypassAuth = false;
  await prepareDatabase();
  jest.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    const body = init?.body ? (JSON.parse(String(init.body)) as unknown) : null;
    calls.push({ url: url.pathname, method, body });
    if (url.pathname.endsWith("/me/devices") && method === "POST") {
      return Promise.resolve(
        jsonResponse(201, {
          data: {
            id: DEVICE,
            platform: "ANDROID",
            appVersion: "1.2.0",
            createdAt: "x",
            lastSeenAt: "x",
          },
        }),
      );
    }
    if (url.pathname.includes("/me/devices/"))
      return Promise.resolve(new Response(null, { status: 204 }));
    if (url.pathname.endsWith("/me/preferences") && method === "PATCH") {
      return Promise.resolve(
        patchStatus === 200
          ? jsonResponse(200, { data: { ...preferences, ...(body as object) } })
          : jsonResponse(422, {
              error: {
                code: "VALIDATION_ERROR",
                message: "x",
                details: [
                  {
                    field: "workoutReminder.time",
                    rule: "x",
                    message: "Horário no formato HH:MM.",
                  },
                ],
              },
            }),
      );
    }
    if (url.pathname.endsWith("/me/preferences"))
      return Promise.resolve(jsonResponse(200, { data: preferences }));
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

describe("preferências de notificação", () => {
  it("carrega, desliga mensagens e salva só o que mudou junto com o resto", async () => {
    await renderRouter("./app", { initialUrl: "/perfil/notificacoes" });
    const messages = await screen.findByRole("switch", { name: "Mensagens" });
    await fireEvent(messages, "valueChange", false);
    await fireEvent.press(screen.getByRole("button", { name: "Salvar" }));

    expect(await screen.findByText("Preferências salvas.")).toBeOnTheScreen();
    const patch = calls.find((c) => c.method === "PATCH");
    expect(patch?.body).toMatchObject({
      categories: { messages: false, newWorkout: true },
    });
  });

  it("horário inválido é recusado no aparelho e o 422 do servidor aparece no campo", async () => {
    await renderRouter("./app", { initialUrl: "/perfil/notificacoes" });
    const time = await screen.findByLabelText("Horário (HH:MM, vazio desliga)");
    await fireEvent.changeText(time, "25:00");
    await fireEvent.press(screen.getByRole("button", { name: "Salvar" }));
    expect(
      await screen.findByText("Use o formato HH:MM, por exemplo 18:30."),
    ).toBeOnTheScreen();
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);

    patchStatus = 422;
    await fireEvent.changeText(time, "18:30");
    await fireEvent.press(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("Horário no formato HH:MM.")).toBeOnTheScreen();
  });
});
