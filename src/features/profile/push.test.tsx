import * as Notifications from "expo-notifications";
import { act, screen, waitFor } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { endSession, startSession } from "@/api/session";
import { appEnv } from "@/core/env";
import { loadPushDeviceId, prepareDatabase } from "@/db";
import { routeForNotification } from "@/features/profile";
import {
  registerForPush,
  unregisterFromPush,
} from "@/features/profile/push/push-registration";
import { fakeAccessToken, jsonResponse } from "@/test/tokens";

const originalBypass = appEnv.devBypassAuth;
const config = {
  projectId: "6c4b6f4e-2f0a-4a39-9b0e-1d2f3a4b5c6d",
  appVersion: "1.2.0",
};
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

describe("toque na notificação", () => {
  it.each([
    ["CONVERSATION", "/mensagens"],
    ["ACHIEVEMENTS", "/conquistas"],
    ["WORKOUTS", "/treinos"],
    ["HOME", "/inicio"],
    ["VIDEO", "/videos"],
    ["OUTRA", "/notificacoes"],
  ])("%s abre %s", (screenName, href) => {
    expect(routeForNotification({ screen: screenName })).toBe(href);
  });
});

describe("registro do aparelho para push", () => {
  it("sem projeto no EAS não pede nada", async () => {
    expect(
      await registerForPush({ ...config, projectId: undefined }, { ask: true }),
    ).toBe("unavailable");
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it("sem pedir permissão não registra; pedindo e aceitando, manda o token e guarda o aparelho", async () => {
    expect(await registerForPush(config, { ask: false })).toBe("undetermined");
    expect(calls.some((c) => c.url.endsWith("/me/devices"))).toBe(false);

    expect(await registerForPush(config, { ask: true })).toBe("registered");
    expect(calls.find((c) => c.url.endsWith("/me/devices"))?.body).toEqual({
      pushToken: "ExponentPushToken[teste]",
      platform: expect.stringMatching(/ANDROID|IOS/) as string,
      appVersion: "1.2.0",
    });
    expect(await loadPushDeviceId()).toBe(DEVICE);

    await unregisterFromPush();
    expect(
      calls.some(
        (c) => c.method === "DELETE" && c.url.endsWith(`/me/devices/${DEVICE}`),
      ),
    ).toBe(true);
    expect(await loadPushDeviceId()).toBeNull();
  });

  it("permissão negada não registra", async () => {
    jest
      .mocked(Notifications.requestPermissionsAsync)
      .mockResolvedValueOnce({ status: "denied" } as never);
    expect(await registerForPush(config, { ask: true })).toBe("denied");
  });

  it("tocar numa notificação com o app aberto leva à tela certa", async () => {
    let tap: ((response: unknown) => void) | null = null;
    jest
      .mocked(Notifications.addNotificationResponseReceivedListener)
      .mockImplementation((listener) => {
        tap = listener as (response: unknown) => void;
        return { remove: jest.fn() };
      });
    await renderRouter("./app", { initialUrl: "/inicio" });
    act(() =>
      tap?.({
        notification: { request: { content: { data: { screen: "NOTIFICATIONS" } } } },
      }),
    );
    await waitFor(() => expect(screen).toHavePathname("/notificacoes"));
  });
});
