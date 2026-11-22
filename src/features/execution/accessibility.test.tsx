/// <reference types="node" />
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { useKeepAwake } from "expo-keep-awake";
import { renderRouter } from "expo-router/testing-library";
import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { endSession, startSession } from "@/api/session";
import { appEnv } from "@/core/env";
import { saveLocalSet, startLocalSession } from "@/db";
import { minTouchTarget } from "@/theme";
import { fakeAccessToken } from "@/test/tokens";
import { seedWorkout } from "@/test/workout-fixture";

const originalBypass = appEnv.devBypassAuth;

const startToday = () =>
  startLocalSession({
    prescribedSessionId: "s1",
    workoutName: "Treino A",
    startedAt: new Date(Date.now() - 10 * 60_000),
    timezone: "America/Sao_Paulo",
  });

beforeEach(async () => {
  appEnv.devBypassAuth = false;
  jest
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new TypeError("Network request failed"));
  await seedWorkout();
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

type PressableStyle =
  StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);

const sizeOf = (element: { props: { style?: PressableStyle } }) => {
  const style = element.props.style;
  return (
    StyleSheet.flatten(
      typeof style === "function" ? style({ pressed: false }) : style,
    ) ?? {}
  );
};

describe("uso na academia", () => {
  it("a tela fica ligada durante a sessão", async () => {
    await startToday();
    await renderRouter("./app", { initialUrl: "/sessao/exercicio/i1" });
    await screen.findByRole("button", { name: "Concluir série" });
    expect(useKeepAwake).toHaveBeenCalledWith("workout");
  });

  it("alvos de toque grandes e limites anunciados no leitor de tela", async () => {
    await startToday();
    await renderRouter("./app", { initialUrl: "/sessao/exercicio/i1" });

    const minus = await screen.findByRole("button", { name: "Diminuir carga" });
    expect(minus).toBeDisabled();
    expect(sizeOf(minus).width).toBeGreaterThanOrEqual(minTouchTarget);
    expect(sizeOf(minus).height).toBeGreaterThanOrEqual(minTouchTarget);
    expect(screen.getByRole("button", { name: "Aumentar carga" })).toBeEnabled();
    expect(
      sizeOf(screen.getByRole("button", { name: "Concluir série" })).minHeight,
    ).toBeGreaterThanOrEqual(minTouchTarget);
  });

  it("terminadas as séries, um toque leva ao próximo exercício", async () => {
    const session = await startToday();
    for (const n of [1, 2, 3, 4]) {
      await saveLocalSet({
        sessionId: session.id,
        prescribedItemId: "i1",
        exerciseId: "e1",
        setNumber: n,
        loadKg: 70,
        reps: 10,
        actualRestSeconds: null,
        isExtra: false,
        completedAt: new Date(Date.now() - (10 - n) * 60_000),
      });
    }
    const router = await renderRouter("./app", { initialUrl: "/sessao/exercicio/i1" });

    await fireEvent.press(
      await screen.findByRole("button", { name: "Próximo exercício" }),
    );

    await waitFor(() => expect(router.getPathname()).toBe("/sessao/exercicio/i2"));
    expect(
      await screen.findByRole("header", { name: "Tríceps corda" }),
    ).toBeOnTheScreen();
  });

  it("nenhum texto da execução trava o tamanho da fonte do sistema", () => {
    const dir = join(__dirname, "components");
    for (const file of readdirSync(dir)) {
      expect(readFileSync(join(dir, file), "utf8")).not.toMatch(
        /allowFontScaling=\{false\}/,
      );
    }
  });
});
