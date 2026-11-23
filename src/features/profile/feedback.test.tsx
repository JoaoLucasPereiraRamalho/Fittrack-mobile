import { fireEvent, screen } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { endSession, startSession } from "@/api/session";
import { appEnv } from "@/core/env";
import { clearServerSnapshots, prepareDatabase } from "@/db";
import { fakeAccessToken, jsonResponse } from "@/test/tokens";

const originalBypass = appEnv.devBypassAuth;

beforeEach(async () => {
  appEnv.devBypassAuth = false;
  await prepareDatabase();
  await clearServerSnapshots();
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

const mockApi = (status: number, body: unknown) =>
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input) =>
    String(input).endsWith("/feedback")
      ? jsonResponse(status, body)
      : jsonResponse(200, {
          data: [],
          page: { limit: 20, nextCursor: null, hasMore: false },
        }),
  );

describe("enviar feedback", () => {
  it("escolhe o assunto, escreve e agradece", async () => {
    const fetch = mockApi(201, {
      data: { id: "f1", createdAt: "2026-11-23T12:00:00Z" },
    });
    await renderRouter("./app", { initialUrl: "/perfil/feedback" });

    await fireEvent.press(await screen.findByRole("radio", { name: "Dúvida" }));
    expect(screen.getByRole("radio", { name: "Dúvida" })).toBeChecked();
    await fireEvent.changeText(
      screen.getByLabelText("O que aconteceu?"),
      "Como vejo meus treinos antigos?",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Enviar" }));

    expect(await screen.findByText(/Recebemos seu feedback/)).toBeOnTheScreen();
    const post = fetch.mock.calls.find(([input]) =>
      String(input).endsWith("/feedback"),
    );
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({
      category: "QUESTION",
      message: "Como vejo meus treinos antigos?",
      screen: "/perfil",
    });
  });

  it("texto curto mostra o erro no campo", async () => {
    mockApi(422, {
      error: {
        code: "VALIDATION_ERROR",
        details: [{ field: "message", message: "curto" }],
      },
    });
    await renderRouter("./app", { initialUrl: "/perfil/feedback" });
    await fireEvent.changeText(await screen.findByLabelText("O que aconteceu?"), "oi");
    await fireEvent.press(screen.getByRole("button", { name: "Enviar" }));
    expect(
      await screen.findByText("Conte um pouco mais (5 caracteres ou mais)."),
    ).toBeOnTheScreen();
  });
});
